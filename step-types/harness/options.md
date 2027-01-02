---
title: Prompts and Options for Coding Agents
description: Pass CLI options with args, build prompts from files, send extra input, and set defaults for the coding agents of a workflow.
---

# Prompts and Options

A step takes the task of the agent from `prompt` or `prompt_files`, and passes options to the agent CLI through `args`.

## Pass Options to the CLI {#with-to-flag-mapping}

A step has no terminal, so the agent cannot ask you for permission. In `harness.run`, grant what the task needs with the CLI's own options in `args`, one argument per item:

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

In a [sandbox](/writing-workflows/sandbox/agents#permissions), Dagu lets most CLIs work without asking, so you need no permission option. In `agent.run`, [`tools.builtin`](./agent-run#built-in-tools) grants the tools, and `args` is for other options.

Each provider's page, such as [Claude Code](./claude) or [Codex](./codex), lists the options that matter. Dagu passes them as written and does not check them.

A CLI that refuses a tool can still end with exit code 0, and then the step succeeds without the work. For two CLIs that have no page here:

- **Antigravity CLI** runs no tool that needs an approval. Allow commands with `--settings`, such as `{"permissions":{"allow":["command(make)"]}}`. Without a sign-in, it waits one minute for one, and then the step fails.
- **Grok Build** ends at the first tool that needs an approval. Allow commands with `--allow`, such as `Bash(make *)`.

::: warning Kimi Code runs every tool without asking
Also on the host. Only `deny` rules in its own `config.toml` stop a tool, and `--yolo`, `--auto`, and `--plan` fail the step. Give the step a [`sandbox`](/writing-workflows/sandbox/agents) to protect the host.
:::

::: details More about args
- In `harness.run`, `args` follow the flags that Dagu builds, such as `--model`. DeepSeek Harness reads launcher options such as `--patch` only first, so its `args` come before them. In `agent.run`, `args` always come before them.
- A `${...}` reference resolves inside an item. Nothing splits an item, so `"two words"` stays one argument. Quote an item that YAML would read as a number or a boolean.
- Beside `args`, `with` holds only the [fields of the action](./reference#step-fields). Another key fails validation.
- Where `harness.run` guards an option, such as one that would bypass a [model connection](./connections#limits), it refuses a short option such as `-c`. Use the long form. `agent.run` does not check `args`.
:::

## Prompt Files {#prompt-files}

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

## Extra Input on Stdin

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

The agent gets the text on its stdin or after the prompt, depending on the CLI.

## System Text {#system}

In `agent.run`, `with.system` adds instructions to those of the CLI, such as `system: Answer only from the note.` With Kilo Code, the text replaces the main instructions. DeepSeek Harness does not take it. With `harness.run`, use the option of the CLI, such as `--append-system-prompt` of Claude Code, in `args`.

## Choose the Agent When the Run Starts

In `harness.run`, `with.provider` accepts a `${...}` reference, such as `provider: ${AGENT}` with a parameter `AGENT`. Then `dagu start agent-task.yaml -- AGENT=codex` picks another agent for that run.

## Defaults for Every Step {#dag-level-defaults}

Top-level `harness:` sets defaults for every `harness.run` step, and a step's `with` overrides them. It does not apply to `agent.run`.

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

## Agent Configuration on the Host

In `harness.run`, a CLI loads the configuration of the account that runs Dagu, such as `CLAUDE.md`, hooks, and MCP servers, so a personal rule steers workflow agents too. For repeatable runs, use a dedicated account, or [`agent.run`](./agent-run#what-the-agent-gets), whose CLIs start without this configuration. You can also narrow what a step loads:

| Agent | Setting | Effect |
|-------|---------|--------|
| Claude Code | `"--setting-sources", "project,local"` in `args` | Skips the account's user settings |
| Codex | `CODEX_HOME` in the step's `env` | Reads configuration and login from that directory |

A step on a model connection starts its CLI with an empty configuration instead. See [Host Configuration](./connections#host-configuration).
