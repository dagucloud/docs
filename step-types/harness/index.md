---
description: Run a coding agent such as Claude Code, Codex, Copilot, OpenCode, or Pi as a workflow step, with fallbacks, validated output, model connections, skills, and sandboxes.
---

# Coding agents (`harness.run`)

`action: harness.run` runs a coding agent, such as Claude Code or Codex, as a workflow step. Dagu starts the agent's command-line program with your prompt, in the step's working directory, and saves the agent's final reply as the step's stdout.

A harness is that command-line program: the part of a coding agent that gives a model tools to read, edit, and run code. Dagu has 17 built in, and a [`harnesses:`](#custom-harness-definitions) entry in a DAG adds another. To run a CLI with only the tools that the step names, on a model connection, and get a typed result, use [`agent.run`](/step-types/agent-run) instead.

Use it for work you would hand to a coding agent in a terminal: review a change, fix failing tests, triage an issue, or write a report about a repository.

```mermaid
flowchart LR
  S["harness.run<br/>prompt + with"] -->|"CLI provider"| CLI["Agent CLI<br/>host or container"]
  S -->|"protocol: acp"| ACP["ACP session<br/>local or remote"]
  CLI --> OUT["stdout<br/>final reply"]
  ACP --> OUT
  OUT --> NEXT["output for<br/>later steps"]
  CLI -.->|"fails"| FB["next fallback<br/>provider"]
```

## Quick Start

Install and log in to the agent CLI under the account that runs Dagu, then pick your agent:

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

Dagu runs the agent in `/srv/repos/app`, for example `claude -p "Review the last commit..."` for Claude Code. The reply is saved as `REVIEW` for later steps, and the step's stdout and stderr appear in the run's logs.

Set `working_dir` on the DAG or the step. Without it, `dagu validate` warns, because the agent would work in a directory Dagu chooses.

The agent CLI must be on `PATH` or named by path. Dagu looks for it when the attempt starts, so a missing fallback binary does not fail a step whose first provider succeeds. To install a CLI per workflow instead, declare it under [`tools`](/writing-workflows/tools). To isolate the agent, run it in a [sandbox](./sandbox/).

## Providers {#supported-providers}

Set `with.provider` to one of these keys:

| Agent | `provider` | Command Dagu runs | `with.stdin` |
|-------|------------|-------------------|--------------|
| [Claude Code](./claude) | `claude` | `claude -p "<prompt>" [flags]` | piped to stdin |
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

Some providers get a default flag so they run unattended: Codex `--skip-git-repo-check`, Gemini CLI `--skip-trust`, Goose `--quiet`, and Kilo Code `--auto`. `args` cannot remove one; a [key set to `false`](#options-as-keys) can.

For any other CLI, write a [custom harness definition](#custom-harness-definitions); the [Hermes Agent](./hermes) page is a full example. For agents that speak the Agent Client Protocol, see [ACP Agents](./acp).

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

## Passing Options {#with-to-flag-mapping}

`with.args` passes options to the agent CLI. Each item is one argument:

```yaml
with:
  provider: claude
  prompt: Fix the failing test.
  model: sonnet
  args: ["--permission-mode", "acceptEdits", "--max-turns", "5"]
```

```text
claude -p "Fix the failing test." --model sonnet --permission-mode acceptEdits --max-turns 5
```

- `args` follow the flags that Dagu builds, such as `--model` and a provider's default flags. DeepSeek Harness reads launcher options such as `--patch` only before its other options, so its `args` come before the flags that Dagu builds.
- A `${...}` reference resolves inside an item. Nothing splits an item or converts it, so `"two words"` stays one argument and `"007"` stays `007`. Quote an item that YAML would read as a number or a boolean; `dagu validate` rejects an item that is not a string.
- Beside `args`, `with` holds only keys of `harness.run`: `prompt`, `prompt_files`, `stdin`, `provider`, `fallback`, `skills`, `mcp_servers`, `managed`, `acp_permission`, `connection`, `model`, `effort`, `session`, and `session_config`. Any other key fails validation with `beside args, pass each option of the CLI in args`.
- The same rule applies to each `fallback` entry and to [`harness:` defaults](#dag-level-defaults). `prompt` and `stdin` are inputs only of the step's `with`, so they cannot sit beside `args` there.
- In an attempt with `args`, `connection` always names a [model connection](#model-connections), and `session` and `session_config` are options of an [ACP agent](./acp). A provider that cannot take one fails validation. A [custom harness](#custom-harness-definitions) gets `model` and `effort` only through its `option_flags`, and a [remote ACP agent](./acp#remote-agent) takes no `args`.
- Dagu does not check option names or values. The agent CLI rejects what it does not know.
- Where Dagu guards an option, such as one that would bypass a [model connection](./connections#limits), the [MCP servers](./claude#mcp-servers) of a step, or the working directory of its [skills](./skills), it reads each long option in `args` by its name. It refuses a short option there, such as `-c`, since it cannot tell which long option that stands for. Use the long form.

### Options as Keys (Deprecated) {#options-as-keys}

Without `args`, every `with` key that is not a key of `harness.run` becomes a flag of the agent CLI. This form still works, and a later major version removes it. `dagu validate` warns about each such key, in a step, a `fallback` entry, or `harness:`, and names what to pass in `args` instead:

```text
Step "review": with.max_turns is deprecated. Pass "--max-turns" in args.
```

| `with` value | Flag |
|--------------|------|
| `max_budget_usd: 5` | `--max-budget-usd 5` |
| `bare: true` | `--bare` |
| `bare: false` | omitted, as are empty strings |
| `add_dir: [docs, specs]` | `--add-dir docs --add-dir specs` |

- Built-in providers turn `snake_case` keys into `kebab-case` flags. Custom definitions keep keys as written unless [`option_flags`](#custom-harness-definitions) maps them.
- Flags are sorted by key, so the same step always produces the same command.
- After `${...}` interpolation, strings such as `"true"`, `"10"`, and `"5.5"` become booleans and numbers.
- A key set to `false` turns off a provider's default flag, such as `skip_git_repo_check: false` for Codex, which `args` cannot do.
- In this form, `session` and `session_config` pass to a CLI as flags, and so do `connection` on a custom harness, and `model` and `effort` on one whose `option_flags` maps no flag for them.
- OpenCode's managed-session keys, such as `agent` and `variant`, stay under `with` and get no warning while `managed` is not `false`, since `args` has no form for them. See [Managed Options](./opencode#managed-options).

## Prompt Files {#prompt-files}

`with.prompt_files` builds the prompt from Markdown files stored beside the DAG, in place of `with.prompt`:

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

- Set exactly one of `prompt` and `prompt_files`.
- Paths are relative to the directory of the DAG file, not to `working_dir`. Absolute paths, `..`, globs, `${...}`, and `.git` paths are rejected.
- Dagu reads the files when the step starts, joins them in order with a blank line between them, and resolves `${...}` references in the text as in an inline prompt.
- A missing, empty, or non-UTF-8 file fails the step before the agent starts. All files together may hold at most 4 MiB.
- `depends` is not inferred from the files, so a file that reads another step's output needs `depends` on that step.
- On a distributed worker, also list the files under the DAG's [`dependencies`](/writing-workflows/file-dependencies). Those paths are relative to `working_dir`, so the DAG file must lie inside `working_dir`, or the DAG sets none; otherwise the run fails with `with.prompt_files: authored DAG must be inside the file dependency workspace`.

## Extra Input on Stdin

`with.stdin` sends inline text along with the prompt, such as a diff or log excerpt. Providers marked "piped to stdin" in the [provider table](#supported-providers) receive it on stdin. The others get it after the prompt and a blank line, as part of the prompt. It works the same when the step runs in a container.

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

`with.stdin` is text, not a file path. The step-level [`stdin`](/writing-workflows/data-flow#standard-input) field, which names a file, is rejected on harness steps; let the agent read the file from its working directory instead.

## Using the Reply {#structured-json-output}

The successful attempt's stdout is the step's stdout. Read it in later steps with `output:`, save it as a run [artifact](/writing-workflows/artifacts#stream-output-to-artifacts) with `stdout: { artifact: review.md }`, or validate it as JSON with `output_schema`.

### Validated JSON

Put `output_schema` on the step, not under `with`, when later steps need fields:

```yaml
working_dir: /srv/repos/app

steps:
  - id: analyze
    action: harness.run
    with:
      provider: claude
      prompt: |
        Review the authentication code.
        Return only one JSON object: {"summary": "...", "risk": "low|medium|high"}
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

After the agent exits successfully, Dagu decodes the whole stdout as one JSON value and checks it against the schema. The step fails when stdout is empty, holds anything besides one JSON value, or does not match.

`output_schema` only checks the reply. The prompt must ask for JSON. Provider options such as `--output-format json` or `--json` often produce a stream of JSON events rather than one object.

### Model Output in Shell Commands

Dagu does not escape values it inserts into a command, and a reply can contain any text the agent read. `dagu validate` warns when a `run:` command inserts a harness reply, such as `${analyze.output.summary}`. Pass the value through `env` and read it as a variable:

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

Fields that the schema limits to an `enum`, `boolean`, `integer`, or `number` do not warn.

## Fallbacks {#fallbacks}

`with.fallback` lists providers to try, in order, when the previous attempt fails:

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

- Each entry is a flat provider config: `provider` plus keys such as `model` and `args`. Entries cannot nest `fallback`.
- Before each fallback, the step's stderr gets a line such as `harness: attempt 1/3 with claude failed; trying fallback 2/3 with codex`.
- Only the successful attempt's stdout becomes the step's output. Stderr from every attempt stays in the log.
- A stop, cancel, or timeout skips the remaining fallbacks.
- When every attempt fails, the step fails with the last attempt's error.

## DAG-Level Defaults {#dag-level-defaults}

Top-level `harness:` sets defaults for every `harness.run` step:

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

- A key under the step's `with` overrides the same key from `harness:`. A step's own `args` replace the `args` of `harness:`; the lists are not merged.
- A step's `with.fallback` replaces the DAG-level list; the lists are not merged.
- Defaults reach whichever provider the step uses. A step that switches to `provider: codex` still gets `--model sonnet`, so keep provider-specific `args` on the steps or fallback entries that need them.
- A [remote ACP](./acp#remote-agent) step inherits only `provider` and `acp_permission`.
- `skills` and `mcp_servers` belong on each step. `dagu validate` rejects them under `harness:` and in `fallback` entries.

`harness:` does not change other steps. Each step that runs an agent names itself with `action: harness.run`.

## Choosing the Provider at Run Time

`with.provider` accepts `${...}` references, resolved when the step runs:

```yaml
working_dir: /srv/repos/app

params:
  - AGENT: claude

steps:
  - id: task
    action: harness.run
    with:
      provider: ${AGENT}
      prompt: Describe the repository layout.
```

Pick another agent when you start the run: `dagu start agent-task.yaml -- AGENT=codex`.

## Model Connections {#model-connections}

A [model connection](/features/connections/models) keeps a model provider's API key on the Dagu server. Name it with `with.connection`, and the CLI uses that key instead of its own login, without ever holding it. It works on each CLI with protocols in the [support table](#cli-support). See [Model Connections in `harness.run`](./connections).

## MCP Servers {#mcp-servers}

`with.mcp_servers` gives a Claude Code step the tools of MCP servers through Dagu's MCP gateway, which holds each server's credentials. Every attempt of the step, `fallback` entries included, must use `provider: claude` on the host; `dagu validate` rejects another provider. See [Claude Code](/step-types/harness/claude#mcp-servers).

## Skills {#skills}

`with.skills` gives the agent Agent Skills: skills of the **Skills** page, or skills from GitHub. Before each attempt, Dagu puts every skill into the step's working directory, where the agent finds it through its own skill discovery. See [Skills in `harness.run`](./skills).

## Repeating Until a Check Passes

With `repeat_policy`, the step runs the agent again until a check command passes. Each repetition resolves `with` again, so the prompt can use `${context.step.repeat_index}`.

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

When the check fails, Dagu saves the end of its combined output (at most 64 KiB, secrets masked) beside the step's logs and appends a block to the next prompt:

```text
## Repeat Context

Attempt: 2 of 5
The check `make test` failed. Last output: <path to saved output>
The work is done only when this check passes. Read the output and fix what it reports, even if the task above does not mention it.
```

`on_limit: fail` fails the step when the check still fails after the last attempt; without it, the step keeps its last result. [Inner Loops](/ai/loops/inner-loop) covers protecting the check from the agent, multi-step attempts, and reviewer agents.

## Push-back

When a [human task](/writing-workflows/human-tasks#requesting-changes) or an approval sends work back to a harness step, Dagu reruns the step and appends the reviewer's feedback to its prompt:

```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: claude
      prompt: Implement the change described in ISSUE.md.

  - id: review
    depends: [implement]
    action: human.task
    with:
      prompt: Review the implementation.
      push_back:
        rewind_to: implement
        form:
          type: object
          required: [feedback]
          properties:
            feedback: { type: string }
```

On the rerun, `implement` gets this block after its prompt:

```text
## Push-back Context

Push-back iteration: 1
Previous stdout log: <path to the previous stdout log>

Reviewer feedback:
- feedback: Handle the empty-input case.
```

The previous reply is passed as a file path, not inlined, because agent output can be large. The same values are in `DAG_PUSHBACK_ITERATION` and `DAG_PUSHBACK_PREVIOUS_STDOUT_FILE`. A harness step that runs for the first time after a push-back has no earlier work, so its prompt is unchanged; reference `${feedback}` in the prompt to use the feedback there. [Outer Loops](/ai/loops/outer-loop) builds review and approval flows on this.

## Agent Configuration on the Host

A CLI agent runs as the account that runs Dagu and loads that account's configuration: global instructions such as `CLAUDE.md` or `AGENTS.md`, hooks, plugins, and MCP servers. A personal rule then steers workflow agents too, and the same workflow can behave differently on another machine.

For repeatable runs, run Dagu under a dedicated account whose agent configuration you control, or narrow what a step loads:

| Agent | Setting | Effect |
|-------|---------|--------|
| Claude Code | `"--setting-sources", "project,local"` in `args` | Skips the account's user settings |
| Codex | `CODEX_HOME` in the step's `env` | Reads configuration and stored login from that directory |

See [Claude Code](./claude#control-what-it-loads) and [Codex](./codex#isolate-its-configuration) for details, including the login limits of Claude Code's `bare` mode. A step on a [model connection](#model-connections) starts its CLI with an empty configuration directory instead, and fails while the host has a configuration file that would override it; see [Host Configuration](./connections#host-configuration).

## Custom Harness Definitions {#custom-harness-definitions}

Top-level `harnesses:` defines a named provider for a CLI that is not built in. A step selects it with `with.provider`:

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
| `prompt_flag` | | Flag before the prompt. Required with `prompt_mode: flag`, rejected otherwise |
| `prompt_position` | `before_flags` | `before_flags` or `after_flags` |
| `flag_style` | `gnu_long` | `gnu_long` (`--key`) or `single_dash` (`-key`), for the flags that Dagu builds from keys |
| `option_flags` | | Flag of `model` and `effort`, such as `model: --llm`. Beside `args`, a step passes them only through it. It also maps keys of the [deprecated form](#options-as-keys) |
| `protocol` | `cli` | `acp` connects over the [Agent Client Protocol](./acp#definition-fields) |

How `prompt_mode` places the prompt, for `prompt: Review` and `args: ["--verbose"]`:

| `prompt_mode` | Command |
|---------------|---------|
| `arg` | `my-agent Review --verbose` |
| `arg` + `prompt_position: after_flags` | `my-agent --verbose Review` |
| `flag` + `prompt_flag: --prompt` | `my-agent --prompt Review --verbose` |
| `stdin` | `my-agent --verbose`, with the prompt on stdin |

With `prompt_mode: stdin`, stdin holds the prompt, then a blank line, then `with.stdin` when set.

A definition with the name of a built-in provider replaces it for that DAG. Unknown keys in a definition are rejected.

## Reference

### Step Fields

| Field | Required | Description |
|-------|----------|-------------|
| `with.prompt` | one of `prompt` and `prompt_files` | Task for the agent. One string; arrays are rejected |
| `with.prompt_files` | one of `prompt` and `prompt_files` | Markdown files beside the DAG that make up the prompt. See [Prompt Files](#prompt-files) |
| `with.provider` | yes, unless set in `harness:` | Built-in provider key or `harnesses:` name. Accepts `${...}` |
| `with.stdin` | no | Extra text sent on stdin or added to the prompt |
| `with.fallback` | no | Ordered list of provider configs to try after a failure |
| `with.connection` | no | Model connection to use, on a CLI with protocols in the [support table](#cli-support). See [Model Connections](./connections) |
| `with.effort` | no | With `connection`: a level of the CLI in the [support table](#cli-support). Without it, a flag |
| `with.mcp_servers` | no | Claude Code only: MCP servers for the agent. See [MCP Servers](/step-types/harness/claude#mcp-servers) |
| `with.skills` | no | Agent Skills to put in the working directory before each attempt: names of the **Skills** page, or GitHub sources. See [Skills](./skills) |
| `with.managed` | no | OpenCode only: require or turn off the [managed session](./opencode#managed-sessions) |
| `with.acp_permission` | no | ACP only: `deny` (default) or `allow`. See [ACP permissions](./acp#permissions) |
| `with.args` | no | Arguments of the agent CLI, each passed as written. See [Passing Options](#with-to-flag-mapping) |
| `with.<other>` | no | Deprecated: passed to the CLI as a flag, and not allowed beside `args`. See [Options as Keys](#options-as-keys) |
| `output_schema` | no | JSON Schema that stdout must match |

### Exit Codes

| Exit code | Meaning |
|-----------|---------|
| `0` | The agent finished successfully |
| `124` | The step timed out or was cancelled |
| other non-zero | The agent's own exit code, or `1` when the step failed before the agent started |

An explicit stop of an [ACP](./acp#stopping-and-timeouts) step reports `143`, or `137` when forced.

On failure, the error includes the last 1024 bytes of stderr and of stdout. The stdout tail is also written to the step's stderr log.

### Model Usage

A managed [OpenCode](./opencode#managed-sessions) step adds its session's tokens and cost to the step's [model usage](/step-types/llm/#model-usage). Other CLI agents and ACP agents do not report usage; the step records the provider under `notReported`.

## Related

- [Model Connections in `harness.run`](./connections): use a key that Dagu holds
- [Skills in `harness.run`](./skills): give the agent skills before each attempt
- [Sandboxed Execution](./sandbox/): run the agent in a container with explicit mounts and credentials
- [ACP Agents](./acp): connect to local or remote agents over the Agent Client Protocol
- [Agent Loops](/ai/loops/): loop until a check passes, add a reviewer, or hand work to a person
- [Harness Run Examples](/writing-workflows/examples/harness-run): complete workflows
