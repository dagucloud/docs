---
description: Copyable workflows for environment values, dotenv files, secrets, typed parameters, step outputs, standard input, persistent cursors, artifacts, and run metadata.
---

# Data and Variables Examples

Complete workflows that move data into, between, and out of steps. [Data Flow](/writing-workflows/data-flow) explains which channel fits which job. Examples that run a script such as `./load.sh` set `working_dir: .`, so the script sits beside the DAG file; without it, steps start in an empty [per-run directory](/writing-workflows/basics#working-directory).

| Example | Field |
| --- | --- |
| [Share settings across steps](#environment-variables) | `env`, `dotenv` |
| [Read secrets](#secrets) | `secrets` |
| [Backfill with typed parameters](#named-parameters) | `params` |
| [Pass values to later steps](#output-variables) | `outputs`, `DAGU_OUTPUT_FILE` |
| [Feed one step's output to the next](#pipe-a-file-to-standard-input) | `stdin` |
| [Keep a cursor between runs](#keep-a-cursor-between-runs) | `state.get`, `state.set` |
| [Save reports as artifacts](#stream-output-to-artifacts) | `stdout.artifact` |
| [Name files after the run](#runtime-context) | `${context.*}` |

## Share Settings Across Steps {#environment-variables}

Load connection settings from dotenv files and build paths from earlier values.

```yaml
working_dir: .

dotenv: .env.production

env:
  - DATA_DIR: /var/lib/etl
  - EXPORT_DIR: ${env.DATA_DIR}/exports
  - LOG_LEVEL: info

steps:
  - id: export
    run: ./export.sh --db "${env.DATABASE_URL}" --out "${env.EXPORT_DIR}"

  - id: verify
    depends: [export]
    env:
      - LOG_LEVEL: debug
    run: ./verify-export.sh "${env.EXPORT_DIR}"
```

Dagu loads `.env` first, then `.env.production`, so `DATABASE_URL` can come from either file and the later one wins. The step-level `LOG_LEVEL` applies to `verify` only. See [Environment Variables](/writing-workflows/environment-variables) and [Dotenv Loading](/writing-workflows/secrets/dotenv).

## Read Secrets {#secrets}

Read a password from a mounted file and a token from the server's environment.

```yaml
working_dir: .

secrets:
  - name: DB_PASSWORD
    provider: file
    key: /run/secrets/db-password
  - name: API_TOKEN
    provider: env
    key: PROD_API_TOKEN

steps:
  - id: sync
    run: ./sync.sh --token "$API_TOKEN"
```

Each secret becomes an environment variable of the step, and its value is masked in logs and outputs. Vault, Kubernetes, and cloud secret managers use the same shape with another `provider`. See [Secrets](/writing-workflows/secrets).

## Backfill With Typed Parameters {#named-parameters}

Default to today, accept a different start date and day count when the run starts, and reject bad values before any step runs.

```yaml
working_dir: .

params:
  - name: start_date
    type: string
    pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    eval: "`date +%Y-%m-%d`"
  - name: days
    type: integer
    default: 1
    minimum: 1
    maximum: 31

steps:
  - id: backfill
    run: ./backfill.sh --from "${params.start_date}" --days "${params.days}"
```

Override the defaults when you start the run:

```bash
dagu start backfill.yaml -- start_date=2026-11-01 days=7
```

`eval` computes the default when the run starts, and a value passed at start wins over it. The Web UI shows a form with the same fields. See [Parameters](/writing-workflows/parameters).

## Pass Values to Later Steps {#output-variables}

Export a file, publish its path and row count, and load it only when it has rows.

```yaml
working_dir: .

steps:
  - id: export
    run: |
      file="exports/orders-$(date +%F).csv"
      ./export-orders.sh > "$file"
      printf 'file=%s\n' "$file" >> "$DAGU_OUTPUT_FILE"
      printf 'rows=%s\n' "$(wc -l < "$file" | tr -d ' ')" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: file
      - name: rows

  - id: load
    run: ./load.sh '${steps.export.outputs.file}'
    preconditions:
      - condition: "${steps.export.outputs.rows}"
        expected: "num:>0"
```

The references make `load` wait for `export`. With zero rows, `load` is skipped. Stdout stays free for logs, because Dagu reads only `$DAGU_OUTPUT_FILE`. See [Outputs](/writing-workflows/outputs).

## Feed One Step's Output to the Next {#pipe-a-file-to-standard-input}

Pipe an API response into `jq` without a temporary file.

```yaml
steps:
  - id: fetch
    run: curl -fsS https://api.example.com/v1/jobs

  - id: count_failed
    depends: [fetch]
    stdin: ${fetch.stdout}
    run: jq '[.jobs[] | select(.status == "failed")] | length'
```

`${fetch.stdout}` is the path of the file that holds `fetch`'s stdout. See [Standard Input](/writing-workflows/data-flow#standard-input).

## Keep a Cursor Between Runs {#keep-a-cursor-between-runs}

An hourly sync that fetches only orders newer than the last run's cursor.

```yaml
working_dir: .

schedule: "0 * * * *"

steps:
  - id: load_cursor
    action: state.get
    with:
      key: cursors/orders
      default:
        last_id: 0
    output:
      last_id:
        from: stdout
        decode: json
        select: .value.last_id

  - id: fetch
    run: |
      ./fetch-orders.sh --after '${steps.load_cursor.outputs.last_id}' > orders.json
      printf 'last_id=%s\n' "$(jq -r '.[-1].id' orders.json)" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: last_id

  - id: save_cursor
    action: state.set
    with:
      key: cursors/orders
      value:
        last_id: ${steps.fetch.outputs.last_id}
```

The first run reads the default `0`. Each later run reads the `last_id` that the previous run saved. See [Persistent State](/writing-workflows/persistent-state).

## Save Reports as Artifacts {#stream-output-to-artifacts}

Keep a report, its warnings, and a chart with the run, viewable in the **Artifacts** tab.

```yaml
working_dir: .

steps:
  - id: report
    run: ./build-report.sh --format markdown
    stdout:
      artifact: reports/daily.md
    stderr:
      artifact: reports/daily-warnings.log

  - id: chart
    depends: [report]
    run: ./plot-orders.sh --out "${context.paths.artifacts_dir}/charts/orders.png"
```

Markdown, images, and text files preview in the Web UI. See [Artifacts](/writing-workflows/artifacts).

## Name Files After the Run {#runtime-context}

Tag a backup and its log with the run ID so each run writes its own files.

```yaml
steps:
  - id: backup
    run: pg_dump app > "/backups/app-${context.run.id}.sql"

  - id: keep_log
    depends: [backup]
    run: cp "${context.paths.log_file}" "/backups/logs/${context.run.id}.log"
```

Scripts can read the same values as `$DAG_RUN_ID` and `$DAG_RUN_LOG_FILE`. See [Runtime Variables](/writing-workflows/runtime-variables).
