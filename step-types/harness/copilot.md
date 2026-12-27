---
description: Run GitHub Copilot CLI as a workflow step with harness.run, grant it tool permissions, and keep its stdout to the final reply.
---

# Copilot

[GitHub Copilot CLI](https://github.com/github/copilot-cli) runs the Copilot coding agent in a terminal. With `provider: copilot`, Dagu runs its non-interactive mode:

```text
copilot -p "<prompt>" [flags]
```

The shared step contract, fallbacks, and output handling are on the [Coding agents](./) page.

## Setup

1. Install the CLI on the host that runs the step: `npm install -g @github/copilot`.
2. Authenticate the account that runs Dagu: run `copilot` once and use `/login`, give the step a token in `COPILOT_GITHUB_TOKEN`, `GH_TOKEN`, or `GITHUB_TOKEN` (checked in that order) through [secrets](/writing-workflows/secrets), or name a [model connection](#use-a-model-connection).

## Basic Usage

In non-interactive mode Copilot runs a tool only when an option allows it. Allow tools and print only the agent's reply:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: copilot
      args: ["--allow-all-tools", "--silent"]
      prompt: Review the current branch for bugs and missing tests.
    output: REVIEW
```

```text
copilot -p "Review the current branch for bugs and missing tests." --allow-all-tools --silent
```

`--silent` drops the usage statistics, so `REVIEW` holds only the reply.

## Limit What the Agent Can Do

Instead of `--allow-all-tools`, allow or deny specific tools. Repeat an option for each pattern:

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix_tests
    action: harness.run
    with:
      provider: copilot
      args:
        - --silent
        - --allow-tool
        - shell(make:*)
        - --allow-tool
        - write
        - --deny-tool
        - shell(git push)
      prompt: Make `make test` pass without editing the tests.
```

```text
copilot -p "Make `make test` pass without editing the tests." --silent --allow-tool shell(make:*) --allow-tool write --deny-tool shell(git push)
```

| Pattern | Matches |
|---------|---------|
| `shell(git:*)` | Any `git` subcommand |
| `shell(git push)` | Exactly `git push` |
| `write` or `write(path)` | File creation and edits, optionally for one path |
| `<mcp-server>(tool)` | A tool of an MCP server |

Deny rules win over allow rules, including `--allow-all-tools`.

::: warning
`--yolo` (or `--allow-all`) allows all tools, paths, and URLs. Use it only in a [container](./container/), or run the step in a [sandbox](/writing-workflows/sandbox/agents) (beta), where Dagu sets it.
:::

## Use a Model Connection

With `connection`, Copilot uses a key that Dagu holds instead of a GitHub login. The connection must serve the Anthropic Messages, OpenAI Responses, or OpenAI Chat Completions API. See [Model Connections in `harness.run`](./connections).

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: copilot
      connection: anthropic-main
      model: claude-sonnet-4-6
      effort: high
      args: ["--allow-all-tools", "--silent"]
      prompt: Review the last commit and list concrete bugs.
```

- `effort` becomes `--reasoning-effort`, from `low` to `max`.
- Each attempt runs offline with a new `COPILOT_HOME`, so no GitHub login and no configuration, MCP server, instruction, agent, or skill of the account loads. Copilot sends no telemetry of its own.
- Dagu removes the other `COPILOT_` variables and every `GITHUB_COPILOT_` variable from its environment. So `GITHUB_COPILOT_PROMPT_MODE_REPO_HOOKS` and its siblings cannot load the hooks, MCP servers, or extensions of the working directory.
- Copilot's managed settings rank above everything Dagu sets. While the host has them, the attempt fails before Copilot starts. See [Host Configuration](./connections#host-configuration).

## Common Options

`model` passes as `--model`: a model name, or `auto` to let Copilot choose. `effort` passes as `--effort`: `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, or `max`. Pass other options in [`args`](./options#with-to-flag-mapping):

| Option | Description |
|--------|-------------|
| `--silent` | Print only the agent's reply |
| `--allow-all-tools` | Run every tool without confirmation |
| `--allow-tool` / `--deny-tool` | Tool permission patterns |
| `--add-dir` | More directories the agent may access |
| `--no-ask-user` | Turn off the tool that asks the user questions |
| `--secret-env-vars` | Variables to strip from tool environments and redact from output |

Run `copilot --help` for the full list. `--output-format json` prints JSON lines instead of the reply.

## Related

- [Coding agents (`harness.run`)](./): providers, fallbacks, defaults, push-back
- [GitHub Copilot CLI documentation](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/use-copilot-cli)
- [Copilot CLI on GitHub](https://github.com/github/copilot-cli)
