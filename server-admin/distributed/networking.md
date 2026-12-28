---
description: Give workers a route to the coordinator's gRPC port, directly, over a private or overlay network, through Tailscale Serve, or through an SSH forward.
---

# Network Setup

Workers need one route: TCP from the worker to the coordinator, on port `50055` by default. The coordinator never connects to a worker, so workers need no inbound port.

## Choose a Route {#choose}

| Where the workers are | Use |
| --- | --- |
| On the same network as the server, or on a VPN | [Direct connection](#direct-connection) |
| On the same tailnet, a private Tailscale network | [Direct connection](#tailnets) with the MagicDNS name |
| In the same Kubernetes cluster | [The Helm chart](/server-admin/deployment/kubernetes#distributed-mode), which sets this up, or [your own Service](#kubernetes) |
| In another cluster or cloud | [A load balancer that passes TCP](./workers/shared-nothing#multi-cluster-deployment) |
| On hosts that reach the server only over SSH | [SSH port forwarding](#ssh-port-forwarding) |
| On a tailnet, while the coordinator must stay on localhost | [Tailscale Serve](#tailscale-serve-tcp-forwarding) |

## Direct Connection

1. On the server, listen on an address that workers reach, and advertise the name that they use:

   ::: code-group
   ```yaml [config.yaml]
   coordinator:
     host: 0.0.0.0
     advertise: dagu.internal
   ```

   ```bash [Flags]
   dagu start-all \
     --coordinator.host=0.0.0.0 \
     --coordinator.advertise=dagu.internal
   ```
   :::

   `advertise` takes any DNS name or IP address that the workers reach, such as `10.0.12.34`. To listen on one interface only, set `host` to its address. `dagu coordinator` takes the same settings.

2. Open TCP `50055` from the workers to the server in firewalls, security groups, and VPN rules. When the server runs in Docker, also publish the port, as with `-p 50055:50055`.
3. [Add the worker](./workers/add-and-remove) with the address `dagu.internal:50055`.

To test the route from a worker machine, run [`dagu worker --check`](./troubleshooting#check-worker-connections).

### Tailnets

Use the machine's MagicDNS name as `advertise`. Joining a tailnet does not expose the coordinator, which listens on `127.0.0.1` by default. Set `host` to `0.0.0.0` or to the machine's Tailscale address.

### Kubernetes

For a Helm release named `dagu`, workers dial `dagu-coordinator:50055`. The chart creates the Service, advertises its name, and passes it to every worker pool.

In your own manifests, listen on all interfaces of the pod and advertise the DNS name of the Service:

```bash
dagu coordinator \
  --coordinator.host=0.0.0.0 \
  --coordinator.advertise=dagu-coordinator.default.svc.cluster.local
```

Workers in another namespace need `dagu-coordinator.<namespace>.svc`.

## SSH Port Forwarding

Use this when workers reach the server only over SSH. The coordinator stays on localhost, and each worker reaches it through a forward of its own.

1. On the server, advertise the local address:

   ```yaml
   # config.yaml
   coordinator:
     host: 127.0.0.1
     advertise: 127.0.0.1
   ```

2. Open the forward from the side that can connect:

   | Who can open SSH | Run | On |
   | --- | --- | --- |
   | The worker machine | `ssh -N -L 50055:127.0.0.1:50055 <user>@<server>` | The worker machine |
   | The server | `ssh -N -R 50055:127.0.0.1:50055 <user>@<worker>` | The server |

3. Create the invite with the [REST API](/web-ui/api#worker-endpoints), which accepts a loopback `address`. **Add worker** and `dagu worker invite` refuse a coordinator that listens only on localhost.
4. On the worker machine, dial the local end:

   ```bash
   dagu worker \
     --worker.coordinators=127.0.0.1:50055 \
     --worker.invite=<invite>
   ```

- Use the same port on both ends. The worker also sends its status and logs to the advertised `127.0.0.1:50055`.
- With this setup, every worker needs a forward. One that connects directly cannot reach `127.0.0.1` of the server.

## Tailscale Serve {#tailscale-serve-tcp-forwarding}

Use this only when the coordinator must stay on localhost. Tailscale Serve then forwards TCP from the tailnet to it:

```bash
dagu start-all \
  --coordinator.host=127.0.0.1 \
  --coordinator.advertise=<server-tailnet-name>

tailscale serve --bg --tcp=50055 tcp://localhost:50055
```

Workers dial `<server-tailnet-name>:50055`. Create their invites with the [REST API](/web-ui/api#worker-endpoints), as for an SSH forward. Use `--tcp`: the HTTP and HTTPS modes of `tailscale serve` break gRPC.

## How the Addresses Are Used {#two-settings-decide-the-route}

A worker dials two addresses. `worker.coordinators` is where it asks for work. Each task then names the coordinator that owns it by its `coordinator.advertise`, and the worker sends the results there:

```mermaid
sequenceDiagram
  participant W as Worker
  participant A as worker.coordinators
  participant O as coordinator.advertise
  W->>A: Poll for a task
  A-->>W: Task, owned by advertise:port
  W->>O: Acknowledgment, status, logs, artifacts
```

| Setting | Set on | Meaning |
| --- | --- | --- |
| `coordinator.host` | Server | Address to listen on. Default `127.0.0.1`, so only its own machine connects |
| `coordinator.advertise` | Server | Address that others use to reach it. Default: the host name |
| `worker.coordinators` | Worker | `host:port` that the worker dials first. Required |

So the advertised address must resolve and route from every worker. It must also resolve on the host of a separate `dagu scheduler` or `dagu server`, and of CLI commands that send runs to workers. `start-all` reaches its own coordinator directly.

## Ports

| Port | Default | Who connects | Purpose |
| --- | --- | --- | --- |
| Coordinator gRPC | `50055` | Workers, the scheduler, the UI, CLI commands | Tasks, heartbeats, status, logs, artifacts, DAG state |
| Coordinator health | `8091` | Probes | `GET /health` of a `dagu coordinator` process. `start-all` does not serve it. |
| Worker health | `8092` | Probes | `GET /health` and `GET /ready` of a worker |
| UI and API | `8080` | Browsers and API clients | Not used by workers |

- Point workers only at the gRPC port, never at a health port.
- The coordinator's health server listens on every interface, whatever `coordinator.host` says. `--coordinator.health-port=0` turns it off, and `--worker.health-port=0` turns off the worker's.
- `dagu server --tunnel` publishes the UI and the API only, not the coordinator.

## Related Pages

- [Add and Remove Workers](./workers/add-and-remove): the next step
- [Transport Security](./transport-security): how the connection is encrypted
- <a id="troubleshooting"></a>[Troubleshooting](./troubleshooting): when a worker cannot connect
