---
description: Run Claude Code as a workflow step with harness.run, choose its model and permissions, and control which settings and credentials it loads.
---

# Claude Code

[Claude Code](https://code.claude.com/docs/en/overview) is Anthropic's coding agent CLI. With `provider: claude`, Dagu runs it in print mode:

```text
claude -p "<prompt>" [flags]
```

The shared step contract, fallbacks, and output handling are on the [Harness](./) page.

## Setup

1. Install Claude Code on the host that runs the step. See the [setup guide](https://code.claude.com/docs/en/setup).
2. Authenticate the account that runs Dagu: log in once with `claude`, or give the step `ANTHROPIC_API_KEY` through [secrets](/writing-workflows/secrets).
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

- [Harness](./): providers, fallbacks, defaults, push-back
- [Run Claude Code in a Container](./sandbox/claude-code)
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference)
- [Permission modes](https://code.claude.com/docs/en/permission-modes)
