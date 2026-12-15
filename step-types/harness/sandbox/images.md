---
description: What a container image needs to run a harness agent CLI, how Dagu starts the agent in it, and a smoke test that checks an image without a model call.
---

# Harness Runner Images

A runner image is the container image that a sandboxed `harness.run` step runs in. Dagu does not install agents: `provider: claude` tells Dagu how to build the command line, and the image must already have `claude` on `PATH`.

Build one image per agent from its page: [Claude Code](./claude-code#build-the-runner-image), [Codex](./codex#build-the-runner-image), or [OpenCode](./opencode#build-the-runner-image). For any other CLI, see [Custom Provider](./custom-provider).

## Image Checklist {#image-contract}

| The image needs | Because |
|---|---|
| The agent binary on `PATH` | Dagu runs it by name. Built-in providers use fixed names, such as `claude`, `codex`, `opencode`, and `cursor-agent`. See [Coding agents](../) for the full list |
| The agent's runtime, such as Node.js | Many agent CLIs are npm packages |
| CA certificates | The agent calls its model API over HTTPS |
| The tools the agent will run: `git`, `rg`, package managers, compilers, test runners | Agents run shell commands to read and check code |
| A writable home directory | Agents write settings, sessions, caches, and refreshed tokens there. With `container.user` set to a user without a home, set `HOME` in `container.env` |

Under a root `container:`, command steps run in the same image, so it also needs their tools. A DAG that runs `npm test` and then an agent needs both `npm` and the agent CLI.

Do not bake credentials into an image. Pass them at run time, as [Credentials](./credentials) shows.

## How Dagu Starts the Agent {#entrypoint}

- **Step container:** Dagu sets the container entrypoint to the agent binary and passes the prompt and flags as its arguments. The image's `ENTRYPOINT` and `CMD` are not used.
- **Root container:** Dagu starts the container with its own keepalive process, then execs the agent binary in it for each harness step.
- **Existing container (`exec`):** Dagu execs the agent binary in the running container.

`ENTRYPOINT []` in a Dockerfile only matters when you test the image by hand with `docker run`.

## Smoke Test

This DAG checks an image without calling a model. It runs `sh` inside the image as a harness provider:

```yaml
params:
  - IMAGE: dagu-agent-runner:local
  - AGENT: ""

harnesses:
  shell:
    binary: sh
    prefix_args: [-c]
    prompt_mode: arg

steps:
  - id: check_image
    action: harness.run
    container:
      image: ${params.IMAGE}
      pull_policy: never
      working_dir: /workspace
    with:
      provider: shell
      prompt: |
        set -eu
        command -v ${params.AGENT}
        ${params.AGENT} --version
        test -w ~ && echo "home is writable"
```

```sh
dagu start runner-smoke.yaml -- IMAGE=dagu-claude-runner:local AGENT=claude
```

The step succeeds when the binary is on `PATH`, prints its version, and the home directory is writable. A failure names the missing piece in the step log.

`pull_policy: never` uses only an image that is already in the local store of the [container runtime](./#runtime-selection). Docker and Podman keep separate stores.
