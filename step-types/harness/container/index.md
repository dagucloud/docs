---
description: Run a coding agent of a harness.run step in a Docker or Podman container, with your own image, mounts, network, and credentials.
---

# Run Agents in a Container

With `container`, a [`harness.run`](../) step runs the agent CLI in a Docker or Podman container. The agent sees the files that you mount and the tools of the image, not the rest of the host. [`agent.run`](../agent-run#where) cannot run in a container.

::: tip To keep an agent away from your host, try a sandbox first
A [sandbox](/writing-workflows/sandbox/agents) (beta) does this without Docker and without an image to build. Dagu adds the CLI, and the agent works without asking for permission.
:::

## Sandbox or Container {#choose}

| | [`sandbox`](/writing-workflows/sandbox/agents) (beta) | `container` |
| --- | --- | --- |
| Runs on | Linux, or a Mac with Apple silicon | Any host that reaches Docker or Podman |
| Agent CLI | Dagu adds Claude Code, Codex, Copilot, goose, and OpenCode | You build an image that has it |
| Kernel | Its own | That of the container host |
| Project files | The working directory, at the same path | The `volumes` that you list |
| Network | You can list the destinations that it may reach | The networks of Docker or Podman |
| Permission prompts | Dagu turns them off | You set the option of the CLI |
| Subscription | One sign-in per host, from the UI | A token, or login files that you mount |
| [Model connections](../connections), [skills](../skills), [MCP servers](../claude#mcp-servers), [chats](/writing-workflows/chat-steps) | Yes | No |

Use a container when:

- the host cannot run a sandbox: Windows, a Mac with an Intel processor, or Dagu itself in Docker or Kubernetes
- the agent needs a GPU, or a network of containers, such as one with a test database
- the agent has to work inside a container that already runs

## Run an Agent {#step-level-container}

1. Check that Dagu reaches [Docker or Podman](/writing-workflows/container-runtime).
2. [Build an image](./images) that has the CLI.
3. Add `container` to the step:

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
    secrets: [ANTHROPIC_API_KEY]
    container:
      image: dagu-claude:local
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
    secrets: [CODEX_API_KEY]
    container:
      image: dagu-codex:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: codex
      args: ["--sandbox", "danger-full-access"]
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
    secrets: [ANTHROPIC_API_KEY]
    container:
      image: dagu-opencode:local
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

- **`.:/workspace:ro`** mounts the `working_dir` of the workflow, read-only.
- **`container.working_dir`** is where the agent starts. Without it, `dagu validate` warns.
- **`secrets`** gives the key to this step alone. See [Credentials](./credentials).
- **Codex** has a sandbox of its own, which [may not work in a container](https://developers.openai.com/codex/agent-approvals-security). `danger-full-access` turns it off, and leaves the container as the only boundary.

Dagu creates a container for each attempt, runs the CLI as its main process, and removes it at the end. The reply, the log, the exit code, retries, and [`fallback`](../retries#fallbacks) work as on the host. A step in a container shows no [live progress](../#live).

### Let the Agent Edit Files {#edit}

Mount the repository without `:ro`, and set the option with which the CLI does not ask:

| Agent | `args` |
| --- | --- |
| Claude Code | `["--dangerously-skip-permissions"]`, in an image that does not run as root |
| Codex | `["--sandbox", "danger-full-access"]` |
| OpenCode | `["--auto"]` |

The agent writes as the user of the image. When that is not the owner of the repository, set `container.user`, such as `"1000:1000"`.

## Share a Container with Other Steps {#root-level-shared-container}

With `container` at the top of the workflow, all steps run in one container. Use it when the agent needs what another step installed, such as `npm ci` before it fixes the tests:

```yaml
working_dir: /srv/repos/app

secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

container:
  image: dagu-claude:local
  working_dir: /workspace
  volumes:
    - .:/workspace

steps:
  - id: install
    run: npm ci

  - id: fix
    depends: install
    action: harness.run
    secrets: [ANTHROPIC_API_KEY]
    with:
      provider: claude
      args: ["--dangerously-skip-permissions"]
      prompt: Make the failing tests pass.
```

- The image needs the CLI and the tools of the other steps.
- `secrets` on the step gives the key [to the agent alone](./credentials#step-level-visibility). A key in the root `container.env` would be visible to `npm ci` too.
- A step with its own `container` uses that one instead.
- When the container is not available, the agent step fails. It never runs on the host instead.

## Use a Container That Already Runs {#existing-container}

```yaml
container:
  exec: agent-box
  working_dir: /workspace
```

Dagu waits up to 120 seconds for `agent-box` to run, and starts the CLI in it. The container needs the CLI. Only `user`, `working_dir`, `env`, `env_file`, and `shell` apply, and Dagu does not remove the container.

## What the Agent Gets {#inputs}

| | From |
| --- | --- |
| Files | [`volumes`](/writing-workflows/container#mount-files) |
| Variables | `env`, params, outputs, and `secrets` of the workflow and the step, then `container.env` and `env_file`, which win. Not the environment of the Dagu process |
| Network | `container.network`, or the default network of the runtime. The agent needs HTTPS to its model, so `none` does not work with a hosted one |
| User | `container.user`, or the user of the image |
| CPU and memory | The [resource limits](/writing-workflows/dag-run-resource-limits) of the workflow |

## Limits {#limits}

These do not work in a container, and all but the last two work in a [sandbox](/writing-workflows/sandbox/agents#services):

- [model connections](../connections)
- [skills](../skills)
- [`mcp_servers`](../claude#mcp-servers)
- [chats, questions, and conversations](/writing-workflows/chat-steps)
- local [ACP agents](../acp). A remote one runs on its own host, ignores the `container` of the workflow, and fails with one on its step
- `managed: true` of [OpenCode](../opencode)

`container.name` is refused beside an `image`. To name a container, start it yourself and use `exec`.

## Troubleshooting {#troubleshooting}

| Symptom | Fix |
| --- | --- |
| `executable file not found in $PATH` | The image lacks the CLI. [Check the image](./images#smoke-test) |
| The CLI says that it is not logged in, or lacks a key | No [credential](./credentials) reached the container |
| `--dangerously-skip-permissions cannot be used with root/sudo privileges` | Set `USER` in the image, or `container.user` |
| `Permission denied` in `/workspace` | Set `container.user` to the owner of the repository, and look for `:ro` in the volume |
| `Cannot connect to the Docker daemon` | See [Docker and Podman](/writing-workflows/container-runtime#troubleshooting) |

## Related

- [Container](/writing-workflows/container): every field of `container`
- [Docker Sandboxes](../docker-sandboxes): agents in the virtual machines of Docker's `sbx`
