---
description: Run DuckDB SQL with the official duckdb@v1 action to query database files and analyze CSV, JSON, or Parquet, then read the result or write files.
---

# DuckDB

Run DuckDB SQL with the official `duckdb@v1` action. The action installs a pinned DuckDB CLI (v1.5.2) through its own [`tools`](/writing-workflows/tools) declaration and runs your SQL with it.

Use DuckDB for analytics over CSV, JSON, or Parquet files and local `.duckdb` databases. For small state shared between steps, [SQLite](/step-types/sql/sqlite) needs no download.

## Basic Usage

```yaml
steps:
  - id: query
    action: duckdb@v1
    with:
      query: SELECT 42 AS answer, 'duckdb' AS engine;

  - id: print_result
    depends: query
    env:
      - QUERY_RESULT: ${steps.query.outputs.result}
    run: printf '%s\n' "$QUERY_RESULT"
```

The action publishes DuckDB's stdout as the output `result`. In the default JSON format it is a JSON array of rows:

```json
[{"answer":42,"engine":"duckdb"}]
```

The first run on a host downloads the action from [`dagucloud/duckdb`](https://github.com/dagucloud/duckdb) and the DuckDB CLI. Later runs use the cache; see [Action Package Execution](/dagu-actions/execution-model#resolution-and-cache).

## Query a Database File

Without `database`, each step gets a new in-memory database that is discarded when the step ends. Set `database` to work with a file:

```yaml
steps:
  - id: count_events
    action: duckdb@v1
    with:
      database: /data/analytics.duckdb
      readonly: true
      query: SELECT event_type, count(*) AS events FROM events GROUP BY 1;
```

- **Use absolute paths.** The action runs in its own copy of the action package, so a relative path resolves inside that copy. Or set `workdir` to the directory that relative paths should use.
- **`readonly: true`** opens the file read-only, so several steps can read it at once.
- **Distributed runs**: the file must exist on the worker that runs the action. Use a shared mount, or route the DAG to that worker with a DAG-level `worker_selector` and [worker labels](/server-admin/distributed/worker-labels).

## Load Files

DuckDB reads files with SQL functions such as `read_csv_auto`, `read_json_auto`, and `read_parquet`. Write the result into a table:

```yaml
steps:
  - id: load_orders
    action: duckdb@v1
    with:
      workdir: /data/exports
      database: /data/analytics.duckdb
      query: |
        CREATE OR REPLACE TABLE orders AS
        SELECT * FROM read_csv_auto('orders.csv');
        SELECT count(*) AS loaded FROM orders;
```

To copy tables from another database file, `ATTACH '/data/source.duckdb' AS source_db;` and then `INSERT INTO target SELECT * FROM source_db.source_table;`.

## Write Results to a File

Keep large result sets out of `result`. Write them from SQL with `COPY`. A path under `${context.paths.artifacts_dir}` stores the file as a run artifact:

```yaml
steps:
  - id: export_top_scores
    action: duckdb@v1
    with:
      database: /data/analytics.duckdb
      query: |
        COPY (SELECT id, name, score FROM players WHERE score >= 80)
        TO '${context.paths.artifacts_dir}/top_scores.parquet'
        (FORMAT parquet);
```

To store query output itself as a file, call the same pinned CLI from a `run:` step and send stdout to an artifact:

```yaml
tools:
  - duckdb/duckdb@v1.5.2

steps:
  - id: export_csv
    run: >-
      duckdb -batch -bail -no-stdin -csv /data/analytics.duckdb
      -c "SELECT id, name, score FROM players WHERE score >= 80"
    stdout:
      artifact: exports/top_scores.csv
```

## Chain Steps on One Database

Several steps can share one database file. Order the writers with `depends`: DuckDB lets one process open a file for writing at a time, so parallel writers fail to get the lock.

```yaml
steps:
  - id: add_metric
    action: duckdb@v1
    with:
      database: /data/metrics.duckdb
      query: |
        CREATE TABLE IF NOT EXISTS metrics (name VARCHAR, value INTEGER);
        INSERT INTO metrics VALUES ('jobs', 10);

  - id: read_metric
    action: duckdb@v1
    depends: add_metric
    with:
      database: /data/metrics.duckdb
      readonly: true
      query: SELECT sum(value) AS jobs FROM metrics WHERE name = 'jobs';
```

For statements that must succeed or fail together, keep them in one step and wrap them in `BEGIN TRANSACTION;` and `COMMIT;`.

## Configuration

| Field | Required | Default | Description |
|-------|----------|---------|-------------|
| `query` | Yes | - | SQL passed to `duckdb -c`. Several statements run in order. |
| `database` | No | in-memory | Database file. The file is created when it does not exist and `readonly` is off. |
| `workdir` | No | action workspace | Directory to change into before running DuckDB, for relative paths in `database` and SQL. |
| `format` | No | `json` | `json`, `csv`, `table`, `markdown`, `line`, `list`, or `column`. |
| `readonly` | No | `false` | Open the database read-only. |

Any other field under `with:` fails the step before DuckDB starts. `dagu validate` checks only the action reference, not `with:`.

## Output Contract

| Output | Description |
|--------|-------------|
| `result` | DuckDB's stdout in the selected `format`, read as `${steps.<id>.outputs.result}`. |

Each statement that returns rows prints its own result. With two `SELECT` statements in `json` format, `result` holds two arrays one after the other, which is not one JSON document. End the query with a single `SELECT` when a later step parses `result`.

## Errors and Limits

- The CLI runs with `-bail`, so the step stops at the first failing statement.
- A file locked by another writer fails with a DuckDB lock error. See [Chain Steps on One Database](#chain-steps-on-one-database).
- Action download, input validation, and output validation errors are listed in [Action Package Execution](/dagu-actions/execution-model#failures).

## Related

- [`duckdb@v1` package](/dagu-actions/official/duckdb)
- [SQL overview](/step-types/sql/)
- [Artifacts](/writing-workflows/artifacts)
- [Tools](/writing-workflows/tools)
