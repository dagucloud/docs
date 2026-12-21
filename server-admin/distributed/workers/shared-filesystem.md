---
description: Move workers that mount the server's data directory to workers that connect only through the coordinator, with invites for TLS.
---

# Migrating Shared-Filesystem Workers

Workers used to mount the server's data directory. Current workers share no storage with the server: they get tasks, profiles, and Dagu-managed secrets from the coordinator, and send status, logs, artifacts, and DAG state back to it over gRPC. This page moves an existing installation to that model. For a new installation, see [Worker Deployment](./shared-nothing).

## What Changes

| | Before | After |
| --- | --- | --- |
| How a worker finds the coordinator | Service registry on the shared volume | `worker.coordinators`, required |
| Server data and DAG directory on the worker | Mounted | Not mounted |
| Files beside a DAG | Read from the shared DAG directory | Declared as [`dependencies`](/writing-workflows/file-dependencies) and sent with the task |
| TLS | From the CA on the shared volume | From an [invite](../transport-security#add-workers-with-invites) and the worker's own certificate |

The server's own processes, the Web UI, scheduler, and coordinator, may still share a volume when they run separately.

## Migration

1. Upgrade every coordinator first, and keep the worker mounts in place while you do.
2. Let workers reach the coordinator, and advertise the address they use:

   ```bash
   dagu coordinator \
     --coordinator.host=0.0.0.0 \
     --coordinator.advertise=coordinator.internal
   ```

3. Declare `dependencies` on steps that read scripts or other files beside their DAG.
4. Drain and stop the existing workers.
5. Start each worker with coordinator addresses and an invite from **Add worker** or `dagu worker invite`. Without the shared volume, the invite is what gives the worker TLS:

   ```bash
   dagu worker \
     --worker.coordinators=coordinator.internal:50055 \
     --worker.invite=<invite> \
     --worker.labels=region=us-east-1
   ```

6. Remove the server data and DAG directory mounts from worker hosts, containers, and pods. Give workers local or ephemeral storage for run files and caches.
7. Keep the coordinator's data directory, `paths.data_dir`, which holds each namespace's [persistent state](/writing-workflows/persistent-state), on persistent storage wherever the coordinator can be replaced.

To use your own certificates instead of invites, see [Your Own Certificates](../transport-security#your-own-certificates).

## Docker Compose

Workers on the same Compose network reach the coordinator by its service name. [Worker Deployment](./shared-nothing#docker-compose) has a complete `compose.yaml` with a reusable invite. Remove the old `dagu-data` mount from the worker service when you switch to it.
