---
description: Run harness agent CLIs in Podman containers through Podman's Docker-compatible socket on rootful Linux, rootless Linux, or macOS.
---

# Harness Sandbox with Podman

Dagu runs containers with Podman through Podman's Docker-compatible API socket. Use it when hosts already run Podman, or when agent containers should run rootless.

The DAG YAML is the same as for Docker. Two variables on the Dagu process select Podman for root and step `container:`, `docker.run`, and containerized `harness.run`. For what the agent sees inside the container, see [Run Agents in a Container](./).

## Configure Dagu

Set these on the Dagu server, scheduler, or worker that runs the step:

| Variable | Required | Value |
|---|---|---|
| `DAGU_CONTAINER_RUNTIME` | Yes | `podman` (`docker` or unset selects Docker) |
| `DAGU_PODMAN_HOST` | When the socket is not the default | Socket URL. Default: `unix:///run/podman/podman.sock` |

```sh
DAGU_CONTAINER_RUNTIME=podman \
DAGU_PODMAN_HOST=unix:///run/user/1000/podman/podman.sock \
dagu start-all
```

- These are process settings. A DAG or step `env:` cannot switch the runtime or the socket.
- In Podman mode, `DOCKER_HOST` and the Docker TLS variables are ignored, so a leftover Docker setting cannot redirect the run.
- For a systemd service, put the variables in the unit or its environment file.

## Enable the Socket

::: code-group

```sh [Linux rootful]
sudo systemctl enable --now podman.socket
# Socket: unix:///run/podman/podman.sock (the default, so DAGU_PODMAN_HOST is optional)
```

```sh [Linux rootless]
systemctl --user enable --now podman.socket
loginctl enable-linger "$USER"   # keep the socket after logout
# Socket: unix:///run/user/<uid>/podman/podman.sock
export DAGU_PODMAN_HOST="unix:///run/user/$(id -u)/podman/podman.sock"
```

```sh [macOS]
podman machine start
podman machine inspect --format '{{ .ConnectionInfo.PodmanSocket.Path }}'
# Prints /var/folders/.../podman-machine-default-api.sock
export DAGU_PODMAN_HOST="unix://$(podman machine inspect --format '{{ .ConnectionInfo.PodmanSocket.Path }}')"
```

:::

On macOS the socket path belongs to the user session and changes when the machine is recreated. Update `DAGU_PODMAN_HOST` before starting Dagu.

## Verify the Setup

Check that the Dagu user can reach the socket:

```sh
podman --url "$DAGU_PODMAN_HOST" ps
```

Then run the [smoke test DAG](./docker#verify-the-setup) from the Docker page. The DAG is identical for both runtimes.

## Images

Podman and Docker keep separate image stores. Build or pull the runner image into Podman, for example `podman build -t dagu-claude-runner:local .`, or let [`pull_policy`](/writing-workflows/container#configuration-reference) pull it from a registry.

## When Dagu Runs in a Container

Mount the Podman socket into the Dagu container, and set `DAGU_PODMAN_HOST` to the path inside that container:

```yaml
services:
  dagu:
    image: ghcr.io/dagucloud/dagu:latest
    ports:
      - "8080:8080"
    volumes:
      - /run/user/1000/podman/podman.sock:/run/podman/podman.sock
      - ./dags:/var/lib/dagu/dags
    environment:
      DAGU_CONTAINER_RUNTIME: podman
      DAGU_PODMAN_HOST: unix:///run/podman/podman.sock
    command: ["dagu", "start-all"]
```

The Dagu process inside the container must be allowed to open the socket. Bind-mount sources in DAGs are paths on the host, not inside the Dagu container.

## Troubleshooting

| Symptom | Check |
|---|---|
| `Cannot connect to the Docker daemon at unix:///...podman.sock` | The socket unit is running, and `DAGU_PODMAN_HOST` matches it. The message names Docker because Podman serves the Docker API |
| Connection refused on macOS | `podman machine start` ran, and the socket path is current |
| Permission denied on the socket | The Dagu process user owns or can read the socket |
| Run still uses Docker | `DAGU_CONTAINER_RUNTIME=podman` is set on the Dagu process, not in DAG YAML |
| `invalid DAGU_CONTAINER_RUNTIME` | The value is `docker` or `podman` |
| Image not known | The image is in Podman's store, or `pull_policy` allows a pull |
| Agent binary not found | The image has the agent CLI on `PATH`. See [Runner Images](./images) |
