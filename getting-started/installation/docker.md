---
description: Run Dagu with Docker or Docker Compose, keep workflows and history on a volume, and give container steps access to the host Docker daemon.
---

# Install with Docker

The `ghcr.io/dagucloud/dagu` image runs `dagu start-all`: the UI, the scheduler, and the coordinator in one container. Mount a volume at `/var/lib/dagu` to keep workflows, history, and logs across restarts.

## Requirements

- Docker Engine or Docker Desktop. Images are published for `linux/amd64`, `linux/arm64`, and `linux/arm/v7`.
- Port 8080 free on the host

## Install

::: code-group

```bash [docker run]
docker run -d --name dagu \
  -p 8080:8080 \
  -e DAGU_TZ=America/New_York \
  -v ~/.dagu:/var/lib/dagu \
  ghcr.io/dagucloud/dagu:latest
```

```yaml [compose.yaml]
services:
  dagu:
    image: ghcr.io/dagucloud/dagu:latest
    ports:
      - "8080:8080"
    environment:
      - DAGU_TZ=America/New_York
    volumes:
      - dagu:/var/lib/dagu
volumes:
  dagu: {}
```

:::

Set `DAGU_TZ` to your time zone. Without it, a schedule for 02:00 runs at 02:00 UTC.

With Compose, start it with `docker compose up -d`. Open <http://localhost:8080> and create the admin account on the first visit. Put workflow files in `dags/` inside the volume (`~/.dagu/dags/` in the `docker run` example), or create them in the UI.

The image sets these defaults:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DAGU_HOME` | `/var/lib/dagu` | Workflows, history, and logs. Mount the volume here. |
| `DAGU_HOST`, `DAGU_PORT` | `0.0.0.0`, `8080` | UI address inside the container |
| `DAGU_TZ` | `Etc/UTC` | Time zone for schedules and timestamps |
| `PUID`, `PGID` | `1000`, `1000` | User and group that own the files in `DAGU_HOME` |

## Verify

```bash
docker exec dagu dagu version
```

```text
2.32.0
```

Run other CLI commands as the image's `dagu` user, so files they write keep the right owner: `docker exec -u dagu dagu dagu start hello`. To control the server from your own machine instead, add it as a [remote context](/getting-started/cli#remote-contexts).

## Run Container Steps When Dagu Runs in Docker

Steps with `container:`, `action: docker.run`, or a containerized `harness.run` need a Docker daemon. Mount the host socket so Dagu creates sibling containers through the host engine:

::: code-group

```bash [docker run]
docker run -d --name dagu \
  -p 8080:8080 \
  -e DAGU_TZ=America/New_York \
  -v dagu-data:/var/lib/dagu \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --user 0:0 \
  --entrypoint /usr/local/bin/tini \
  ghcr.io/dagucloud/dagu:latest \
  -g -- dagu start-all
```

```yaml [compose.yaml]
services:
  dagu:
    image: ghcr.io/dagucloud/dagu:latest
    ports:
      - "8080:8080"
    environment:
      - DAGU_TZ=America/New_York
    volumes:
      - dagu-data:/var/lib/dagu
      - /var/run/docker.sock:/var/run/docker.sock
    entrypoint: ["/usr/local/bin/tini", "-g", "--"]
    command: ["dagu", "start-all"]
    user: "0:0"
volumes:
  dagu-data: {}
```

:::

Both skip the image's `/entrypoint.sh` and run Dagu as root, so the socket works whatever group owns it. `tini` stays PID 1 to forward signals and reap processes. The named volume avoids root-owned files in a host directory; keep your existing data mount when you convert an installation.

For a remote daemon, leave out the socket mount and set `DOCKER_HOST` (and any Docker TLS variables) on the container. In a distributed setup, give every worker that runs container steps its own daemon access. See [Docker and Podman](/writing-workflows/container-runtime).

::: warning Security
Mounting `/var/run/docker.sock` gives workflows control of the host Docker daemon, including mounting host files and starting privileged containers. Use it only for trusted workflows on a server with authentication turned on.
:::

## Image Tags

| Tag | Contents |
| --- | --- |
| `latest`, `<version>` | Ubuntu-based image, latest or a specific release such as `2.32.0` |
| `alpine`, `<version>-alpine` | Alpine-based image |
| `dev`, `<version>-dev` | Adds compilers, SDKs, common CLI tools, and Chromium for [browser steps](/step-types/browser) |

See [Docker Images](/server-admin/deployment/docker-images) for every tag and its run options.

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). For production Compose files, see [Docker Compose](/server-admin/deployment/docker-compose).
