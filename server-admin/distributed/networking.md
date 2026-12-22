---
description: Give workers a route to the coordinator's gRPC port, directly, over a private or overlay network, through Tailscale Serve, or through an SSH forward.
---

# Distributed Networking

Workers need one route: TCP from the worker to the coordinator's gRPC port, `50055` by default. The coordinator never connects to a worker, so workers need no inbound port.

## Ports

| Port | Default | Who connects | Purpose |
| --- | --- | --- | --- |
| Coordinator gRPC | `50055` | Workers, the scheduler, the UI, CLI commands | Tasks, heartbeats, status, logs, artifacts, DAG state |
| Coordinator health | `8091` | Probes | `GET /health` for a `dagu coordinator` process. `start-all` does not serve it. |
| Worker health | `8092` | Probes | `GET /health` and `GET /ready` for a worker process |
| UI and API | `8080` | Browsers and API clients | Not used by workers |

- Point workers only at the gRPC port, never at `8091` or `8092`.
- The coordinator health server listens on every interface, whatever `coordinator.host` says. `--coordinator.health-port=0` turns it off; `--worker.health-port=0` turns off the worker's. Neither affects gRPC traffic.
- `dagu server --tunnel` publishes the UI and API only, not the coordinator.

## Two Settings Decide the Route

| Setting | Where | Meaning |
| --- | --- | --- |
| `coordinator.host` | Coordinator | Address it listens on. Default `127.0.0.1`, so only its own machine connects. |
| `coordinator.advertise` | Coordinator | Address workers use for calls after they claim a task. Default: the host name. |
| `worker.coordinators` | Worker | `host:port` the worker dials first. Required. |

Workers dial `worker.coordinators` to get tasks. Each task names the coordinator that owns it by its advertised address and port, and the worker sends that task's acknowledgment, status, logs, and artifacts there:

```mermaid
sequenceDiagram
  participant W as Worker
  participant A as worker.coordinators
  participant O as coordinator.advertise
  W->>A: Poll for a task
  A-->>W: Task, owned by advertise:port
  W->>O: Acknowledgment, status, logs, artifacts
```

So `coordinator.advertise` must also resolve and route from every worker. With one coordinator, both addresses reach the same process.

A separate `dagu scheduler` or `dagu server`, and CLI commands that send runs to workers, find the coordinator by the advertised address too, so it must resolve on their hosts as well. After v2.31.1, `start-all` and the runs it launches reach their own coordinator directly and do not need to resolve it.

With `start-all`, pass the same `--coordinator.*` and `--peer.*` flags as with `dagu coordinator`.

## Direct Connection

Use this for private networks, VPNs, WireGuard, Docker networks, and Kubernetes Services: the worker dials an address that routes to the coordinator.

On the coordinator host:

```bash
dagu start-all \
  --coordinator.host=0.0.0.0 \
  --coordinator.advertise=<coordinator-address>
```

On each worker host:

```bash
dagu worker \
  --worker.coordinators=<coordinator-address>:50055 \
  --worker.invite=<invite>
```

`<coordinator-address>` is any DNS name or IP address the worker can reach, such as `dagu-coordinator.internal.example.com`, `10.0.12.34`, or `coordinator.tailnet-name.ts.net`. Open TCP `50055` from workers to the coordinator in firewalls, security groups, and VPN rules. To listen on one interface only, set `--coordinator.host` to its address instead of `0.0.0.0`.

Built-in TLS checks a fixed name, not the dialed address, so any of these addresses verifies. See [Built-in TLS](./transport-security#built-in-tls).

### Tailnets

The coordinator listens on `127.0.0.1` by default, so joining a tailnet does not expose it. Set `--coordinator.host=0.0.0.0`, or the machine's Tailscale address, and use its MagicDNS name as the address.

### Kubernetes

The Helm chart's distributed mode creates a `ClusterIP` Service on port `50055`, advertises its name, and passes it to every worker. For a release named `dagu`, workers dial `dagu-coordinator:50055`. See [Kubernetes (Helm)](/server-admin/deployment/kubernetes#distributed-mode).

In your own manifests, bind the coordinator to all pod interfaces and advertise the Service's DNS name:

```bash
dagu coordinator \
  --coordinator.host=0.0.0.0 \
  --coordinator.advertise=dagu-coordinator.default.svc.cluster.local
```

Workers in the same namespace can use the short name; workers in another namespace need `dagu-coordinator.<namespace>.svc`.

## Tailscale Serve TCP Forwarding

Use this only when the coordinator must keep listening on localhost. Tailscale Serve then forwards raw TCP from the tailnet to it.

On the coordinator host:

```bash
dagu coordinator \
  --coordinator.host=127.0.0.1 \
  --coordinator.advertise=<coordinator-tailnet-name>

tailscale serve --bg --tcp=50055 tcp://localhost:50055
```

On each worker host:

```bash
dagu worker --worker.coordinators=<coordinator-tailnet-name>:50055
```

Use `--tcp`. The HTTP and HTTPS modes of `tailscale serve` break gRPC, and the worker keeps retrying with `error reading server preface: EOF`.

## SSH Port Forwarding

Use this when workers reach the coordinator host only over SSH. The coordinator listens on loopback and advertises loopback, and every worker reaches it through its own forward on the same local port:

```bash
dagu coordinator \
  --coordinator.host=127.0.0.1 \
  --coordinator.advertise=127.0.0.1
```

| Who can open SSH to whom | Run | Where |
| --- | --- | --- |
| Worker to coordinator host | `ssh -N -L 50055:127.0.0.1:50055 <user>@<coordinator-host>` | Worker host |
| Coordinator to worker host | `ssh -N -R 50055:127.0.0.1:50055 <user>@<worker-host>` | Coordinator host |

Either way, the worker dials its local end:

```bash
dagu worker --worker.coordinators=127.0.0.1:50055
```

- Keep the local port equal to the coordinator port. Tasks carry the advertised `127.0.0.1:50055`, and the worker sends follow-up calls there.
- Do not mix forwarded workers with workers that connect directly; the direct ones cannot reach `127.0.0.1`.
- **Add worker** and `dagu worker invite` refuse a coordinator that listens on loopback only. Create the invite with [`POST /api/v1/workers/invites`](./transport-security#rest-api) instead, which accepts a loopback `address` for tunneled workers.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The worker cannot connect | Run [`dagu worker --check`](./transport-security#check-worker-connections) on the worker host. Confirm that the coordinator listens on a reachable `coordinator.host`, that the address resolves from the worker, and that the port is open on the path. |
| The worker connects, but acknowledgments, status, or logs fail | `coordinator.advertise` does not route from the worker. Advertise an address every worker reaches, or `127.0.0.1` when every worker uses an SSH forward. |
| Runs stay queued, and the scheduler logs `name resolver error: produced zero addresses` | The scheduler's host does not resolve `coordinator.advertise`. Make the name resolve there, such as with `hostAliases` in a pod. With `start-all`, upgrade to a release after v2.31.1 instead. |
| `error reading server preface: EOF` through Tailscale | `tailscale serve` runs in HTTP or HTTPS mode. Use `--tcp`. |
| The worker falls back to plaintext | A proxy on the path expects plaintext gRPC. See [Fallback to h2c](./transport-security#fallback-to-h2c). |
