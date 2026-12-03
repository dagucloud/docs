# Worker Deployment

Workers operate without access to server-side storage. They receive tasks and send status, logs, artifacts, heartbeats, and persistent-state requests through the coordinator gRPC service. Coordinator connectivity is therefore required throughout execution.

## Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     Dagu Instance                           │
│  (Scheduler + Web UI + Coordinator)                         │
│                                                             │
│  Local Storage: dag-runs/  dag-state/  logs/                │
│                 (status)   (state)     (logs)               │
└─────────────────────────────────────────────────────────────┘
         ▲                              │
         │ ReportStatus + StreamLogs    │ Task Dispatch
         │ (gRPC)                       │ (gRPC)
         │                              ▼
┌────────┴───────────┐        ┌────────────────────┐
│     Worker 1       │        │     Worker N       │
│ (No shared disk)   │        │ (No shared disk)   │
└────────────────────┘        └────────────────────┘
```

## How It Works

### DAG-Local Files

The DAG definition is sent with each dispatched task. If a step also needs files from the authored DAG directory, declare them with step-level [`dependencies`](/writing-workflows/file-dependencies). The coordinator snapshots the DAG and matching files, transfers the workspace bundle, and the worker materializes it as `DAG_RUN_WORK_DIR`. Files beside the DAG are left out unless they match a declaration, so workers do not need access to the source filesystem.

### Runtime Profiles and Secrets

The coordinator that owns a task resolves Global, workspace, and selected [runtime profile](/writing-workflows/runtime-profiles) layers. It also resolves Dagu-managed [`secrets[].ref`](/writing-workflows/secrets#registry-refs) values and the [SSH credential refs](/step-types/ssh#credentials-from-secrets) a DAG uses. Workers do not need server profile or secret stores. Child DAGs inherit the selected profile and resolve defaults and managed secret refs against the child's workspace.

Direct secret providers resolve where the DAG executes. Give workers the provider configuration, credentials, files, and network access required by those providers. These workflow resources are separate from the Dagu server data volume.

Resolved profile and managed-secret values travel over coordinator gRPC. Configure [peer TLS or mTLS](/server-admin/distributed/transport-security) outside an isolated trusted network.

### Coordinator Addresses

Workers connect directly to coordinators using explicit addresses:

```bash
dagu worker --worker.coordinators=coordinator-1:50055,coordinator-2:50055
```

Workers require no service-registry or server-data mount.

For Kubernetes, private network, VPN, overlay network, and SSH forwarding examples, see [Distributed Networking](/server-admin/distributed/networking).

### Status Pushing

Workers send execution status to the coordinator via the `ReportStatus` gRPC call:

1. Worker executes a DAG step
2. Worker calls `ReportStatus` with full `DAGRunStatus`
3. Coordinator records the updated run state locally
4. The Web UI reads that coordinator-side state

### Log Streaming

Workers stream step stdout/stderr and scheduler logs to the coordinator via the `StreamLogs` gRPC call:

1. The worker batches small amounts of output for about two seconds to reduce gRPC traffic
2. A full buffer is sent without waiting for the batching interval
3. The coordinator appends each `LogChunk` to its local log files as it arrives
4. The Web UI can display the streamed output while the run is still active
5. The worker flushes remaining output and sends a final marker when execution completes

A log stream failure does not fail the step. The worker keeps output the coordinator has not acknowledged and sends it again when the stream reconnects. During a coordinator outage it keeps the last 16 MiB of each step's stdout and stderr, and it retries the final delivery for up to 3 minutes after the step ends.

### Persistent State

Workers use coordinator RPCs for `state.*` actions, so they do not write persistent DAG state to worker-local disks. The coordinator stores state under `paths.dag_state_dir`, which defaults to `{data_dir}/dag-state`.

When multiple coordinators are configured, state requests are routed deterministically by state scope and namespace. This keeps all workers using the same coordinator for the same logical state keyspace. If coordinator pods or VMs can be replaced, back `paths.dag_state_dir` with persistent storage so the selected coordinator does not lose state on restart.

### Packaged Actions

Packaged actions are supported on workers. The worker executing the action step resolves the action reference, validates the `dagu-action.yaml` manifest, and packages the resolved action workspace. When the action sub-DAG is dispatched, the workspace bundle is transferred through the coordinator and materialized on the worker that runs the child DAG.

The workspace bundle contains the action DAG, manifest, scripts, and helper files. It does not contain external binaries from the caller's environment. If the action DAG needs portable CLIs, declare them with top-level `tools` in the action DAG file; the worker running the child action DAG prepares those tools in its own local cache.

Use pinned GitHub references for portable worker deployments:

```yaml
steps:
  - action: acme/dagu-action-notify@v1.2.0
    with:
      text: "distributed worker run"
```

See [Third-Party Actions](/dagu-actions/third-party) for non-official package references and packaging rules.

### Zombie Detection

The coordinator monitors worker heartbeats and marks tasks as failed when workers become unresponsive:

| Parameter | Value |
|-----------|-------|
| Heartbeat interval | 1 second |
| Stale threshold | 30 seconds |
| Detector interval | 45 seconds |

When a worker stops sending heartbeats:

1. Coordinator detects stale heartbeat (> 30 seconds old)
2. Coordinator marks all running tasks from that worker as `FAILED`
3. Error message: `"worker {workerID} became unresponsive"`
4. All running nodes within the task are also marked as `FAILED`

## Configuration

### Coordinator

```bash
# Bind to all interfaces
dagu coordinator --coordinator.host=0.0.0.0 --coordinator.port=50055

# With advertise address for Kubernetes/Docker
dagu coordinator \
  --coordinator.host=0.0.0.0 \
  --coordinator.advertise=dagu-coordinator.default.svc.cluster.local \
  --coordinator.port=50055
```

### Workers

```bash
# Connect to specific coordinators (no service registry)
dagu worker \
  --worker.coordinators=coordinator-1:50055,coordinator-2:50055 \
  --worker.invite=<invite> \
  --worker.labels=gpu=true,region=us-east-1
```

The invite comes from **Add worker** on System Status or `dagu worker invite`. The worker enrolls with it at its first start and then connects over TLS with its own certificate. See [Add Workers With Invites](/server-admin/distributed/transport-security#add-workers-with-invites).

### Configuration File

```yaml
# Coordinator config.yaml
coordinator:
  host: 0.0.0.0
  port: 50055
  advertise: dagu-coordinator.default.svc.cluster.local

paths:
  data_dir: "/var/lib/dagu/data"   # Local storage for status
  dag_state_dir: "/var/lib/dagu/data/dag-state" # Local persistent DAG state
  log_dir: "/var/lib/dagu/logs"    # Local storage for logs

---
# Worker config.yaml
worker:
  id: "worker-gpu-01"
  coordinators:
    - "coordinator-1:50055"
    - "coordinator-2:50055"
  labels:
    gpu: "true"
    region: "us-east-1"
  postgres_pool:
    max_open_conns: 25       # Total connections across ALL PostgreSQL DSNs
    max_idle_conns: 5        # Per-DSN idle connections
    conn_max_lifetime: 300   # Seconds
    conn_max_idle_time: 60    # Seconds
```

### Environment Variables

```bash
# Coordinator
export DAGU_DAG_STATE_DIR=/var/lib/dagu/data/dag-state

# Worker
export DAGU_WORKER_COORDINATORS="coordinator-1:50055,coordinator-2:50055"
export DAGU_WORKER_INVITE="dagu1.<pin>.<secret>"
export DAGU_WORKER_ID=worker-01
export DAGU_WORKER_LABELS="gpu=true,region=us-east-1"

# PostgreSQL connection pool (optional, defaults shown)
export DAGU_WORKER_POSTGRES_POOL_MAX_OPEN_CONNS=25
export DAGU_WORKER_POSTGRES_POOL_MAX_IDLE_CONNS=5
export DAGU_WORKER_POSTGRES_POOL_CONN_MAX_LIFETIME=300
export DAGU_WORKER_POSTGRES_POOL_CONN_MAX_IDLE_TIME=60
```

## PostgreSQL Connection Pool Management

Multiple DAGs run concurrently within a single worker process. Without global connection pool management, each DAG's PostgreSQL steps could create unlimited connections, leading to connection exhaustion.

### How It Works

The global PostgreSQL connection pool:

1. **Limits total connections** across ALL databases and DAG executions
2. **Shares connections** between concurrent DAG runs
3. **Reuses connections** across sequential DAG executions
4. **Manages per-DSN pools** while enforcing a global limit

### Configuration

```yaml
worker:
  postgres_pool:
    max_open_conns: 25       # Hard limit across ALL PostgreSQL DSNs
    max_idle_conns: 5        # Per-DSN idle connection limit
    conn_max_lifetime: 300   # Max connection age (seconds)
    conn_max_idle_time: 60    # Max idle time before closure (seconds)
```

Size `max_open_conns` based on your PostgreSQL server's `max_connections`:

```
worker.postgres_pool.max_open_conns = PostgreSQL max_connections / number_of_workers / 2
```

Example: PostgreSQL with `max_connections: 100`, 4 workers → per-worker limit: `100 / 4 / 2 = 12` (leaving headroom).

Global pool management applies only to PostgreSQL. SQLite steps always use 1 connection per step. When running DAGs directly (not via workers), PostgreSQL steps use fixed defaults: 1 max connection, 1 idle connection.

## Kubernetes Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dagu-coordinator
spec:
  replicas: 1
  selector:
    matchLabels:
      app: dagu-coordinator
  template:
    metadata:
      labels:
        app: dagu-coordinator
    spec:
      containers:
        - name: dagu
          image: ghcr.io/dagucloud/dagu:latest
          args:
            - "dagu"
            - "start-all"
            - "--host=0.0.0.0"
            - "--dags=/etc/dagu/dags"
            - "--coordinator.host=0.0.0.0"
            - "--coordinator.advertise=dagu-coordinator.default.svc.cluster.local"
          ports:
            - containerPort: 8080
              name: http
            - containerPort: 50055
              name: grpc
          volumeMounts:
            - name: data
              mountPath: /var/lib/dagu
            - name: dags
              mountPath: /etc/dagu/dags
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: dagu-data
        - name: dags
          configMap:
            name: dagu-dags
---
apiVersion: v1
kind: Service
metadata:
  name: dagu-coordinator
spec:
  ports:
    - port: 8080
      name: http
    - port: 50055
      name: grpc
  selector:
    app: dagu-coordinator
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dagu-worker
spec:
  replicas: 5
  selector:
    matchLabels:
      app: dagu-worker
  template:
    metadata:
      labels:
        app: dagu-worker
    spec:
      containers:
        - name: worker
          image: ghcr.io/dagucloud/dagu:latest
          args:
            - "dagu"
            - "worker"
            - "--worker.coordinators=dagu-coordinator.default.svc.cluster.local:50055"
            - "--worker.labels=region=us-east-1"
          env:
            - name: DAGU_WORKER_INVITE
              valueFrom:
                secretKeyRef:
                  name: dagu-worker-invite
                  key: invite
          # No Dagu server volume: control-plane state uses gRPC
```

The `dagu-worker-invite` Secret holds a reusable invite under the key `invite`. Create it from **Add worker**, whose Kubernetes tab gives a Secret and a Deployment, or from `dagu worker invite --reusable` run in the server pod. Each new worker pod starts with an empty data directory and enrolls with the invite. See [Add Workers With Invites](/server-admin/distributed/transport-security#add-workers-with-invites).

Keep the server's data on persistent storage, as the `dagu-data` claim above does. A coordinator that starts with an empty data directory makes a new CA, and workers that joined before must join again with a new invite.

For Helm-based Kubernetes deployment, see [Kubernetes (Helm)](/server-admin/deployment/kubernetes).

## Multi-Cluster Deployment

Workers can connect to coordinators across different clusters or clouds:

```yaml
# Cluster A - Coordinator
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dagu-coordinator
spec:
  template:
    spec:
      containers:
        - name: dagu
          args:
            - "dagu"
            - "start-all"
            - "--coordinator.host=0.0.0.0"
            - "--coordinator.advertise=coordinator.cluster-a.example.com"

---
# Cluster B - Workers
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dagu-worker
spec:
  template:
    spec:
      containers:
        - name: worker
          args:
            - "dagu"
            - "worker"
            - "--worker.coordinators=coordinator.cluster-a.example.com:50055"
            - "--worker.labels=region=us-west-2,cluster=cluster-b"
          env:
            - name: DAGU_WORKER_INVITE
              valueFrom:
                secretKeyRef:
                  name: dagu-worker-invite
                  key: invite
```

Create the invite with the address the workers in cluster B dial, here `coordinator.cluster-a.example.com:50055`. A load balancer in front of the coordinator must pass TCP through, since the workers check the coordinator's certificate themselves.

## TLS Configuration

A worker that joins with an invite connects over TLS with its own certificate, and an admin can remove it from System Status. For invites, your own certificates, mTLS, and certificate requirements, see [Distributed Transport Security](/server-admin/distributed/transport-security).

## Technical Details

### Log Streaming Protocol

| Behavior | Value |
|----------|-------|
| Sparse output batching | About 2 seconds |
| Full buffer | Sent immediately |
| Execution completion | Remaining output is sent before the final marker |
| Stream type | Bidirectional gRPC stream |

Log chunks include:
- `dag_name`: Name of the DAG
- `dag_run_id`: Unique run identifier
- `step_name`: Name of the step producing logs
- `stream_type`: `STDOUT` or `STDERR`
- `sequence`: Ordering sequence number
- `data`: Log content bytes
- `final`: Marker for stream completion

### Status Pushing Protocol

Workers send `ReportStatusRequest` containing:
- Full `DAGRunStatus` protobuf message
- Status updates for all nodes
- Error messages and timestamps

The coordinator:
1. Finds the matching run attempt
2. Updates the coordinator-side run state
3. Returns acceptance confirmation

### Queue Dispatch with Previous Status

When the scheduler dispatches queued DAGs to workers:

1. Scheduler reads the current recorded run status
2. Status is included in the task as `previous_status` field
3. Worker receives status with the task (no local store access needed)
4. Worker uses `previous_status` for retry operations

### Temporary File Cleanup

Workers manage temporary execution files as follows:

| File Type | Location | Cleaned After |
|-----------|----------|---------------|
| DAG files without a dependency bundle | `/tmp/dagu/worker-dags/` | Each execution |
| Materialized dependency workspace | `DAG_RUN_WORK_DIR` | Each execution |
| Log directories | `/tmp/dagu/worker-logs/` | Each execution |

Workers are safe to run on ephemeral nodes without risk of disk accumulation.
