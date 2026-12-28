---
description: Run every step of a DAG in one Docker container, exec into a running container, or give a single step its own container with the container field.
---

# Container

The `container` field runs `run:` steps inside a Docker container. Set it on the DAG to run every step in one shared container, or on a step to give that step its own container. For Docker Engine options such as privileged mode, use the [`docker.run` action](/step-types/docker).

```yaml
container:
  image: python:3.13

steps:
  - id: install
    run: pip install pandas

  - id: process
    depends: [install]
    run: python process.py
```

Both steps run in the same container, so `process` sees the packages `install` added. Dagu removes the container when the run ends.

::: warning Docker daemon required
Dagu must reach a Docker-compatible daemon. When Dagu itself runs in Docker, [mount the host Docker socket](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker). For remote daemons and Podman, see [Docker and Podman](./container-runtime).
:::

## How a DAG-Level Container Runs

```mermaid
flowchart LR
    S[Pull image and<br/>start container] --> R[Wait until ready]
    R --> E[docker exec<br/>each step]
    E --> X[Remove container]
```

Dagu starts one container per run, keeps it alive, and runs each step in it with `docker exec`. Step commands do not go through the image's `ENTRYPOINT` and `CMD`. When a command needs the entrypoint script of the image, call the script in the step, such as `run: my-entrypoint send-emails`. To run the entrypoint as the container's main process, see [Startup and Readiness](#startup-modes).

| You write | Where the steps run |
|---|---|
| `container: {image: ...}` on the DAG | All steps share one new container |
| `container: ...` on a step | That step has [its own container](#step-level-container), instead of the one of the DAG |
| `container: my-app` or `{exec: my-app}` | In a container that [already runs](#exec-mode-use-existing-container) |

## Mount Files

```yaml
working_dir: .

container:
  image: node:24
  volumes:
    - ./src:/app
    - ./data:/data:ro
  working_dir: /app

steps:
  - id: install
    run: npm install

  - id: test
    depends: [install]
    run: npm test
```

Volumes use `source:target[:ro|rw]`.

- **Relative sources** resolve from the DAG `working_dir`. Without it, they resolve from the per-run work directory, so set `working_dir: .` to mount files stored beside the DAG file.
- **Named volumes**: a source that is not path-like, such as `cache:/cache`, is a Docker named volume.
- **Variables**: `$VAR` and `${VAR}` work in the source only, and read the environment of the Dagu process. When a variable is missing, the step or run fails before Dagu calls Docker. Dagu does not replace variables in the target or the mode.

## Environment Variables

`env` sets variables inside the container:

```yaml
container:
  image: postgres:16
  env:
    - POSTGRES_DB=myapp
    - PGUSER=postgres

steps:
  - id: wait_for_db
    run: pg_isready
    retry_policy:
      limit: 10
      interval_sec: 3
```

### Environment Files

`env_file` loads one or more dotenv files into the container:

```yaml
container:
  image: postgres:16
  env_file:
    - .env.postgres
    - .env.local
  env:
    - POSTGRES_DB=myapp

steps:
  - id: check
    run: pg_isready -U postgres
```

- **Precedence**: later files override earlier ones, and `env` overrides both. Step `env` values rank below them.
- **Lookup**: relative paths are searched in the working directory, then in the DAG file's directory. `~` and absolute paths work, and `${env.NAME}` in a path resolves before reading.
- **Syntax**: the same dotenv syntax as top-level [`dotenv`](/writing-workflows/secrets/dotenv), not Docker's `--env-file` format. Quotes are removed, `$VAR` expands from earlier lines of the same file, and single-quoted values stay literal. Dagu references such as `${params.*}` inside a file are not resolved.
- **Errors**: a missing or unreadable file fails the step, or the run for a DAG-level container.
- **Location**: files are read on the host that runs the step. On a distributed worker, the file must exist on the worker.

File variables are also available to Dagu references in the step, such as `${NAME}` in `run`. Top-level `dotenv` loads variables into the whole DAG; `env_file` loads them only into the container.

## Shell Commands

Without `shell`, no shell reads a step command, so pipes, `&&`, redirects, and `*` do not work. Set `shell` once to wrap every step command:

```yaml
container:
  image: alpine:3
  shell: ["/bin/sh", "-c"]

steps:
  - id: unique_ids
    run: cut -d',' -f2 data.csv | sort | uniq > unique.txt

  - id: build
    run: mkdir -p build && cd build && cmake ..
```

`shell` is `[shell_path, ...flags]`. Dagu appends the command flag when it is missing:

| Shell | Added flag |
|---|---|
| `sh`, `bash`, `zsh`, and other Unix shells | `-c` |
| `powershell`, `pwsh` | `-Command` |
| `cmd.exe` | `/c` |
| `nix-shell` | `--run` |

For bash strict mode, use `shell: ["/bin/bash", "-o", "errexit", "-o", "pipefail", "-c"]`. `shell` works in image and exec mode and applies to step commands only, not to the container's startup.

## Give One Step Its Own Container {#step-level-container}

A step-level `container` gives one step its own container, created for the step and removed afterwards. It uses the same fields as the DAG-level form and overrides the DAG-level container for that step:

```yaml
working_dir: .

steps:
  - id: build
    container:
      image: node:24
      volumes:
        - ./src:/app
      working_dir: /app
    run: npm run build

  - id: deploy
    depends: [build]
    container:
      image: python:3.13
      env:
        - AWS_DEFAULT_REGION=us-east-1
    run: python deploy.py

  - id: clear_cache
    depends: [deploy]
    container: my-app
    run: php artisan cache:clear
```

To run several commands in one step container, use a list:

```yaml
steps:
  - id: build_and_test
    container:
      image: node:24
    run:
      - npm ci
      - npm test
```

A [`harness.run`](/step-types/harness/container/) step also runs its agent CLI in the DAG-level container, unless it sets its own.

## Private Registries

Set `registry_auths` at the DAG level to pull private images. Save the token under **Profiles & Secrets**, then name it:

```yaml
registry_auths:
  ghcr.io:
    username: my-user
    password: { secret: ci/ghcr-token }

container:
  image: ghcr.io/acme/tools:1.4

steps:
  - id: test
    run: make test
```

The same login applies to `docker.run` and to [sandboxes](/writing-workflows/sandbox/images#private). See [Registry Authentication](/step-types/docker#registry-authentication).

## Use a Running Container (Exec Mode) {#exec-mode-use-existing-container}

Steps can run in a container that is already running, such as one started by Docker Compose. In the string form, name the container. The steps get its user, directory, and environment:

```yaml
container: my-app

steps:
  - id: migrate
    run: php artisan migrate

  - id: clear_cache
    depends: [migrate]
    run: php artisan cache:clear
```

The object form can override `user`, `working_dir`, `env`, `env_file`, and `shell`:

```yaml
container:
  exec: my-app
  user: root
  working_dir: /app
  env:
    - DEBUG=true

steps:
  - id: fix_permissions
    run: chown -R app:app /data
```

Dagu waits up to 120 seconds for the container to be running, then fails the step. Fields that create a container, such as `volumes` or `ports`, are not allowed with `exec`.

## Startup and Readiness {#startup-modes}

`startup` decides what the container runs as its main process. `wait_for` and `log_pattern` decide when steps may start.

```yaml
secrets:
  - name: DB_PASSWORD
    provider: env
    key: CI_DB_PASSWORD

container:
  image: postgres:16
  startup: entrypoint
  env:
    - POSTGRES_PASSWORD=${DB_PASSWORD}
  healthcheck:
    test: ["CMD", "pg_isready", "-U", "postgres"]
    interval: 2s
    retries: 10
  wait_for: healthy

steps:
  - id: load_schema
    run: psql -U postgres -f schema.sql
```

| `startup` | Main process |
|---|---|
| `keepalive` (default) | A keepalive process, so the container stays up for exec |
| `entrypoint` | The image's `ENTRYPOINT` and `CMD` |
| `command` | The `command` array, such as `["sh", "-c", "my-daemon"]` |

- **`wait_for: running`** (default): steps start once the container is running.
- **`wait_for: healthy`**: steps wait for the Docker healthcheck. Use `healthcheck` when the image defines none. Without any healthcheck, Dagu logs a warning and waits for `running`.
- **`log_pattern`**: a regex that must appear in the container logs after the `wait_for` condition passes.

The container has 120 seconds to become ready. After that, the run fails with the last known state, such as `status=exited, exit_code=1`.

## Configuration Reference

`container` is the name of a running container, or an object with either `image` or `exec`. In the table, **Image** fields work only with `image`, **Exec** only with `exec`, and **Both** with either.

| Field | Mode | Description |
|-------|------|-------------|
| `image` | Image | Image to create the container from. |
| `exec` | Exec | Name of a running container. |
| `user` | Both | `user` or `user:group`. Default: the one of the image or container. |
| `working_dir` | Both | Directory for step commands. Default: the one of the image or container. |
| `env` | Both | `KEY=value` entries or a map. |
| `env_file` | Both | One dotenv path or a list. See [Environment Files](#environment-files). |
| `shell` | Both | Shell wrapper for step commands. See [Shell Commands](#shell-commands). |
| `name` | Image | Container name. A container with this name must not exist. Default: a random name. |
| `pull_policy` | Image | `always`, `missing`, `never`, or `fallback` (pull, then use a local image if the pull fails). `true` means `always`, `false` means `never`. Default: `missing`. |
| `volumes` | Image | `source:target[:ro\|rw]`. See [Mount Files](#mount-files). |
| `ports` | Image | `"80"`, `"8080:80"`, or `"127.0.0.1:8080:80"`, optional `/tcp`, `/udp`, `/sctp`. |
| `network` | Image | `bridge`, `host`, `none`, `container:<name>`, or a network name. |
| `platform` | Image | Such as `linux/amd64`. |
| `startup` | Image | `keepalive`, `entrypoint`, or `command`. Default: `keepalive`. |
| `command` | Image | Main process when `startup: command`. Required then. |
| `wait_for` | Image | `running` or `healthy`. Default: `running`. |
| `log_pattern` | Image | Regex to wait for in the container logs. |
| `healthcheck` | Image | `test` (required), `interval`, `timeout`, `start_period`, `retries`. |
| `restart_policy` | Image | Docker restart policy: `no`, `always`, or `unless-stopped`. To keep a DAG running, see [Services](/writing-workflows/services). |
| `keep_container` | Image | Keep the container after the run or step ends. Default: `false`. |

## Limits

- **Multi-line scripts**: a multi-line `run: |` block fails validation in a container. Use a list of commands, or a one-line command with `shell`.
- **Resource limits**: DAG-level [`resources.limits`](/writing-workflows/dag-run-resource-limits) apply to new containers only, not to exec mode.
- **Node targeting**: a step with `nodes` runs on the target nodes, not in the DAG-level container.

## Related

- [Docker](/step-types/docker): the `docker.run` action and daemon access
- [Docker and Podman](./container-runtime): connect Dagu to a daemon
- [Run Agents in a Container](/step-types/harness/container/): coding agents with your own image
- [Sandbox](/writing-workflows/sandbox/) (beta): run steps apart from the host without a container runtime
- [DAG Run Resource Limits](/writing-workflows/dag-run-resource-limits): CPU and memory caps
