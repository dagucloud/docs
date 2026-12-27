---
description: Build a container image that has Claude Code, Codex, OpenCode, or another agent CLI for harness.run steps, and check it without a call to a model.
---

# Images for Agents

Dagu installs nothing into a container, so the image must have the agent CLI on its `PATH`. In a [sandbox](/writing-workflows/sandbox/agents#the-agent-cli) (beta), Dagu adds the common CLIs itself.

## Build an Image {#build}

::: code-group

```dockerfile [Claude Code]
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g @anthropic-ai/claude-code

USER node
```

```dockerfile [Codex]
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g @openai/codex

USER node
```

```dockerfile [OpenCode]
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g opencode-ai

USER node
# Lets you mount a login file into this folder
RUN mkdir -p /home/node/.local/share/opencode
```

:::

```sh
docker build -t dagu-claude:local .
```

Add the tools that the agent runs, such as compilers and test runners. For a container that [other steps share](./#root-level-shared-container), add theirs too.

| The image needs | Because |
| --- | --- |
| The CLI on `PATH`, under [its usual name](../reference#supported-providers) | Dagu starts it by name |
| CA certificates | The CLI calls its model over HTTPS |
| A home folder that the user can write to | CLIs keep settings and sessions there. If `container.user` has none, set `HOME` in `container.env` |
| A user other than root | Claude Code refuses `--dangerously-skip-permissions` as root |

Do not put a key into the image. [Pass it when the step runs](./credentials).

Podman has its own image store: build with `podman build`, or let [`pull_policy`](/writing-workflows/container#configuration-reference) pull from a registry. `ENTRYPOINT` and `CMD` of the image have no effect, since Dagu starts the CLI itself.

## Check an Image {#smoke-test}

This workflow starts the CLI in the image as a step does, without a call to a model:

```yaml
params:
  - IMAGE: dagu-claude:local
  - AGENT: claude

harnesses:
  shell:
    binary: sh
    prefix_args: [-c]

steps:
  - id: check_image
    action: harness.run
    container:
      image: ${params.IMAGE}
      pull_policy: never
      working_dir: /tmp
    with:
      provider: shell
      prompt: |
        set -eu
        ${params.AGENT} --version
        touch ~/.check
        echo "The image is ready"
```

```sh
dagu start check-image.yaml -- IMAGE=dagu-codex:local AGENT=codex
```

The step prints the version of the CLI and `The image is ready`. When the CLI is missing, or the home folder is not writable, it fails, and its log says which.

## Another CLI {#custom-cli}

A [custom CLI](../custom) works the same way. Its `binary` is a program of the image, so the host does not need it:

```yaml
working_dir: /srv/repos/app

harnesses:
  review-bot:
    binary: review-bot
    prefix_args: [run]

steps:
  - id: review
    action: harness.run
    container:
      image: review-bot:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: review-bot
      args: ["--max-turns", "5"]
      prompt: Review this repository.
```

When the CLI needs a setup before each start, put a script into the image, and name the script as `binary`:

```sh
#!/bin/sh
set -eu
git config --global --add safe.directory /workspace
exec review-bot "$@"
```

`exec` keeps the exit code of the CLI as that of the step.
