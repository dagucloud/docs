---
description: Run the Pi coding agent as a workflow step with harness.run, choose its LLM provider and model, and limit its tools.
---

# Pi

[Pi](https://pi.dev) is a terminal coding agent that works with many LLM providers. With `provider: pi`, Dagu runs its print mode:

```text
pi -p [flags] -- "<prompt>"
```

[Coding agents](./) describes what all agents share, such as fallbacks and output handling.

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
      args: ["--thinking", "low"]
      prompt: Summarize the README in one paragraph.
    output: SUMMARY
```

```text
pi -p --model openrouter/openai/gpt-5.4-mini --thinking low -- "Summarize the README in one paragraph."
```

## Choose the LLM Provider

`with.provider` selects the harness, not Pi's LLM provider. Put the LLM provider in front of the model: in `openrouter/openai/gpt-5.4-mini`, Pi uses `openrouter` as the provider and `openai/gpt-5.4-mini` as the model. Or pass Pi's own option in `args`, such as `args: ["--provider", "openrouter"]`.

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
      args: ["--no-tools", "--no-session"]
      prompt: Summarize these run notes in three bullets.
      stdin: |
        Import completed.
        Empty CSV rows were skipped.
        Two malformed records went to the quarantine report.
```

```text
pi -p --model openrouter/openai/gpt-5.4-mini --no-tools --no-session -- "Summarize these run notes in three bullets.

Import completed.
Empty CSV rows were skipped.
Two malformed records went to the quarantine report.
"
```

`--no-tools` keeps Pi from reading or changing files, and `--no-session` leaves no session behind.

## Prompts That Start With `-`, `@`, or `/` {#prompt-text}

Dagu passes every prompt to the model as text:

- The prompt follows `--`, so Pi never reads it as an option.
- Pi would attach the file that a prompt starting with `@` names, and run the command that a prompt starting with `/` names. Dagu gives such a prompt one leading space, so Pi does neither.

## Use a Model Connection

With `connection`, Pi uses a key that Dagu holds instead of a key in its environment. The connection must serve the Anthropic Messages, OpenAI Responses, or OpenAI Chat Completions API. See [Model Connections for Coding Agents](./connections).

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
- `--provider`, `--api-key`, `--approve`, `--extension`, and `--agent-dir` fail validation with `option_conflict`, and so does any short option in `args`, since Dagu cannot tell which option it stands for.

## Common Options

`model` passes as `--model`: a model ID or pattern, optionally `provider/model` and `:<thinking>`. Pass other options in [`args`](./options#with-to-flag-mapping):

| Option | Description |
|--------|-------------|
| `--thinking` | `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, or `max` |
| `--provider` | LLM provider, such as `openrouter` |
| `--tools` | Comma-separated tools to enable |
| `--exclude-tools` | Comma-separated tools to disable |
| `--no-tools` | Disable all tools |
| `--no-session` | Do not save the session |
| `--no-context-files` | Skip `AGENTS.md` and `CLAUDE.md` discovery |
| `--append-system-prompt` | Text added to the system prompt |

Run `pi --help` for the full list. `--mode json` prints JSON events instead of the reply.

## Related

- [Coding Agents](./): providers, fallbacks, defaults, push-back
- [Pi](https://pi.dev)
