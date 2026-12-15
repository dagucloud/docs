---
description: Run the Pi coding agent as a workflow step with harness.run, choose its LLM provider and model, and limit its tools.
---

# Pi

[Pi](https://pi.dev) is a terminal coding agent that works with many LLM providers. With `provider: pi`, Dagu runs its print mode:

```text
pi -p [flags] -- "<prompt>"
```

The prompt follows `--`, so Pi never reads it as an option. Pi attaches the file that a prompt starting with `@` names, and runs the command that a prompt starting with `/` names. Dagu gives such a prompt one leading space, so Pi passes it to the model as text.

The shared step contract, fallbacks, and output handling are on the [Coding agents](./) page.

## Setup

1. Install the CLI on the host that runs the step: `npm install -g --ignore-scripts @earendil-works/pi-coding-agent`.
2. Give the step the API key of the LLM provider it uses, such as `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`, through [secrets](/writing-workflows/secrets), or name a [model connection](#use-a-model-connection).

## Basic Usage

```yaml
working_dir: /srv/repos/app

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: summarize
    action: harness.run
    with:
      provider: pi
      model: openrouter/openai/gpt-5.4-mini
      thinking: low
      prompt: Summarize the README in one paragraph.
    output: SUMMARY
```

```text
pi -p --model openrouter/openai/gpt-5.4-mini --thinking low -- "Summarize the README in one paragraph."
```

## Choose the LLM Provider

`with.provider` selects the harness, so it cannot also set Pi's `--provider` flag. Put the LLM provider in front of the model instead: in `openrouter/openai/gpt-5.4-mini`, Pi uses `openrouter` as the provider and `openai/gpt-5.4-mini` as the model.

To pass `--provider` as its own flag, define a [custom harness](./#custom-harness-definitions) that runs `pi` and maps another key to the flag, such as `option_flags: { llm_provider: --provider }`.

## Pass Extra Input

Dagu adds `with.stdin` to the prompt argument, after the prompt and a blank line:

```yaml
working_dir: /srv/repos/app

steps:
  - id: summarize_notes
    action: harness.run
    with:
      provider: pi
      model: openrouter/openai/gpt-5.4-mini
      no_tools: true
      no_session: true
      prompt: Summarize these run notes in three bullets.
      stdin: |
        Import completed.
        Empty CSV rows were skipped.
        Two malformed records went to the quarantine report.
```

```text
pi -p --model openrouter/openai/gpt-5.4-mini --no-session --no-tools -- "Summarize these run notes in three bullets.

Import completed.
Empty CSV rows were skipped.
Two malformed records went to the quarantine report.
"
```

`no_tools: true` keeps Pi from reading or changing files, and `no_session: true` leaves no session behind.

## Use a Model Connection

With `connection`, Pi uses a key that Dagu holds instead of a key in its environment. The connection must serve the Anthropic Messages, OpenAI Responses, or OpenAI Chat Completions API. See [Model Connections in `harness.run`](./connections).

```yaml
working_dir: /srv/repos/app

steps:
  - id: summarize
    action: harness.run
    with:
      provider: pi
      connection: openai-team
      model: gpt-5.4-mini
      effort: low
      prompt: Summarize the README in one paragraph.
    output: SUMMARY
```

```text
pi -p --provider dagu --model gpt-5.4-mini --no-approve --no-context-files --no-skills --thinking low -- "Summarize the README in one paragraph."
```

- `model` is a model ID of the connection, without a provider prefix. Dagu selects its own provider, `dagu`.
- `effort` becomes `--thinking`, from `low` to `max`.
- Each attempt gets its own `PI_CODING_AGENT_DIR`, which holds only the `dagu` provider, and a new session folder, so no stored login and no user settings load. Pi's own retries are turned off.
- `--no-approve` keeps project settings, extensions, and packages from loading. `--no-context-files` skips `AGENTS.md` and `CLAUDE.md`. `--no-skills` loads no skill that Pi finds, so skills that [`with.skills`](./skills) installs reach it only through the line Dagu adds to the prompt.
- `api_key`, `approve`, `extension`, and `agent_dir` fail validation with `option_conflict`.

## Common Options

| `with` key | Flag | Description |
|------------|------|-------------|
| `model` | `--model` | Model ID or pattern, optionally `provider/model` and `:<thinking>` |
| `thinking` | `--thinking` | `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, or `max` |
| `tools` | `--tools` | Comma-separated tools to enable |
| `exclude_tools` | `--exclude-tools` | Comma-separated tools to disable |
| `no_tools` | `--no-tools` | Disable all tools |
| `no_session` | `--no-session` | Do not save the session |
| `no_context_files` | `--no-context-files` | Skip `AGENTS.md` and `CLAUDE.md` discovery |
| `append_system_prompt` | `--append-system-prompt` | Text added to the system prompt |

Every other `with` key becomes a flag in the same way; run `pi --help` for the full list. `mode: json` prints JSON events instead of the reply.

## Related

- [Coding agents (`harness.run`)](./): providers, fallbacks, defaults, push-back
- [Pi](https://pi.dev)
