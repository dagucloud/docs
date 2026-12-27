---
description: Connect Dagu to Docker or Podman for container steps, with a local socket, a rootless one, a remote daemon, or Dagu itself in a container.
---

# Docker and Podman

Dagu runs [`container`](./container), [`docker.run`](/step-types/docker), and [agents in a container](/step-types/harness/container/) on Docker or Podman. It speaks to the API of the daemon, so the host does not need the `docker` or `podman` command.

You configure the connection in the environment of the Dagu process that runs the step: the server, the scheduler, or each worker. `env` in a workflow has no effect on it.

## Docker {#docker}

| Where the daemon is | Set |
| --- | --- |
| On the same host | Nothing. Dagu uses `/var/run/docker.sock` |
| On another socket, as with Colima or rootless Docker | `DOCKER_HOST=unix:///path/to/docker.sock` |
| On another host | `DOCKER_HOST=tcp://host:2376`, `DOCKER_TLS_VERIFY=1`, and `DOCKER_CERT_PATH`, the folder with `ca.pem`, `cert.pem`, and `key.pem` |

`DOCKER_API_VERSION` pins the version of the API.

Dagu does not read `docker context`. When `docker context ls` shows another endpoint than the default, copy it to `DOCKER_HOST`.

::: warning Access to the daemon is root on its host
A workflow that can create a container can mount any folder of the host. Give the daemon only to workers whose workflows you trust, and turn on [authentication](/server-admin/authentication/) for the server.
:::

## Podman {#podman}

Turn on the socket of Podman, and point Dagu to it:

::: code-group

```sh [Linux]
sudo systemctl enable --now podman.socket

export DAGU_CONTAINER_RUNTIME=podman
```

```sh [Linux, rootless]
systemctl --user enable --now podman.socket
loginctl enable-linger "$USER"   # keeps the socket after you log out

export DAGU_CONTAINER_RUNTIME=podman
export DAGU_PODMAN_HOST="unix:///run/user/$(id -u)/podman/podman.sock"
```

```sh [macOS]
podman machine start

export DAGU_CONTAINER_RUNTIME=podman
export DAGU_PODMAN_HOST="unix://$(podman machine inspect --format '{{ .ConnectionInfo.PodmanSocket.Path }}')"
```

:::

Then start Dagu from that shell. For a systemd service, put the variables into its unit.

- Without `DAGU_PODMAN_HOST`, Dagu uses `unix:///run/podman/podman.sock`.
- With `DAGU_CONTAINER_RUNTIME=podman`, Dagu ignores `DOCKER_HOST` and the TLS variables of Docker.
- On macOS, the path of the socket changes when you create the machine again.
- Podman and Docker have separate image stores.

## Check the Connection {#verify-the-setup}

```yaml
steps:
  - id: check
    container:
      image: alpine:3
    run: cat /etc/alpine-release
```

The step prints the version of Alpine.

## When Dagu Runs in a Container {#dagu-in-a-container}

Mount the socket of the host into the container of Dagu. For Docker, see [Run container steps when Dagu runs in Docker](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker). For Podman:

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
    command: ["dagu", "start-all"]
```

The containers of steps then run beside the one of Dagu, on the host. A path in `volumes` is therefore a path of the host. Mount a project into the container of Dagu at the path that it has on the host, or use a named volume.

## Troubleshooting {#troubleshooting}

| Symptom | Check |
| --- | --- |
| `Cannot connect to the Docker daemon` | The daemon runs, and the user of Dagu can open its socket. With Podman, the message names Docker too |
| It works in your shell, but not in Dagu | Your shell uses a `docker context`, or variables that the Dagu process does not have |
| The step uses the wrong runtime | `DAGU_CONTAINER_RUNTIME` of the Dagu process, not of the workflow |
| `invalid DAGU_CONTAINER_RUNTIME` | The value is `docker` or `podman` |
| The image is not found | Its name, the [login of the registry](./container#private-registries), and [`pull_policy`](./container#configuration-reference). An image that you built with Docker is not in Podman's store |
