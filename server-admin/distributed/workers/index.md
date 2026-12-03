# Workers

Distributed workers execute DAG tasks across multiple machines, enabling horizontal scaling and specialized hardware utilization.

## Architecture

Workers connect to a coordinator service and poll for tasks via gRPC long-polling. The coordinator distributes tasks based on worker labels and availability.

```
┌─────────────────────────────────────────────────────────────┐
│                     Dagu Instance                           │
├──────────────┬────────────────┬─────────────────────────────┤
│  Scheduler   │   Web UI       │      Coordinator Service    │
│              │                │         (gRPC Server)       │
└──────────────┴────────────────┴─────────────────────────────┘
                                              │
                                              │ gRPC (Long Polling)
                                              │
                ┌─────────────────────────────┴────────────────┐
                │                                              │
         ┌──────▼───────┐                            ┌────────▼──────┐
         │   Worker 1   │                            │   Worker N    │
         │              │                            │               │
         │ Labels:      │                            │ Labels:       │
         │ - gpu=true   │                            │ - region=eu   │
         │ - memory=64G │                            │ - cpu=high    │
         └──────────────┘                            └───────────────┘
```

## How Workers Operate

1. **Polling**: Each worker runs multiple concurrent pollers (configurable via `max_active_runs`, default: 100)
2. **Task Assignment**: Coordinator matches tasks to workers based on `worker_selector` labels
3. **Heartbeat**: Workers send heartbeats every 1 second to report health status
4. **Execution**: Workers execute assigned DAGs using the same execution engine as the main instance

## Worker Identification

Workers are identified by a unique ID that defaults to `hostname@PID`. This can be customized:

```bash
dagu worker \
  --worker.coordinators=coordinator.internal:50055 \
  --worker.id=gpu-worker-01
```

A worker whose ID is a valid node name is also a [worker node](/writing-workflows/node-inventory#workers-as-nodes). `dagu nodes list` and the Nodes page list it with its labels, and a step with `nodes` can run on it. The default `hostname@PID` is not a valid node name.

## Transport and Storage

All workers use coordinator gRPC for control-plane data:

- Workers connect to explicit `worker.coordinators` addresses.
- A worker on another host joins with an [invite](/server-admin/distributed/transport-security#add-workers-with-invites) and connects over TLS with its own worker certificate.
- The coordinator dispatches tasks and receives status, logs, artifacts, and persistent-state requests.
- Workers use local or ephemeral storage for execution work and caches.
- [`dependencies`](/writing-workflows/file-dependencies) transfer required DAG-local files with each task.
- Server data and DAG-directory mounts belong only on server-side services.

See [Worker Deployment](./shared-nothing) for deployment examples. Existing shared-filesystem worker installations should follow the [migration guide](./shared-filesystem).

## Monitoring

### Web UI Workers Page

The Workers page in the Web UI shows:
- Connected workers and their labels
- Worker health status
- Each worker's Dagu version, marked when it is older or newer than the server
- How each worker connects: `Certificate`, `TLS`, or `Plaintext` with the reason and the change that moves it to TLS. See [Plaintext Connections on System Status](/server-admin/distributed/transport-security#plaintext-connections-on-system-status)
- Currently running tasks on each worker
- Task hierarchy (root/parent/sub DAGs)

Administrators also add workers there with **Add worker**, see the **Invites** list, and remove a worker that joined with an invite. See [Add Workers With Invites](/server-admin/distributed/transport-security#add-workers-with-invites) and [Remove a Worker](/server-admin/distributed/transport-security#remove-a-worker).

### Health Status

The coordinator tracks worker health based on heartbeat recency:

| Status | Condition |
|--------|-----------|
| Healthy | Last heartbeat < 5 seconds ago |
| Warning | Last heartbeat 5-15 seconds ago |
| Unhealthy | Last heartbeat > 15 seconds ago |
| Offline | No heartbeat for > 30 seconds |

When a worker's heartbeat becomes stale (>30 seconds), the coordinator's zombie detector marks all running tasks from that worker as failed.

### API Endpoint

```bash
# Get worker status via API
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8080/api/v1/workers
```

Response:

```json
{
  "workers": [
    {
      "id": "worker-gpu-01",
      "labels": {"gpu": "true", "memory": "64G"},
      "totalPollers": 100,
      "busyPollers": 1,
      "healthStatus": "healthy",
      "lastHeartbeatAt": "2024-02-11T12:00:00Z",
      "version": "2.28.1",
      "versionDrift": "none",
      "connection": "certificate",
      "environment": "host",
      "runningTasks": [
        {
          "dagName": "ml-pipeline",
          "dagRunId": "20240211_120000",
          "rootDagRunName": "ml-pipeline",
          "startedAt": "2024-02-11T12:00:00Z"
        }
      ]
    }
  ]
}
```

- `version` is the Dagu version the worker runs, and `versionDrift` is `none`, `behind`, `ahead`, or `unknown`, compared with the server that answers. A worker of an earlier release reports no version.
- `connection` is `certificate`, `tls`, or `plaintext`. A `plaintext` worker has `plaintextReason`: `peer.insecure`, `no TLS source`, `tls failed on the network path`, or `older version`. A worker whose coordinator does not report it has no `connection`.
- A `certificate` worker has `certificateId` and `inviteId`, and `removing` while its removal waits for its runs to end.
- `environment` is `host`, `container`, or `kubernetes`.

### Dagu Console

With [monitoring](/overview/console-monitoring) on a Team or Pro plan, or in a trial, the server reports its workers to [Dagu Console](https://console.dagu.sh). The console lists each worker with its labels, running runs, last heartbeat, connection (Dagu v2.28.0 or later), and machine CPU, memory, and disk use, and alerts when fewer workers are live than its rules want, or when a worker's disk is almost full or its memory or CPU use stays high. This needs Dagu v2.25.7 or later. See [Workers](/overview/console-monitoring-pages#workers), [Too Few Workers Alerts](/overview/console-monitoring-alerts#too-few-workers-alerts), and [Alerts of Workers' Machines](/overview/console-monitoring-alerts#alerts-of-workers-machines).

## Configuration Reference

### Worker Configuration

```yaml
# config.yaml
worker:
  id: "worker-gpu-01"        # Defaults to hostname@PID
  coordinators:
    - "coordinator.internal:50055"
  invite: "dagu1.<pin>.<secret>"  # From Add worker or dagu worker invite
  max_active_runs: 100        # Number of concurrent pollers
  labels:
    gpu: "true"
    memory: "64G"
```

### PostgreSQL Connection Pool

Workers use a global PostgreSQL connection pool to prevent connection exhaustion when running multiple concurrent DAGs.

```yaml
# config.yaml
worker:
  id: "worker-gpu-01"
  max_active_runs: 100
  postgres_pool:
    max_open_conns: 25       # Total connections across ALL PostgreSQL DSNs
    max_idle_conns: 5        # Idle connections per DSN
    conn_max_lifetime: 300   # Connection lifetime in seconds
    conn_max_idle_time: 60    # Idle connection timeout in seconds
```

This applies only to PostgreSQL. SQLite always uses 1 connection per step.

See [Worker Deployment - PostgreSQL Connection Pool Management](/server-admin/distributed/workers/shared-nothing#postgresql-connection-pool-management) for detailed configuration guidance.

### Environment Variables

```bash
export DAGU_WORKER_ID=worker-01
export DAGU_WORKER_COORDINATORS=coordinator.internal:50055
export DAGU_WORKER_INVITE="dagu1.<pin>.<secret>"
export DAGU_WORKER_LABELS="gpu=true,region=us-east-1"
export DAGU_WORKER_MAX_ACTIVE_RUNS=50

# PostgreSQL connection pool
export DAGU_WORKER_POSTGRES_POOL_MAX_OPEN_CONNS=25
export DAGU_WORKER_POSTGRES_POOL_MAX_IDLE_CONNS=5
export DAGU_WORKER_POSTGRES_POOL_CONN_MAX_LIFETIME=300
export DAGU_WORKER_POSTGRES_POOL_CONN_MAX_IDLE_TIME=60
```

## Technical Details

| Parameter | Value | Description |
|-----------|-------|-------------|
| Heartbeat interval | 1 second | How often workers report health |
| Heartbeat backoff | 1s base, 1.5x factor, 15s max | Backoff on heartbeat failures |
| Poll backoff | 1s base, 2.0x factor, 1 minute max | Backoff on poll failures |
| Stale threshold | 30 seconds | When workers are considered offline |
| Default port | 50055 | Coordinator gRPC port |
