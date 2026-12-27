---
description: Run OpenAI Codex as a workflow step with harness.run, choose its model and sandbox mode, and isolate its configuration with CODEX_HOME.
---

# Codex

[Codex](https://developers.openai.com/codex/) is OpenAI's coding agent CLI. With `provider: codex`, Dagu runs its non-interactive mode:

```text
codex exec "<prompt>" [flags]
```

Dagu adds `--skip-git-repo-check` by default so the step also runs outside a Git repository. `args` cannot turn it off; `skip_git_repo_check: false` in the [deprecated form](./reference#options-as-keys) does. The shared step contract, fallbacks, and output handling are on the [Coding agents](./) page.

## Setup

1. Install Codex on the host that runs the step. See the [Codex CLI docs](https://developers.openai.com/codex/cli).
2. Authenticate the account that runs Dagu with `codex login`, give the step `CODEX_API_KEY` through [secrets](/writing-workflows/secrets), or name a [model connection](#use-a-model-connection).
3. To keep it away from the host, run it in a [sandbox](/writing-workflows/sandbox/agents) (beta), where Dagu adds the CLI itself, or in a [container](./container/) of your own image.

## Basic Usage

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: codex
      model: gpt-5.5
      prompt: Review the current branch for bugs and missing tests.
    output: REVIEW
```

```text
codex exec "Review the current branch for bugs and missing tests." --model gpt-5.5 --skip-git-repo-check
```

The final reply is the step's stdout and is saved as `REVIEW`.

A `harness.run` step of Codex cannot be a [chat step](/writing-workflows/chat-steps); `agent.run` holds a Codex conversation.

## Let the Agent Edit Files

Codex runs model-generated commands inside its own sandbox. Choose the mode with `--sandbox` in `args`:

| `--sandbox` value | Effect |
|-----------------|--------|
| `read-only` | Reads files; cannot write |
| `workspace-write` | Writes inside the working directory and any `--add-dir` directories |
| `danger-full-access` | No sandbox restrictions |

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix_tests
    action: harness.run
    with:
      provider: codex
      args: ["--sandbox", "workspace-write"]
      prompt: Make `make test` pass without editing the tests.
```

```text
codex exec "Make `make test` pass without editing the tests." --skip-git-repo-check --sandbox workspace-write
```

::: warning
`--dangerously-bypass-approvals-and-sandbox` turns off approvals and the sandbox. Do not use it on the host. Give the step a [`sandbox`](/writing-workflows/sandbox/agents) instead: Dagu then [adds the option](/writing-workflows/sandbox/agents#permissions) itself.
:::

## Isolate Its Configuration

Codex reads `config.toml` and its stored login from `CODEX_HOME`, which defaults to `~/.codex` of the account that runs Dagu. Point a step at a directory you control:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    env:
      - CODEX_HOME: /srv/dagu/codex-home
    with:
      provider: codex
      prompt: Review the current branch.
```

`--ignore-user-config` in `args` skips `config.toml` but keeps the login in `CODEX_HOME`.

## Use a Model Connection

With `connection`, Codex uses a key that Dagu holds instead of its own login. The connection must serve the OpenAI Responses API. See [Model Connections in `harness.run`](./connections).

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: codex
      connection: openai-team
      model: gpt-5.5
      effort: high
      args: ["--sandbox", "read-only"]
      prompt: Review the current branch for correctness risks.
```

- `effort` becomes the `model_reasoning_effort` setting.
- Each attempt runs with a new `CODEX_HOME` that holds only a `config.toml` that Dagu writes. It points Codex at the relay and turns off Codex's own retries. No stored login and no `config.toml` of the account loads, and a `CODEX_HOME` in the step's `env` does not apply. Dagu removes every `OPENAI_` and `CODEX_` variable from its environment.
- `--config`, `--profile`, `--oss`, `--local-provider`, `--remote`, `--remote-auth-token-env`, and `--cloud` fail validation with `option_conflict`, and so does any short option in `args`, such as `-c` for `--config`.
- The attempt fails before Codex starts while the host has a Codex configuration, hooks, or command rules of the system, such as `/etc/codex/config.toml`, `/etc/codex/hooks.json`, or `/etc/codex/rules/*.rules`, which would rank above the settings of the attempt. See [Host Configuration](./connections#host-configuration).

## Common Options

`model` passes as `--model`, such as `gpt-5.5`. Pass other options in [`args`](./options#with-to-flag-mapping):

| Option | Description |
|--------|-------------|
| `--sandbox` | `read-only`, `workspace-write`, or `danger-full-access` |
| `--config` | `key=value` override of `config.toml`; repeat it for each override |
| `--profile` | Configuration profile from `CODEX_HOME` |
| `--add-dir` | More writable directories |
| `--ephemeral` | Do not save the session |
| `--ignore-user-config` | Skip `config.toml` |

Run `codex exec --help` for the full list.

Reasoning settings go through `--config`:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: codex
      model: gpt-5.5
      args: ["--config", "model_reasoning_effort=high"]
      prompt: Review the current branch for correctness risks.
```

On a [model connection](#use-a-model-connection), set `effort` instead, since `--config` is not allowed there.

Keep the default text output when a later step reads the reply. `--json` prints a stream of JSON events instead. For a reply in your own JSON shape, use [`output_schema`](./output#structured-json-output).

## Related

- [Coding agents (`harness.run`)](./): providers, fallbacks, defaults, push-back
- [Agents in a Sandbox](/writing-workflows/sandbox/agents) (beta), and [Run Agents in a Container](./container/)
- [Codex CLI reference](https://developers.openai.com/codex/cli/reference)
- [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive)
