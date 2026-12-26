---
description: Let a harness.run agent CLI use a model provider's API key that Dagu holds, instead of its own login, without the CLI ever holding the key.
---

# Model Connections in `harness.run`

A [model connection](/features/connections/models) keeps a model provider's API key on the Dagu server. With `connection`, an attempt of the agent CLI uses that key instead of the CLI's own login, and the CLI never holds the key:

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

Each attempt gets a relay on `127.0.0.1` with a secret of its own. Dagu points the CLI at the relay and gives it only that secret. The relay adds the key on the way to the provider. On a distributed worker, the key stays on the coordinator.

- The CLI starts with a new configuration folder that holds only the settings Dagu writes, so it loads no stored login and no user settings. Dagu removes each variable that would pick the CLI's model, route, key, effort, permissions, or what it loads, such as `CLAUDE_CODE_EFFORT_LEVEL` for Claude Code, `CLAUDE_THINKING_TYPE` for Goose, or `DSH_PERMISSION_MODE` for DeepSeek Harness. Keys of other providers stay, such as `OPENAI_API_KEY` on a Claude Code step, and so do telemetry settings such as `OTEL_*`. The [provider pages](./reference#supported-providers) list what else changes.
- OpenCode and Kilo Code run the prompt themselves and never hand it to a background service of the account, which has its own login and configuration. Cline treats the step's working directory as trusted, so it runs there without asking.
- When the provider refuses a request, the relay tells the CLI not to retry it. The step's `retry_policy` and `fallback` decide what happens next. A few CLIs may still send the request again.
- A failed attempt names the connection and the reason, such as `model_not_allowed` for a model that the connection does not allow, or `key_rejected` when the provider refuses the key. [The Model Gateway](/features/connections/models#the-model-gateway) lists every reason.

## Which CLIs Take It

Every CLI with protocols in the [support table](./reference#cli-support) takes `connection`: 13 of the 16 built-in CLIs. Amp, Cursor, and Kiro CLI have no protocols and fail validation with `adapter_missing`. A [custom harness](./custom) cannot take it beside `args`, and passes it to its CLI as a flag in the [deprecated form](./reference#options-as-keys). A [remote ACP agent](./acp#remote-agent) refuses it.

The connection must serve one of the CLI's protocols. The attempt uses the first protocol in the CLI's order that the connection serves. For example, Codex needs `openai-responses`, and the Gemini CLI needs `gemini-generate-content`, which the `google-gemini` preset serves. A connection that serves none fails the run before its first step with `protocol_mismatch`.

## Keys

| Key | Description |
|-----|-------------|
| `connection` | Name of a model connection, written literally. Set it on the step, on a `fallback` entry, or in DAG-level `harness:` |
| `model` | A model ID of the connection, or an alias that the CLI knows, such as `sonnet` for Claude Code. Required, unless the DAG's `llm.connection` names the same connection and `llm.model` gives one model |
| `effort` | `low`, `medium`, `high`, `xhigh`, or `max`, within the levels of the CLI in the [support table](./reference#cli-support) |

- Dagu gives `model` and `effort` to the CLI in the form it reads, such as `--model` and `--effort` for Claude Code. Without `connection`, the CLI uses its own login, and `model` and `effort` are ordinary flags.
- A level that the CLI takes on none of its protocols fails validation with `effort_unsupported`, such as any level on Goose or Qwen Code. A level that the CLI does not take on the connection's protocol fails the run at start with the same error.
- Droid gives a model ID that matches one of Factory's built-in models the levels of that model. It quietly uses that model's default level in place of one the model lacks, such as no thinking for `xhigh` on `claude-sonnet-4-5-20250929`.
- A step whose `provider` is a `${...}` reference cannot set `connection`.

## Limits

- A step on a connection cannot run in a container. It fails validation with `option_conflict`. It can run in a [sandbox](/writing-workflows/sandbox/agents#connection).
- An option that changes the CLI's provider, endpoint, or credential fails validation with `option_conflict`, such as `--cloud` for Codex, or `--server` and `managed: true` for OpenCode. The provider pages list these options. Dagu reads each long option in `args` by its name, and refuses a short option in `args` of a CLI with such options, such as `-c` for Codex, since it cannot tell which option a short option stands for.
- An OpenCode step on a connection runs the CLI, never the managed session.
- A run on a worker cannot use a connection whose base URL is a loopback address, such as the default of the `ollama` preset.
- While `experimental_connections: false` turns connections off, a step on a connection fails before its CLI starts.

## Host Configuration {#host-configuration}

Some CLIs also read configuration files of the host, which rank above anything Dagu sets for the attempt. Such a file can send model requests elsewhere, add tools, or run commands. While the host has one, an attempt of that CLI on a connection fails before the CLI starts, and the error names the file. An attempt on the CLI's own login makes no such check, and neither does one in a sandbox, where the CLI does not read these files.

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

Any other attempt would use a CLI's own login: an attempt of a CLI without protocols or of a custom harness, or one without `connection` in a DAG without `llm.connection`. `dagu validate` rejects it, and the run fails before its first step:

```text
connection_required: ai.require_connections is on, and claude would use the CLI's own sign-in; set connection
```

The run also fails with `connection_required` when the CLI cannot use `llm.connection`, such as Codex on a connection that serves only the Anthropic API.

## Related

- [Model Connections](/features/connections/models): presets, keys, the model list, and the gateway
- [Coding agents (`harness.run`)](./): providers, options, and fallbacks
