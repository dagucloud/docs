---
title: Coding Agent Reference
description: Providers, connection protocols, effort levels, step fields, and exit codes of harness.run and agent.run.
---

# Coding Agent Reference

## Providers {#supported-providers}

Both actions take these providers. The commands are those of `harness.run`:

| Agent | `provider` | Command Dagu runs | `with.stdin` |
|-------|------------|-------------------|--------------|
| [Claude Code](./claude) | `claude` | `claude -p [flags]`, with the prompt on stdin; with `--input-format` other than `text`, [after `-p`](./claude#input-format) | piped to stdin, after the prompt |
| [Codex](./codex) | `codex` | `codex exec "<prompt>" [flags]` | piped to stdin |
| [GitHub Copilot](./copilot) | `copilot` | `copilot -p "<prompt>" [flags]` | piped to stdin |
| [OpenCode](./opencode) | `opencode` | managed session, or `opencode run "<prompt>" [flags]` | piped to stdin (CLI) |
| [Pi](./pi) | `pi` | `pi -p [flags] -- "<prompt>"` | added to the prompt |
| Gemini CLI | `gemini` | `gemini -p "<prompt>" [flags]` | piped to stdin |
| Antigravity CLI | `antigravity` | `agy -p "<prompt>" [flags]` | added to the prompt |
| Cursor | `cursor` | `cursor-agent -p "<prompt>" [flags]` | added to the prompt |
| Grok Build | `grok` | `grok --single="<prompt>" [flags]` | added to the prompt |
| Kimi Code | `kimi` | `kimi -p --stdin [flags]`, with the prompt on stdin | added to the prompt |
| Cline | `cline` | `cline " " [flags]`, with the prompt on stdin | added to the prompt |
| Aider | `aider` | `aider --message "<prompt>" [flags]` | added to the prompt |
| Qwen Code | `qwen` | `qwen [flags]`, with the prompt on stdin | added to the prompt |
| Goose | `goose` | `goose run --text "<prompt>" [flags]` | added to the prompt |
| Kiro CLI | `kiro` | `kiro-cli chat --no-interactive "<prompt>" [flags]` | added to the prompt |
| Droid | `droid` | `droid exec "<prompt>" [flags]` | added to the prompt |
| Amp | `amp` | `amp -x "<prompt>" [flags]` | piped to stdin |
| DeepSeek Harness | `deepseek` | `dsh --profile headless [flags] -- "<prompt>"` | added to the prompt |
| Kilo Code | `kilo` | `kilo run --auto [flags] -- "<prompt>"` | piped to stdin |
| Oh My Pi | `omp` | `omp -p [flags]`, with the prompt on stdin | added to the prompt |

Codex gets `--skip-git-repo-check`, Gemini CLI `--skip-trust`, Goose `--quiet`, and Kilo Code `--auto` by default, so they run unattended. For any other CLI, write a [custom harness definition](./custom). For agents that speak the Agent Client Protocol, see [ACP Agents](./acp).

## What Each CLI Supports {#cli-support}

<!--
Copied from the agent CLI table of skills/dagu/references/steptypes.md in
the dagu repository, which `make schema` generates from the CLI registry.
Copy the rows again when they change; do not edit them by hand. Columns
for other step types are left out.
-->

| CLI | Protocols | `effort` | Skills from GitHub |
|-----|-----------|----------|--------------------|
| `aider` | `openai-chat`, `anthropic-messages`, `gemini-generate-content` | `low`, `medium`, `high`, `xhigh`, `max`; None on `anthropic-messages`; None on `gemini-generate-content` | No |
| `amp` | None | None | Yes |
| `antigravity` | None | None | Yes |
| `claude` | `anthropic-messages` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `cline` | `anthropic-messages`, `openai-chat`, `gemini-generate-content` | `low`, `medium`, `high`, `xhigh` | Yes |
| `codex` | `openai-responses` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `copilot` | `anthropic-messages`, `openai-responses`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `cursor` | None | None | Yes |
| `deepseek` | `openai-chat`, `openai-responses`, `anthropic-messages`, `gemini-generate-content` | `low`, `medium`, `high`, `xhigh`, `max`; `low`, `medium`, `high`, `xhigh` on `gemini-generate-content` | No |
| `droid` | `anthropic-messages`, `openai-responses`, `openai-chat` | `low`, `medium`, `high`, `xhigh` | Yes |
| `gemini` | `gemini-generate-content` | `low`, `medium`, `high` | Yes |
| `goose` | `anthropic-messages`, `openai-responses`, `openai-chat` | None | Yes |
| `grok` | None | None | Yes |
| `kilo` | `anthropic-messages`, `openai-responses`, `gemini-generate-content`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max`; `low`, `medium`, `high` on `gemini-generate-content` | Yes |
| `kimi` | None | None | Yes |
| `kiro` | None | None | Yes |
| `omp` | None | None | No |
| `opencode` | `anthropic-messages`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `pi` | `anthropic-messages`, `openai-responses`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `qwen` | `openai-chat`, `anthropic-messages` | None | Yes |

- **Protocols** are the model APIs that the CLI can use through a [model connection](./connections), in the order it tries them. A CLI with none cannot take `connection`.
- **`effort`** lists the levels that the CLI takes on a connection. "On" a protocol limits the levels when the connection serves that API.
- **Skills from GitHub** says whether [`with.skills`](./skills) of `harness.run` can install a skill from GitHub for the CLI. Skills of the **Skills** page work with every CLI.

[Tools of the CLI](./agent-run#built-in-tools) lists the tools that `agent.run` can turn on for each CLI.

## Step Fields

| Field | Required | Description |
|-------|----------|-------------|
| `with.provider` | yes, unless `harness:` sets it for `harness.run` | A [provider](#supported-providers), or a `harnesses:` name |
| `with.prompt` | one of `prompt` and `prompt_files` | The task for the agent |
| `with.prompt_files` | one of `prompt` and `prompt_files` | [Prompt files](./options#prompt-files) |
| `with.args` | no | [Options of the CLI](./options#with-to-flag-mapping) |
| `with.model`, `with.effort` | no | The model, and with a connection, a level of the [support table](#cli-support) |
| `with.connection` | `agent.run`: [with most CLIs](./connections#agent-run), but not Claude Code and Codex | A [model connection](./connections) |
| `with.fallback` | no | [Agents to try after a failure](./retries#fallbacks) |
| `with.skills` | no | [Skills](./skills) |
| `with.mcp_servers` | no | MCP servers. In `harness.run`, for [Claude Code](./claude#mcp-servers) and [local ACP agents](./acp#mcp-servers). In `agent.run`, for every CLI [whose tools Dagu limits](./agent-run#dags-and-mcp-servers) and local ACP agents |
| `with.stdin` | no | [Extra input](./options#extra-input-on-stdin) |
| `with.session`, `with.session_config` | no | [ACP agents](./acp) only |
| `with.chat` | no | Claude Code, and Codex in `agent.run`: wait for a person after each turn. See [Chat Steps](/writing-workflows/chat-steps) |
| `with.ask_user` | no | Claude Code, and Codex in `agent.run`: let the agent ask a person. See [Let the Agent Ask](/writing-workflows/chat-steps#let-the-agent-ask) |
| `with.conversation` | no | Claude Code, and Codex in `agent.run`: continue a [named conversation](/writing-workflows/chat-steps#continue-a-conversation-across-steps) |
| `output_schema` | no | [JSON Schema](./output#structured-json-output) that the reply must match |

Only `harness.run` takes these:

| Field | Description |
|-------|-------------|
| `with.managed` | OpenCode only: the [managed session](./opencode#managed-sessions) |
| `with.acp_permission` | [ACP agents](./acp) only: the answer to their permission requests |

Only `agent.run` takes these:

| Field | Description |
|-------|-------------|
| `with.tools` | [Tools of the CLI](./agent-run#built-in-tools) that the agent can use |
| `with.dags` | [Workflows](./agent-run#dags-and-mcp-servers) that the agent can call |
| `with.system` | [Instructions](./options#system) for the CLI |
| `with.max_tool_iterations`, `with.max_tool_calls` | [Limits](./agent-run#limit-the-work) of one attempt |

## Exit Codes

| Exit code | Meaning |
|-----------|---------|
| `0` | The agent finished successfully |
| `75` | `agent.run`: the provider limits the rate of requests, or a subscription reached its usage limit. See [Wait for a Rate Limit](./agent-run#rate-limits) |
| `77` | `agent.run`: the provider rejected the key, or the CLI has no valid login. `retry_policy` never retries it |
| `124` | The step timed out or was cancelled |
| other non-zero | The agent's own exit code, or `1` when the step failed before the agent started |

A stopped [ACP agent](./acp#stopping-and-timeouts) reports the signal instead, such as `143`.

On failure, the error includes the last 1024 bytes of the agent's stderr and stdout.

## Options as Keys (Deprecated) {#options-as-keys}

Without `args`, every `with` key that is not a key of `harness.run` becomes a flag, such as `max_turns: 5` for `--max-turns 5`. `dagu validate` warns about each one and names what to pass in `args` instead. A key set to `false` turns off a default flag, such as `skip_git_repo_check: false` for Codex, which `args` cannot do.
