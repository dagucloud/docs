---
description: Write a resolved message to a step's log with log.write, without starting a shell. Use it for progress markers and status lines.
---

# Log

`action: log.write` writes one message to the step's stdout. No shell or process starts.

Use it for progress markers and status lines. Use [`run`](/step-types/shell) when you need pipes, redirects, command substitution, or other shell features.

## Basic Usage

```yaml
params:
  - target: staging

steps:
  - id: version
    run: printf 'version=%s\n' 1.4.2 >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: version

  - id: announce
    depends: version
    action: log.write
    with:
      message: "Deploying ${steps.version.outputs.version} to ${params.target}"
```

`announce` writes `Deploying 1.4.2 to staging`. In the run, select the step to see the line in its **Log** tab:

![Step list with the announce step selected and its stdout log showing Deploying 1.4.2 to staging](/log-write-step-log.png)

References such as `${params.name}`, `${env.NAME}`, and `${steps.id.outputs.name}` resolve before the message is written, the same as in any other step field.

## Write Several Lines

A block scalar writes each line as given:

```yaml
steps:
  - id: summary
    action: log.write
    with:
      message: |
        Run summary
        rows loaded: 1200
        rows rejected: 3
```

A message that does not end with a newline gets exactly one. A message that already ends with one, as a `|` block does, is written unchanged.

## Capture the Message

The message is ordinary stdout, so `output: NAME` stores it as an environment variable for later steps:

```yaml
steps:
  - id: banner
    action: log.write
    with:
      message: "release 1.4.2"
    output: BANNER

  - id: publish
    depends: banner
    run: echo "Publishing $BANNER"
```

See [Capturing Stdout](/writing-workflows/outputs#capturing-stdout) for the capture rules.

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `message` | Yes | | Text to write to stdout. A non-empty string. |

## Output

- **stdout**: the resolved message, plus a trailing newline when it lacks one.
- **stderr**: nothing.
- **Exit**: the step succeeds once the message is written.

## Errors

Validation rejects the step before the run starts when:

- `message` is missing: `with.message is required`.
- `message` is empty or not a string, such as `42`: `with.message must be a non-empty string`.
- `with` has any other field.

At run time, `log.write` has no failure of its own. A cancelled step stops before it writes, as any step does.
