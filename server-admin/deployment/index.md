---
description: Choose where Dagu runs, as a native service, a container, a Helm release, or a cloud VM, and when to add workers or a standby scheduler.
---

# Deployment

Most installations run one `dagu start-all` process. It serves the UI and REST API, runs the scheduler, and executes steps, and it keeps all state in files under one directory, `DAGU_HOME`. Choose where that process runs first, then add workers or a standby scheduler only when you need them.

## Choose a Guide

| You have | Dagu runs as | Guide |
| --- | --- | --- |
| A Linux server | A systemd unit | [Linux systemd](./systemd) |
| A Mac | A launchd LaunchAgent | [macOS Service](./macos) |
| A Windows machine | A Windows service | [Windows Service](./windows) |
| Docker on one host | One container | [Docker](./docker) or [Docker Compose](./docker-compose) |
| A Kubernetes cluster | A Helm release | [Kubernetes (Helm)](./kubernetes) |
| A cloud account and no server yet | A VM or a managed container | [Cloud](./cloud/) |

For containers, read [Docker Images](./docker-images) to choose a tag. To install the binary without a service, see [Installation](/getting-started/installation/).

Every guide above produces the same shape: one process on one machine, with local files.

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/single-server-portrait.svg" width="480" height="610">
  <img src="/deployment-models/single-server.svg" width="720" height="450" alt="Single server: one machine runs dagu start-all; the Dagu server runs your steps and writes DAGs, run history, and logs to local files." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

## Add Capacity or Isolation

| You need | Add | Guide |
| --- | --- | --- |
| Steps on other machines: GPUs, private networks, more CPU | Workers that connect to a coordinator | [Distributed Execution](/server-admin/distributed/) |
| Schedules that survive the loss of one host | A standby scheduler on shared storage | [High Availability](./high-availability) |
| Separate development, staging, and production | One deployment per environment | [Multi-Environment](./multi-environment) |
| No internet access | An offline install and license | [Closed Networks](./closed-network) |
| Central monitoring inside your own network | A [private control plane](./closed-network#private-control-plane), on request under an Enterprise agreement | [Closed Networks](./closed-network) |

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/distributed-workers-portrait.svg" width="480" height="648">
  <img src="/deployment-models/distributed-workers.svg" width="720" height="450" alt="Distributed workers: workers on your hosts poll the coordinator in the Dagu server over outbound gRPC, so they need no inbound port; the server writes status, logs, and artifacts to Dagu data." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

[Deployment Models](/overview/deployment-models) compares a single server, temporary workers, and distributed workers.

## Before Production

- **Version:** pin a release tag or binary version instead of `latest`. See [Docker Images](./docker-images#tags).
- **Authentication:** builtin authentication is on by default, and the first visitor creates the admin account. Create it before exposing the port. See [Authentication](/server-admin/authentication/).
- **TLS:** serve HTTPS from Dagu or a reverse proxy. See [TLS/HTTPS](/server-admin/authentication/tls).
- **Backups:** back up `DAGU_HOME`. See [Backup and Restore](/server-admin/backup-restore).
- **Restarts:** let runs finish when the process stops. See [Graceful Shutdown](/server-admin/operations#graceful-shutdown).
