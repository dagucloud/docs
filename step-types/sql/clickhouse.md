---
description: Run queries, DDL, and multi-statement scripts on ClickHouse over its HTTP interface with the built-in clickhouse.query action, using server-side parameters and settings.
---

# ClickHouse

Run SQL on ClickHouse with the built-in `clickhouse.query` action. It talks to the ClickHouse HTTP interface, so the host needs no ClickHouse client or driver.

Use it for queries, DDL, and `INSERT ... SELECT` inside ClickHouse. To load files from disk, use `clickhouse-client` in a [`run:`](/step-types/shell) step.

## Basic Usage

```yaml
secrets:
  - name: CLICKHOUSE_PASSWORD
    ref: prod/clickhouse-password

steps:
  - id: daily_rollup
    action: clickhouse.query
    with:
      url: https://clickhouse.example.com:8443
      user: etl
      password: ${env.CLICKHOUSE_PASSWORD}
      database: analytics
      query: |
        INSERT INTO daily SELECT * FROM raw WHERE day = yesterday();
        SELECT count() AS rows FROM daily WHERE day = yesterday();
```

The statements run in order. The `SELECT` result goes to stdout as JSON lines, written as the server streams it:

```text
{"rows":"48210"}
```

ClickHouse quotes 64-bit integers in JSON by default, so `count()` arrives as a string. Use `output: VAR_NAME` to keep a small result for later steps.

## Run SQL From a File

`file` replaces `query`. A relative path resolves under the step working directory; `working_dir: .` makes that the DAG file's folder.

```yaml
working_dir: .

steps:
  - id: rollup
    action: clickhouse.query
    with:
      url: http://localhost:8123
      file: sql/rollup.sql
```

## Run Several Statements

`query` or `file` may hold several statements separated by semicolons. They share one ClickHouse session, so `SET`, `USE`, and temporary tables carry over. The step stops at the first failing statement.

```yaml
steps:
  - id: stage
    action: clickhouse.query
    with:
      url: http://localhost:8123
      database: analytics
      query: |
        SET max_threads = 4;
        CREATE TEMPORARY TABLE ids AS
          SELECT id FROM events WHERE day = today();
        SELECT count() AS n FROM ids;
```

- A semicolon inside a string, a quoted identifier, a heredoc, or a comment does not end a statement. Empty statements are skipped.
- `database` is selected once with `USE` at the start, so a `USE` in the script changes the database for later statements.
- A setting listed in `settings` wins over a `SET` for the same name in the script.
- A single statement runs without a session.
- Behind a load balancer, a script needs sticky sessions, because every statement must reach the same replica.

## Bind Query Parameters

Bind values with ClickHouse `{name:Type}` placeholders and `params`. The values travel as server-side parameters and are never pasted into the SQL.

```yaml
steps:
  - id: paid_orders
    action: clickhouse.query
    with:
      url: http://localhost:8123
      query: |
        SELECT id, amount
        FROM orders
        WHERE status = {status:String}
          AND region IN {regions:Array(String)}
          AND amount >= {min_amount:UInt32}
      params:
        status: paid
        regions: [eu, us]
        min_amount: 100
```

A string is sent as written, a number or boolean as its literal, a list as an `Array` literal, and a map as a `Map` literal. Parameter names must be identifiers. The server may echo parameter values in its error messages.

## Apply Settings

`settings` sends ClickHouse settings, such as `max_execution_time` or `readonly`, with every statement:

```yaml
steps:
  - id: weekly_report
    action: clickhouse.query
    with:
      url: http://localhost:8123
      query: SELECT * FROM daily ORDER BY day DESC LIMIT 7
      settings:
        readonly: 1
        max_execution_time: 30
```

Steps can write unless you set `readonly: 1`. The action manages some settings itself, and `dagu validate` rejects them in `settings`: `query`, `database`, `user`, `password`, `default_format`, `query_id`, `session_id`, `session_check`, `session_timeout`, `compress`, `decompress`, `http_write_exception_in_output_format`, and names starting with `param_`.

### Read-Only Users

A user whose ClickHouse profile sets `readonly = 1` cannot change any setting, including the ones the action sends:

| ClickHouse version | `jsonl`, `csv` | `json` |
|--------------------|----------------|--------|
| 25.11 and later | Works | Fails |
| Before 25.11 | Fails | Fails |

Give such users a profile with `readonly = 2`. It still blocks writes and works on every version.

## Configuration

| Field | Required | Default | Description |
|-------|----------|---------|-------------|
| `url` | Yes | - | `http://` or `https://` endpoint, such as `http://localhost:8123`. A path is allowed; credentials, a query string, or a fragment are rejected. |
| `query` | One of `query`, `file` | - | Inline SQL. |
| `file` | One of `query`, `file` | - | Path of a `.sql` file. |
| `user` | No | - | User, sent in the `X-ClickHouse-User` header. |
| `password` | No | - | Password, sent in the `X-ClickHouse-Key` header and shown as `***` in errors. Use a secret. |
| `database` | No | - | Default database. |
| `params` | No | - | Server-side query parameters. |
| `settings` | No | - | ClickHouse settings for every statement. |
| `output_format` | No | `jsonl` | `jsonl`, `json`, or `csv`. |
| `headers` | No | `false` | Add a header row to `csv` output. |
| `timeout` | No | `60` | Seconds for the whole step. `0` means no limit. |
| `tls_ca` | No | - | PEM bundle of extra root CAs for `https://`. Relative to the step working directory. Read when the step starts. |
| `tls_skip_verify` | No | `false` | Skip TLS certificate verification. |

`dagu validate` rejects a misspelled field, a URL with credentials, and a reserved setting without contacting the server. Redirects are not followed. The password travels in a header, so use `https://` outside a trusted network.

## Output Contract

`output_format` applies to statements without their own `FORMAT` clause. A `FORMAT` clause in the SQL wins.

| `output_format` | ClickHouse format | stdout |
|-----------------|-------------------|--------|
| `jsonl` | `JSONEachRow` | One JSON object per row |
| `json` | `JSONEachRow` as an array | One JSON array of row objects |
| `csv` | `CSV`, or `CSVWithNames` with `headers: true` | CSV rows |

Every statement's response goes to stdout as it arrives. Each statement also writes one JSON line to stderr, shown formatted here:

```json
{
  "statement": 1,
  "query_id": "dagu-6f1c0e3b9a2d4e58b7c1f0a9d3e2c4b5",
  "started_at": "2026-12-04T06:18:08.894989Z",
  "finished_at": "2026-12-04T06:18:08.907011Z",
  "duration_ms": 12,
  "bytes_returned": 48,
  "status": "success"
}
```

`statement` counts from 1; `0` is the `USE` that selects `database`. A failed statement also has an `error` field.

## Errors and Limits

- A non-200 response fails the step with the HTTP status and the server's error text, up to about 8 KiB. In a script, the error names the failing statement.
- An error the server reports after it started streaming also fails the step. When the server marks the report with the `X-ClickHouse-Exception-Tag` header, the report is removed from stdout and becomes the step error.
- A response that ends early fails the step as interrupted.
- On timeout, stop, or cancel, the action closes the request and sends `KILL QUERY` for the running statement. That request is best effort.
- Only the HTTP interface is supported. Inline data after `INSERT ... FORMAT` is not; use `INSERT ... VALUES` or `INSERT ... SELECT`.
- The action does not close its session; the server expires it after its session timeout.
- Retries use the step's [`retry_policy`](/writing-workflows/durable-execution).

## Related

- [SQL overview](/step-types/sql/)
- [PostgreSQL](/step-types/sql/postgresql)
- [Secrets](/writing-workflows/secrets)
