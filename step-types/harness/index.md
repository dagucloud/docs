---
description: Run a coding agent such as Claude Code, Codex, Copilot, OpenCode, or Pi as a workflow step, with fallbacks, validated output, model connections, skills, and sandboxes.
---

# Coding agents (`harness.run`)

`action: harness.run` runs a coding agent, such as Claude Code or Codex, as a workflow step. Dagu starts the agent's command-line program with your prompt, in the step's working directory, as you would run it in a terminal, and saves the agent's final reply as the step's stdout.

Use it for work you would hand to a coding agent: review a change, fix failing tests, triage an issue, or write a report about a repository.

```mermaid
flowchart LR
  S["harness.run step<br/>provider + prompt"] -->|"starts in<br/>working_dir"| A["Agent CLI<br/>claude, codex, ..."]
  A -->|"reads, edits,<br/>runs commands"| W[("Repository")]
  A -->|"final reply"| O["Step stdout<br/>saved by output:"]
```

The agent runs with the tools, settings, and login it has on the host. Dagu passes it the prompt, waits for it to exit, and keeps its final reply.

## Quick Start

Install the agent CLI on the host, and log in to it under the account that runs Dagu. Then, in the UI:

1. On a workflow page, select the **+** under a step, search for `harness`, and pick **Harness run**.

   ![The Add a step panel over the canvas, with harness typed in the search box and Harness run selected. A new Harness run step appears under the post step, and the panel shows the step it adds: action harness.run, with prompt TODO and provider claude.](/harness-add-step.png)

2. The new step starts with `provider: claude` and `prompt: TODO`. Double-click it, and replace `TODO` with the task in its **YAML** or **Form** tab. To use another agent, change `provider`, such as to `codex`.
3. Save with `Ctrl`/`Cmd`+`S`, and select **Start**.
4. When the run ends, double-click the step again. **Log** shows the agent's reply, and **Output** shows the value that `output:` saved:

   ![The review step opened after its run: its YAML with provider claude, the prompt, and output REVIEW, marked Succeeded, and below it the Output tab with the REVIEW variable holding the agent's three findings about the last commit.](/harness-step-output.png)

The same step in YAML:

::: code-group

```yaml [Claude Code]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

```yaml [Codex]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: codex
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

```yaml [Copilot]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: copilot
      prompt: Review the last commit and list concrete bugs.
      args: ["--allow-all-tools", "--silent"]
    output: REVIEW
```

```yaml [OpenCode]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: opencode
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

```yaml [Pi]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: pi
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

:::

- **`working_dir`** is the folder the agent works in, such as the repository to review. Without it, `dagu validate` warns.
- **`output: REVIEW`** keeps the reply for later steps.
- **The CLI** must be on `PATH`. To install it per workflow instead, declare it under [`tools`](/writing-workflows/tools).

[Providers](#supported-providers) lists every agent CLI that Dagu runs.

## Pass Options to the CLI {#with-to-flag-mapping}

A step has no terminal, so the agent cannot ask you for permission. Grant what the task needs with the CLI's own options in `args`, one argument per item:

```yaml
with:
  provider: claude
  prompt: Fix the failing test.
  model: sonnet
  args: ["--permission-mode", "acceptEdits", "--max-turns", "5"]
```

```text
claude -p --model sonnet --permission-mode acceptEdits --max-turns 5
```

Claude Code reads the prompt on stdin.

Each provider's page, such as [Claude Code](./claude) or [Codex](./codex), lists the options that matter. Dagu passes them as written and does not check them.

::: details More about args
- `args` follow the flags that Dagu builds, such as `--model`. DeepSeek Harness reads launcher options such as `--patch` only first, so its `args` come before them.
- A `${...}` reference resolves inside an item. Nothing splits an item, so `"two words"` stays one argument. Quote an item that YAML would read as a number or a boolean.
- Beside `args`, `with` holds only keys of `harness.run`, such as `prompt`, `provider`, `model`, `fallback`, `skills`, `chat`, `ask_user`, and `conversation`. Another key fails validation.
- Where Dagu guards an option, such as one that would bypass a [model connection](./connections#limits), it refuses a short option such as `-c`. Use the long form.
:::

## Use the Reply {#structured-json-output}

The reply is the step's stdout. Read it in later steps with `output:`, or save it as a run [artifact](/writing-workflows/artifacts#stream-output-to-artifacts) with `stdout: { artifact: review.md }`.

### Validated JSON

When later steps need fields, put `output_schema` on the step. Dagu adds the schema to the prompt, so the prompt does not repeat it:

```yaml
working_dir: /srv/repos/app

steps:
  - id: analyze
    action: harness.run
    with:
      provider: claude
      prompt: Review the authentication code.
    output_schema:
      type: object
      additionalProperties: false
      required: [summary, risk]
      properties:
        summary: { type: string }
        risk: { type: string, enum: [low, medium, high] }

  - id: report
    depends: [analyze]
    action: log.write
    with:
      message: "Risk: ${analyze.output.risk}. ${analyze.output.summary}"
```

A code fence around the JSON is removed. When the reply does not match, Dagu runs the agent once more to rewrite it. That run gets the reply, the reason, and the schema, but not your prompt, so the agent does not repeat the task. The step's stderr says why the reply was rejected. The step fails when the second reply does not match either.

An agent that writes its own JSON form, for example with `args: ["--output-format", "json"]`, gets no schema and no second try. Its stdout must match `output_schema` as it is.

### Model Output in Shell Commands

A reply can hold any text the agent read. Pass it to a command through `env`, never inside the command text:

```yaml
working_dir: /srv/repos/app

steps:
  - id: summarize
    action: harness.run
    with:
      provider: opencode
      prompt: Summarize the open TODO comments.
    output: SUMMARY

  - id: save
    depends: [summarize]
    env:
      - SUMMARY_TEXT: ${SUMMARY}
    run: printf '%s\n' "$SUMMARY_TEXT" > summary.md
```

`dagu validate` warns when a `run:` command inserts a reply directly.

## Fall Back to Another Agent {#fallbacks}

`with.fallback` lists agents to try, in order, when the previous attempt fails:

```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: claude
      prompt: Implement the feature described in ISSUE.md and add tests.
      fallback:
        - provider: codex
          args: ["--sandbox", "workspace-write"]
        - provider: gemini
          model: gemini-2.5-pro
```

Only the successful attempt's reply becomes the output. A stop or a timeout skips the remaining fallbacks.

## Repeat Until a Check Passes {#repeating-until-a-check-passes}

With `repeat_policy`, the step runs the agent again until a check command passes:

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    with:
      provider: codex
      args: ["--sandbox", "workspace-write"]
      prompt: Make `make test` pass without editing the tests.
    repeat_policy:
      repeat: until
      condition: make test
      limit: 5
      on_limit: fail
```

```mermaid
flowchart LR
  A["Agent attempt"] --> C{"make test<br/>passes?"}
  C -->|"yes"| OK["Step succeeds"]
  C -->|"no"| A
  C -->|"no, after limit"| X["Step fails<br/>on_limit: fail"]
```

When the check fails, Dagu saves its output and adds a note to the next prompt with the attempt number and where the output is, so the agent can read what failed. `on_limit: fail` fails the step when the check still fails after the last attempt. See [Inner Loops](/ai/loops/inner-loop).

## Use a Model Connection {#model-connections}

A [model connection](/features/connections/models) keeps a model provider's API key on your Dagu server. Name it with `with.connection`, and the CLI uses that key instead of its own login, without ever holding it. See [Model Connections in `harness.run`](./connections).

## Skills {#skills}

`with.skills` gives the agent skills of the **Skills** page, or skills from GitHub. Dagu puts them in the working directory before each attempt. See [Skills in `harness.run`](./skills).

## MCP Servers {#mcp-servers}

`with.mcp_servers` gives a Claude Code step the tools of MCP servers, through a gateway that holds each server's credentials. See [Claude Code](./claude#mcp-servers).

## Run in a Sandbox

To keep the agent away from the rest of the host, run it in a container with only the mounts and credentials it needs. See [Sandboxed Execution](./sandbox/).

## Agent Configuration on the Host

A CLI agent loads the configuration of the account that runs Dagu, such as `CLAUDE.md`, hooks, and MCP servers, so a personal rule steers workflow agents too. For repeatable runs, use a dedicated account, or narrow what a step loads:

| Agent | Setting | Effect |
|-------|---------|--------|
| Claude Code | `"--setting-sources", "project,local"` in `args` | Skips the account's user settings |
| Codex | `CODEX_HOME` in the step's `env` | Reads configuration and login from that directory |

A step on a model connection starts its CLI with an empty configuration instead. See [Host Configuration](./connections#host-configuration).

## More Options

### Prompt Files {#prompt-files}

`with.prompt_files` builds the prompt from Markdown files beside the DAG, in place of `with.prompt`:

```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: claude
      prompt_files:
        - prompts/common.md
        - prompts/implement.md
```

Paths are relative to the DAG file. Dagu joins the files in order, and resolves `${...}` references in them. On a distributed worker, also list the files under the DAG's [`dependencies`](/writing-workflows/file-dependencies).

### Extra Input on Stdin

`with.stdin` sends text along with the prompt, such as a diff or a log excerpt:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review_patch
    action: harness.run
    with:
      provider: codex
      prompt: Review this patch. Report correctness risks and missing tests.
      stdin: |
        diff --git a/main.go b/main.go
        -panic("todo")
        +return nil
```

A CLI that reads stdin gets it there; the others get it after the prompt.

### Choose the Agent When the Run Starts

`with.provider` accepts a `${...}` reference, such as `provider: ${AGENT}` with a parameter `AGENT`. Then `dagu start agent-task.yaml -- AGENT=codex` picks another agent for that run.

### Defaults for Every Step {#dag-level-defaults}

Top-level `harness:` sets defaults for every `harness.run` step, and a step's `with` overrides them:

```yaml
working_dir: /srv/repos/app

harness:
  provider: claude
  model: sonnet
  fallback:
    - provider: codex

steps:
  - id: write_tests
    action: harness.run
    with:
      prompt: Write tests for the auth module.

  - id: fix_flaky
    action: harness.run
    with:
      prompt: Fix the flaky integration tests.
      model: opus
```

A step's own `args` or `fallback` replaces the list of `harness:`. `skills` and `mcp_servers` belong on each step.

### Push-back

When a [human task](/writing-workflows/human-tasks#requesting-changes) or an approval sends work back to a harness step, Dagu runs the step again and adds the reviewer's feedback to its prompt. See [Outer Loops](/ai/loops/outer-loop). A [chat step](/writing-workflows/chat-steps#the-approval-gate) instead continues its conversation with the step's prompt and the feedback.

### Chat Steps

`with.chat: true` makes a Claude Code step wait for a person after each turn and continue the same session on each message. See [Chat Steps](/writing-workflows/chat-steps).

## Reference

### Providers {#supported-providers}

| Agent | `provider` | Command Dagu runs | `with.stdin` |
|-------|------------|-------------------|--------------|
| [Claude Code](./claude) | `claude` | `claude -p [flags]`, with the prompt on stdin; with `--input-format` other than `text`, [after `-p`](./claude) | piped to stdin, after the prompt |
| [Codex](./codex) | `codex` | `codex exec "<prompt>" [flags]` | piped to stdin |
| [GitHub Copilot](./copilot) | `copilot` | `copilot -p "<prompt>" [flags]` | piped to stdin |
| [OpenCode](./opencode) | `opencode` | managed session, or `opencode run "<prompt>" [flags]` | piped to stdin (CLI) |
| [Pi](./pi) | `pi` | `pi -p [flags] -- "<prompt>"` | added to the prompt |
| Gemini CLI | `gemini` | `gemini -p "<prompt>" [flags]` | piped to stdin |
| Cursor | `cursor` | `cursor-agent -p "<prompt>" [flags]` | added to the prompt |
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

Codex gets `--skip-git-repo-check`, Gemini CLI `--skip-trust`, Goose `--quiet`, and Kilo Code `--auto` by default, so they run unattended. For any other CLI, write a [custom harness definition](#custom-harness-definitions). For agents that speak the Agent Client Protocol, see [ACP Agents](./acp).

### What Each CLI Supports {#cli-support}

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
| `claude` | `anthropic-messages` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `cline` | `anthropic-messages`, `openai-chat`, `gemini-generate-content` | `low`, `medium`, `high`, `xhigh` | Yes |
| `codex` | `openai-responses` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `copilot` | `anthropic-messages`, `openai-responses`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `cursor` | None | None | Yes |
| `deepseek` | `openai-chat`, `openai-responses`, `anthropic-messages`, `gemini-generate-content` | `low`, `medium`, `high`, `xhigh`, `max`; `low`, `medium`, `high`, `xhigh` on `gemini-generate-content` | No |
| `droid` | `anthropic-messages`, `openai-responses`, `openai-chat` | `low`, `medium`, `high`, `xhigh` | Yes |
| `gemini` | `gemini-generate-content` | `low`, `medium`, `high` | Yes |
| `goose` | `anthropic-messages`, `openai-responses`, `openai-chat` | None | Yes |
| `kilo` | `anthropic-messages`, `openai-responses`, `gemini-generate-content`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max`; `low`, `medium`, `high` on `gemini-generate-content` | Yes |
| `kiro` | None | None | Yes |
| `omp` | None | None | No |
| `opencode` | `anthropic-messages`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `pi` | `anthropic-messages`, `openai-responses`, `openai-chat` | `low`, `medium`, `high`, `xhigh`, `max` | Yes |
| `qwen` | `openai-chat`, `anthropic-messages` | None | Yes |

- **Protocols** are the model APIs that the CLI can use through a [model connection](./connections), in the order it tries them. A CLI with none cannot take `connection`.
- **`effort`** lists the levels that the CLI takes on a connection. "On" a protocol limits the levels when the connection serves that API.
- **Skills from GitHub** says whether [`with.skills`](./skills) can install a skill from GitHub for the CLI. Skills of the **Skills** page work with every CLI.

### Custom Harness Definitions {#custom-harness-definitions}

Top-level `harnesses:` defines a provider for a CLI that is not built in. The [Hermes Agent](./hermes) page is a full example.

```yaml
working_dir: /srv/repos/app

harnesses:
  review-bot:
    binary: /usr/local/bin/review-bot
    prefix_args: ["exec"]
    prompt_mode: flag
    prompt_flag: --task
    option_flags:
      model: --llm

steps:
  - id: review
    action: harness.run
    with:
      provider: review-bot
      model: small
      prompt: Review the auth module.
      args: ["--turns", "3"]
```

```text
/usr/local/bin/review-bot exec --task "Review the auth module." --llm small --turns 3
```

| Field | Default | Description |
|-------|---------|-------------|
| `binary` | required | CLI name on `PATH`, or a path. Not used by [remote ACP](./acp#remote-agent) definitions |
| `prefix_args` | `[]` | Arguments placed first, such as a subcommand |
| `prompt_mode` | `arg` | How the prompt is passed: `arg`, `flag`, or `stdin` |
| `prompt_flag` | | Flag before the prompt. Required with `prompt_mode: flag` |
| `prompt_position` | `before_flags` | `before_flags` or `after_flags` |
| `flag_style` | `gnu_long` | `gnu_long` (`--key`) or `single_dash` (`-key`), for the flags that Dagu builds |
| `option_flags` | | Flag of `model` and `effort`, such as `model: --llm` |
| `protocol` | `cli` | `acp` connects over the [Agent Client Protocol](./acp#definition-fields) |

A definition with the name of a built-in provider replaces it for that DAG.

### Options as Keys (Deprecated) {#options-as-keys}

Without `args`, every `with` key that is not a key of `harness.run` becomes a flag, such as `max_turns: 5` for `--max-turns 5`. `dagu validate` warns about each one and names what to pass in `args` instead. A key set to `false` turns off a default flag, such as `skip_git_repo_check: false` for Codex, which `args` cannot do.

### Step Fields

| Field | Required | Description |
|-------|----------|-------------|
| `with.provider` | yes, unless set in `harness:` | A [provider](#supported-providers), or a `harnesses:` name |
| `with.prompt` | one of `prompt` and `prompt_files` | The task for the agent |
| `with.prompt_files` | one of `prompt` and `prompt_files` | [Prompt files](#prompt-files) |
| `with.args` | no | [Options of the CLI](#with-to-flag-mapping) |
| `with.model`, `with.effort` | no | The model, and with a connection, a level of the [support table](#cli-support) |
| `with.connection` | no | A [model connection](#model-connections) |
| `with.fallback` | no | [Agents to try after a failure](#fallbacks) |
| `with.skills` | no | [Skills](#skills) |
| `with.mcp_servers` | no | Claude Code only: [MCP servers](#mcp-servers) |
| `with.stdin` | no | [Extra input](#extra-input-on-stdin) |
| `with.managed` | no | OpenCode only: the [managed session](./opencode#managed-sessions) |
| `with.acp_permission`, `with.session`, `with.session_config` | no | [ACP agents](./acp) only |
| `with.chat` | no | Claude Code only: wait for a person after each turn. See [Chat Steps](/writing-workflows/chat-steps) |
| `with.ask_user` | no | Claude Code only: let the agent ask a person. See [Let the Agent Ask](/writing-workflows/chat-steps#let-the-agent-ask) |
| `with.conversation` | no | Claude Code only: continue a [named conversation](/writing-workflows/chat-steps#continue-a-conversation-across-steps) |
| `output_schema` | no | [JSON Schema](#validated-json) that the reply must match |

### Exit Codes

| Exit code | Meaning |
|-----------|---------|
| `0` | The agent finished successfully |
| `124` | The step timed out or was cancelled |
| other non-zero | The agent's own exit code, or `1` when the step failed before the agent started |

On failure, the error includes the last 1024 bytes of the agent's stderr and stdout.

## Related

- [Agent Run (`agent.run`)](/step-types/agent-run): the same CLIs with only the tools the step names, and typed outputs
- [Model Connections in `harness.run`](./connections): use a key that Dagu holds
- [Skills in `harness.run`](./skills): give the agent skills before each attempt
- [Sandboxed Execution](./sandbox/): run the agent in a container with explicit mounts and credentials
- [ACP Agents](./acp): connect to local or remote agents over the Agent Client Protocol
- [Agent Loops](/ai/loops/): loop until a check passes, add a reviewer, or hand work to a person
- [Harness Run Examples](/writing-workflows/examples/harness-run): complete workflows
