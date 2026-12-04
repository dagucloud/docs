---
description: Query a SQLite database file and import CSV, TSV, or JSONL files with sqlite.query and sqlite.import, using a built-in driver with no server or sqlite3 binary.
---

# SQLite

Run SQL against a SQLite database with `sqlite.query`, and load files into a table with `sqlite.import`. The driver is built into Dagu, so the host needs no `sqlite3` binary and no database server.

Use SQLite to keep small state between steps on one host. For analytics over CSV or Parquet files, use [DuckDB](/step-types/sql/duckdb).

## Basic Usage

```yaml
working_dir: .

steps:
  - id: record_run
    action: sqlite.query
    with:
      dsn: "file:./state.db"
      query: |
        CREATE TABLE IF NOT EXISTS runs (
          id INTEGER PRIMARY KEY,
          finished_at TEXT
        );
        INSERT INTO runs (finished_at) VALUES (datetime('now'));
        SELECT COUNT(*) AS total_runs FROM runs;
```

`working_dir: .` puts `state.db` next to the DAG file, so it is created on the first run and kept for later ones. The three statements run in order, and on the first run the `SELECT` writes one row to stdout:

```text
{"total_runs":1}
```

The [SQL overview](/step-types/sql/) covers parameters, output formats, transactions, and file output for both SQLite and PostgreSQL.

## Connection String

| `dsn` | Database |
|-------|----------|
| `file:./state.db` | File under the step working directory |
| `state.db` | Same, written as a plain path |
| `/var/lib/etl/state.db` | Absolute path |
| `file:./state.db?mode=ro` | Open read-only. `mode=rw` refuses to create the file. |
| `:memory:` | In-memory database, discarded when the step ends |

- A relative path resolves under the step working directory. Without `working_dir`, that is a new directory for each run, so later runs do not see the database. Set `working_dir: .` for the DAG file's folder, or use an absolute path.
- If the working directory contains `?`, a relative plain path fails with `failed to resolve sqlite dsn`. Use an absolute `file:` URI.
- Every connection sets `PRAGMA foreign_keys = ON` and `PRAGMA busy_timeout = 5000`, so a write waits up to 5 seconds for another writer.

To share data between steps, use a file. Each step opens and closes its own connection, so a `:memory:` database never outlives its step, even with `shared_memory: true`.

## Bind Parameters

SQLite uses `?` for positional parameters. Named `:name` parameters are converted to that form.

```yaml
steps:
  - id: find_user
    action: sqlite.query
    with:
      dsn: "file:/srv/etl/app.db"
      params:
        - active
        - admin
      query: SELECT id, name FROM users WHERE status = ? AND role = ?
```

Every `?` in the query text counts as a placeholder, including one inside a string literal. See [Pass Parameters](/step-types/sql/#pass-parameters) for the rules.

## Lock the Database File

`file_lock: true` takes an exclusive OS lock on `<database>.lock` next to the database file, such as `state.db.lock`, and holds it until the step ends.

```yaml
steps:
  - id: prune_cache
    action: sqlite.query
    with:
      dsn: "file:/srv/etl/cache.db"
      file_lock: true
      transaction: true
      query: |
        DELETE FROM cache WHERE expires_at < datetime('now');
        DELETE FROM sessions WHERE last_seen < datetime('now', '-1 day');
```

- The lock is taken while connecting. If another step or process holds it, the attempt is retried for about a minute, then the step fails with `database is locked by another process`.
- It coordinates processes on the same host. In-memory databases ignore it.

## Import with Conflict Handling

`sqlite.import` inserts rows in batches. `on_conflict` decides what happens when a row hits a primary key or unique constraint:

| `on_conflict` | Generated SQL | Effect |
|---------------|---------------|--------|
| `error` (default) | `INSERT` | The step fails on a duplicate. |
| `ignore` | `INSERT OR IGNORE` | The existing row is kept. |
| `replace` | `INSERT OR REPLACE` | The existing row is deleted and the new row inserted. |

```yaml
working_dir: .

steps:
  - id: load_products
    action: sqlite.import
    with:
      dsn: "file:./inventory.db"
      import:
        input_file: products.csv
        table: products
        on_conflict: replace
```

With `replace`, columns missing from the file take their default values, because SQLite deletes the old row. `conflict_target` and `update_columns` apply only to PostgreSQL. The [import field reference](/step-types/sql/#import-a-file) lists the other options.

## Configuration

`sqlite.query` requires `dsn` and `query`. `sqlite.import` requires `dsn` and `import`. Both accept the shared fields in the [configuration table](/step-types/sql/#configuration) except `advisory_lock`.

| Field | Default | Description |
|-------|---------|-------------|
| `dsn` | required | Database file path, `file:` URI, or `:memory:`. |
| `query` | required for `sqlite.query` | SQL to run. Several lines are split into statements. |
| `import` | required for `sqlite.import` | File, table, and conflict options. |
| `file_lock` | `false` | Hold an exclusive lock file while the step runs. |
| `shared_memory` | `false` | Open `:memory:` as `file::memory:?cache=shared`, shared by connections in one process while one stays open. |

## Output Contract

Rows and metrics follow the [shared output contract](/step-types/sql/#output-contract). SQLite values map to JSON as follows:

| Stored value | JSON value |
|--------------|------------|
| `INTEGER`, `REAL` | Number |
| `TEXT` | String. In a column declared `DATE`, `DATETIME`, or `TIMESTAMP`, an RFC 3339 timestamp. |
| `BLOB` | String |
| `NULL` | `null` |

## Errors and Limits

- A missing `query` or `import`, or a field the action does not define, fails `dagu validate`.
- A write that waits more than 5 seconds for another writer fails with `database is locked`. Order writers with `depends`, or use `file_lock`.
- A database file on a network share can corrupt under concurrent writers. Keep it on local disk.
- Connection retries, timeouts, and step retries are described in [Errors and Limits](/step-types/sql/#errors-and-limits).

## Related

- [SQL overview](/step-types/sql/)
- [PostgreSQL](/step-types/sql/postgresql)
- [DuckDB](/step-types/sql/duckdb)
