---
description: Run an AI coding agent CLI such as Claude Code, Codex, Copilot, OpenCode, or Pi as a workflow step, with fallbacks, validated output, model connections, skills, and sandboxes.
---

# Harness

`action: harness.run` runs an AI coding agent as a workflow step. Dagu starts the agent's command-line tool in non-interactive mode with your prompt, in the step's working directory, and captures the agent's final reply as the step's stdout.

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
      allow_all_tools: true
      silent: true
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
| [Pi](./pi) | `pi` | `pi -p "<prompt>" [flags]` | piped to stdin |
| Gemini CLI | `gemini` | `gemini -p "<prompt>" [flags]` | piped to stdin |
| Cursor | `cursor` | `cursor-agent -p "<prompt>" [flags]` | added to the prompt |
| Cline | `cline` | `cline [flags] "<prompt>"` | piped to stdin |
| Aider | `aider` | `aider --message "<prompt>" [flags]` | added to the prompt |
| Qwen Code | `qwen` | `qwen -p "<prompt>" [flags]` | piped to stdin |
| Goose | `goose` | `goose run --text "<prompt>" [flags]` | added to the prompt |
| Kiro CLI | `kiro` | `kiro-cli chat --no-interactive "<prompt>" [flags]` | piped to stdin |
| Droid | `droid` | `droid exec "<prompt>" [flags]` | added to the prompt |
| Amp | `amp` | `amp -x "<prompt>" [flags]` | piped to stdin |
| DeepSeek Harness | `deepseek` | `dsh --profile headless [flags] "<prompt>"` | added to the prompt |
| Kilo Code | `kilo` | `kilo run "<prompt>" [flags]` | piped to stdin |

Some providers get a default flag so they run unattended: Codex `skip_git_repo_check: true`, Cursor `output_format: text`, Goose `quiet: true`, and Kilo Code `auto: true`. A value you set under `with` overrides the default.

For any other CLI, write a [custom harness definition](#custom-harness-definitions); the [Hermes Agent](./hermes) page is a full example. For agents that speak the Agent Client Protocol, see [ACP Agents](./acp).

## Passing Options {#with-to-flag-mapping}

Every `with` key except `prompt`, `prompt_files`, `stdin`, `provider`, `fallback`, `skills`, `mcp_servers`, `managed`, and `acp_permission` becomes a flag of the agent CLI:

```yaml
with:
  provider: claude
  prompt: Fix the failing test.
  model: sonnet
  permission_mode: acceptEdits
```

```text
claude -p "Fix the failing test." --model sonnet --permission-mode acceptEdits
```

| `with` value | Flag |
|--------------|------|
| `model: sonnet` | `--model sonnet` |
| `max_budget_usd: 5` | `--max-budget-usd 5` |
| `bare: true` | `--bare` |
| `bare: false` | omitted, as are empty strings |
| `add_dir: [docs, specs]` | `--add-dir docs --add-dir specs` |

- Built-in providers turn `snake_case` keys into `kebab-case` flags. Custom definitions keep keys as written unless [`option_flags`](#custom-harness-definitions) maps them.
- Flags are sorted by key, so the same step always produces the same command.
- After `${...}` interpolation, strings such as `"true"`, `"10"`, and `"5.5"` become booleans and numbers.
- Dagu does not check flag names or values. The agent CLI rejects what it does not know.
- On Claude Code, Codex, OpenCode, and Pi, `connection` is not a flag; it names a [model connection](#model-connections).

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

`with.stdin` sends inline text along with the prompt, such as a diff or log excerpt. Most providers receive it on stdin; providers marked "added to the prompt" in the [provider table](#supported-providers) get it appended to the prompt after a blank line.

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

`output_schema` only checks the reply. The prompt must ask for JSON. Provider flags such as `output_format: json` or `json: true` often produce a stream of JSON events rather than one object.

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
          sandbox: workspace-write
        - provider: gemini
          model: gemini-2.5-pro
```

- Each entry is a flat provider config: `provider` plus flags. Entries cannot nest `fallback`.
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

- A key under the step's `with` overrides the same key from `harness:`.
- A step's `with.fallback` replaces the DAG-level list; the lists are not merged.
- Defaults reach whichever provider the step uses. A step that switches to `provider: codex` still gets `--model sonnet`, so keep provider-specific flags on the steps or fallback entries that need them.
- A [remote ACP](./acp#remote-agent) step inherits only `provider` and `acp_permission`.
- `skills` and `mcp_servers` belong on each step. `dagu validate` rejects them under `harness:` and in `fallback` entries.

`harness:` does not turn other steps into agent steps. Each agent step names itself with `action: harness.run`.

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

A [model connection](/features/connections/models) keeps a provider API key on the Dagu server. With `connection`, a Claude Code, Codex, OpenCode, or Pi attempt uses that key instead of the CLI's own login:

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

Each attempt gets a relay on `127.0.0.1` with a secret of its own. The CLI sends its model requests to the relay, and Dagu adds the key on the way to the provider, so the CLI never holds the key. On a distributed worker, the key stays on the coordinator.

| Key | Description |
|-----|-------------|
| `connection` | Name of a model connection, written literally. Set it on the step, on a `fallback` entry, or in DAG-level `harness:` |
| `model` | A model ID of the connection, or a Claude Code alias such as `sonnet`. Required, unless the DAG's `llm.connection` names the same connection and `llm.model` gives one model |
| `effort` | `low`, `medium`, `high`, `xhigh`, or `max`. Pi accepts up to `xhigh` |

- On a connection, the CLI starts with a new, empty configuration directory, so it loads no stored login and no user settings. The provider pages list what else changes.
- Without `connection`, the CLI uses its own login, and `model` and `effort` are ordinary flags.
- Other built-in providers reject `connection` with `adapter_missing`. A [custom harness](#custom-harness-definitions) passes it to its CLI as a flag. A step whose `provider` is a `${...}` reference cannot set it.
- A step on a connection cannot run in a container, or set an option that changes the CLI's provider, endpoint, or credential, such as `managed: true` for OpenCode. Both fail validation with `option_conflict`.
- A failed attempt names the connection and the reason, such as `model_not_allowed` for a model that the connection does not allow, or `key_rejected` when the provider refuses the key.
- While `experimental_connections: false` turns connections off, a step on a connection fails before its CLI starts.

### Require Connections

With `ai.require_connections: true` in the server configuration, no attempt may use a CLI's own login. A Claude Code, Codex, OpenCode, or Pi attempt without `connection` takes the DAG's `llm.connection`, and `llm.model` unless it sets `model`:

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

Any other attempt would use a CLI's own login: an attempt of another provider or a custom harness, or one without `connection` in a DAG without `llm.connection`. `dagu validate` rejects it, and the run fails before its first step:

```text
connection_required: ai.require_connections is on, and claude would use the CLI's own sign-in; set connection
```

The run also fails with `connection_required` when an attempt's CLI cannot use `llm.connection`, such as Codex on a connection that serves only the Anthropic API.

## MCP Servers {#mcp-servers}

`with.mcp_servers` gives a Claude Code step the tools of MCP servers through Dagu's MCP gateway, which holds each server's credentials. Every attempt of the step, `fallback` entries included, must use `provider: claude` on the host; `dagu validate` rejects another provider. See [Claude Code](/step-types/harness/claude#mcp-servers).

## Skills {#skills}

`with.skills` gives the agent Agent Skills. Before each attempt, fallbacks included, Dagu puts every skill into the step's working directory, where the agent finds it through its own skill discovery. An item is the name of a skill on the **Skills** page, or a skill from GitHub:

<!-- dagu-example: no-validate; refund-policy must exist in the skills folder -->
```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: claude
      prompt: Implement the plan in PLAN.md.
      skills:
        - refund-policy
        - source: obra/superpowers@22f0b463e7a5e579904dd6211a520321035526f7
          name: test-driven-development
      fallback:
        - provider: codex
```

- A name, such as `refund-policy`, is a skill of the `skills` folder at the top of the DAGs directory, which the **Skills** page manages. See [Give the Model Skills](/features/chat/tool-calling#give-the-model-skills) for its format. Each attempt copies the skill as it is then, scripts with their execute bit, so an edit applies to the next attempt. `dagu validate` rejects a skill that does not exist or breaks the format.
- `source` is a GitHub `owner/repo`, optionally followed by `@<tag>` or `@<full commit SHA>`. Without a revision, Dagu uses the default branch. Pin a full commit SHA for repeatable runs; an abbreviated SHA is rejected. `name` is the skill's lowercase name, at most 64 characters.
- A name appears once per step, and has one source across the DAG.
- Dagu adds a line to the end of the prompt that asks the agent to load the skills and gives the path of each `SKILL.md`, so an agent without skill discovery can read it too.
- Every attempt must run on the host. Containers, [node targets](/writing-workflows/node-targeting), remote ACP agents, and OpenCode with `managed: true` are rejected. An OpenCode step with skills runs the CLI.
- A skill of the **Skills** page works with every such provider, [custom harnesses](#custom-harness-definitions) included. A skill from GitHub needs `amp`, `claude`, `cline`, `codex`, `copilot`, `cursor`, `droid`, `gemini`, `goose`, `kilo`, `kiro`, `opencode`, `pi`, or `qwen`.
- With skills, `cd` (Codex), `dir` (OpenCode), and `workspace` (Cursor) must name the step's working directory. Set `working_dir` to pick another directory.

Each skill lands where the provider looks for it, such as `.claude/skills/<name>` for Claude Code, or `.agents/skills/<name>` for a provider without a folder of its own. Add these directories to `.gitignore` if the agent should not commit them.

- An identical copy is reused. A copy that Dagu made and nobody edited is replaced when the skill changes. Any other existing copy fails the step.
- A copy that Dagu installed from a full commit SHA, unedited since, is reused without the network. Other GitHub sources are fetched on each attempt.
- A skill that was removed or breaks the format fails the step before the agent starts, and the error names it. So does a skill that cannot be copied or installed, with `harness: provision skill "<name>": ...`.

The GitHub installer runs on Node.js. Dagu adds Node.js 22.22.0 to the DAG's [`tools`](/writing-workflows/tools) and puts it on the `PATH` of the steps with skills from GitHub only; a DAG that declares `nodejs/node` 22.20.0 or later uses that one. The first install on a host downloads the installer from the npm registry. npm and the installer get the step's proxy, certificate, and npm settings, not the workflow's variables or secrets.

## Repeating Until a Check Passes

With `repeat_policy`, the step runs the agent again until a check command passes. Each repetition resolves `with` again, so the prompt can use `${context.step.repeat_index}`.

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    with:
      provider: codex
      sandbox: workspace-write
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
| Claude Code | `setting_sources: project,local` under `with` | Skips the account's user settings |
| Codex | `CODEX_HOME` in the step's `env` | Reads configuration and stored login from that directory |

See [Claude Code](./claude#control-what-it-loads) and [Codex](./codex#isolate-its-configuration) for details, including the login limits of Claude Code's `bare` mode. A step on a [model connection](#model-connections) starts its CLI with an empty configuration directory instead.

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
      max_turns: --turns

steps:
  - id: review
    action: harness.run
    with:
      provider: review-bot
      prompt: Review the auth module.
      max_turns: 3
```

```text
/usr/local/bin/review-bot exec --task "Review the auth module." --turns 3
```

| Field | Default | Description |
|-------|---------|-------------|
| `binary` | required | CLI name on `PATH`, or a path. Not used by [remote ACP](./acp#remote-agent) definitions |
| `prefix_args` | `[]` | Arguments placed first, such as a subcommand |
| `prompt_mode` | `arg` | How the prompt is passed: `arg`, `flag`, or `stdin` |
| `prompt_flag` | | Flag before the prompt. Required with `prompt_mode: flag`, rejected otherwise |
| `prompt_position` | `before_flags` | `before_flags` or `after_flags` |
| `flag_style` | `gnu_long` | `gnu_long` (`--key`) or `single_dash` (`-key`) |
| `option_flags` | | Exact flag per `with` key, such as `max_turns: --turns` |
| `protocol` | `cli` | `acp` connects over the [Agent Client Protocol](./acp#definition-fields) |

How `prompt_mode` places the prompt, for `prompt: Review` and `model: sonnet`:

| `prompt_mode` | Command |
|---------------|---------|
| `arg` | `my-agent Review --model sonnet` |
| `arg` + `prompt_position: after_flags` | `my-agent --model sonnet Review` |
| `flag` + `prompt_flag: --prompt` | `my-agent --prompt Review --model sonnet` |
| `stdin` | `my-agent --model sonnet`, with the prompt on stdin |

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
| `with.connection` | no | Claude Code, Codex, OpenCode, and Pi: model connection to use. See [Model Connections](#model-connections) |
| `with.effort` | no | With `connection`: `low` to `max`. See [Model Connections](#model-connections) |
| `with.mcp_servers` | no | Claude Code only: MCP servers for the agent. See [MCP Servers](/step-types/harness/claude#mcp-servers) |
| `with.skills` | no | Agent Skills to put in the working directory before each attempt: names of the **Skills** page, or GitHub sources. See [Skills](#skills) |
| `with.managed` | no | OpenCode only: require or turn off the [managed session](./opencode#managed-sessions) |
| `with.acp_permission` | no | ACP only: `deny` (default) or `allow`. See [ACP permissions](./acp#permissions) |
| `with.<other>` | no | Passed to the CLI as a flag |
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

- [Sandboxed Execution](./sandbox/): run the agent in a container with explicit mounts and credentials
- [ACP Agents](./acp): connect to local or remote agents over the Agent Client Protocol
- [Agent Loops](/ai/loops/): loop until a check passes, add a reviewer, or hand work to a person
- [Harness Run Examples](/writing-workflows/examples/harness-run): complete workflows
