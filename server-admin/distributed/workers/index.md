---
description: How Dagu workers poll for runs, report health, and appear on System Status, with the settings that control their ID, capacity, and labels.
---

# Worker Health and Settings

A worker is a `dagu worker` process that runs DAGs the coordinator hands it. It connects out to the coordinator, keeps polling for runs that match its [labels](../worker-labels), and runs them with the same engine as the server.

To add one, see [Add and Remove Workers](./add-and-remove). To run workers in Docker or Kubernetes, see [Worker Deployment](./shared-nothing).

## Workers on System Status {#web-ui-workers-page}

Open **System Status** in the UI. Its **Workers** section lists each worker with its labels, its platform, and how many runs it executes out of how many it can, such as `1 of 4`.

A badge beside the ID marks what needs a look:

| Badge | Meaning |
| --- | --- |
| `Late heartbeat` | The last [heartbeat](#health-monitoring) is 5 to 15 seconds old |
| `Not responding` | No heartbeat for 15 seconds |
| `Older version`, `Newer version` | The worker runs another Dagu version than the server |
| `Default namespace only` | The worker is older than v3.0, and gets only runs of the default [namespace's](/web-ui/namespaces) own DAGs |
| `Plaintext` | The worker connects without TLS. See [Plaintext Connections](../troubleshooting#plaintext-connections-on-system-status). |

Click a worker to see its running runs, version, connection, and last heartbeat. A run of another namespace than the selected one shows its namespace and opens there. Runs of namespaces in which you have no role are left out.

Admins also find **Add worker** there, the **Invites** list below the workers, and **Remove** in the `...` menu of workers that joined with an invite. See [Add and Remove Workers](./add-and-remove).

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
      "version": "3.0.0",
      "versionDrift": "none",
      "connection": "certificate",
      "environment": "host",
      "runningTasks": [
        {
          "dagName": "train-model",
          "dagRunId": "20261204_060000",
          "namespace": "ml",
          "rootDagRunName": "train-model",
          "startedAt": "2026-12-04T06:00:00Z"
        }
      ]
    }
  ]
}
```

- `totalPollers` is how many runs the worker can execute at once, and `busyPollers` how many it executes now.
- `versionDrift` is `none`, `behind`, `ahead`, or `unknown`, compared with the server that answers.
- `connection` is `certificate`, `tls`, or `plaintext`. A `plaintext` worker also has `plaintextReason`.
- A `certificate` worker has `certificateId` and `inviteId`, and `removing` while its removal waits for its runs.
- `environment` is `host`, `container`, or `kubernetes`.
- Each running task's `namespace` names the namespace of its run. Tasks of namespaces the caller has no role in are left out.
- `defaultNamespaceOnly` is `true` for a worker older than v3.0, which gets only runs of the default namespace's own DAGs.
:::

## How a Worker Runs

- **Capacity:** it executes up to `worker.max_active_runs` runs at once, `100` by default.
- **Heartbeat:** every second, it reports to the coordinator that it is alive, with its labels, load, and running runs.
- **Files:** each run gets the DAG definition and its [file dependencies](/writing-workflows/file-dependencies) with the task. The worker keeps run files on its own storage and does not mount the server's data or DAG directory.
- **Results:** status, logs, artifacts, and DAG state go back to the coordinator over the same connection.
- **Stopping:** on `SIGINT` or `SIGTERM`, it starts no new runs, and stops the running ones as [Graceful Shutdown](/server-admin/operations#graceful-shutdown) describes. It waits up to `worker.shutdown_timeout`, `60s` by default, for them to end before it cancels them.

## Worker ID

The ID defaults to `hostname@PID`. Set a stable one to recognize the worker across restarts:

```bash
dagu worker \
  --worker.coordinators=coordinator.internal:50055 \
  --worker.id=gpu-worker-01
```

A worker whose ID is a valid node name is also a [worker node](/writing-workflows/node-inventory#workers-as-nodes): `dagu nodes list` and the **Nodes** page list it, and steps can target it with `nodes`. The default `hostname@PID` is not a valid node name.

## Heartbeats and Health {#health-monitoring}

The coordinator rates each worker by the time since its last heartbeat:

```mermaid
flowchart LR
  H["Healthy"] -->|5s| W["Warning"] -->|15s| U["Unhealthy"] -->|30s| S["Stale"]
```

A new heartbeat makes the worker Healthy again. **System Status** shows Warning as `Late heartbeat` and Unhealthy as `Not responding`. A Stale worker leaves the list.

### When a Worker Stops Responding

The coordinator marks a run failed when it has had no report of it for 5 minutes. The error reads:

```text
distributed run lease expired: worker <id> accepted the task claim but stopped reporting to the owner coordinator
```

To run such a DAG again automatically, set a DAG-level [`retry_policy`](/writing-workflows/durable-execution).

### Health Endpoints

Each worker serves HTTP on `worker.health_port`, `8092` by default:

- `GET /health` answers while the process runs.
- `GET /ready` answers `503` until the first successful heartbeat, then `200`. Use it as a readiness probe.

## Coordinator Outages {#coordinator-outages}

When a coordinator is down or unreachable, the runs that it dispatched to workers go on for up to 5 minutes, counted from the last contact:

- **The coordinator returns in time.** The worker sends the status and the logs that it kept in the meantime. See [Logs During Outages](./shared-nothing#logs-during-outages).
- **The coordinator stays away for longer.** The worker cancels the run. The coordinator marks a run failed after 5 minutes without a report, and starts to count again when it restarts. A retry therefore never runs beside the original.
- **A parent run waits for a child run on a worker.** It fails after the same 5 minutes, with `no coordinator reported the status of child workflow run <id> for 5m0s, so it may still be running`.

You cannot change the 5 minutes. No other coordinator replica takes over the run. Workers need some seconds to reconnect, so keep a planned outage below four and a half minutes.

## Workers in Dagu Console {#console-monitoring}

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
| Check for runs without reports | Every 45 seconds (`scheduler.zombie_detection_interval`) |
| Run kept without its coordinator | 5 minutes |
| Reconnect backoff to a coordinator | up to 10 seconds |
:::

## Chat Steps {#chat-steps}

A worker can also run [chat steps](/writing-workflows/chat-steps), in which a person talks with an agent. While the step waits for the person, it holds no worker slot. The worker needs:

- **A release that supports them.** A run with a chat, ask_user, or conversation step never goes to an older worker. If no other worker matches, a queued run waits with the reason `NoMatchingWorker`. A run that starts directly fails after `coordinator.worker_wait_timeout`, 2 minutes by default.
- **A writable data directory,** for the chat and `conversation` steps of a coding agent. If the worker is a container that keeps the folder of the agent's CLI in a volume, it also needs a fixed host name. See [Files of an Interrupted Turn](/writing-workflows/chat-steps#interrupted-turn).

[Chat Steps on Workers](/writing-workflows/chat-steps#chat-steps-on-workers) describes how a chat goes on at another worker.
