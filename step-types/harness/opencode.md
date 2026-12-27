---
description: Run OpenCode as a workflow step, either as a managed session with a live Agent tab and in-browser approvals, or as a one-shot opencode run command.
---

# OpenCode

[OpenCode](https://opencode.ai) is an open-source coding agent. With `provider: opencode`, a `harness.run` step gives it a task and saves its final reply. On a Dagu server or a worker, you can follow the agent in the UI while it works, and answer its questions there.

[Coding agents](./) describes what all agents share, such as fallbacks and output handling.

## Setup

1. Install OpenCode for the account that runs Dagu. See the [OpenCode docs](https://opencode.ai/docs/).
2. Log in to a model provider as that account with `opencode auth login`. OpenCode stores the credential in `~/.local/share/opencode/auth.json`.
3. Start Dagu with `dagu server`, `dagu start-all`, or a worker so that managed sessions are available. See [Service Setup](#service-setup) to pass API keys instead.

## Basic Usage

```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: opencode
      model: openai/gpt-5
      variant: high
      prompt: Implement the change described in ISSUE.md and run the relevant tests.
    output: RESULT
```

The final reply is the step's stdout and is saved as `RESULT`. To follow the agent, open the run in the UI and select the **Agent** tab. A run that you start with `dagu start` has no such tab, because it uses the [CLI](#two-modes).

## Managed Session or CLI {#two-modes}

Dagu runs OpenCode in one of two ways:

- **Managed session:** Dagu keeps an OpenCode server running, and the step is a session on it. The run gets an **Agent** tab with the live timeline, tool calls, changed files, and token usage, and you answer OpenCode's permission requests and questions in the browser.
- **CLI:** Dagu runs `opencode run "<prompt>" [flags]` once, like the other [providers](./reference#supported-providers).

Dagu uses a managed session when it can. It runs the CLI when one of these holds:

- **No OpenCode server runs beside the step.** `dagu server`, `dagu start-all`, and workers keep one. A direct `dagu start`, a standalone `dagu scheduler`, and the embedded engine do not.
- **The step runs in a container or a [sandbox](/writing-workflows/sandbox/agents),** or has an [identity](/features/identity/).
- **The step has an option that only the CLI takes:** `args` that are not empty, [`skills`](./skills), a [model connection](#use-a-model-connection), or any other option that is not one of the [Managed Options](#managed-options).

To decide it yourself, set `managed` on the step:

| `managed` value | Behavior |
|-----------------|----------|
| not set | Managed session when possible, otherwise the CLI, with a note in stderr |
| `true` | Managed session only. The step fails when it is not possible |
| `false` | Always the CLI |

Dagu changes from a managed session to the CLI only before the session exists.

## Managed Sessions {#managed-sessions}

Each managed step has its own conversation. When a run has several, the **Agent** tab lets you pick one by step name.

### Approvals and Questions

```mermaid
stateDiagram-v2
  [*] --> running
  running --> waiting: OpenCode asks for permission or a question
  waiting --> running: you answer in the Agent tab
  running --> succeeded: final reply
  running --> failed: session error
```

When OpenCode needs an answer, the step enters `waiting`, and the run enters `waiting` once no other step is running. Answer with **Allow once**, **Allow for this Dagu session**, or **Reject**, or fill in the question form. The same session then continues.

- **Allow for this Dagu session** also allows later requests that match the pattern that OpenCode proposes. It holds for the current session only: a new session of the step, such as after a session error, asks again. Dagu never stores an OpenCode-wide `always` grant.
- You can answer while other steps of the run are still running.
- If the DAG uses an enabled [global queue](/server-admin/queues), the resumed run goes through the scheduler. Run `dagu start-all` so the scheduler shares the server's OpenCode host.

### Resume, Retry, and Restarts

- Resuming a waiting or interrupted step reconnects to the work already sent to OpenCode, without sending the prompt again.
- Retrying a step after a terminal session error starts a new session and sends the original prompt again.
- A new run of the DAG starts an independent conversation.
- In distributed mode, retries and resumes go to the worker that owns the session.
- A session survives Dagu and OpenCode restarts when the service account, OpenCode data directory, workspace, and worker identity stay the same. If the owning worker is offline or the session is gone, Dagu refuses the answer, the question stays open, and the run offers a clean restart.

**Start clean session** starts a new session and retries the step with its original prompt. It does not revert files the agent already changed.

### Stop and Timeout

Stopping, cancelling, or timing out a managed step interrupts its turn and waits, for a bounded time, until OpenCode reports the session idle. A stop never starts a fallback provider or the CLI mode. In a session passed with `session:`, only the turn Dagu started is interrupted.

### Session Cleanup

Sessions that Dagu creates or forks belong to the DAG run, not to one attempt, and remain after success, failure, abort, and retry. Deleting the run, by hand or through history retention, queues their removal; the owning server or worker deletes them when it is available. Sessions passed with `session:` are never deleted.

### Managed Options

A managed session takes these `with` keys: `agent`, `model`, `variant`, `session`, `fork`, `title`, `file`, `command`, and `format: default`. Any other key, such as `share` or `format: json`, makes the step run the CLI, or fails it with `managed: true`. A managed session is never shared.

These keys stay under `with`: the managed server cannot read them from [`args`](./options#with-to-flag-mapping). `dagu validate` does not warn about them while `managed` is not `false`.

The session's token usage and cost count toward the step's [model usage](/step-types/llm/reference#model-usage).

## CLI Mode

Set `managed: false` to run the CLI once, or pass options in `args`. Dagu runs:

```text
opencode run "<prompt>" [flags]
```

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: opencode
      managed: false
      model: openai/gpt-5
      prompt: Review the current branch and list problems.
```

```text
opencode run "Review the current branch and list problems." --model openai/gpt-5
```

`model` passes as `--model`, as `provider/model`. Pass other options in `args`:

| Option | Description |
|--------|-------------|
| `--agent` | OpenCode agent to use |
| `--variant` | Reasoning effort, such as `high`. v1 CLI only |
| `--auto` | Approve permissions that are not explicitly denied. In a [sandbox](/writing-workflows/sandbox/agents#permissions), Dagu adds it |
| `--pure` | Run without external plugins |
| `--format` | `default`, or `json` for raw JSON events |
| `--share` | Share the session; may publish it at a public URL |

### Install Per Workflow

Declare OpenCode under DAG-level [`tools`](/writing-workflows/tools) to install a pinned release for CLI mode, with nothing preinstalled:

```yaml
working_dir: /srv/repos/app

tools:
  - anomalyco/opencode@v1.18.11

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: review
    action: harness.run
    with:
      provider: opencode
      managed: false
      model: openrouter/deepseek/deepseek-v4-flash
      prompt: Review the most recent commit. Reply with what changed, one risk, and a verdict.
```

The toolset directory is put first on the step's `PATH`, so the pinned release wins. It does not change the managed server.

## Use a Model Connection

With `connection`, OpenCode uses a key that Dagu holds instead of its own login. The connection must serve the Anthropic Messages or OpenAI Chat Completions API. The step always runs the CLI, never a managed session. Use [OpenCode v2](#opencode-v2). See [Model Connections for Coding Agents](./connections).

```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: opencode
      connection: anthropic-main
      model: claude-sonnet-4-6
      effort: high
      prompt: Implement the change described in ISSUE.md and run the relevant tests.
```

```text
opencode run "Implement the change described in ISSUE.md and run the relevant tests." --model dagu/claude-sonnet-4-6#high --standalone --title dagu
```

- `model` is a model ID of the connection, without a provider prefix. Dagu passes it as `--model dagu/<model>`, where `dagu` is the only provider that OpenCode may use for the attempt.
- `effort` follows the model after `#`.
- `--standalone` makes the CLI run the prompt itself. Without it, a background OpenCode service of the account could take the prompt, with its own login and configuration.
- Each attempt runs with new, empty configuration, data, state, and cache folders, and with project configuration turned off, so no stored login, global configuration, or project configuration loads. Dagu removes every `OPENCODE_` variable, and turns off the instructions and skills of Claude Code, web search, and the model catalog download.
- OpenCode loads no skill on its own, so skills that [`with.skills`](./skills) installs reach it only through the line Dagu adds to the prompt.
- `--server` and `managed: true` fail validation with `option_conflict`, and so does any short option in `args`, since Dagu cannot tell which option it stands for.
- The attempt fails before OpenCode starts while the host has an OpenCode configuration of the system, such as `/etc/opencode`, or the Windows registry value `HKLM\SOFTWARE\Policies\opencode\Config`. See [Host Configuration](./connections#host-configuration).

## Service Setup {#service-setup}

The managed OpenCode server runs as the Dagu service account and receives only a small set of environment variables, such as `HOME`, `PATH`, proxy settings, and `XDG_*` paths. Authenticate that account with `opencode auth login`, or forward provider keys explicitly in the server configuration:

```yaml
# config.yaml
opencode:
  executable: opencode
  env_passthrough:
    - OPENAI_API_KEY
```

| Key | Environment variable | Default | Description |
|-----|----------------------|---------|-------------|
| `opencode.executable` | `DAGU_OPENCODE_EXECUTABLE` | `opencode` | OpenCode command or path |
| `opencode.env_passthrough` | `DAGU_OPENCODE_ENV_PASSTHROUGH` (comma-separated) | | Exact variable names forwarded to the server |

Dagu sets the server's sign-in itself, so `env_passthrough` rejects `OPENCODE_PASSWORD`, `OPENCODE_SERVER_USERNAME`, `OPENCODE_SERVER_PASSWORD`, and names that start with `_DAGU_INTERNAL_`; the configuration fails to load with them.

Dagu does not change OpenCode's configuration or add plugins. Existing configuration, including MCP servers, applies; add any variables those MCP servers read to `env_passthrough`. To let the agent operate Dagu, add the [Dagu MCP server](/mcp/clients/opencode) to OpenCode yourself.

DAG-level `secrets` and `tools` reach only steps that run the CLI. The managed server does not read them.

::: warning
One managed server serves all workflows of a Dagu process, as the Dagu service account. They share its OpenCode login, sessions, and files.

- **To limit what an agent can reach**, run it in a [sandbox](/writing-workflows/sandbox/agents) (beta) or a [container](./container/). Both use CLI mode.
- **To keep workflow authors apart**, give each group [its own Dagu server](/features/connections/security#local-mode). Separate workers do not keep them apart: a workflow chooses its own worker, and can always run on the server.
:::

## OpenCode v2

Install v2 with `npm install -g @opencode/cli`; v1 is the `opencode-ai` package. Dagu checks the server's API capabilities at startup and picks the protocol from its version.

- `variant` requires `model`. Set both, or write `model: provider/model#variant`.
- The v2 CLI does not accept `--variant` or `--command`. Use managed mode for those options.
- A managed v2 `command` must submit a prompt to the current session, as template commands do. A command that only changes settings or starts a separate subagent produces no result.
- A missing command, model, or location fails the step with OpenCode's error name. Only a missing session marks the session unavailable.

## Related

- [Coding Agents](./): providers, fallbacks, defaults, push-back
- [Agents in a Sandbox](/writing-workflows/sandbox/agents) (beta), and [Run Agents in a Container](./container/)
- [OpenCode CLI docs](https://opencode.ai/docs/cli/)
- [OpenCode providers](https://opencode.ai/docs/providers/)
