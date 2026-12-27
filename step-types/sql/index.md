---
description: Run SQL against PostgreSQL, SQLite, ClickHouse, and DuckDB from workflow steps, with bound parameters, transactions, file imports, and rows on stdout.
---

# SQL

Run SQL from a workflow step. Rows come back on the step's stdout as JSON lines, so a later step can read them through `output:` or a file.

| Database | Actions | Runs through |
|----------|---------|--------------|
| [PostgreSQL](/step-types/sql/postgresql) | `postgres.query`, `postgres.import` | Built-in driver, no client install |
| [SQLite](/step-types/sql/sqlite) | `sqlite.query`, `sqlite.import` | Built-in driver, no server |
| [ClickHouse](/step-types/sql/clickhouse) | `clickhouse.query` | ClickHouse HTTP interface |
| [DuckDB](/step-types/sql/duckdb) | `duckdb@v1` | Official action that runs the DuckDB CLI |

This page covers the fields, parameters, output formats, transactions, and imports shared by the PostgreSQL and SQLite actions. ClickHouse and DuckDB have their own options, described on their pages.

## Basic Usage

```yaml
working_dir: .

steps:
  - id: revenue_by_region
    action: sqlite.query
    with:
      dsn: "file:./shop.db"
      params:
        min_amount: 50
      query: |
        SELECT region, COUNT(*) AS orders, SUM(amount) AS revenue
        FROM orders
        WHERE amount >= :min_amount
        GROUP BY region
        ORDER BY revenue DESC
    output: REVENUE
```

Each row is one JSON object on stdout. `output: REVENUE` captures the same text into the variable `REVENUE` for later steps.

`working_dir: .` makes `./shop.db` the file next to the DAG file. Without `working_dir`, steps run in a new directory for each run, so a relative input file is not found there, and a database created there is not seen by later runs.

![Step log of a sqlite.query step showing three JSON rows](/sql-orders-report-run.png)

## Pass Parameters

Pass values with `params` instead of writing them into the SQL text. A map binds named `:name` placeholders; a list binds positional placeholders.

```yaml
steps:
  - id: active_users
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      params:
        status: active
        min_age: 18
      query: |
        SELECT id, email FROM users
        WHERE status = :status AND age >= :min_age
```

| Style | `params` value | PostgreSQL placeholder | SQLite placeholder |
|-------|----------------|------------------------|--------------------|
| Named | map | `:name` | `:name` |
| Positional | list | `$1`, `$2` | `?` |

- Every `:name` in the query must have a key in `params`, or the step fails with `parameter "name" not found in params`.
- With a positional list, the number of placeholders must equal the number of values.
- Named parameters are matched anywhere in the text. With named `params`, write a PostgreSQL cast as `CAST(x AS text)`, not `x::text`.
- A `${...}` reference in `query` is substituted as text before the query runs. Use it only for trusted values, such as a validated parameter.

## Run Several Statements

A `query` that spans several lines is split at semicolons and each statement runs in order. Semicolons inside quotes and PostgreSQL `$$` bodies do not split. A single-line `query` runs as one statement.

```yaml
steps:
  - id: setup_schema
    action: sqlite.query
    with:
      dsn: "file:./app.db"
      query: |
        CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT);
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        SELECT COUNT(*) AS users FROM users;
```

- Every statement that returns rows writes them to stdout, one result after another.
- The step stops at the first failing statement. Without a transaction, earlier statements stay committed.
- Named parameters work in every statement. Use positional parameters only with a single statement.

## Use a Transaction

`transaction: true` runs all statements, or a whole import, in one transaction. A failure rolls back everything.

```yaml
steps:
  - id: transfer_funds
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      transaction: true
      isolation_level: serializable
      query: |
        UPDATE accounts SET balance = balance - 100 WHERE id = 1;
        UPDATE accounts SET balance = balance + 100 WHERE id = 2;
```

`isolation_level` accepts `default` (the database default), `read_committed`, `repeatable_read`, and `serializable`.

## Choose an Output Format

| `output_format` | Output | Memory |
|-----------------|--------|--------|
| `jsonl` (default) | One JSON object per line | Streams row by row |
| `json` | One indented JSON array | Holds every row in memory |
| `csv` | CSV rows; add `headers: true` for a header row | Streams row by row |

```yaml
steps:
  - id: export_csv
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      output_format: csv
      headers: true
      query: SELECT id, name, email FROM users
```

Values are converted as follows:

- JSON object keys are the column names in alphabetical order.
- Timestamps are written in RFC 3339, and binary values as text.
- `NULL` is `null` in JSON. In CSV it is the `null_string` value, `null` by default.

## Write Large Results to a File

Set both `streaming: true` and `output_file` to write rows to a file instead of stdout. `output_file` without `streaming` is ignored.

```yaml
steps:
  - id: export_orders
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      streaming: true
      output_file: ${context.paths.artifacts_dir}/orders.jsonl
      query: SELECT * FROM orders
```

- The file is written next to the target as `<output_file>.tmp`, then renamed over it. An existing file is replaced.
- A relative path is resolved under the step working directory, a new directory for each run unless `working_dir` is set.
- A path under `${context.paths.artifacts_dir}` turns on artifact storage, and the file shows in the run's **Artifacts** tab. See [Artifacts](/writing-workflows/artifacts).
- Use `jsonl` or `csv` for large results, and set `max_rows` as a safety limit.

## Import a File

`postgres.import` and `sqlite.import` load a CSV, TSV, or JSONL file into an existing table with batched `INSERT` statements.

```yaml
working_dir: .

steps:
  - id: load_orders
    action: sqlite.import
    with:
      dsn: "file:./shop.db"
      import:
        input_file: orders.csv
        table: orders
```

- **CSV and TSV**: the header row names the columns. `columns` replaces the header names, or names the fields when `has_header: false`. Values are sent as text and converted by the database.
- **JSONL**: the keys of the first line become the columns. A key missing from a later line is inserted as `NULL`, and keys not in the first line are ignored.
- **Transactions**: each batch commits on its own unless `transaction: true` is set.
- **Conflicts**: `on_conflict` maps to each database's syntax. See [PostgreSQL upsert](/step-types/sql/postgresql#upsert-on-import) and [SQLite conflicts](/step-types/sql/sqlite#import-with-conflict-handling).
- **Table names**: `table` is quoted as one identifier, so `analytics.events` names a table with a dot in its name, not a schema.

| `import` field | Default | Description |
|----------------|---------|-------------|
| `input_file` | required | Source file. A relative path is resolved under the step working directory. |
| `table` | required | Target table. It must exist. |
| `format` | from extension | `csv`, `tsv`, or `jsonl`. `.ndjson` is read as `jsonl`; an unknown extension as `csv`. |
| `has_header` | `true` | The first CSV or TSV row holds column names. |
| `delimiter` | `,` (tab for `tsv`) | Field delimiter, one character. |
| `columns` | - | Column names that replace or supply the header. |
| `null_values` | `["", "NULL", "null", "\N"]` | Field values inserted as `NULL`. |
| `batch_size` | `1000` | Rows per `INSERT`. |
| `on_conflict` | `error` | `error`, `ignore`, or `replace`. |
| `conflict_target` | - | PostgreSQL only. Unique columns for `replace`, such as `id` or `user_id, org_id`. |
| `update_columns` | all except the target | PostgreSQL only. Columns updated on conflict. |
| `skip_rows` | `0` | Data rows to skip after the header. |
| `max_rows` | `0` | Maximum rows to import. `0` means no limit. |
| `dry_run` | `false` | Read and count rows without inserting. The step still connects to the database. |

## How a Step Runs

1. **Connect.** The step opens one connection, which it closes at its end. If it cannot connect, it tries again, with waits of 0.5 to 2 seconds. It fails after 30 attempts, which take about one minute, or longer when the host does not answer.
2. **Lock,** if you set one. A PostgreSQL step with `advisory_lock` waits until it gets the lock. A SQLite step with `file_lock` takes the lock while it connects. If another step or process holds it, the step tries again, as for a failed connection.
3. **Run.** The statements run in order, in one transaction with `transaction: true`.

`timeout`, 60 seconds by default, starts after the connection is open. It covers the wait for an `advisory_lock`, all statements, and an import, but not the attempts to connect.

## Configuration

Fields under `with:` for the PostgreSQL and SQLite actions. `dagu validate` rejects a field the action does not define and suggests the closest name.

| Field | Default | Description |
|-------|---------|-------------|
| `dsn` | required | Connection string. Format on the [PostgreSQL](/step-types/sql/postgresql#connection-string) and [SQLite](/step-types/sql/sqlite#connection-string) pages. |
| `query` | required for `*.query` | SQL to run. |
| `import` | required for `*.import` | Import settings, in the table above. |
| `params` | - | Map for named parameters, list for positional ones. |
| `timeout` | `60` | Seconds for the advisory lock wait, statements, and import. `0` means no limit. |
| `transaction` | `false` | Run everything in one transaction. |
| `isolation_level` | `default` | `default`, `read_committed`, `repeatable_read`, or `serializable`. |
| `output_format` | `jsonl` | `jsonl`, `json`, or `csv`. |
| `headers` | `false` | Write a header row in CSV output. |
| `null_string` | `null` | Text for `NULL` in CSV output. |
| `max_rows` | `0` | Stop after this many rows per statement. `0` means no limit. |
| `streaming` | `false` | Write rows to `output_file` instead of stdout. |
| `output_file` | - | Target file when `streaming` is `true`. |
| `advisory_lock` | - | PostgreSQL only. Name of a lock held while the step runs. |
| `file_lock` | `false` | SQLite only. Hold an exclusive lock file while the step runs. |
| `shared_memory` | `false` | SQLite only. Share a `:memory:` database between connections in one process. |

## Output Contract

| Stream | Content |
|--------|---------|
| stdout | Rows of each statement that returns rows (`SELECT`, `WITH`, `VALUES`, `TABLE`, `PRAGMA`, or a statement with `RETURNING`). Empty when `streaming` writes to a file, and for imports. |
| stderr | One JSON line per statement, or one per import. |

A statement writes one line like this one, shown formatted:

```json
{
  "query_hash": "00f283b809436bf5",
  "started_at": "2026-12-04T06:18:08.894989Z",
  "finished_at": "2026-12-04T06:18:08.895585Z",
  "duration_ms": 0,
  "rows_returned": 3,
  "status": "success"
}
```

A statement that changes data has `rows_affected` instead of `rows_returned`. A failed statement has `"status": "error"` and an `error` field. An import line has `rows_read`, `rows_imported`, `rows_skipped`, `batch_count`, and `status` (`completed` or `failed`).

`output:` captures stdout up to the DAG's `max_output_size`, 1 MB by default. See [Outputs](/writing-workflows/outputs).

## Errors and Limits

- **Connecting**: a step tries to connect 30 times before it fails. See [How a Step Runs](#how-a-step-runs).
- **Timeouts**: `timeout` cancels the running statement. The step-level `timeout_sec` also applies.
- **Retries**: after the connection is open, Dagu does not repeat a failed statement by itself. Set `retry_policy` on the step. See [Automatic Retries](/writing-workflows/durable-execution).
- **Workers**: on a worker, all PostgreSQL steps share a pool of connections, and a failed attempt to connect is not repeated. See [Connection Pool on Workers](/step-types/sql/postgresql#connection-pool-on-workers).
- **Many databases**: to run the same SQL against several databases, pass each DSN to a sub-DAG with [`parallel`](/writing-workflows/execution-control#parallel-execution).

## Related

- [PostgreSQL](/step-types/sql/postgresql)
- [SQLite](/step-types/sql/sqlite)
- [ClickHouse](/step-types/sql/clickhouse)
- [DuckDB](/step-types/sql/duckdb)
- [Secrets](/writing-workflows/secrets)
