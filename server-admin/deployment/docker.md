---
description: Run Dagu as one Docker container with a named volume for its data, then verify, configure, and upgrade it.
---

# Docker

Run Dagu as one container on a host you control. The container runs the Web UI, scheduler, and executor, and a named volume keeps its data across restarts and upgrades. To keep the settings in a file, use [Docker Compose](./docker-compose) instead.

## Prerequisites

- Docker Engine on Linux, or Docker Desktop.
- A [Dagu image tag](./docker-images#tags). The examples pin `2.28.1`.

## Start the Container

1. Start Dagu on `localhost` only:

   ```bash
   docker run -d \
     --name dagu \
     --restart unless-stopped \
     -p 127.0.0.1:8080:8080 \
     -v dagu-data:/var/lib/dagu \
     ghcr.io/dagucloud/dagu:2.28.1
   ```

2. Open `http://localhost:8080` and create the first admin account.

Builtin authentication is on by default, and the first visitor creates the admin account. Create it before you publish the port on another interface.

## Verify

```bash
docker ps --filter name=dagu
curl -fsS http://127.0.0.1:8080/api/v1/health
```

```json
{"status":"healthy","timestamp":"2026-12-04T06:23:35.302Z","uptime":12,"version":"2.28.1"}
```

## Configure

Add options to the `docker run` command. Most settings have a `DAGU_*` environment variable; see [Configuration](/server-admin/configuration).

| To | Add |
| --- | --- |
| Create the admin account at the first start, without the setup page | `-e DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME=admin -e DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD='<strong-password>'` |
| Edit DAG files from the host | `-v "$PWD/dags:/var/lib/dagu/dags" -v "$PWD/namespaces:/var/lib/dagu/namespaces"`, on directories that UID `1000` can write. `namespaces` holds the DAG files of each [namespace](/web-ui/namespaces) other than the default one |
| Schedule in a time zone other than UTC | `-e DAGU_TZ=America/New_York` |
| Let running DAG runs finish when the container stops | `-e DAGU_SIGNAL_DRAIN_TIMEOUT=5m --stop-timeout 360` |
| Run container steps | The [socket setup](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker), which runs Dagu as root |

`docker stop` waits 10 seconds by default before it kills the container. Keep `--stop-timeout` longer than the drain so runs can finish; see [Graceful Shutdown](/server-admin/operations#graceful-shutdown).

## Expose It Beyond Localhost

Publish the port on another interface only behind TLS, for example a reverse proxy that terminates HTTPS and forwards to `127.0.0.1:8080`. See [TLS/HTTPS](/server-admin/authentication/tls). Also:

- Keep `terminal.enabled` off unless the server is tightly controlled.
- Give automation [API keys](/server-admin/authentication/api-keys) instead of shared passwords.
- Limit who can edit DAGs when the server should run reviewed workflows only. See [Builtin Auth (RBAC)](/server-admin/authentication/builtin).

## Manage the Container

```bash
docker logs -f dagu    # Follow logs
docker stop dagu       # Stop
docker start dagu      # Start again
```

To upgrade, replace the container and keep the volume:

```bash
docker pull ghcr.io/dagucloud/dagu:<new-version>
docker rm -f dagu
# Run the same docker run command with the new tag.
```

See [Upgrades](/server-admin/upgrades) for version notes, and [Backup and Restore](/server-admin/backup-restore) to back up the `dagu-data` volume.
