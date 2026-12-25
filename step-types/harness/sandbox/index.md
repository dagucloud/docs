---
description: Run harness.run agent CLIs inside Docker, Podman, or Docker Sandboxes with only the files, tools, network, and credentials the step declares.
---

# Run Agents in a Container

Add `container:` to a `harness.run` step to run the agent CLI inside a container instead of on the worker. The container decides what the agent can reach: the mounted workspace, the installed tools, the environment variables, the network, and the user.

Use it when an agent edits code or runs commands and should see only what the step gives it. To do this without Docker or an image that has the CLI, see [Agents in a Sandbox](/writing-workflows/sandbox/agents) (beta).

## How a Sandboxed Step Runs

```mermaid
sequenceDiagram
  participant D as Dagu worker
  participant R as Docker or Podman
  participant A as Agent CLI in container
  D->>R: create container (image, volumes, env, user, network)
  R->>A: start agent binary with prompt and flags
  Note over A: edits /workspace,<br/>calls the model API
  A-->>D: stdout to output, stderr to log
  A-->>D: exit code sets step status
  D->>R: remove container
```

1. Dagu builds the agent command line from `with:` as it does on the host. See [Coding agents](../) for the provider table and flag mapping.
2. For a new container, the agent binary becomes the container entrypoint, so an image `ENTRYPOINT` does not run. For an existing container, Dagu execs `<binary> <args>` in it.
3. The agent's stdout becomes the step's stdout and feeds `output:`. Stderr goes to the step log. The exit code sets the step status, so retries and `with.fallback` behave as on the host.
4. A container that Dagu created for the step is removed when the attempt ends, unless `keep_container: true` is set.

## Choose a Backend

| Backend | Isolation | Selected by | Agent credentials |
|---|---|---|---|
| [Host process](../) | None, runs as the Dagu user | No `container:` | The Dagu user's environment and logins |
| [Docker](./docker) | Container on the host kernel | Default runtime | Container env or mounted files |
| [Podman](./podman) | Container, rootful or rootless | `DAGU_CONTAINER_RUNTIME=podman` | Container env or mounted files |
| [Docker Sandboxes](./sbx) | MicroVM with its own kernel | A custom provider calling `sbx exec` | Added by a host proxy; the agent sees a placeholder |

## Minimal Example

Each tab runs one agent read-only against `/srv/repos/app`. Build the runner image first, as its agent page shows.

::: code-group

```yaml [Claude Code]
working_dir: /srv/repos/app

secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

steps:
  - id: review
    action: harness.run
    container:
      image: dagu-claude-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: claude
      prompt: Review this repository and list the highest-risk issues.
    output: REVIEW
```

```yaml [Codex]
working_dir: /srv/repos/app

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY

steps:
  - id: review
    action: harness.run
    container:
      image: dagu-codex-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: codex
      prompt: Review this repository and list the highest-risk issues.
    output: REVIEW
```

```yaml [OpenCode]
working_dir: /srv/repos/app

secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

steps:
  - id: review
    action: harness.run
    container:
      image: dagu-opencode-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: opencode
      model: anthropic/claude-sonnet-4-5
      prompt: Review this repository and list the highest-risk issues.
    output: REVIEW
```

:::

- `.` resolves from the DAG `working_dir`, so the host repository is mounted at `/workspace`. Without a `working_dir`, `.` is the run's empty work directory.
- The secret reaches the container as an environment variable and is masked in logs. See [Credentials](./credentials).
- Set `container.working_dir`. Without it, `dagu validate` warns that the agent workspace is not chosen.

## Container Shapes {#container-shapes}

| Set on | Runs in it | Lifetime | Credentials visible to |
|---|---|---|---|
| Step, with `image` | This harness step | One container per attempt | This step |
| DAG root | Every step without its own `container:` | One container per run | Every step in the run |
| Step or root, with `exec` | A container you started | Managed by you | Every process in it |

A step `container:` overrides the root one for that step.

### Shared Run Container {#root-level-shared-container}

Use a root `container:` when command steps and the agent need the same files and toolchain, for example `npm ci` before an agent fixes tests.

```yaml
container:
  image: dagu-agent-runner:local
  working_dir: /workspace
  volumes:
    - .:/workspace
```

- A harness step under a root container never falls back to the host. If the shared container is unavailable, the step fails.
- The agent gets the run's variables, but Dagu leaves out those that hold host paths, such as `PWD`, `DAG_RUN_WORK_DIR`, and `DAG_RUN_ARTIFACTS_DIR`.
- A credential in the root `container.env` is visible to every step in the run.

### Step Container {#step-level-container}

A step `container:` gives one harness attempt its own image, mounts, and credentials, as in the [minimal example](#minimal-example). Use it to keep a credential or a writable mount away from other steps.

`container.name` is rejected for a step image container. Use `exec` to run inside a named container.

### Existing Container {#existing-container}

```yaml
container:
  exec: agent-sandbox
  working_dir: /workspace
```

Dagu waits up to 120 seconds for `agent-sandbox` to be running, then runs the agent binary inside it. The binary must already be installed there. In exec mode, only `user`, `working_dir`, `env`, `env_file`, and `shell` apply.

## What the Agent Receives

| Input | Source |
|---|---|
| Files | `container.volumes` only. Nothing else from the host is visible |
| Working directory | `container.working_dir` |
| Environment | DAG `env:`, step `env:`, params, step outputs, `secrets:`, and Dagu run variables, then `container.env` and `env_file`, which win on a name conflict. The Dagu process environment is not copied |
| Network | `container.network`, or the runtime's default network |
| User | `container.user`, or the image's user |
| CPU and memory | The DAG's [resource limits](/writing-workflows/dag-run-resource-limits) |

Agent CLIs that call a hosted model need outbound HTTPS. Do not set `network: none` unless the agent uses a model endpoint inside the container. For tighter egress, attach the container to a network that a firewall or proxy controls.

## Volumes {#volumes}

Volume entries use `source:target[:ro|rw]`. The default mode is `rw`.

- A path source (`/abs`, `./rel`, `~/x`) becomes a bind mount. Any other source is a named volume.
- Relative sources resolve from the DAG or step `working_dir`.
- `$VAR` and `${VAR}` in the source resolve on the host that runs the step. An unset variable fails the step before the container starts.

```yaml
container:
  image: dagu-agent-runner:local
  volumes:
    - .:/workspace:ro
    - ${HOME}/.agent:/agent-home
    - agent-cache:/cache
```

The full rules are in [Container](/writing-workflows/container#mount-files).

## Container Runtime {#runtime-selection}

Docker is the default. Set `DAGU_CONTAINER_RUNTIME=podman` on the Dagu server, scheduler, or worker process to use Podman, and `DAGU_PODMAN_HOST` when its socket is not `unix:///run/podman/podman.sock`. The same setting applies to root and step `container:` and `docker.run`.

These are process settings, not DAG fields. A DAG or step `env:` cannot change the runtime or the socket. See [Docker](./docker), [Podman](./podman), and [Configuration Reference](/server-admin/reference#execution).

## Limits {#supported-providers}

- **CLI providers only.** Built-in CLI providers and custom `harnesses:` CLI definitions run in containers. An [ACP](../acp) step with a container fails with `harness: ACP is not supported inside containers`. A remote ACP agent ignores a root `container:`.
- **Stdin works as on the host.** The CLI in the container reads `with.stdin`, and a custom provider with `prompt_mode: stdin` reads its prompt there.
- **No model connection.** A step on a [model connection](../connections) cannot run in a container. It fails validation with `option_conflict`.
- **OpenCode.** The managed OpenCode service does not run in containers. Dagu runs `opencode run` instead, and `managed: true` fails. See [OpenCode](./opencode).

## Pages in This Section {#pages}

| Page | Covers |
|---|---|
| [Docker](./docker) | Daemon access, remote daemons, Dagu running in Docker |
| [Podman](./podman) | Rootful, rootless, and macOS sockets |
| [Docker Sandboxes (sbx)](./sbx) | Agents in a microVM through a custom provider |
| [Runner Images](./images) | What an image needs, and a smoke test |
| [Credentials](./credentials) | API keys, login directories, and who can read them |
| [Claude Code](./claude-code), [Codex](./codex), [OpenCode](./opencode) | Runner image, authentication, and a working step for each agent |
| [Custom Provider](./custom-provider) | Any other agent CLI in a container |
