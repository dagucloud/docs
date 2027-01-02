---
description: Run coding agents such as Claude Code and Codex in a sandbox, with a model connection, an API key, or a sign-in, and without permission prompts.
---

# Agents in a Sandbox

A step with `sandbox` runs its [coding agent](/step-types/harness/) in the sandbox. The agent can run any command without asking, and changes only the working directory on the host. [Sandboxes](./) are in beta.

This page uses `harness.run`. A step with [`agent.run`](#agent-run) can have a sandbox too.

## Add an Agent Step {#add}

1. Open the workflow, and select **+** below the last step.
2. Search for `harness`, and select **Harness run**. The preview shows the step with a `sandbox` named after the workflow.
3. Select the new step, then **Open step** and **Form**. Write the **Prompt**, and pick the **Agent CLI**. Dagu [adds the common ones](#the-agent-cli) to the sandbox.
4. Give the CLI access to a model: a connection, a key, or a sign-in. See [Authentication](#authentication).

<div style="max-width: 600px">

![The list of steps with Harness run selected: its preview has a sandbox with the name nightly-fix](/sandbox/ui-add-agent.png)

</div>

The editor adds the `sandbox` when a host where the workflow runs can run one, and the workflow has no `sandbox` of its own. To run the agent on the host instead, choose that under **Where it runs** in the form.

The same in YAML, with a test of what the agent wrote:

```yaml
working_dir: ~/src/shop

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY

steps:
  - id: fix
    sandbox: { name: dev }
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

## Authentication {#authentication}

The settings and the login of the CLI on the host do not reach the sandbox. Use one of these:

| Way | The agent holds | Pick it when |
| --- | --- | --- |
| [Model connection](#connection) | No key | You have an API key. The key stays on the Dagu server |
| [API key](/writing-workflows/secrets) in a variable, as in the example above | The key | The CLI takes no connection |
| [Sign-in](#sign-in) | The credential of the sign-in | You pay for the CLI with a subscription |

### Use a Model Connection {#connection}

1. Select **Connections**, and add a [model connection](/features/connections/models#add-a-model-connection) with your API key.
2. Name it in the step:

   ```yaml
   steps:
     - id: fix
       sandbox: { name: dev }
       action: harness.run
       with:
         provider: claude
         connection: anthropic-main
         model: claude-sonnet-4-6
         prompt: Fix the failing tests.
   ```

The agent gets an address in the sandbox, and a secret that works only until the agent ends. It sends its requests there, and Dagu adds the key outside the sandbox before it passes them to the provider. It works the same as [on the host](/step-types/harness/connections).

### Sign In to Claude Code or Codex {#sign-in}

You sign in once on each host. Every `harness.run` step that runs Claude Code or Codex in a sandbox on that host then uses the sign-in, also in a new sandbox. [Custom CLIs](#custom-clis) do not use it.

1. Select **Resources > Sandboxes**. Under **Agent sign-ins**, select **Sign in** next to the CLI. A terminal opens and shows a link.
2. Open the link in any browser, and sign in to your account.
3. Claude Code: paste the code that the page shows into the terminal. Codex: enter the code from the terminal on the page.

The dialog then says that the CLI is signed in.

![Agent sign-ins on the Sandboxes page: claude is signed in, codex is not](/sandbox/ui-sign-ins.png)

You can also sign in where you need it:

- **Before a run**, the page of the workflow shows a notice when one of the two CLIs has no connection, no key, and no sign-in. **Sign in** opens the same dialog, and **Use a connection** opens the form of the step.
- **After a step failed** for it, its **Details** have the button **Sign in and retry**.

<div style="max-width: 600px">

![A workflow with the line: claude has no model connection, API key, or sign-in on build-1. Its buttons are Sign in and Use a connection](/sandbox/ui-no-sign-in.png)

</div>

The notice does not stop the run. Dagu cannot check a run on a [worker](./workers) or a sandbox of another image than `node:26`, so it shows no notice for them. Only admins can sign a CLI in.

On the command line, run this on the host as the user that runs Dagu:

```bash
dagu sandbox sign-in claude
dagu sandbox sign-in codex
dagu sandbox sign-in            # lists which CLIs are signed in
dagu sandbox sign-out codex
```

The sign-in is for one person on one host. Every agent that uses it can read its credential, and can send it to any address that [`network`](#what-the-agent-can-send-out) allows. For a team, or for steps that run on several [workers](./workers), use a [model connection](#connection).

- Several steps and workflows can use the sign-in at the same time. Settings and session history stay in each sandbox.
- A step that sets a credential of its own, such as `ANTHROPIC_API_KEY` or `CODEX_API_KEY`, uses that one and not the sign-in.
- Each namespace has its own sign-ins. On the command line, name it with `--namespace`.
- If your image has its own Claude Code, it must be version 2.1.144 or later. An older one does not find the sign-in.

### Sign In to Another CLI {#sign-in-other}

Any other CLI keeps its sign-in in a [named sandbox](./reuse#named-or-temporary). Steps that use this sandbox are then signed in.

1. Select **Resources > Sandboxes**, then **New sandbox**. Name it `dev` and select **Create**. A terminal opens in it.
2. Install the CLI if the image does not have it, start it, and follow its sign-in.
3. Close the terminal.

The sign-in stays in the sandbox until the sandbox is deleted, by a person or by the host when it [deletes unused sandboxes](./resources#keep-unused). When an agent step fails in it, for example because the sign-in ended, the details of the step have the button **Open the sandbox to sign in**.

On the command line, `shell` downloads the CLI as a step does:

::: code-group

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

## Permissions {#permissions}

Nobody can answer an agent that asks before it edits a file or runs a command, since a step has no terminal. On the host, you [allow what the task needs](/step-types/harness/options#with-to-flag-mapping) in `args`. In a sandbox, the sandbox protects the host instead, so Dagu starts the CLI with its option to work without asking:

| `provider` | Dagu adds |
| --- | --- |
| `claude`, `antigravity` | `--dangerously-skip-permissions` |
| `codex` | `--dangerously-bypass-approvals-and-sandbox` |
| `opencode` | `--auto` |
| `copilot` | `--allow-all` |
| `gemini`, `qwen` | `--yolo` |
| `cursor` | `--force` |
| `grok` | `--always-approve` |
| `droid` | `--skip-permissions-unsafe` |
| `kiro` | `--trust-all-tools` |
| `aider` | `--yes-always` |
| `deepseek` | `--permission-mode danger-full-access` |
| Any other built-in CLI | Nothing |
| A [custom CLI](#custom-clis) | Nothing, also when its `binary` is one of the CLIs above |

Where Dagu adds nothing and the CLI asks, set its option in `args`.

**To allow less,** set a permission option of the CLI yourself. Dagu then adds none:

```yaml
steps:
  - id: fix
    sandbox: { name: dev }
    action: harness.run
    with:
      provider: claude
      args: ["--permission-mode", "acceptEdits"]
      prompt: Fix the failing tests.
```

An option that can hold permissions, such as `--settings` of Claude Code, counts too.

The agent can still change or delete everything in the [working directory](./files#files), and [send what it reads](#what-the-agent-can-send-out) to any destination that `network` allows.

## What the Agent Can Send Out {#what-the-agent-can-send-out}

Without `network`, the agent can send what it reads to any public address: the working directory, the variables and secrets of its step, and its sign-in. List the destinations to limit this. Besides its model, this agent reaches only npm and GitHub:

```yaml
steps:
  - id: fix
    sandbox:
      name: dev
      network:
        - registry.npmjs.org
        - github.com       # git over HTTPS
        - api.github.com   # The GitHub API, also for gh
    action: harness.run
    with:
      provider: codex
      connection: openai-main
      model: gpt-5.5
      prompt: Fix the failing tests.
```

### Hosts of the Model {#model-hosts}

The example does not list OpenAI, because Dagu makes the requests of a [model connection](#connection) outside the sandbox. With an API key or a sign-in, the CLI makes them itself, so add the hosts:

| The CLI uses | Add to `network` |
| --- | --- |
| A model connection | Nothing |
| An API key of OpenAI | `api.openai.com` |
| An API key of Anthropic | `api.anthropic.com` |
| An API key of Google Gemini | `generativelanguage.googleapis.com` |
| An API key of DeepSeek | `api.deepseek.com` |
| The sign-in of Codex | `chatgpt.com`, `auth.openai.com` |
| The sign-in of Claude Code | `api.anthropic.com`, `platform.claude.com` |
| The sign-in of Gemini CLI | `cloudcode-pa.googleapis.com`, `oauth2.googleapis.com` |
| The sign-in of Droid | `api.factory.ai`, `api.workos.com` |
| The sign-in or a token of Copilot | `api.github.com`, `"*.githubcopilot.com"` |

- **An API key** needs the same host in every CLI. OpenCode with a key of OpenAI needs `api.openai.com`, as Codex does.
- **A sign-in** expires, and the CLI renews it at `auth.openai.com`, `platform.claude.com`, `oauth2.googleapis.com`, or `api.workos.com`. Without that host, the agent works until then, and then fails.

For any other CLI or provider, run the step once. Its **Details** in the UI list each refused destination, and [**Allow**](./network#allow) adds the ones that you want. An agent may also try hosts that it can do without, such as those for telemetry and plugins.

## The Agent CLI

Dagu looks for the CLI in the sandbox and never uses the one of the host. The entries of `fallback` run in the same sandbox.

| CLI | When the sandbox lacks it |
| --- | --- |
| Claude Code, Codex, Copilot, goose, OpenCode | Dagu downloads the Linux build once per host, checks it, and shares it with the sandbox. On Linux this needs kernel 5.12 or later |
| Any other | The step fails. Install the CLI with [`setup`](./tools), or use an image that has it |

In a new sandbox of `node:26`, which has none of these CLIs, Dagu downloads the CLI and the image at the same time. With another image, it first looks for the CLI in the sandbox.

For example, DeepSeek Harness (`dsh`) needs a `setup`:

```yaml
working_dir: ~/src/shop

secrets:
  - name: DEEPSEEK_API_KEY
    provider: env
    key: DEEPSEEK_API_KEY

steps:
  - id: fix
    sandbox:
      name: dev
      setup: |
        npm install -g pnpm
        PNPM_HOME=/usr/local pnpm add -g --config.node-linker=hoisted @deepseek-ai/dsh
    secrets: [DEEPSEEK_API_KEY]
    action: harness.run
    with:
      provider: deepseek
      prompt: Fix the failing tests.
```

The setup runs once in the sandbox. Later steps and runs find `dsh` there.

`dsh` needs an API key or a [model connection](#connection). Its account sign-in is for its own web UI, and the headless mode that Dagu runs ignores it.

### Custom CLIs {#custom-clis}

A [custom CLI](/step-types/harness/custom) runs in a sandbox that has it. Install it with `setup`, and give it the API key of its model:

```yaml
harnesses:
  review-bot:
    binary: review-bot

secrets:
  - name: OPENAI_API_KEY
    provider: env
    key: OPENAI_API_KEY

steps:
  - id: review
    sandbox:
      name: dev
      setup: npm install -g @acme/review-bot
      network:
        - registry.npmjs.org   # For setup
        - api.openai.com       # The model of review-bot
    secrets: [OPENAI_API_KEY]
    action: harness.run
    with:
      provider: review-bot
      prompt: Review the last commit.
```

- **Authentication:** A custom CLI cannot use a [model connection](#connection) or the [sign-in of Claude Code or Codex](#sign-in), also when it runs the same program. Instead of a key, you can [sign it in in a named sandbox](#sign-in-other).
- **Network:** The CLI connects to its model itself, so a `network` list needs the host of the model. It can also be a [private address](./network#network) or a [service on the host](./network#host), for a model server of your own.

Dagu adds [no permission option](#permissions) to a custom CLI. If the CLI asks before it acts, turn that off in the `args` of the step:

```yaml
harnesses:
  my-claude:
    binary: claude
    prefix_args: ["-p"]

steps:
  - id: fix
    sandbox: { name: dev }
    action: harness.run
    with:
      provider: my-claude
      args: ["--dangerously-skip-permissions"]
      prompt: Fix the failing tests.
```

Do not put this option in `prefix_args`. Every step that uses the CLI gets those arguments, also a step on the host, where no sandbox limits the agent.

When `binary` is `claude`, `codex`, `copilot`, `goose`, or `opencode`, Dagu adds the CLI as in the table above. A path, such as `/usr/local/bin/claude`, names a file of the sandbox, so Dagu adds nothing.

## Commits, Branches, and Pushes {#push-what-the-agent-changed}

An agent commits under your name, and several agents can work on one repository at once, each on a branch of its own. Push from another sandbox, since git on the host would run hooks that the agent wrote. A person can [review the changes](./git#review) in the UI before that. [Git in a Sandbox](./git) has the workflows.

## Limit the Tools of the Agent {#agent-run}

A sandbox protects the host, but the agent can still use every tool of its CLI there. To choose the tools too, use [`agent.run`](/step-types/harness/agent-run):

```yaml
working_dir: ~/src/shop

steps:
  - id: review
    sandbox: { name: dev, network: [] }
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Review the last commit.
      tools:
        builtin:
          read: true
          shell: { allow: ["npm test"] }
```

The agent has the tools that the step names, as on the host, so Dagu adds no permission option. The model works through the [connection](#connection), also with `network: []`. It does not use a [sign-in](#sign-in).

## Skills, Chats, MCP Servers, and Token Usage {#services}

What Dagu gives an agent works in a sandbox as on the host:

- **[Skills](/step-types/harness/skills).** The agent reads them in the sandbox, and the working directory gets no copy.
- **[Chats, questions, and conversations](/writing-workflows/chat-steps).** A conversation is not tied to a sandbox. Its next turn can run in another one, or on the host.
- **MCP servers.** Claude Code calls the tools of the servers in [`mcp_servers`](/step-types/harness/claude#mcp-servers). Their credentials stay on the host.
- **Token usage.** The details of the run show it, for Claude Code and Codex on their own key or sign-in, and for every CLI on a connection.

They need no entry in `network`, and work with `network: []`.

## Steps That Cannot Have a Sandbox {#limits}

Two kinds of agents cannot run in a sandbox:

- an [ACP agent](/step-types/harness/acp)
- the managed OpenCode service, with `managed: true`

This also applies when only an entry of `fallback` uses one of them. If the workflow has a `sandbox`, set `sandbox: false` on the step. It then runs without the sandbox. Without `sandbox: false`, validation fails.

A step that uses only remote ACP agents does not need `sandbox: false`, because these agents run on their own hosts.

To isolate a local ACP agent from the host, run its CLI as a [`provider`](/step-types/harness/reference#supported-providers) in a sandbox, without ACP.
