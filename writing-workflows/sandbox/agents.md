---
description: Run coding agents such as Claude Code and Codex in a sandbox, with a model connection, an API key, or a sign-in, and without permission prompts.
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

While the agent works, **Log** shows [what it says and does](/step-types/harness/#live).

## The Agent CLI

Dagu looks for the CLI in the sandbox and never uses the one of the host.

| CLI | When the sandbox lacks it |
| --- | --- |
| Claude Code, Codex, Copilot, goose, OpenCode | Dagu downloads the Linux build once per host, checks it, and shares it with the sandbox. On Linux this needs kernel 5.12 or later |
| Any other | The step fails. Install the CLI with [`setup`](./tools), or use an image that has it |

In a new sandbox with the default image, Dagu downloads the CLI and the image at the same time. With another `image`, it first looks for the CLI in the sandbox.

### Custom CLIs {#custom-clis}

A [custom CLI](/step-types/harness/custom) runs in a sandbox that has it. Install it with `setup`:

```yaml
harnesses:
  review-bot:
    binary: review-bot

steps:
  - id: review
    sandbox:
      name: dev
      setup: npm install -g @acme/review-bot
    action: harness.run
    with:
      provider: review-bot
      prompt: Review the last commit.
```

When `binary` is `claude`, `codex`, `copilot`, `goose`, or `opencode`, Dagu adds the CLI as in the table above. A path, such as `/usr/local/bin/claude`, names a file of the sandbox, so Dagu adds nothing.

## Authentication {#authentication}

The settings and the login of the CLI on the host do not reach the sandbox. Use one of these:

| Way | The agent holds | Pick it when |
| --- | --- | --- |
| [Model connection](#connection) | No key | You have an API key. The key stays on the Dagu server |
| [API key](/writing-workflows/secrets) in a variable, as in the example above | The key | The CLI takes no connection |
| [Sign-in](#sign-in) | Its sign-in, in the sandbox | You pay for the CLI with a subscription |

### Use a Model Connection {#connection}

1. Select **Connections**, and add a [model connection](/features/connections/models#add-a-model-connection) with your API key.
2. Name it in the step:

   ```yaml
   steps:
     - id: fix
       sandbox: { name: dev, image: node:22 }
       action: harness.run
       with:
         provider: claude
         connection: anthropic-main
         model: claude-sonnet-4-6
         prompt: Fix the failing tests.
   ```

The agent gets an address in the sandbox and a secret for this attempt. Dagu adds the key on the host, on the way to the provider. It works the same as [on the host](/step-types/harness/connections).

### Sign In From the UI {#sign-in}

1. Select **Resources > Sandboxes**, then **New sandbox**. Name it `dev` and select **Create**. A terminal opens in it.
2. Install the CLI if the image does not have it, and start it. For Claude Code:

   ```bash
   npm install -g @anthropic-ai/claude-code
   claude
   ```

3. Follow its sign-in, then close the terminal.

Steps with `sandbox: { name: dev }` are now signed in, and Dagu never deletes that sandbox by itself.

When an agent step fails in a named sandbox, for example because its sign-in ended, its details have the button **Open the sandbox to sign in**.

On the command line, `shell` downloads the CLI as a step does:

::: code-group

```bash [Claude Code]
dagu sandbox shell dev -- claude
```

```bash [Codex]
dagu sandbox shell dev -- codex login --device-auth
```

```bash [Copilot]
dagu sandbox shell dev -- copilot login --device-code
```

```bash [OpenCode]
dagu sandbox shell dev -- opencode auth login
```

:::

::: warning OpenCode runs without a sign-in
Without a sign-in or a key, OpenCode does not fail. It sends the prompt to a free model of its own service. Sign it in first, or use a [model connection](#connection).
:::

## Permissions

The sandbox protects the host, so Dagu adds the options with which a CLI works without asking. It adds none when the step sets such an option itself, or a settings file that can hold one.

For `amp`, `deepseek`, `goose`, `omp`, and a [custom CLI](#custom-clis), Dagu adds none. Set the option in [`args`](/step-types/harness/options).

## Skills, Chats, MCP Servers, and Token Usage {#services}

What Dagu gives an agent works in a sandbox as on the host:

- **[Skills](/step-types/harness/skills).** The agent reads them in the sandbox, and the working directory gets no copy.
- **[Chats, questions, and conversations](/writing-workflows/chat-steps).** A conversation is not tied to a sandbox. Its next turn can run in another one, or on the host.
- **MCP servers.** Claude Code calls the tools of the servers in [`mcp_servers`](/step-types/harness/claude#mcp-servers). Their credentials stay on the host.
- **Token usage.** The details of the run show it, for Claude Code and Codex on their own key or sign-in, and for every CLI on a connection.

They need no entry in `network`, and work with `network: []`.

## What the Agent Can Send Out

Without `network`, the agent can send what it reads to any public address: the working directory, and the variables and secrets of its step. List the destinations to limit this:

```yaml
sandbox:
  name: dev
  network: [api.openai.com, registry.npmjs.org]
```

The **Details** of the step in the UI list each refused destination, and [**Allow**](./network#allow) adds one that the agent needs. See [Network](./network).

## Commits, Branches, and Pushes {#push-what-the-agent-changed}

An agent commits under your name, and several agents can work on one repository at once, each on a branch of its own. Push from another sandbox, since git on the host would run hooks that the agent wrote. A person can [review the changes](./git#review) in the UI before that. [Git in a Sandbox](./git) has the workflows.

## Steps That Cannot Have a Sandbox {#limits}

A `harness.run` step cannot have a sandbox when it, or an entry of its `fallback`, uses:

- an [ACP agent](/step-types/harness/acp). A step whose agents are all remote runs on their hosts, and the `sandbox` of the DAG skips it
- `managed: true`, the managed OpenCode service

Any other such step fails validation, also under a DAG with `sandbox`. Set `sandbox: false` on it to run it on the host. Other `fallback` entries run in the same sandbox.

To run one of these agents apart from the host, see [Run Agents in a Container](/step-types/harness/sandbox/).
