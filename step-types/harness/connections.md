---
title: Model Connections for Coding Agents
description: Let a coding agent use a model provider's API key that Dagu holds, instead of its own login, without the agent ever holding the key.
---

# Model Connections for Coding Agents

A [model connection](/features/connections/models) keeps the API key of a model provider on the Dagu server. With `connection`, an agent CLI uses that key instead of its own login. The hosts that run the step then need no login of the CLI, and the CLI never holds the key.

In `harness.run`, a connection is optional. In `agent.run`, it is optional for Claude Code and Codex, and every other CLI that can use a connection [needs one](#agent-run).

This step runs Claude Code on the connection `anthropic-main`. If it fails, Codex runs on `openai-team`:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      effort: high
      prompt: Review the last commit and list concrete bugs.
      fallback:
        - provider: codex
          connection: openai-team
          model: gpt-5.5
```

Create the connections first, on the **Connections** page or with `dagu connection add model`. See [Add a Model Connection](/features/connections/models#add-a-model-connection).

## How It Works

An attempt is one run of a CLI: that of the step itself, or that of a `fallback` entry. For each attempt, Dagu starts a relay, a local address on `127.0.0.1`, and points the CLI at it. The CLI gets a secret that works only for this relay. The relay adds the API key to each request and sends the request to the provider. On a distributed worker, the key stays on the coordinator.

### Settings of the CLI

The CLI does not use the settings and logins of the account that runs Dagu:

- It starts with a new configuration folder that holds only what Dagu writes.
- Dagu removes the environment variables that would change its model, provider, key, effort, permissions, or what it loads. For example, `CLAUDE_CODE_EFFORT_LEVEL` has no effect on Claude Code, and `DSH_PERMISSION_MODE` has none on DeepSeek Harness.
- Keys of other providers stay, such as `OPENAI_API_KEY` on a Claude Code step. So do telemetry settings, such as `OTEL_*`.

The [provider pages](./reference#supported-providers) list what else changes for a CLI.

### Failed Requests

When the provider refuses a request, the relay tells the CLI not to retry it, although a few CLIs may still do so. The step's `retry_policy` and `fallback` decide what happens after the attempt fails.

The error of a failed attempt names the connection and the reason, such as `model_not_allowed` for a model that the connection does not allow, or `key_rejected` when the provider refuses the key. [The Model Gateway](/features/connections/models#the-model-gateway) lists every reason.

## Step Fields {#keys}

| Field | Description |
|-----|-------------|
| `connection` | Name of a model connection, written literally. Set it on the step, on a `fallback` entry, or, for `harness.run`, in DAG-level `harness:` |
| `model` | A model ID of the connection, or an alias that the CLI knows, such as `sonnet` for Claude Code. Required, unless the DAG's `llm.connection` names the same connection and `llm.model` gives one model |
| `effort` | `low`, `medium`, `high`, `xhigh`, or `max`, within the levels of the CLI in the [support table](./reference#cli-support) |

- In `harness.run` without `connection`, `model` and `effort` are ordinary options of the CLI, which uses its own login.
- A level that the CLI never takes fails validation with `effort_unsupported`, such as any level on Goose or Qwen Code. A level that it does not take on the connection's [protocol](#which-clis-take-it) fails the run at the start with the same error.
- A step whose `provider` is a `${...}` reference cannot set `connection`.

## Which CLIs Can Use a Connection {#which-clis-take-it}

A CLI and a connection work together when they share a protocol, the kind of model API that both speak. For example, Codex needs a connection that serves `openai-responses`, and the Gemini CLI one that serves `gemini-generate-content`, as the `google-gemini` preset does. The [support table](./reference#cli-support) lists the protocols of each CLI. When several match, Dagu uses the first one in the order of the CLI. When none does, the run fails before its first step with `protocol_mismatch`.

These cannot use a connection:

- **Amp, Antigravity CLI, Cursor, Grok Build, Kimi Code, Kiro CLI, and Oh My Pi** have no protocols. `connection` fails validation.
- **A [custom harness](./custom)** cannot take it beside `args`, and passes it to its CLI as a flag in the [deprecated form](./reference#options-as-keys).
- **A [remote ACP agent](./acp#remote-agent)** refuses it.

## In `agent.run` {#agent-run}

Set `connection` and `model` on the step, or once for the workflow under `llm`:

```yaml
llm:
  connection: anthropic-main
  model: claude-sonnet-4-6

steps:
  - id: summarize
    action: agent.run
    with:
      provider: claude
      prompt: List three risks of running database backups at noon.
```

Without a connection, Claude Code and Codex use [their login](./agent-run#login) on the host. For every other CLI that can use a connection, and in a sandbox, validation fails with `connection_required`.

## Require Connections

With `ai.require_connections: true` in the server configuration, no attempt may use a CLI's own login. An attempt without `connection`, of a CLI with protocols, takes the DAG's `llm.connection`, and `llm.model` unless it sets `model`:

```yaml
working_dir: /srv/repos/app

llm:
  connection: anthropic-main
  model: claude-sonnet-4-6

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      prompt: Review the last commit and list concrete bugs.
```

Under the setting, this step runs on `anthropic-main`. Without it, Claude Code uses its own login and `llm` does not apply.

Any other attempt would use a CLI's own login: an attempt of a CLI without protocols, of a custom harness, or of a `provider` that is a `${...}` reference, or one without `connection` in a DAG without `llm.connection`. `dagu validate` rejects it, and the run fails before its first step:

```text
connection_required: ai.require_connections is on, and claude would use the CLI's own sign-in; set connection
```

The run also fails with `connection_required` when the CLI cannot use `llm.connection`, such as Codex on a connection that serves only the Anthropic API.

## Limits

- **Containers.** A step on a connection cannot run in a container. It fails validation with `option_conflict`. It can run in a [sandbox](/writing-workflows/sandbox/agents#connection).
- **Options that change the provider.** In `harness.run`, an option that would change the CLI's provider, address, or key fails validation with `option_conflict`, such as `--cloud` for Codex or `--server` for OpenCode. The pages of [Claude Code](./claude#refused-options), [Codex](./codex#use-a-model-connection), [OpenCode](./opencode#use-a-model-connection), and [Pi](./pi#use-a-model-connection) list theirs. `agent.run` does not check `args`, so leave such options out.
- **Short options.** In `harness.run`, write the options in `args` in their long form. With every CLI except Copilot and the Gemini CLI, Dagu refuses short options, such as `-c`, with the same error, because it cannot tell what they stand for.
- **Managed OpenCode.** An OpenCode step on a connection runs the CLI. `managed: true` fails validation with `option_conflict`.
- **Local models.** A run on a worker cannot use a connection whose base URL is a loopback address, such as the default of the `ollama` preset.
- **Connections turned off.** With `experimental_connections: false`, a step on a connection fails before its CLI starts.

## Host Configuration {#host-configuration}

Some CLIs also read configuration files of the host, which rank above anything Dagu sets for the attempt. Such a file can send model requests elsewhere, add tools, or run commands. While the host has one, an attempt of that CLI on a connection fails before the CLI starts, and the error names the file. An attempt of `harness.run` on the CLI's own login makes no such check, and neither does one in a sandbox, where the CLI does not read these files.

| CLI | Linux | macOS | Windows |
|-----|-------|-------|---------|
| Codex | `/etc/codex/config.toml`, `managed_config.toml`, `requirements.toml`, `hooks.json`, `rules/*.rules`, and `skills` there | The same, and the managed preferences of `com.openai.codex` | `config.toml`, `requirements.toml`, `hooks.json`, `rules\*.rules`, and `skills` in `ProgramData\OpenAI\Codex`, and the registry value `HKLM\SOFTWARE\Policies\OpenAI\Codex\RequirementsPath` |
| Copilot | `/etc/github-copilot/managed-settings.json` | `/Library/Application Support/GitHubCopilot/managed-settings.json`, and the managed preferences of `com.github.copilot` | `C:\Program Files\GitHubCopilot\managed-settings.json`, and the registry key `HKLM\SOFTWARE\Policies\GitHubCopilot` |
| Droid | `/etc/factory/settings.json` | `/Library/Application Support/Factory/settings.json` | `C:\Program Files\Factory\settings.json` |
| Gemini CLI | `/etc/gemini-cli/policies` | `/Library/Application Support/GeminiCli/policies` | `C:\ProgramData\gemini-cli\policies` |
| Goose | `/etc/goose/config.yaml` | `/etc/goose/config.yaml` | None |
| Kilo Code | `/etc/kilo` | `/Library/Application Support/kilo`, and the managed preferences of `ai.opencode.managed` | `kilo` in `ProgramData` |
| OpenCode | `/etc/opencode` | `/Library/Application Support/opencode`, and the managed preferences of `ai.opencode.managed` | `ProgramData\opencode`, and the registry value `HKLM\SOFTWARE\Policies\opencode\Config` |

Managed preferences live in `/Library/Managed Preferences`. A path that Dagu cannot read counts as present. Remove the file, or run the step on a host without it.

## Notes on Single CLIs {#cli-notes}

Some CLIs have special behavior on a connection:

- **Cline** works in the step's working directory without asking whether to trust it.
- **Droid** has its own effort levels for the models that are built into it, and uses them for a `model` with the same ID. When such a model lacks the level in `effort`, Droid uses the model's default and reports no error. For example, `xhigh` on `claude-sonnet-4-5-20250929` runs without thinking.
- **Kilo Code** and **OpenCode** run the prompt themselves. They do not pass it to a background service of the account, which has its own login and configuration.
- **Kilo Code** in `harness.run` still loads the `.kilo` and `.kilocode` folders in the home directory.

## Related

- [Model Connections](/features/connections/models): presets, keys, the model list, and the gateway
- [Coding Agents](./): providers, options, and fallbacks
