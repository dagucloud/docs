---
description: Deploy Dagu workers that share no storage with the server, with Docker Compose, Kubernetes, or across clusters, and size their PostgreSQL connection pool.
---

# Worker Deployment

This page shows how to run workers with Docker Compose, on Kubernetes, and in another cluster. For one machine, follow [Add and Remove Workers](./add-and-remove) instead.

Workers share no storage with the server. Each run arrives over the worker's connection to the coordinator, and its results go back the same way. A worker therefore needs only that connection, local disk space for the files of its runs, and the tools and credentials that its steps use.

## Settings on the Server and the Workers {#configuration}

On the server, listen on a reachable address and advertise the name workers use:

```yaml
# Server config.yaml
coordinator:
  host: 0.0.0.0
  port: 50055
  advertise: dagu-coordinator.internal
```

On each worker, list the coordinators and give it an invite from **Add worker** or `dagu worker invite`:

```yaml
# Worker config.yaml
worker:
  coordinators:
    - dagu-coordinator.internal:50055
  invite: "dagu1.<pin>.<secret>"
  labels:
    region: us-east-1
```

The same settings as flags:

```bash
dagu worker \
  --worker.coordinators=dagu-coordinator.internal:50055 \
  --worker.invite=<invite> \
  --worker.labels=region=us-east-1
```

The worker joins at its first start and then connects over TLS with its own certificate. See [Settings](./#settings) for every worker setting and [Network Setup](../networking) for addresses.

## Docker Compose

This runs the server and a pool of workers on one Compose network. Workers reach the coordinator by its service name.

1. Save `compose.yaml`:

   ```yaml
   services:
     dagu:
       image: ghcr.io/dagucloud/dagu:3.0.0
       ports:
         - "127.0.0.1:8080:8080"
       environment:
         - DAGU_COORDINATOR_HOST=0.0.0.0
         - DAGU_COORDINATOR_ADVERTISE=dagu
       volumes:
         - dagu-data:/var/lib/dagu

     dagu-worker:
       image: ghcr.io/dagucloud/dagu:3.0.0
       command: ["dagu", "worker"]
       environment:
         - DAGU_WORKER_COORDINATORS=dagu:50055
         - DAGU_WORKER_INVITE=${DAGU_WORKER_INVITE}
         - DAGU_WORKER_LABELS=pool=compose
       depends_on:
         - dagu

   volumes:
     dagu-data: {}
   ```

2. Start the server and create a reusable invite:

   ```bash
   docker compose up -d dagu
   docker compose exec --user dagu dagu \
     dagu worker invite --reusable --address dagu:50055
   ```

3. Put the invite in `.env` beside `compose.yaml`, then start three workers:

   ```bash
   echo 'DAGU_WORKER_INVITE=dagu1.<pin>.<secret>' > .env
   docker compose up -d --scale dagu-worker=3
   ```

The workers keep no volume, so each joins again with the invite when it starts. Keep the server's `dagu-data` volume. With an empty data directory, the coordinator creates a new certificate authority (CA), and the invite no longer matches it. Workers on other hosts also need port `50055` published and an advertised address they can resolve.

## Kubernetes Deployment

For the Helm chart, see [Kubernetes (Helm)](/server-admin/deployment/kubernetes#distributed-mode). With your own manifests, run the server with a persistent volume and expose the coordinator through a Service:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dagu-coordinator
spec:
  replicas: 1
  strategy:
    type: Recreate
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
          image: ghcr.io/dagucloud/dagu:3.0.0
          args:
            - "dagu"
            - "start-all"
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
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: dagu-data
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
          image: ghcr.io/dagucloud/dagu:3.0.0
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
          readinessProbe:
            httpGet:
              path: /ready
              port: 8092
```

- The `dagu-worker-invite` Secret holds a reusable invite under the key `invite`. **Add worker** has a Kubernetes tab that gives a Secret and a Deployment, or run `dagu worker invite --reusable` in the server pod.
- Worker pods need no volume. Each new pod joins with the invite.
- Keep `dagu-data` on persistent storage, or workers must join again after the server pod is replaced.

## Multi-Cluster Deployment

Workers in another cluster or cloud dial the coordinator's external address. Advertise that address on the server:

```yaml
# Cluster A: server
args:
  - "dagu"
  - "start-all"
  - "--coordinator.host=0.0.0.0"
  - "--coordinator.advertise=coordinator.cluster-a.example.com"
```

```yaml
# Cluster B: workers
args:
  - "dagu"
  - "worker"
  - "--worker.coordinators=coordinator.cluster-a.example.com:50055"
  - "--worker.labels=region=us-west-2,cluster=cluster-b"
```

Create the invite with the address the workers dial, here `coordinator.cluster-a.example.com:50055`, and give it to them as `DAGU_WORKER_INVITE`, as in the manifest above. A load balancer in front of the coordinator must pass TCP through, since workers verify the coordinator's certificate themselves. Before you expose the port, set [`coordinator.require_token`](../transport-security#peer-token).

## What Travels Over the Connection

| Data | Direction | Notes |
| --- | --- | --- |
| DAG definition | To the worker | Sent with every task |
| [File dependencies](/writing-workflows/file-dependencies) | To the worker | Files beside the DAG that steps declare. They become the run's `DAG_RUN_WORK_DIR`; undeclared files stay on the server. |
| Runtime profiles and Dagu-managed secrets | To the worker | The coordinator resolves [profiles](/writing-workflows/runtime-profiles), [`secrets[].ref`](/writing-workflows/secrets#registry-refs), and [SSH credential refs](/step-types/ssh#credentials-from-secrets) |
| Status | To the server | As steps change state, and a final status when the run ends |
| Logs | To the server | Streamed while the run is active, so the UI shows them live |
| [Artifacts](/writing-workflows/artifacts) | To the server | Stored with the run on the server |
| DAG state | Both ways | `state.*` actions read and write through the coordinator |

The worker itself reads secrets from external providers, such as Vault or a cloud secret manager. Give workers that provider's configuration, credentials, and network access.

The secrets that the coordinator resolves travel over this connection, so keep it on [TLS](/server-admin/distributed/transport-security).

### Logs During Outages

A broken log stream does not fail the step. The worker keeps output the coordinator has not acknowledged and sends it when the stream reconnects. During a coordinator outage, it keeps the last 16 MiB of each step's stdout and stderr, and retries the final delivery for up to 5 minutes after the step ends.

### Persistent State

`state.*` actions run through the coordinator, so workers write no DAG state to their own disks. The coordinator stores it in the state directory of the run's [namespace](/web-ui/namespaces), as [Persistent State](/writing-workflows/persistent-state#storage) describes.

With several coordinators, the values of one state scope and store always go to the same coordinator, so every worker sees the same values. Keep the coordinator's `paths.data_dir` on persistent storage wherever coordinator pods or VMs can be replaced.

### Packaged Actions

The worker that runs an action step resolves the action and packages its DAG, manifest, scripts, and helper files. The child action DAG can then run on any worker. External binaries are not packaged: declare portable CLIs with top-level `tools` in the action DAG, and each worker prepares them in its own cache. Pin action references, such as `acme/dagu-action-notify@v1.2.0`, so every worker runs the same version. See [Third-Party Actions](/dagu-actions/third-party).

## PostgreSQL Connection Pool Management

One worker runs many DAG runs at once, so the PostgreSQL steps in them share one connection pool per worker process:

- `max_open_conns` limits the connections of all databases and runs together.
- Each database also keeps up to `max_idle_conns` idle connections for reuse.

```yaml
worker:
  postgres_pool:
    max_open_conns: 25       # Across all PostgreSQL databases
    max_idle_conns: 5        # Per database
    conn_max_lifetime: 300   # Seconds
    conn_max_idle_time: 60   # Seconds
```

Each key also has a variable, such as `DAGU_WORKER_POSTGRES_POOL_MAX_OPEN_CONNS`. Size `max_open_conns` to leave the database headroom:

```text
max_open_conns = PostgreSQL max_connections / number of workers / 2
```

With `max_connections: 100` and 4 workers, that is `100 / 4 / 2 = 12` per worker.

The pool applies only to PostgreSQL on workers. SQLite steps use one connection each, and a run outside a worker uses one PostgreSQL connection.

## Temporary Files

Workers delete their run files after each run, so they can run on ephemeral nodes:

| Files | Location |
| --- | --- |
| DAG definitions without file dependencies | `$TMPDIR/dagu/worker-dags/` |
| File dependencies | `DAG_RUN_WORK_DIR` |
| Run logs, before they reach the server | `$TMPDIR/dagu/worker-logs/` |
