---
description: Run Dagu on one machine, on temporary workers created for each run, or on long-running distributed workers. Compare the three and how Dagu Cloud fits each.
---

# Deployment Models

Dagu can run on one machine, on temporary workers that your platform creates for each run, or on workers that you keep running. You host all three yourself, and the same workflow YAML runs on any of them. Start with a single server, and add workers when one machine is not enough.

## Choose a Model {#choosing-a-topology}

| You need | Model | What you run |
| --- | --- | --- |
| To try Dagu, or run scheduled work on one host | [Single server](#single-server) | `dagu start-all` |
| A new container or job for each run, and nothing running between runs | [Temporary workers](#temporary-workers) | A server, plus `dagu start` in each job that your platform launches |
| Steps on other machines that stay on, such as Docker hosts, hosts in a private network, or hosts near the data | [Distributed workers](#distributed-workers) | A server with a coordinator, plus `dagu worker` on each host |
| Scheduling that survives the loss of one host | Any of these, with a [standby scheduler](/server-admin/deployment/high-availability) | A second scheduler on shared storage |

## Single Server {#single-server}

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/single-server-portrait.svg" width="480" height="610">
  <img src="/deployment-models/single-server.svg" width="720" height="450" alt="Single server: one machine runs dagu start-all; the Dagu server runs your steps and writes DAGs, run history, and logs to local files." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

`dagu start-all` runs the UI, the scheduler, and every run in one place. Workflow files (DAGs), history, and logs stay in local files on that machine.

## Temporary Workers {#temporary-workers}

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/temporary-workers-portrait.svg" width="480" height="712">
  <img src="/deployment-models/temporary-workers.svg" width="720" height="450" alt="Temporary workers: your launcher starts a temporary worker that runs dagu start and writes state to a shared volume; the always-on Dagu server reads the same volume, with no network path between the two." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

Your platform creates a container or job for each run. It runs the `dagu` binary on a volume shared with the Dagu server, then exits:

```bash
dagu start etl.yaml
dagu retry --run-id="$RUN_ID" etl
```

The temporary worker and the server share only the volume, and need no network connection to each other. Status, history, and logs appear in the UI because both sides read and write the same files. Between runs, no worker is up. For more capacity, start more jobs.

Any launcher that can start a container with the volume attached works: Cloud Run Jobs, AWS Batch, Azure Container Apps Jobs, Kubernetes Jobs, Nomad, Slurm, a CI job, or a cron or systemd timer on a host that mounts the volume.

- **DAG files.** Keep them on the shared volume under `paths.dags_dir`, so the UI shows and edits the same files that the launcher runs.
- **Schedules.** `schedule:` and queues take effect only where a `dagu scheduler` runs. In this model, the launcher decides when runs start.
- **No duplicate runs.** Pass the launcher's job ID as `--run-id`. `dagu start` refuses an ID that already exists, so a restarted Kubernetes Job or a rerun CI build cannot run the DAG a second time. To rerun it on purpose, use `dagu retry --run-id`.
- **Parallel runs.** Each run has its own ID and directory, so runs do not block each other.

## Distributed Workers {#distributed-workers}

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/distributed-workers-portrait.svg" width="480" height="648">
  <img src="/deployment-models/distributed-workers.svg" width="720" height="450" alt="Distributed workers: workers on your hosts poll the coordinator in the Dagu server over outbound gRPC, so they need no inbound port; the server writes status, logs, and artifacts to Dagu data." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

A `dagu worker` process runs on each host and stays up between runs. Workers ask the coordinator, a part of the Dagu server, for runs that match their labels, and send status, logs, and artifacts back. The coordinator writes what they report into the server's data, so workers need no access to the server's files. They connect out over gRPC and need no inbound port.

Use workers for:

- Docker steps on dedicated hosts
- Steps that need a private network or private API
- Tools that take long to install, and should stay installed between runs
- Steps that must run near their data or secrets
- Spreading heavy work across several hosts

A DAG picks workers with `worker_selector`. See [Distributed Execution](/server-admin/distributed/) to set up the coordinator and workers.

## Watch Your Servers From One Place {#where-the-control-plane-runs}

A control plane shows your servers together and sends alerts when a workflow fails, misses its deadline, or a server stops reporting. Independent servers, such as one per site, appear side by side. It is optional: servers also run without one.

- **Dagu Cloud** runs at `console.dagu.sh`, and your servers connect out to it. Connect them to the same workspace to see them together. It comes with free monitoring, Team, and Pro. See [Dagu Cloud](/overview/dagu-cloud).
- **A [Private Control Plane](/server-admin/deployment/closed-network#private-control-plane)** runs inside your network, and nothing connects to Dagu Cloud. It is available on request, under an Enterprise agreement.

## Dagu Cloud With Each Model {#monitoring-across-topologies}

Servers of every model can report to [Dagu Console](/overview/console-monitoring), the web app of Dagu Cloud.

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/console-monitoring-portrait.svg" width="480" height="804">
  <img src="/deployment-models/console-monitoring.svg" width="720" height="450" alt="Monitoring with Dagu Console: three servers, one per topology, report metadata to Dagu Console over outbound HTTPS; Dagu Console shows them together and emails you when a workflow fails or a server goes silent, while logs, outputs, and secrets stay on each server." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

A server reads the runs to report from its event store: the files where Dagu records what happens to each run, in `logs/admin/events` by default.

| Model | Runs reported to Dagu Console | Where runs from public webhooks and remote calls execute |
| --- | --- | --- |
| Single server | Every top-level run | On the server |
| Temporary workers | Runs whose events reach the server's event store. Put `logs/admin/events` on the shared volume, not only the data directory. | On the host that runs the scheduler. The launcher starts only its own runs. |
| Distributed workers | Every top-level run. A standalone `dagu coordinator` must use the server's event store directory. | Where the DAG's `worker_selector` routes them |

- **Sub-DAG runs** are reported as part of the top-level run that called them, not on their own.
- **Workers** never report or connect to Dagu Cloud. On a paid plan, the server reports its distributed workers from their heartbeats.
- **Public webhook URLs** need a running scheduler, because the active scheduler holds [their connection](/server-admin/authentication/public-webhook-urls). `dagu server` or `dagu start-all` sends the monitoring reports and holds the Remote MCP connection.
- **Several server processes** each open a [Remote MCP](/overview/cloud-remote-access) connection. Calls go to the one heard from most recently, so restarting one process does not interrupt Remote MCP.

The processes that connect need outbound HTTPS to `console.dagu.sh` and `relay.dagu.sh`. [Security and Data Flow](/overview/security) lists what each connection carries.

## Related

- [Architecture](/overview/architecture): the processes and files behind each model
- [Deploy Dagu](/server-admin/deployment/): service, Docker, Kubernetes, and cloud guides
- [Workers](/server-admin/distributed/workers/): worker deployment in detail
- [Plans and Licenses](/overview/self-host-license): Community, Team, and Pro
