---
description: Run any agent CLI in a sandboxed harness.run step by defining it under harnesses and installing its binary in the runner image.
---

# Run a Custom Harness Provider in a Container

Any agent CLI that takes its prompt as an argument can run in a container. Define it under top-level `harnesses:`, install its binary in the runner image, and select it with `with.provider`. Use this for a CLI that is not a built-in provider, or for a wrapper script around one.

## Example

```yaml
working_dir: /srv/repos/app

secrets:
  - name: REVIEW_AGENT_TOKEN
    provider: env
    key: REVIEW_AGENT_TOKEN

harnesses:
  review_agent:
    binary: review-agent
    prefix_args: [run]
    prompt_mode: arg
    option_flags:
      max_turns: --max-turns

steps:
  - id: review
    action: harness.run
    container:
      image: review-agent-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: review_agent
      max_turns: 5
      prompt: Review this repository.
    output: REVIEW
```

Inside the container, Dagu runs:

```text
review-agent run "Review this repository." --max-turns 5
```

- `binary` is resolved inside the image, on its `PATH`, or as an absolute path in the image. The host does not need it.
- A custom provider keeps `with` keys as written, so `max_turns` would become `--max_turns`. `option_flags` maps it to the flag the CLI expects.
- `REVIEW_AGENT_TOKEN` reaches the container as an environment variable. See [Credentials](./credentials).

## Prompt Placement

The definition decides where the prompt goes. With the example's `prefix_args` and `max_turns`:

| Definition | Command inside the container |
|---|---|
| `prompt_mode: arg` | `review-agent run "<prompt>" --max-turns 5` |
| `prompt_mode: arg`, `prompt_position: after_flags` | `review-agent run --max-turns 5 "<prompt>"` |
| `prompt_mode: flag`, `prompt_flag: --prompt` | `review-agent run --prompt "<prompt>" --max-turns 5` |
| `prompt_mode: stdin` | `review-agent run --max-turns 5`, with the prompt on stdin |

Every definition field is in [Custom Harness Definitions](../#custom-harness-definitions).

## Wrap a CLI in a Script

When a CLI needs setup before it starts, or takes its arguments in an order that the definition cannot express, add a script to the image and use it as `binary`:

```sh
#!/bin/sh
# /usr/local/bin/review-agent-dagu
set -eu
git config --global --add safe.directory /workspace
exec review-agent run --no-color "$@"
```

`exec` keeps the CLI's exit code as the step's exit code.

## Check the Image

Run the [runner image smoke test](./images#smoke-test) with `AGENT=review-agent`. It confirms that the binary is on `PATH` without calling a model.

## Limits

- The CLI reads stdin as on the host: the prompt with `prompt_mode: stdin`, and `with.stdin`.
- `container.name` is rejected on a step image container. Use `container.exec` to run in a named container.
- The CLI's stdout is the step's stdout. Send logs and progress to stderr so `output:` captures only the result.
