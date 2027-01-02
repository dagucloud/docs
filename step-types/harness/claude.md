---
description: Run Claude Code as a workflow step with harness.run, choose its model and permissions, and control which settings and credentials it loads.
---

# Claude Code

[Claude Code](https://code.claude.com/docs/en/overview) is Anthropic's coding agent for the command line. With `provider: claude`, a `harness.run` step gives it a task, such as a code review or a failing test to fix, and saves its reply.

Dagu runs `claude -p` with the prompt on stdin. With `-p`, the print mode, Claude Code works without a terminal and exits after its reply.

[Coding agents](./) describes what all agents share, such as fallbacks and output handling.

## Setup

1. Install Claude Code on the host that runs the step. See the [setup guide](https://code.claude.com/docs/en/setup).
2. Authenticate the account that runs Dagu: log in once with `claude`, give the step `ANTHROPIC_API_KEY` through [secrets](/writing-workflows/secrets), or name a [model connection](#use-a-model-connection).
3. To keep it away from the host, run it in a [sandbox](/writing-workflows/sandbox/agents) (beta), where Dagu adds the CLI itself, or in a [container](./container/) of your own image.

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
claude -p --model sonnet
```

The final reply is the step's stdout and is saved as `REVIEW`.

## Let the Agent Edit Files

A step has no terminal, so a tool call that would ask for approval is not run. Grant what the task needs in `args`:

| Option | Effect |
|--------|--------|
| `--permission-mode acceptEdits` | Accepts file edits without asking |
| `--allowed-tools "Bash(make test) Edit"` | Allows only the listed tools |
| `--dangerously-skip-permissions` | Skips every permission check |

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix_tests
    action: harness.run
    with:
      provider: claude
      args: ["--permission-mode", "acceptEdits", "--allowed-tools", "Bash(make test)"]
      prompt: Make `make test` pass without editing the tests.
```

::: warning
`--dangerously-skip-permissions` lets the agent run any command as the Dagu account. Do not use it on the host. Give the step a [`sandbox`](/writing-workflows/sandbox/agents) instead: Dagu then [adds the option](/writing-workflows/sandbox/agents#permissions), and of the host the agent reaches only the [folders of the step](/writing-workflows/sandbox/files#files).
:::

## Control What It Loads

Claude Code loads the account's user settings, `CLAUDE.md`, hooks, plugins, and MCP servers. To keep runs repeatable:

- `"--setting-sources", "project,local"` in `args` skips the account's user settings and keeps the repository's.
- `--bare` in `args` skips hooks, plugins, auto-memory, and `CLAUDE.md` discovery. It also skips the keychain and OAuth, so it authenticates only with `ANTHROPIC_API_KEY` or an `apiKeyHelper`. On a subscription login the step fails with `Not logged in`.

## Use a Model Connection

With `connection`, Claude Code uses a key that Dagu holds instead of its own login. The connection must serve the Anthropic Messages API. See [Model Connections for Coding Agents](./connections).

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
claude -p --effort high --model sonnet --setting-sources user
```

- **Model.** `model` takes a model ID of the connection, or the alias `fable`, `haiku`, `opus`, or `sonnet`. When the connection limits its models, it must allow the model that the alias stands for.
- **Configuration.** Each attempt starts with an empty configuration folder. No login and no settings file of the account or the repository loads.
- **Environment variables.** Dagu removes the variables that would change the model, the key, the effort, or what Claude Code loads: all that start with `ANTHROPIC_` or `CLAUDE_CODE_`, and others such as `MAX_THINKING_TOKENS`. Telemetry settings, such as `CLAUDE_CODE_ENABLE_TELEMETRY`, stay.
- **Options.** Dagu [refuses options](#refused-options) that load other settings.

## MCP Servers {#mcp-servers}

`mcp_servers` gives the agent the tools of MCP servers. The agent sends each call to Dagu's MCP gateway, and the gateway calls the server. Claude Code never gets the credentials of a server.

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

An entry is one of these:

- **An `mcp` connection**, such as `tracker`. Dagu holds its credentials. See [MCP Servers](/features/connections/mcp-servers) to add one.
- **An inline entry** with `name` and `url`, such as `docs`, for a server that needs no key. Its `url` and headers cannot refer to a secret.

`tools` lists the tools that the agent sees. The agent can call only those that `unattended` also lists, because nobody can approve a call in a `harness.run` step. A call of another tool that it sees returns `approval_required` to the agent.

- **Tool names.** The agent sees a tool as `mcp__dagu_gateway__<entry>__<tool>`.
- **Other MCP servers.** Claude Code loads only the servers of the step, not those of the account.
- **Options.** `--permission-mode` still applies. Dagu [refuses options](#refused-options) that change the MCP servers or the allowed tools.
- **Fallbacks.** Set `mcp_servers` on the step, not in a `fallback` entry. Every `fallback` entry must use `claude` or a [local ACP agent](./acp#mcp-servers).
- **Containers.** The step cannot run in a container.
- **Workers.** On a distributed worker, the coordinator holds the credentials of each connection and calls its server.

When Claude Code exits successfully without reaching the gateway, the step fails with `gateway_unavailable`, and no fallback runs.

## Follow Claude Code {#live}

While Claude Code runs, the step's stderr shows what it says and does. In the UI, open the step and select **Log**:

```text
I look at the tests first.
[Bash] npm test
[Bash] failed: Exit code 1 3 tests failed
[Edit] src/parser.ts
[github/create_issue] {"title":"Flaky parser test"}
Model request failed (429 rate_limit): retry 1 of 10 in 2.4s
```

| Line | Means |
| --- | --- |
| Text | A message of the agent. Its last one is the reply, which goes to stdout instead |
| `[Tool] …` | A call of a tool, with its command, its file, or its input. A tool of an MCP server is `server/tool` |
| `[Tool] failed: …` | The call failed, with the reason. The agent sees it too, and mostly tries something else |
| An indented line | A subagent said or did it |
| `Model request failed …` | Claude Code sends the request to the model again |

- Secrets of the run are hidden, as in every log.
- To turn the progress off in `harness.run`, add `"--output-format", "text"` to `args`. Any other `--output-format`, and a one-letter option such as `-d`, turns it off too. In `agent.run`, it is always on.
- `fail_on` with an `output` pattern matches these lines as well as the reply, since they are output of the step.
- A step in a [container](./container/) shows no progress.

## Chat Steps

`chat: true` makes the step a [chat step](/writing-workflows/chat-steps): Claude Code replies, and the step waits for a person. Each message runs Claude Code again with `--resume`, so it recalls the earlier turns. `ask_user: true` lets it ask only when it needs an answer, and `conversation` lets a later step continue the same session.

```yaml
working_dir: /srv/repos/app

steps:
  - id: plan
    action: harness.run
    with:
      provider: claude
      prompt: Read issue 42 and propose a fix. Change no files yet.
      chat: true
```

Dagu keeps the session with the run and removes its files from `~/.claude` after each turn. If Dagu is killed or the host stops during a turn, Dagu removes them [the next time it starts on that host](/writing-workflows/chat-steps#interrupted-turn). A chat step cannot run in a container, and [refuses options](#refused-options) that pick another session. See [Agent Chat Steps](/writing-workflows/chat-steps#agent-chat-steps).

## Common Options

`model` passes as `--model`: an alias such as `sonnet` or `opus`, or a full model name. Pass other options in [`args`](./options#with-to-flag-mapping):

| Option | Description |
|--------|-------------|
| `--permission-mode` | `acceptEdits`, `auto`, `bypassPermissions`, `manual`, `dontAsk`, or `plan` |
| `--allowed-tools` | Tools to allow, such as `"Bash(git *) Edit"` |
| `--disallowed-tools` | Tools to deny |
| `--add-dir` | More directories the agent may access |
| `--max-budget-usd` | Spending cap for the run, in US dollars |
| `--setting-sources` | Settings to load: `user`, `project`, `local` |
| `--append-system-prompt` | Text added to the system prompt |
| `--bare` | Minimal mode; see [Control What It Loads](#control-what-it-loads) |

Run `claude --help` for the full list.

Keep the default text output when a later step reads the reply. `--output-format json` and `stream-json` wrap the reply in Claude Code's own result or event JSON. For a reply in your own JSON shape, use [`output_schema`](./output#structured-json-output).

## Refused Options {#refused-options}

Some options would override what the step sets. A step with one of them fails validation with `option_conflict`:

| The step has | Refused options |
| --- | --- |
| `connection` | `--settings` and `--setting-sources` |
| `mcp_servers` or `ask_user` | `--mcp-config`, `--strict-mcp-config`, `--allowed-tools`, `--disallowed-tools`, and `--permission-prompt-tool` |
| `chat`, `ask_user`, or `conversation` | Options that pick another session, such as `--resume`, `--continue`, `--session-id`, and `--no-session-persistence`, and an `--input-format` other than `text` |

In each of these steps, write the options in `args` in their long form. Dagu also refuses short options, such as `-r`, because it cannot tell what they stand for.

With `mcp_servers`, `ask_user`, `chat`, or `conversation`, Dagu refuses two more things: a bare `--` in `args`, and a value of a [deprecated option key](./reference#options-as-keys) that starts with `-`.

## Input as JSON Messages {#input-format}

By default, Claude Code reads the prompt on stdin, and [`with.stdin`](./options#extra-input-on-stdin) follows it after a blank line.

With `--input-format stream-json` in `args`, Claude Code reads stdin as JSON messages and ignores the prompt. Dagu then sends only `with.stdin` on stdin, so put the instructions in its messages. The step still needs a `prompt`, which Dagu passes as an argument after `-p`. In a step with `mcp_servers`, that prompt cannot start with `-`.

## Related

- [Coding Agents](./): providers, fallbacks, defaults, push-back
- [Agents in a Sandbox](/writing-workflows/sandbox/agents) (beta), and [Run Agents in a Container](./container/)
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference)
- [Permission modes](https://code.claude.com/docs/en/permission-modes)
