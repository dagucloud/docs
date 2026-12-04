---
description: Run Dagu on one machine, on temporary workers created for each run, or on long-running distributed workers. Compare the three and how Dagu Cloud fits each.
---

# Deployment Models

Dagu runs on one machine, on temporary workers your platform creates for each run, or on workers you keep running. All three are self-hosted, and the same workflow YAML runs on any of them.

## Choosing a Topology

| You need | Topology | What you run |
| --- | --- | --- |
| To try Dagu, or run scheduled work on one host | [Single server](#single-server) | `dagu start-all` |
| Fresh compute for each run, and none held between jobs | [Temporary workers](#temporary-workers) | A server, plus `dagu start` in each job your platform launches |
| Steps on hosts you keep running: Docker hosts, private networks, data-local machines | [Distributed workers](#distributed-workers) | A server with a coordinator, plus `dagu worker` on each host |
| Scheduling that survives the loss of one host | Any of these, with a [standby scheduler](/server-admin/deployment/high-availability) | A second scheduler on shared storage |

## Single Server {#single-server}

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/single-server-portrait.svg" width="480" height="610">
  <img src="/deployment-models/single-server.svg" width="720" height="450" alt="Single server: one machine runs dagu start-all; the Dagu server runs your steps and writes DAGs, run history, and logs to local files." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

`dagu start-all` runs the Web UI, the scheduler, and every run in one place. DAGs, history, and logs stay in local files on that machine. Use this model when one machine is enough.

## Temporary Workers {#temporary-workers}

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/temporary-workers-portrait.svg" width="480" height="712">
  <img src="/deployment-models/temporary-workers.svg" width="720" height="450" alt="Temporary workers: your launcher starts a temporary worker that runs dagu start and writes state to a shared volume; the always-on Dagu server reads the same volume, with no network path between the two." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

Your platform creates a container or job for each run. It runs the binary against a volume shared with the Dagu server, then exits:

```bash
dagu start etl.yaml
dagu retry --run-id="$RUN_ID" etl
```

The temporary worker and the server share the volume and nothing else: no coordinator, no gRPC, no network path. Status, history, and logs appear in the Web UI because both sides read and write the same files. Capacity drops to zero between jobs and grows by starting more of them.

Any launcher that can start a container with the volume attached works: Cloud Run Jobs, AWS Batch, Azure Container Apps Jobs, Kubernetes Jobs, Nomad, Slurm, a CI job, or a cron or systemd timer on a host that mounts the volume.

- **Run IDs.** Each run has its own ID and directory, so separate runs never contend. `dagu start` refuses an ID that already exists, so pass the launcher's job ID as `--run-id`: a restarted Kubernetes Job or a rerun CI build cannot create a duplicate. Rerun a run with `dagu retry --run-id`.
- **Scheduling.** `schedule:` and queues take effect only where a `dagu scheduler` runs. In this model the launcher decides when runs start.
- **Definitions.** Keep DAG files on the shared volume under `paths.dags_dir`, so the Web UI shows and edits the same files the launcher runs.

## Distributed Workers {#distributed-workers}

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/distributed-workers-portrait.svg" width="480" height="648">
  <img src="/deployment-models/distributed-workers.svg" width="720" height="450" alt="Distributed workers: workers on your hosts poll the coordinator in the Dagu server over outbound gRPC, so they need no inbound port; the server writes status, logs, and artifacts to Dagu data." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

A `dagu worker` process runs on each execution host and stays up between runs. Workers connect out to the coordinator over gRPC, poll for runs that match their labels, and send status, logs, and artifacts back. Workers need no inbound port and no access to the server's files; the coordinator writes what they report into the server's data.

Use workers for:

- Docker steps on dedicated hosts
- Steps that need a private network or private API
- Custom toolchains kept warm between runs
- Steps that must run near their data or secrets
- Spreading heavy work across several hosts

A DAG picks workers with `worker_selector`. See [Distributed Execution](/server-admin/distributed/) to set up the coordinator and workers.

## Where the Control Plane Runs

| Option | Where it runs | Availability |
| --- | --- | --- |
| None | Servers run without a control plane. | Community |
| Dagu Cloud | `console.dagu.sh`. Servers connect out. | Free monitoring, Team, and Pro |
| [Private Control Plane](/server-admin/deployment/closed-network#private-control-plane) | Inside your network. Nothing connects to Dagu Cloud. | On request, under an Enterprise agreement |

## Dagu Cloud Across Topologies {#monitoring-across-topologies}

Every topology can report to [Dagu Console](/overview/console-monitoring), which shows your servers together and sends alerts when a workflow fails, misses its deadline, or a server stops reporting. Independent servers, such as one per site, connect to the same workspace and appear side by side.

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/console-monitoring-portrait.svg" width="480" height="804">
  <img src="/deployment-models/console-monitoring.svg" width="720" height="450" alt="Monitoring with Dagu Console: three servers, one per topology, report metadata to Dagu Console over outbound HTTPS; Dagu Console shows them together and emails you when a workflow fails or a server goes silent, while logs, outputs, and secrets stay on each server." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

| Topology | Runs reported to Dagu Console | Where runs from public webhooks and remote calls execute |
| --- | --- | --- |
| Single server | Every top-level run | On the server |
| Temporary workers | Runs whose events reach the server's event store. Put `logs/admin/events` on the shared volume, not only the data directory. | On the host that runs the scheduler. The launcher starts only its own runs. |
| Distributed workers | Every top-level run. A standalone `dagu coordinator` must use the server's event store directory. | Where the DAG's `worker_selector` routes them |

- **Who connects.** `dagu server` or `dagu start-all` sends monitoring reports and holds the [remote access](/overview/cloud-remote-access) connection. The scheduler that holds the scheduler lock holds the [public webhook URL](/server-admin/authentication/public-webhook-urls) connection, so public URLs need a running scheduler.
- **Workers need nothing extra.** Workers never report or connect to Dagu Cloud. On a paid plan, the server reports its distributed workers from their heartbeats.
- **Sub-DAG runs** are reported as part of their top-level run, not on their own.
- **Several replicas.** Each process that serves the Web UI opens its own remote-access connection, and calls go to the one heard from most recently, so a replica restart does not drop remote access.

The processes that connect need outbound HTTPS to `console.dagu.sh` and `relay.dagu.sh`. [Security and Data Flow](/overview/security) lists what each connection carries.

## Related

- [Architecture](/overview/architecture): the processes and files behind each topology
- [Deploy Dagu](/server-admin/deployment/): service, Docker, Kubernetes, and cloud guides
- [Workers](/server-admin/distributed/workers/): worker deployment in detail
- [Plans and Licenses](/overview/self-host-license): Community, Team, and Pro
