---
description: Run Dagu with Docker Compose from one compose.yaml, with a named volume for data and a host directory for DAG files.
---

# Docker Compose

Keep the Dagu container's settings in one `compose.yaml`. This page runs a single `dagu start-all` service with a named volume for its data and a host directory for DAG files you edit.

## Prerequisites

- Docker Compose v2 (`docker compose`).
- A [Dagu image tag](./docker-images#tags). The example pins `2.28.1`.

## Start

1. Create a directory for the stack, with `dags` and `namespaces` directories inside it. Creating them yourself keeps them writable; Docker would create a missing one as root.

   ```bash
   mkdir -p dagu/dags dagu/namespaces && cd dagu
   ```

2. Save this as `compose.yaml`. Set `PUID` and `PGID` to the output of `id -u` and `id -g`, so you and Dagu can both edit the files in `dags` and `namespaces`:

   ```yaml
   services:
     dagu:
       image: ghcr.io/dagucloud/dagu:2.28.1
       restart: unless-stopped
       ports:
         - "127.0.0.1:8080:8080"
       environment:
         - PUID=1000
         - PGID=1000
         - DAGU_TZ=UTC
       volumes:
         - dagu-data:/var/lib/dagu
         - ./dags:/var/lib/dagu/dags
         - ./namespaces:/var/lib/dagu/namespaces

   volumes:
     dagu-data: {}
   ```

3. Start it:

   ```bash
   docker compose up -d
   ```

4. Open `http://localhost:8080` and create the first admin account.

The image's entrypoint keeps Tini as PID 1 and applies `PUID` and `PGID`. To run another command, change only `command:`; see [Entrypoint and Process Reaping](./docker-images#entrypoint-and-process-reaping).

## Verify

```bash
docker compose ps
curl -fsS http://127.0.0.1:8080/api/v1/health
```

The health check answers `{"status":"healthy",...}`. New files in `dags` appear on the **Workflows** page of the default namespace. Each other [namespace](/web-ui/namespaces) keeps its DAG files in `namespaces/<name>/`.

## Common Settings

Add these under `environment:`. See [Configuration](/server-admin/configuration) for the rest.

| Variable | Effect |
| --- | --- |
| `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME`, `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD` | Create the admin account at the first start instead of on the setup page. Both are required. |
| `DAGU_TZ` | Time zone for schedules and the UI, such as `America/New_York` |
| `DAGU_BASE_PATH` | Serve the UI under a path such as `/dagu` behind a reverse proxy |
| `DAGU_ACCESS_LOG_MODE` | HTTP access logs, off by default. See [Logging](/server-admin/operations#logging). |
| `DAGU_DEBUG` | More verbose logs. With access logs on, debug mode also logs request headers. |

## Let Runs Finish on Stop

`docker compose down` and an image update stop the container, and with it the DAG runs inside. To let them finish first, set a drain timeout and a longer grace period:

```yaml
services:
  dagu:
    stop_grace_period: 6m
    environment:
      - DAGU_SIGNAL_DRAIN_TIMEOUT=5m
```

A stopping Dagu then starts no new runs and waits up to 5 minutes for running ones. See [Graceful Shutdown](/server-admin/operations#graceful-shutdown).

## Run Container Steps

Workflows that use `container:`, `action: docker.run`, or a containerized `harness.run` need the host's Docker socket. That setup runs Dagu as root and gives workflows control of the host daemon. Follow [Run container steps when Dagu runs in Docker](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker) before you enable it.

## Commands

| Command | Effect |
| --- | --- |
| `docker compose logs -f` | Follow logs |
| `docker compose pull && docker compose up -d` | Upgrade after you change the image tag |
| `docker compose down` | Stop and remove the container; the volume stays |
| `docker compose down -v` | Also delete the `dagu-data` volume and every run record in it |

To add workers on other hosts, see [Worker Deployment](/server-admin/distributed/workers/shared-nothing#docker-compose).
