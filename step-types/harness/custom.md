---
title: Custom Harness
description: Run an agent CLI that is not built in, by defining its command, prompt, and flags under harnesses.
---

# Custom Harness

To run an agent CLI that is not [built in](./reference#supported-providers), describe how Dagu starts it under the top-level `harnesses:`. Steps then use its name as their `provider`. The [Hermes Agent](./hermes) page is a full example.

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

## Definition Fields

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

A step with `sandbox` runs the `binary` of the sandbox, not that of the host. Dagu adds no option with which it works without asking. See [Custom CLIs in a sandbox](/writing-workflows/sandbox/agents#custom-clis).
