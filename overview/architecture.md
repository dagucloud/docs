---
description: How Dagu is built. One binary whose services share file-based state, how a run executes, where its files live, and how workers and Dagu Cloud connect.
---

# Architecture

Dagu is one binary. The services you start, such as `server`, `scheduler`, `coordinator`, and `worker`, are commands of that binary, and they share state through files in one home directory. There is no database or message broker to run.

For choosing a topology (single server, temporary workers, distributed workers), see [Deployment Models](/overview/deployment-models).

## Components

```mermaid
flowchart LR
    T["Web UI · API · MCP · CLI · scheduler"] -->|"local run"| L["dagu start process"]
    T -->|"run for workers"| C["coordinator"]
    C <-->|"gRPC"| W["worker"]
    L --> F["Files in the Dagu home"]
    C --> F
```

Runs start from the Web UI, the REST API, the MCP endpoint, the CLI, or the scheduler. A local run executes in its own `dagu start` process. A run for workers goes to the coordinator, and a worker executes it and sends status and logs back. Every component reads and writes the same files.

| Command | What it runs |
| --- | --- |
| `dagu start-all` | `server`, `scheduler`, and `coordinator` in one process. The usual single-host setup. |
| `dagu server` | The Web UI, the REST API at `/api/v1`, and the MCP endpoint at `/mcp`. |
| `dagu scheduler` | Cron schedules, catch-up, and queues. It starts queued runs as each queue has capacity. |
| `dagu coordinator` | The gRPC service workers connect to, on port `50055` by default. |
| `dagu worker` | Polls coordinators for runs, executes them, and reports back. |
| `dagu start` | Runs one DAG in the foreground. The server and scheduler start local runs with this same command. |

The coordinator in `start-all` is on by default. Turn it off with `coordinator.enabled: false` or `DAGU_COORDINATOR_ENABLED=false`.

## Life of a Run

```mermaid
flowchart LR
    A[Load] --> B[Admit] --> C[Execute] --> D[Record]
```

1. **Load.** The DAG file is parsed and validated, and `base.yaml` defaults are merged in.
2. **Admit.** The run starts now or waits in its [queue](/server-admin/queues). The scheduler starts queued runs as the queue has capacity.
3. **Execute.** A `dagu start` process runs each step whose dependencies are done. Steps without a dependency between them run in parallel. Retries, timeouts, and handlers apply per step.
4. **Record.** Each status change is appended to the run's `status.jsonl`, and each step's stdout and stderr go to their own log files.

While a run is active, its process writes a heartbeat file and listens on a local control socket. The server asks that socket for live status and sends stop requests through it. Finished runs are read from their files.

## Where Data Lives

All state lives under one home directory. `dagu config` prints the paths in use.

| Setup | Home directory |
| --- | --- |
| `DAGU_HOME` set | That directory |
| `~/.dagu` exists | `~/.dagu` |
| Neither | Configuration and DAGs in `~/.config/dagu`. Data and logs in `~/.local/share/dagu` (Linux), `~/Library/Application Support/dagu` (macOS), or `%LOCALAPPDATA%\dagu` (Windows). |

A run's files, in the state directory of its [namespace](/web-ui/namespaces), here the default namespace:

```text
data/namespaces/default/runs/etl-daily/dag-runs/2026/12/04/
└── dag-run_20261204_020000Z_<run-id>/
    ├── a_20261204_020000_123Z_<attempt>/   # one directory per attempt
    │   ├── status.jsonl                    # status updates, appended
    │   ├── dag.json                        # the definition this attempt ran
    │   └── outputs.json                    # step outputs, when present
    └── sub/<sub-run-id>/                   # sub-DAG runs, same layout

data/namespaces/default/logs/etl-daily/dag-run_20261204_020000Z_<run-id>/
├── dag-run_20261204.020000.000.<id>.log    # run log
└── run_20261204_020000Z_<attempt>/
    ├── extract.20261204.020000.100.<id>.out
    └── extract.20261204.020000.100.<id>.err
```

The rest of each namespace's directory holds its secrets, settings, queues, process heartbeats, and other state. The rest of `data/` holds the list of namespaces, users, API keys, scheduler locks, and the queues defined in `config.yaml`. [Backup and Restore](/server-admin/backup-restore#what-to-back-up) lists every directory and which ones to back up.

## Scheduler High Availability

Several schedulers can share one home directory on shared storage. One holds a directory lock and schedules runs. The others wait, and one takes over when the lock holder stops renewing it for 30 seconds (`scheduler.lock_stale_threshold`). See [High Availability](/server-admin/deployment/high-availability).

## Distributed Execution

```mermaid
sequenceDiagram
    participant S as Server or scheduler
    participant C as Coordinator
    participant W as Worker
    participant F as Run files
    S->>C: Dispatch run (definition, labels)
    W->>C: Poll for work
    C-->>W: A run that matches the worker's labels
    W->>C: Status, logs, artifacts
    C->>F: Write status and logs
```

- **Routing.** A DAG's `worker_selector` names the worker labels it needs. With the server setting `default_execution_mode: distributed`, every DAG goes to workers unless it sets `worker_selector: local`.
- **Workers keep no server state.** The coordinator sends each run's definition with the task, so workers need neither the `dags/` directory nor the server's data directory.
- **Workers poll.** Workers connect out to the coordinator over gRPC. No connection goes from the coordinator to a worker.
- **Built-in TLS.** The coordinator runs its own certificate authority. A worker on another host joins with an invite from **Add worker** in the Web UI or `dagu worker invite`, and receives its own certificate.

```yaml
worker_selector:
  gpu: "true"

steps:
  - id: train
    run: python train.py
```

[Distributed Execution](/server-admin/distributed/) covers worker setup, labels, networking, and TLS.

## Connections to Dagu Cloud

A server connects to Dagu Cloud only for the features an administrator turns on. Every connection goes out from the server; Dagu Cloud never connects in.

| Feature | Process | Connection |
| --- | --- | --- |
| [Monitoring](/overview/console-monitoring) | `server` or `start-all` | HTTPS reports to Dagu Console, every 1 to 5 minutes depending on the plan |
| [Public webhook URLs](/server-admin/authentication/public-webhook-urls) | The scheduler that holds the lock | WebSocket to the Dagu Cloud relay |
| [Remote access](/overview/cloud-remote-access) | Each `server` process | WebSocket to the Dagu Cloud relay |

Workflows run the same whether or not Dagu Cloud is reachable. [Security and Data Flow](/overview/security) lists what each connection sends and what Dagu Cloud stores.
