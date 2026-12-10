---
description: Copyable workflows for patching a fleet node by node, stopping long runs cleanly, limiting parallel steps, retention and logs, OpenTelemetry tracing, and locked run inputs.
---

# Operations Examples

Complete workflows for running jobs in production: across hosts, within time limits, and with bounded history. The [YAML Specification](/writing-workflows/yaml-specification) lists every field. Examples that run a script such as `./load.sh` set `working_dir: .`, so the script sits beside the DAG file; without it, steps start in an empty [per-run directory](/writing-workflows/basics#working-directory).

| Example | Field |
| --- | --- |
| [Patch a fleet two hosts at a time](#patch-a-fleet-in-parallel) | `nodes` |
| [Stop a long run cleanly](#timeout-cleanup) | `timeout_sec`, `max_clean_up_time_sec` |
| [Limit parallel steps](#execution-control) | `max_active_steps` |
| [Keep history and logs bounded](#history-retention) | `hist_retention_days`, `log_dir`, `log_output` |
| [Trace runs with OpenTelemetry](#distributed-tracing) | `otel` |
| [Lock run inputs](#lock-down-run-inputs) | `run_config` |

## Patch a Fleet Two Hosts at a Time {#patch-a-fleet-in-parallel}

Upgrade packages on every production web server, two at a time, and stop at the first failure.

```yaml
working_dir: .

steps:
  - id: patch
    run: sudo apt-get update -q && sudo apt-get upgrade -y
    nodes:
      labels: web,env=prod
      max_concurrent: 2

  - id: verify
    depends: [patch]
    run: ./check-fleet-health.sh
```

Each server labeled `web` and `env=prod` in the [node inventory](/writing-workflows/node-inventory) gets its own child run over SSH, in name order. Without `keep_going: true`, the remaining hosts do not start after one fails. The run's **Nodes** tab shows one row per host. See [Node Targeting](/writing-workflows/node-targeting).

## Stop a Long Run Cleanly {#timeout-cleanup}

Give a nightly rebuild two hours, let it flush its work when stopped, and always release its lock.

```yaml
working_dir: .

timeout_sec: 7200
max_clean_up_time_sec: 120

steps:
  - id: rebuild
    run: ./rebuild-search-index.sh
    signal_on_stop: SIGINT

handler_on:
  exit:
    run: ./release-lock.sh
    timeout_sec: 60
```

When the run exceeds 2 hours or someone stops it, `rebuild` receives `SIGINT` and has 120 seconds to exit before it is killed. The exit handler then runs with its own 60-second limit. See [Timeout Control](/writing-workflows/execution-control#timeout-control).

## Limit Parallel Steps {#execution-control}

Rebuild four tables after a load, but never more than two at once to protect the database.

```yaml
working_dir: .

max_active_steps: 2

steps:
  - id: load
    run: ./load-raw.sh

  - id: orders
    depends: [load]
    run: ./rebuild-table.sh orders

  - id: customers
    depends: [load]
    run: ./rebuild-table.sh customers

  - id: products
    depends: [load]
    run: ./rebuild-table.sh products

  - id: invoices
    depends: [load]
    run: ./rebuild-table.sh invoices
```

The four rebuilds are ready together after `load`, and two of them wait for a free slot. To limit runs rather than steps, use a [queue](/writing-workflows/examples/scheduling-queues#queue-management). See [Maximum Active Steps](/writing-workflows/execution-control#maximum-active-steps).

## Keep History and Logs Bounded {#history-retention}

Keep a week of runs for a job that runs every five minutes, and write its logs to a dedicated volume.

```yaml
working_dir: .

schedule: "*/5 * * * *"
hist_retention_days: 7
log_dir: /data/logs/inventory-sync
log_output: merged

steps:
  - id: sync
    run: ./sync-inventory.sh
```

Runs older than 7 days are removed with their logs when the next run starts; the default is 30 days, and a longer [`dag_runs.retention_days`](/server-admin/operations#server-wide-retention) of the server applies in its place. `hist_retention_runs: 500` keeps a number of runs instead; a DAG cannot set both. `log_output: merged` writes stdout and stderr to one `.log` file per step. See [Log Cleanup](/server-admin/operations#log-cleanup).

## Trace Runs With OpenTelemetry {#distributed-tracing}

Send a trace of each run to your tracing backend, with one span per step.

```yaml
working_dir: .

otel:
  enabled: true
  endpoint: https://otel.example.com:4318/v1/traces
  resource:
    service.name: etl-daily
    deployment.environment: production

steps:
  - id: extract
    run: ./extract.sh

  - id: load
    depends: [extract]
    action: dag.run
    with:
      dag: load-warehouse
```

An endpoint ending in `/v1/traces` uses OTLP over HTTP; a `host:port` uses gRPC. The child run of `load` joins the same trace. Put `otel` in the base configuration to trace every DAG. See [OpenTelemetry](/server-admin/opentelemetry).

## Lock Run Inputs {#lock-down-run-inputs}

Deploy only the reviewed parameters, with run IDs that Dagu generates.

```yaml
working_dir: .

run_config:
  disable_param_edit: true
  disable_run_id_edit: true

params:
  - ENVIRONMENT: production
  - VERSION: 1.4.0

steps:
  - id: deploy
    run: ./deploy.sh --env "${params.ENVIRONMENT}" --version "${params.VERSION}"
```

The Web UI start dialog shows the parameters but does not let users change them or enter a run ID. To ship a new version, change the DAG file. The lock applies to the Web UI only. See [YAML Specification](/writing-workflows/yaml-specification).
