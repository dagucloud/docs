---
description: Connect Dagu to a local, remote, or socket-mounted Docker daemon to run harness agent CLIs in containers, and check that it works.
---

# Harness Sandbox with Docker

Docker is the default runtime for harness containers. Dagu talks to the Docker Engine API directly, so the worker needs a reachable daemon but not the `docker` CLI.

The same connection serves root and step `container:`, `docker.run`, and containerized `harness.run`. For what the agent sees inside the container, see [Run Agents in a Container](./).

## Requirements

- The Dagu process that runs the step can reach a Docker daemon. That is the server, scheduler, or worker, not your shell. In a distributed setup, every worker that runs container steps needs access.
- A [runner image](./images) with the agent CLI installed.

## Connect to the Daemon

| Where Dagu runs | Setup on the Dagu process |
|---|---|
| On a Docker host | Nothing. Dagu uses `/var/run/docker.sock` |
| A daemon on a non-default socket (Colima, rootless Docker) | `DOCKER_HOST=unix:///path/to/docker.sock` |
| A remote daemon | `DOCKER_HOST=tcp://host:2376`, `DOCKER_TLS_VERIFY=1`, and `DOCKER_CERT_PATH` |
| Inside a Docker container | Mount the host socket. See [Run container steps when Dagu runs in Docker](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker) |

Dagu reads the standard Docker client variables from its own process environment:

| Variable | Purpose |
|---|---|
| `DOCKER_HOST` | Daemon endpoint, a Unix socket or `tcp://` address |
| `DOCKER_TLS_VERIFY` | Verify the daemon's TLS certificate |
| `DOCKER_CERT_PATH` | Directory with `ca.pem`, `cert.pem`, and `key.pem` for a TLS daemon |
| `DOCKER_API_VERSION` | Pin the Engine API version |

```sh
DOCKER_HOST=tcp://docker.internal:2376 \
DOCKER_TLS_VERIFY=1 \
DOCKER_CERT_PATH=/etc/dagu/docker-certs \
dagu start-all
```

Dagu does not read `docker context`. If `docker context ls` shows a non-default endpoint, copy it into `DOCKER_HOST`. `DAGU_CONTAINER_RUNTIME` is unset or `docker` for this runtime. Setting these variables in DAG `env:` has no effect.

::: warning
Access to the Docker daemon is root-equivalent on its host. A workflow that can create containers can mount host files or start privileged containers. Give daemon access only to workers that run trusted workflows on an authenticated Dagu server.
:::

## Verify the Setup

This DAG needs no agent or credentials. It runs `sh` from the `alpine` image as a harness provider:

```yaml
harnesses:
  shell:
    binary: sh
    prefix_args: [-c]
    prompt_mode: arg

steps:
  - id: smoke
    action: harness.run
    container:
      image: alpine:3.20
      working_dir: /tmp
    with:
      provider: shell
      prompt: echo "sandbox ok on Alpine $(cat /etc/alpine-release)"
```

```sh
dagu start smoke.yaml
```

The step succeeds and its stdout shows `sandbox ok on Alpine 3.20.x`. Next, check that the agent is installed with the [runner image smoke test](./images#smoke-test).

## When Dagu Runs in Docker

With the host socket mounted, the host daemon creates the agent container as a sibling of the Dagu container.

- Bind-mount sources are paths on the host, not inside the Dagu container. Mount repositories into the Dagu container at the same path they have on the host, or use named volumes.
- The agent container does not need the Docker socket unless the agent itself manages containers.

## Troubleshooting

| Symptom | Check |
|---|---|
| `Cannot connect to the Docker daemon` | The Dagu process user can open the socket, or `DOCKER_HOST` points to a running daemon |
| Works in your shell but not in Dagu | Your shell uses a `docker context` or variables that the Dagu service does not have |
| The run uses Podman | `DAGU_CONTAINER_RUNTIME=podman` is set on the Dagu process |
| Image not found | Image name, registry login, and [`pull_policy`](/writing-workflows/container#configuration-reference) |
| `harness: failed to initialize container client` | Daemon address, TLS variables, and API version |
| Agent binary not found | The image has the agent CLI on `PATH`. See [Runner Images](./images) |
| Permission denied in `/workspace` | Volume mode (`ro`), `container.user`, and file ownership on the host |
