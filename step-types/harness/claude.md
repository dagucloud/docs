---
description: Run Claude Code as a workflow step with harness.run, choose its model and permissions, and control which settings and credentials it loads.
---

# Claude Code

[Claude Code](https://code.claude.com/docs/en/overview) is Anthropic's coding agent CLI. With `provider: claude`, Dagu runs it in print mode:

```text
claude -p "<prompt>" [flags]
```

The shared step contract, fallbacks, and output handling are on the [Coding agents](./) page.

## Setup

1. Install Claude Code on the host that runs the step. See the [setup guide](https://code.claude.com/docs/en/setup).
2. Authenticate the account that runs Dagu: log in once with `claude`, give the step `ANTHROPIC_API_KEY` through [secrets](/writing-workflows/secrets), or name a [model connection](#use-a-model-connection).
3. To run it in a container instead, see [Run Claude Code in a Container](./sandbox/claude-code).

## Basic Usage

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      model: sonnet
      prompt: Review the current branch for bugs and missing tests.
    output: REVIEW
```

```text
claude -p "Review the current branch for bugs and missing tests." --model sonnet
```

The final reply is the step's stdout and is saved as `REVIEW`.

## Let the Agent Edit Files

A step has no terminal, so a tool call that would ask for approval is not run. Grant what the task needs:

| Option | Flag | Effect |
|--------|------|--------|
| `permission_mode: acceptEdits` | `--permission-mode acceptEdits` | Accepts file edits without asking |
| `allowed_tools: "Bash(make test) Edit"` | `--allowed-tools "Bash(make test) Edit"` | Allows only the listed tools |
| `dangerously_skip_permissions: true` | `--dangerously-skip-permissions` | Skips every permission check |

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix_tests
    action: harness.run
    with:
      provider: claude
      permission_mode: acceptEdits
      allowed_tools: "Bash(make test)"
      prompt: Make `make test` pass without editing the tests.
```

::: warning
`dangerously_skip_permissions` lets the agent run any command as the Dagu account. Use it only inside a [sandbox](./sandbox/) with no access to secrets you do not want exposed.
:::

## Control What It Loads

Claude Code loads the account's user settings, `CLAUDE.md`, hooks, plugins, and MCP servers. To keep runs repeatable:

- `setting_sources: project,local` skips the account's user settings and keeps the repository's.
- `bare: true` skips hooks, plugins, auto-memory, and `CLAUDE.md` discovery. It also skips the keychain and OAuth, so it authenticates only with `ANTHROPIC_API_KEY` or an `apiKeyHelper`. On a subscription login the step fails with `Not logged in`.

## Use a Model Connection

With `connection`, Claude Code uses a key that Dagu holds instead of its own login. The connection must serve the Anthropic Messages API. See [Model Connections in `harness.run`](./connections).

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      connection: anthropic-main
      model: sonnet
      effort: high
      prompt: Review the current branch for bugs and missing tests.
    output: REVIEW
```

```text
claude -p "Review the current branch for bugs and missing tests." --effort high --model sonnet --setting-sources user
```

- `model` takes a model ID of the connection, or the alias `fable`, `haiku`, `opus`, or `sonnet`. Claude Code resolves the alias, so a connection that limits its models must allow the ID the alias resolves to.
- Each attempt runs with a new, empty `CLAUDE_CONFIG_DIR` and `--setting-sources user`, so no login and no settings file of the account or the repository loads. Dagu removes every other `ANTHROPIC_` and `CLAUDE_CODE_` variable from its environment, except telemetry settings such as `CLAUDE_CODE_ENABLE_TELEMETRY`, and also `MAX_THINKING_TOKENS`, so only the step's model and `effort` reach the CLI.
- `settings` and `setting_sources` fail validation with `option_conflict`.

## MCP Servers {#mcp-servers}

`mcp_servers` gives the agent the tools of MCP servers. Dagu's MCP gateway holds each server's credentials and calls the server for the agent:

```yaml
working_dir: /srv/repos/app

steps:
  - id: triage
    action: harness.run
    with:
      provider: claude
      prompt: Triage the open issues labeled bug, and comment on each with the likely cause.
      mcp_servers:
        - connection: tracker
          tools: [search_issues, get_issue, add_comment]
          unattended: [search_issues, get_issue, add_comment]
        - name: docs
          url: https://docs.example.com/mcp
          tools: [search]
          unattended: [search]
```

An entry names an `mcp` connection, or is an inline entry with `name` and `url`. See [MCP Servers](/features/connections/mcp-servers) to add a connection.

- Every tool of an MCP server counts as a write tool, and a `harness.run` step has no person to approve a call. The agent can call only the tools listed under `unattended`; any other call returns `approval_required` to the agent.
- Dagu starts Claude Code with `--strict-mcp-config`, a temporary `--mcp-config` file, and `--allowedTools` for each tool of the gateway, so the account's own MCP servers do not load. The agent sees a tool as `mcp__dagu_gateway__<entry>__<tool>`.
- `mcp_config`, `strict_mcp_config`, `allowed_tools`, `disallowed_tools`, `permission_prompt_tool`, and a bare `--` fail with `option_conflict`, as does an option value or prompt that starts with `-`. `permission_mode` still applies.
- Declare `mcp_servers` on the step. Every `fallback` entry must also use `claude`, and the step cannot run in a container.
- An inline entry's `url` and headers cannot refer to a secret, because Claude Code would hold the value. Use an `mcp` connection for a server that needs a key.
- When Claude Code exits successfully without reaching the gateway, the step fails with `gateway_unavailable`, and no fallback runs.
- On a distributed worker, the coordinator holds the credentials of each connection and calls its server.

## Common Options

| `with` key | Flag | Description |
|------------|------|-------------|
| `model` | `--model` | Alias such as `sonnet` or `opus`, or a full model name |
| `permission_mode` | `--permission-mode` | `acceptEdits`, `auto`, `bypassPermissions`, `manual`, `dontAsk`, or `plan` |
| `allowed_tools` | `--allowed-tools` | Tools to allow, such as `"Bash(git *) Edit"` |
| `disallowed_tools` | `--disallowed-tools` | Tools to deny |
| `add_dir` | `--add-dir` | More directories the agent may access; a list repeats the flag |
| `max_budget_usd` | `--max-budget-usd` | Spending cap for the run, in US dollars |
| `setting_sources` | `--setting-sources` | Settings to load: `user`, `project`, `local` |
| `append_system_prompt` | `--append-system-prompt` | Text added to the system prompt |
| `bare` | `--bare` | Minimal mode; see [Control What It Loads](#control-what-it-loads) |

Every other `with` key becomes a flag in the same way; run `claude --help` for the full list.

Keep the default text output when a later step reads the reply. `output_format: json` and `stream-json` wrap the reply in Claude Code's own result or event JSON. For a reply in your own JSON shape, ask for it in the prompt and validate it with [`output_schema`](./#structured-json-output).

## Related

- [Coding agents (`harness.run`)](./): providers, fallbacks, defaults, push-back
- [Run Claude Code in a Container](./sandbox/claude-code)
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference)
- [Permission modes](https://code.claude.com/docs/en/permission-modes)
