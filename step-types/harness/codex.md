---
description: Run OpenAI Codex as a workflow step with harness.run, choose its model and sandbox mode, and isolate its configuration with CODEX_HOME.
---

# Codex

[Codex](https://developers.openai.com/codex/) is OpenAI's coding agent CLI. With `provider: codex`, Dagu runs its non-interactive mode:

```text
codex exec "<prompt>" [flags]
```

Dagu adds `--skip-git-repo-check` by default so the step also runs outside a Git repository. Set `skip_git_repo_check: false` to turn it off. The shared step contract, fallbacks, and output handling are on the [Coding agents](./) page.

## Setup

1. Install Codex on the host that runs the step. See the [Codex CLI docs](https://developers.openai.com/codex/cli).
2. Authenticate the account that runs Dagu with `codex login`, give the step `CODEX_API_KEY` through [secrets](/writing-workflows/secrets), or name a [model connection](#use-a-model-connection).
3. To run it in a container instead, see [Run Codex in a Container](./sandbox/codex).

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

## Let the Agent Edit Files

Codex runs model-generated commands inside its own sandbox. Choose the mode with `sandbox`:

| `sandbox` value | Effect |
|-----------------|--------|
| `read-only` | Reads files; cannot write |
| `workspace-write` | Writes inside the working directory and any `add_dir` directories |
| `danger-full-access` | No sandbox restrictions |

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix_tests
    action: harness.run
    with:
      provider: codex
      sandbox: workspace-write
      prompt: Make `make test` pass without editing the tests.
```

```text
codex exec "Make `make test` pass without editing the tests." --sandbox workspace-write --skip-git-repo-check
```

::: warning
`dangerously_bypass_approvals_and_sandbox: true` turns off approvals and the sandbox. Use it only when the step itself runs in an isolated [sandbox](./sandbox/).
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

`ignore_user_config: true` skips `config.toml` but keeps the login in `CODEX_HOME`.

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
      sandbox: read-only
      prompt: Review the current branch for correctness risks.
```

- `effort` becomes the `model_reasoning_effort` setting.
- Each attempt runs with a new `CODEX_HOME` that holds only a `config.toml` that Dagu writes. It points Codex at the relay and turns off Codex's own retries. No stored login and no `config.toml` of the account loads, and a `CODEX_HOME` in the step's `env` does not apply. Dagu removes every `OPENAI_` and `CODEX_` variable from its environment.
- `config`, `profile`, `oss`, `local_provider`, `remote`, `remote_auth_token_env`, and `cloud` fail validation with `option_conflict`.
- The attempt fails before Codex starts while the host has a Codex configuration, hooks, or command rules of the system, such as `/etc/codex/config.toml`, `/etc/codex/hooks.json`, or `/etc/codex/rules/*.rules`, which would rank above the settings of the attempt. See [Host Configuration](./connections#host-configuration).

## Common Options

| `with` key | Flag | Description |
|------------|------|-------------|
| `model` | `--model` | Model name, such as `gpt-5.5` |
| `sandbox` | `--sandbox` | `read-only`, `workspace-write`, or `danger-full-access` |
| `config` | `--config` | `key=value` override of `config.toml`; a list repeats the flag |
| `profile` | `--profile` | Configuration profile from `CODEX_HOME` |
| `add_dir` | `--add-dir` | More writable directories; a list repeats the flag |
| `ephemeral` | `--ephemeral` | Do not save the session |
| `ignore_user_config` | `--ignore-user-config` | Skip `config.toml` |
| `skip_git_repo_check` | `--skip-git-repo-check` | On by default; set `false` to require a Git repository |

Every other `with` key becomes a flag in the same way; run `codex exec --help` for the full list.

Reasoning settings go through `config`:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: codex
      model: gpt-5.5
      config:
        - model_reasoning_effort=high
      prompt: Review the current branch for correctness risks.
```

On a [model connection](#use-a-model-connection), set `effort` instead, since `config` is not allowed there.

Keep the default text output when a later step reads the reply. `json: true` prints a stream of JSON events instead. For a reply in your own JSON shape, ask for it in the prompt and validate it with [`output_schema`](./#structured-json-output).

## Related

- [Coding agents (`harness.run`)](./): providers, fallbacks, defaults, push-back
- [Run Codex in a Container](./sandbox/codex)
- [Codex CLI reference](https://developers.openai.com/codex/cli/reference)
- [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive)
