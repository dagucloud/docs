---
description: Query PostgreSQL and import CSV, TSV, or JSONL files with postgres.query and postgres.import, including advisory locks, upserts, and worker connection pools.
---

# PostgreSQL

Run SQL against PostgreSQL with `postgres.query`, and load files into a table with `postgres.import`. The driver is built into Dagu, so the host needs no `psql` or client library.

Use these actions for SQL that runs inside the database. For `psql` scripts or `pg_dump` backups, use a [`run:`](/step-types/shell) step.

## Basic Usage

```yaml
secrets:
  - name: DATABASE_URL
    ref: prod/analytics-db-url

steps:
  - id: daily_signups
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      query: |
        SELECT created_at::date AS day, COUNT(*) AS signups
        FROM users
        WHERE created_at >= now() - interval '7 days'
        GROUP BY 1
        ORDER BY 1
    output: SIGNUPS
```

Rows go to stdout as JSON lines, one object per row. `output: SIGNUPS` keeps them for later steps. The [SQL overview](/step-types/sql/) covers parameters, output formats, transactions, and file output for both PostgreSQL and SQLite.

## Connection String

`dsn` accepts a URL or a key/value string:

```text
postgres://etl:secret@db.example.com:5432/analytics?sslmode=require
host=db.example.com port=5432 user=etl dbname=analytics sslmode=require
```

| Parameter | Example | Effect |
|-----------|---------|--------|
| `sslmode` | `require`, `verify-full` | TLS mode. `verify-full` also checks the host name. |
| `connect_timeout` | `10` | Seconds to wait for one connection attempt. |
| `application_name` | `dagu-etl` | Name shown in `pg_stat_activity`. |
| `search_path` | `analytics` | Default schema for unqualified table names. |

Keep passwords out of the DAG file. Store the whole DSN in a [secret](/writing-workflows/secrets) and reference it as `${env.DATABASE_URL}`.

## Bind Parameters

PostgreSQL uses `$1`, `$2` for positional parameters. Named `:name` parameters are converted to that form.

```yaml
steps:
  - id: find_user
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      params:
        - user@example.com
        - active
      query: SELECT id, name FROM users WHERE email = $1 AND status = $2
```

With named `params`, a `::type` cast is read as a parameter. Write `CAST(created_at AS date)` instead of `created_at::date` in those queries. See [Pass Parameters](/step-types/sql/#pass-parameters) for the rules.

## Run One Job at a Time

`advisory_lock` takes a PostgreSQL session lock before the SQL runs and releases it when the step ends. A second step with the same lock name waits until the first one finishes, even when it runs on another host.

```yaml
steps:
  - id: rebuild_daily_stats
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      advisory_lock: daily-stats
      transaction: true
      query: |
        DELETE FROM daily_stats WHERE day = CURRENT_DATE;
        INSERT INTO daily_stats (day, orders, revenue)
        SELECT CURRENT_DATE, COUNT(*), SUM(total)
        FROM orders
        WHERE created_at >= CURRENT_DATE;
```

- The wait counts toward `timeout`. A step that times out while waiting fails without running its SQL.
- If the Dagu process dies, PostgreSQL drops the lock when the session closes.
- Dagu turns the name into a 64-bit key for `pg_advisory_lock`.

## Upsert on Import

`postgres.import` inserts rows in batches. `on_conflict` decides what happens when a row hits a unique constraint:

| `on_conflict` | Generated SQL |
|---------------|---------------|
| `error` (default) | Plain `INSERT`. The step fails on a duplicate. |
| `ignore` | `ON CONFLICT DO NOTHING` |
| `replace` with `conflict_target` | `ON CONFLICT (target) DO UPDATE SET col = EXCLUDED.col` |
| `replace` without `conflict_target` | `ON CONFLICT DO NOTHING` |

```yaml
working_dir: .

steps:
  - id: load_customers
    action: postgres.import
    with:
      dsn: ${env.DATABASE_URL}
      transaction: true
      import:
        input_file: customers.csv
        table: customers
        on_conflict: replace
        conflict_target: id
        update_columns: [name, email]
```

`working_dir: .` resolves `customers.csv` next to the DAG file. Without `update_columns`, every imported column except the conflict target is updated. For a composite key, write `conflict_target: user_id, org_id`. The [import field reference](/step-types/sql/#import-a-file) lists the other options.

## Connection Pool on Workers

A step that runs locally opens one connection and closes it when it ends. On a [distributed worker](/server-admin/distributed/workers/shared-nothing#postgresql-connection-pool-management), all PostgreSQL steps share one pool per worker process instead:

```yaml
worker:
  postgres_pool:
    max_open_conns: 25      # total across all DSNs, split evenly per DSN
    max_idle_conns: 5       # per DSN
    conn_max_lifetime: 300  # seconds
    conn_max_idle_time: 60  # seconds
```

- Each worker can open up to `max_open_conns` connections. Five workers at the default can open 125, so size it against the server's `max_connections`.
- The pool connects once, without the one-minute retry window that local steps use.
- Outside a transaction, statements of one step can run on different pooled connections. Put `SET` statements and the statements that rely on them in a step with `transaction: true`.

## Configuration

`postgres.query` requires `dsn` and `query`. `postgres.import` requires `dsn` and `import`. Both accept the shared fields in the [configuration table](/step-types/sql/#configuration) except `file_lock` and `shared_memory`.

| Field | Default | Description |
|-------|---------|-------------|
| `dsn` | required | PostgreSQL URL or key/value connection string. |
| `query` | required for `postgres.query` | SQL to run. Several lines are split into statements. |
| `import` | required for `postgres.import` | File, table, and conflict options. |
| `advisory_lock` | - | Name of a session lock held while the step runs. |

## Output Contract

Rows and metrics follow the [shared output contract](/step-types/sql/#output-contract). PostgreSQL types map to JSON as follows:

| PostgreSQL type | JSON value |
|-----------------|------------|
| `smallint`, `integer`, `bigint`, `real`, `double precision` | Number |
| `boolean` | `true` or `false` |
| `date`, `timestamp`, `timestamptz` | RFC 3339 string |
| `json`, `jsonb` | String holding the JSON text |
| `numeric`, `uuid`, `text`, and other types | String |

## Errors and Limits

- A missing `query` or `import`, or a field the action does not define, fails `dagu validate`.
- `advisory_lock` and `transaction` cover one step. To hold a lock across several steps, put the SQL in one step.
- A `jsonb` column arrives as a string. Decode it in the next step, for example with [`jq`](/step-types/jq).
- Connection retries, timeouts, and step retries are described in [Errors and Limits](/step-types/sql/#errors-and-limits).

## Related

- [SQL overview](/step-types/sql/)
- [SQLite](/step-types/sql/sqlite)
- [Worker deployment](/server-admin/distributed/workers/shared-nothing)
- [Secrets](/writing-workflows/secrets)
