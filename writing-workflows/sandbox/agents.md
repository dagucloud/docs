---
description: Run coding agents such as Claude Code and Codex in a sandbox, with an API key or a sign-in, and without permission prompts.
---

# Agents in a Sandbox

A [`harness.run`](/step-types/harness/) step with `sandbox` runs the agent CLI in the sandbox. The agent can run any command without asking, and changes only the working directory on the host. [Sandboxes](./) are in beta.

```yaml
working_dir: ~/src/shop

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY

steps:
  - id: fix
    sandbox: { name: dev, image: node:22 }
    secrets: [CODEX_API_KEY]
    action: harness.run
    with:
      provider: codex
      prompt: Fix the failing tests.

  - id: test
    depends: fix
    sandbox: dev
    run: npm ci && npm test
```

`test` runs in the same sandbox, so code that the agent wrote never runs on the host.

## The Agent CLI

Dagu looks for the CLI in the sandbox and never uses the one of the host.

| CLI | When the sandbox lacks it |
| --- | --- |
| Claude Code, Codex, goose | Dagu downloads the Linux build, checks it, and shares it with the sandbox. On Linux this needs kernel 5.12 or later |
| Any other | The step fails. Install the CLI in the image, or in the [terminal](#sign-in) of a named sandbox |

## Authentication {#authentication}

The settings and the login of the CLI on the host do not reach the sandbox. Use one of these:

- **An API key.** Give the step the variable that the CLI reads, through [`secrets`](/writing-workflows/secrets), as in the example above.
- **A sign-in.** Sign the CLI in once in a named sandbox, and each step that uses it shares the sign-in. See below.

### Sign In From the UI {#sign-in}

1. Select **Resources > Sandboxes**, then **New sandbox**. Name it `dev` and select **Create**. A terminal opens in it.
2. Install the CLI if the image does not have it, and start it. For Claude Code:

   ```bash
   npm install -g @anthropic-ai/claude-code
   claude
   ```

3. Follow its sign-in, then close the terminal.

Steps with `sandbox: { name: dev }` are now signed in, and Dagu never deletes that sandbox by itself. The terminal must be [turned on](./manage#sandbox-page).

When an agent step fails in a named sandbox, for example because its sign-in ended, its details have the button **Open the sandbox to sign in**.

On the command line, `shell` downloads the CLI as a step does:

```bash
dagu sandbox shell dev -- claude
```

## Permissions

The sandbox protects the host, so Dagu adds the options with which a CLI works without asking. It adds none when the step sets such an option itself, or a settings file that can hold one.

For `amp`, `deepseek`, `goose`, and `omp`, Dagu adds none. Set the option in [`args`](/step-types/harness/options).

## What the Agent Can Send Out

Without `network`, the agent can send what it reads to any public address: the working directory, and the variables and secrets of its step. List the destinations to limit this:

```yaml
sandbox:
  name: dev
  network: [api.openai.com, registry.npmjs.org]
```

The **Details** of the step in the UI list each refused destination, so add what the agent needs from there. See [Network](./network).

## Push What the Agent Changed

Do not run `git push` on the host after an agent worked in the repository. The agent could have changed the hooks and the configuration in `.git`, and git would run them with the rights of Dagu. Push from another sandbox:

```yaml
working_dir: ~/src/shop

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY
  - name: SHOP_TOKEN
    provider: env
    key: SHOP_TOKEN

steps:
  - id: fix
    sandbox: { name: dev, image: node:22 }
    secrets: [CODEX_API_KEY]
    action: harness.run
    with:
      provider: codex
      prompt: Fix the failing tests and commit the fix.

  - id: push
    depends: fix
    sandbox: { network: [github.com] }
    secrets: [SHOP_TOKEN]
    run: git push "https://x-access-token:$SHOP_TOKEN@github.com/acme/shop.git" HEAD
```

- Only `push` gets the token, and no other step uses its sandbox.
- Hooks that the agent wrote still run in `push` and can read `SHOP_TOKEN`. Use a token that gives access to this repository alone.

## Steps That Cannot Have a Sandbox {#limits}

A `harness.run` step cannot have a sandbox when it, or an entry of its `fallback`, uses:

- an [ACP agent](/step-types/harness/acp). A step whose agents are all remote runs on their hosts, and the `sandbox` of the DAG skips it
- `managed: true`, the managed OpenCode service
- `skills`, `chat`, `ask_user`, `conversation`, or `mcp_servers`
- a [model connection](/step-types/harness/connections)

Any other such step fails validation, also under a DAG with `sandbox`. Set `sandbox: false` on it to run it on the host. Other `fallback` entries run in the same sandbox.

Dagu does not report the token usage of an agent in a sandbox. To run one of these agents apart from the host, see [Run Agents in a Container](/step-types/harness/sandbox/).
