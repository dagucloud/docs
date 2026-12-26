---
description: How Dagu workers poll for runs, report health, and appear on System Status, with the settings that control their ID, capacity, and labels.
---

# Workers

A worker is a `dagu worker` process that runs DAGs the coordinator hands it. It connects out to the coordinator, keeps polling for runs that match its [labels](../worker-labels), and runs them with the same engine as the server.

To add one, see the [Quick Start](../#set-up). To run workers in Docker or Kubernetes, see [Worker Deployment](./shared-nothing).

## How a Worker Runs

- **Capacity:** the worker keeps `worker.max_active_runs` pollers open, `100` by default, so it runs up to that many DAG runs at once.
- **Heartbeat:** it reports its labels, load, and running runs every second.
- **Files:** each run gets the DAG definition and its [file dependencies](/writing-workflows/file-dependencies) with the task. The worker keeps run files on its own storage and does not mount the server's data or DAG directory.
- **Results:** status, logs, artifacts, and DAG state go back to the coordinator over the same connection.
- **Stopping:** on `SIGINT` or `SIGTERM`, it starts no new runs and waits up to `worker.shutdown_timeout`, `60s` by default, for running ones before it cancels them.

## Chat Steps {#chat-steps}

A worker runs [chat steps](/writing-workflows/chat-steps) and reports in its polls and heartbeats that it does. A run with a chat, ask_user, or conversation step goes only to such a worker; a worker of an older release never claims one. While no matching worker runs chat steps, the run waits with the reason `NoMatchingWorker`, or its dispatch fails with `no worker runs chat steps: upgrade the matching workers`.

- The conversation of an `agent.run` or `harness.run` step stays with the root run on the coordinator's host. Each turn downloads its files from the coordinator and uploads what the turn added, at most `conversations.max_size` of the coordinator. A worker that dies during a turn removes the files from the CLI's folder when it starts again.
- The worker needs a writable data directory, where it records the files of each turn. A worker in a container that keeps the CLI's folder in a volume also needs a fixed host name. See [Files of an Interrupted Turn](/writing-workflows/chat-steps#interrupted-turn).
- A waiting chat step holds no worker slot: the run ends its process on the worker, and the next turn runs on whichever matching worker claims the resumed run. While none is up, a reply is stored and the run waits for one, without a time limit. A worker that stopped no longer counts as up after 5 seconds. See [When No Worker Is Up](/writing-workflows/chat-steps#no-worker).
- A turn on another worker does not see edits that an earlier turn made to the working directory of another worker.

## Worker ID

The ID defaults to `hostname@PID`. Set a stable one to recognize the worker across restarts:

```bash
dagu worker \
  --worker.coordinators=coordinator.internal:50055 \
  --worker.id=gpu-worker-01
```

A worker whose ID is a valid node name is also a [worker node](/writing-workflows/node-inventory#workers-as-nodes): `dagu nodes list` and the **Nodes** page list it, and steps can target it with `nodes`. The default `hostname@PID` is not a valid node name.

## Health Monitoring {#health-monitoring}

The coordinator rates each worker by the age of its last heartbeat:

```mermaid
flowchart LR
  H["Healthy"] -->|5s| W["Warning"] -->|15s| U["Unhealthy"] -->|30s| S["Stale"]
```

The times count from the last heartbeat, and a new heartbeat makes the worker Healthy again. A stale worker leaves the list. Its runs fail once the coordinator has had no report of them for 5 minutes, at the coordinator's next check, every 45 seconds by default (`scheduler.zombie_detection_interval`). The error reads `distributed run lease expired: worker <id> accepted the task claim but stopped reporting to the owner coordinator`. To run them again automatically, set a DAG-level [`retry_policy`](/writing-workflows/durable-execution).

Each worker also serves HTTP on `worker.health_port`, `8092` by default:

- `GET /health` answers while the process runs.
- `GET /ready` answers `503` until the first successful heartbeat, then `200`. Use it as a readiness probe.

## Coordinator Outages {#coordinator-outages}

A worker reports each run to the coordinator that dispatched it. While that coordinator is down or unreachable, the run keeps going:

- The worker keeps the run's status and logs, and sends them when the coordinator is back. See [Logs During Outages](./shared-nothing#logs-during-outages).
- After 5 minutes without that coordinator, counted from their last contact, the worker cancels the run. The coordinator fails a run it has not heard from for as long, so a retry never runs beside the original.
- A coordinator that starts waits 5 minutes before it fails a running run, so workers can reach it first.
- A parent run waiting for a child on a worker waits as long, then fails with `no coordinator reported the status of child workflow run <id> for 5m0s, so it may still be running`.
- Workers retry the connection at least every 10 seconds, and waiting parents poll at least every 16 seconds, so an outage shorter than about 4 minutes 40 seconds fails no run.

The 5 minutes are fixed. A worker does not move a run to another coordinator replica, so the run fails when the coordinator that dispatched it stays down for longer, even with replicas.

## Workers on System Status {#web-ui-workers-page}

Open **System Status** in the UI. Its **Workers** section lists each worker with its labels, its platform, and how many of its pollers run something, such as `1 of 4`.

A badge beside the ID marks what needs a look:

| Badge | Meaning |
| --- | --- |
| `Late heartbeat` | Warning: the last heartbeat is 5 to 15 seconds old |
| `Not responding` | Unhealthy: no heartbeat for 15 seconds |
| `Older version`, `Newer version` | The worker runs another Dagu version than the server |
| `Default namespace only` | The worker gets only runs of the default namespace |
| `Plaintext` | The worker connects without TLS. See [Plaintext Connections on System Status](../transport-security#plaintext-connections-on-system-status). |

Click a worker to see its running runs, version, connection, and last heartbeat.

Admins also find **Add worker** there, the **Invites** list below the workers, and **Remove** in the `...` menu of workers that joined with an invite. See [Add Workers With Invites](../transport-security#add-workers-with-invites) and [Remove a Worker](../transport-security#remove-a-worker).

The same list is available from the API, for any role from developer up:

```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/v1/workers
```

::: details Example response
```json
{
  "workers": [
    {
      "id": "gpu-worker-01",
      "labels": {"gpu": "true", "region": "eu"},
      "totalPollers": 100,
      "busyPollers": 1,
      "healthStatus": "healthy",
      "lastHeartbeatAt": "2026-12-04T06:00:00Z",
      "version": "2.28.1",
      "versionDrift": "none",
      "connection": "certificate",
      "environment": "host",
      "runningTasks": [
        {
          "dagName": "train-model",
          "dagRunId": "20261204_060000",
          "rootDagRunName": "train-model",
          "startedAt": "2026-12-04T06:00:00Z"
        }
      ]
    }
  ]
}
```

- `versionDrift` is `none`, `behind`, `ahead`, or `unknown`, compared with the server that answers.
- `connection` is `certificate`, `tls`, or `plaintext`. A `plaintext` worker also has `plaintextReason`.
- A `certificate` worker has `certificateId` and `inviteId`, and `removing` while its removal waits for its runs.
- `environment` is `host`, `container`, or `kubernetes`.
:::

### Console Monitoring

With [monitoring](/overview/console-monitoring) on a Team or Pro plan, or in a trial, the server reports its workers to Dagu Console. The console lists each worker's labels, running runs, last heartbeat, connection, and machine CPU, memory, and disk use. It alerts when fewer workers are live than a rule wants, or when a worker's machine runs low on disk or stays busy. See [Workers](/overview/console-monitoring-pages#workers) and [Too Few Workers Alerts](/overview/console-monitoring-alerts#too-few-workers-alerts).

## Settings

```yaml
# Worker config.yaml
worker:
  id: gpu-worker-01                  # Default: hostname@PID
  coordinators:
    - coordinator.internal:50055     # Required
  invite: "dagu1.<pin>.<secret>"     # From Add worker
  max_active_runs: 100
  health_port: 8092                  # 0 turns it off
  shutdown_timeout: 60s              # 0 waits without a bound
  labels:
    gpu: "true"
```

| Key | Environment variable | Default |
| --- | --- | --- |
| `worker.id` | `DAGU_WORKER_ID` | `hostname@PID` |
| `worker.coordinators` | `DAGU_WORKER_COORDINATORS` | None; required |
| `worker.invite` | `DAGU_WORKER_INVITE` | None |
| `worker.labels` | `DAGU_WORKER_LABELS` | None |
| `worker.max_active_runs` | `DAGU_WORKER_MAX_ACTIVE_RUNS` | `100` |
| `worker.health_port` | `DAGU_WORKER_HEALTH_PORT` | `8092` |
| `worker.shutdown_timeout` | `DAGU_WORKER_SHUTDOWN_TIMEOUT` | `60s` |

Set the process manager's stop timeout at least 15 seconds above `worker.shutdown_timeout` plus `signal_handling.drain_timeout`. Defaults: systemd waits 90 seconds, `docker stop` 10, and Kubernetes 30.

Workers that run PostgreSQL steps share one connection pool; see [PostgreSQL Connection Pool Management](./shared-nothing#postgresql-connection-pool-management).

::: details Timing details
| Parameter | Value |
| --- | --- |
| Heartbeat interval | 1 second |
| Heartbeat backoff after failures | 1 second, growing 1.5 times, up to 15 seconds |
| Poll backoff after failures | 1 second, growing 2 times, up to 1 minute |
| Stale threshold | 30 seconds |
| Stale check interval | 45 seconds (`scheduler.zombie_detection_interval`) |
| Run kept without its coordinator | 5 minutes |
| Reconnect backoff to a coordinator | up to 10 seconds |
:::
