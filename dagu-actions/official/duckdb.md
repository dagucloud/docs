---
description: Reference for duckdb@v1, the official action that runs SQL with a pinned DuckDB CLI and returns the result as a step output.
---

# DuckDB (`duckdb@v1`)

Run SQL with a pinned DuckDB CLI and return its stdout as the `result` output. Use it for analytics over CSV, JSON, Parquet, or `.duckdb` files.

This page is the input and output reference. The [DuckDB guide](/step-types/sql/duckdb) covers database files, loading files, chaining steps, and writing large results.

Source: [`dagucloud/duckdb`](https://github.com/dagucloud/duckdb)

## Example

```yaml
steps:
  - id: count_events
    action: duckdb@v1
    with:
      workdir: /data/project
      query: |
        SELECT count(*) AS events
        FROM read_csv_auto('events.csv');

  - id: print
    depends: count_events
    env:
      - RESULT: ${steps.count_events.outputs.result}
    run: printf '%s\n' "$RESULT"
```

The action runs `duckdb -batch -bail -no-stdin -json -c "<query>"` in `/data/project`. `print` shows the rows as a JSON array, such as `[{"events":1520}]`.

Keep `result` small: counts, IDs, or a few rows. Write large results to a file with `COPY ... TO`, as shown in [Write Results to a File](/step-types/sql/duckdb#write-results-to-a-file).

## Requirements

- On first use on a host, Dagu fetches the action from GitHub and downloads the DuckDB CLI. Later runs use the cache. The versions are listed in [Official Actions](/dagu-actions/official#available-actions).
- A database file or data file must exist on the host that runs the action. Use absolute paths, or set `workdir`, because the action runs in its own workspace.

## Inputs

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `query` | Yes | | SQL passed to `duckdb -c`. Several statements run in one DuckDB process. |
| `database` | No | In-memory | Database file. An in-memory database lasts for one action call. |
| `workdir` | No | Action workspace | Directory to run DuckDB in. Relative paths in `database` and in the SQL resolve from it. |
| `format` | No | `json` | `json`, `csv`, `table`, `markdown`, `line`, `list`, or `column`. |
| `readonly` | No | `false` | Open the database read-only. |

## Outputs

| Field | Description |
| --- | --- |
| `result` | DuckDB stdout in the selected format. |

A SQL error stops DuckDB (`-bail`) and fails the step, and no output is published. DuckDB's error message is in the log of the action's sub-run. See [Failures](/dagu-actions/execution-model#failures).
