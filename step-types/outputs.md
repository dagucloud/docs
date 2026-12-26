---
description: Publish named step outputs from literal values with outputs.write, or from a command's JSON stdout with stdout.outputs, for later steps and callers.
---

# Outputs Action

`action: outputs.write` publishes named outputs from values written in the step. Later steps read them as `${steps.<id>.outputs.<name>}`, and the run's **Outputs** tab lists them.

Use it to return a small structured result assembled from literals, parameters, and earlier outputs. When a command already prints the result as JSON, use [`stdout.outputs`](#stdout-outputs) on that step instead. [Outputs](/writing-workflows/outputs) compares every way to publish a value.

## Basic Usage

```yaml
working_dir: .

params:
  - version: 1.4.2

steps:
  - id: deploy
    run: ./deploy.sh "${params.version}"

  - id: result
    depends: deploy
    action: outputs.write
    with:
      values:
        version: ${params.version}
        status: deployed
        replicas: 3
        regions: [eu-west-1, us-east-1]

  - id: notify
    run: echo "Deployed ${steps.result.outputs.version}"
```

`notify` prints `Deployed 1.4.2`. The step writes nothing to stdout. Select **Run summary** and open **Outputs** to see the published values:

![Run Outputs tab listing regions, replicas, status, and version](/outputs-write-run-tab.png)

References in `values`, including nested strings, resolve before the values are published. Objects and lists are published as JSON.

## Return Results From an Action

Inside an [action package](/dagu-actions/third-party) workflow, `outputs.write` sets the fields the caller reads from the action step:

```yaml
steps:
  - id: notify
    action: acme/dagu-action-notify@v1.2.0
    with:
      text: Deploy finished

  - id: audit
    run: echo "Message ${steps.notify.outputs.messageId}"
```

`outputs.write` does not check values against the package manifest. After the action workflow finishes, Dagu validates the collected outputs against the `outputs` schema in `dagu-action.yaml`.

A parent DAG reads the values of a child the same way. When a step already declares the value in its `outputs:`, name it in the workflow's [root `outputs`](/writing-workflows/yaml-specification#dag-outputs) instead of adding an `outputs.write` step.

## Publish Fields From Stdout {#stdout-outputs}

`stdout.outputs` on any step that writes stdout publishes named outputs from that stdout, with no extra step:

```yaml
working_dir: .

steps:
  - id: send
    run: ./notify.sh  # prints {"id":"msg-123","status":"sent"}
    stdout:
      outputs:
        decode: json

  - id: audit
    run: echo "Sent ${steps.send.outputs.id} with status ${steps.send.outputs.status}"
```

| Form | Publishes |
| --- | --- |
| `outputs: build` | The whole stdout, trimmed, as `build`. |
| `outputs: {decode: json}` | Each top-level key of a JSON object. `decode: yaml` reads YAML. |
| `outputs: {field: message_id, select: .id}` | One value, `message_id`, taken from the decoded stdout. `select` implies `decode: json`. |
| `outputs: {fields: {...}}` | Several named values, each with its own `decode` and `select`, or a literal. |

```yaml
working_dir: .

steps:
  - id: send
    run: ./notify.sh
    stdout:
      outputs:
        fields:
          message_id:
            decode: json
            select: .id
          channel: email
```

- Without `field`, the decoded stdout must be a JSON or YAML object.
- `fields` cannot be combined with `field`, `decode`, or `select`.
- `stdout.outputs` and `stdout.artifact` can be set together.

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `values` | Yes | | Map of output name to value. At least one entry; names must not be empty. |

Keep values small. Use [Artifacts](/writing-workflows/artifacts) for files, reports, and large JSON.

## Output

- **stdout**: nothing.
- **Published outputs**: one per key in `values`, readable as `${steps.<id>.outputs.<name>}` or `${<id>.outputs.<name>}`. A reference infers the dependency, so `depends` is optional.
- The run's **Outputs** tab and `GET /api/v1/dag-runs/{name}/{dagRunId}/outputs` list them.

## Errors

Validation rejects the step before the run starts when `values` is missing, empty, not an object, or has an empty key, or when `with` has any other field.

For `stdout.outputs`, validation rejects an unknown key, a `decode` other than `text`, `json`, or `yaml`, `select` with `decode: text`, and `fields` combined with the single-value keys. At run time, stdout that does not decode, or a decoded value that is not an object when `field` is omitted, fails the step.
