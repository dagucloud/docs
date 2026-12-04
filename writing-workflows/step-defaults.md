---
description: Set retry, timeout, environment, preconditions, and other step settings once under defaults, and override them per step.
---

# Step Defaults

`defaults` sets step configuration once at the DAG level. Every step, handler, and `foreach` body step inherits it, and a step overrides a value by setting the field itself.

```yaml
defaults:
  retry_policy:
    limit: 3
    interval_sec: 5
  timeout_sec: 600

steps:
  - id: fetch_data
    run: curl -fsS https://api.example.com/data

  - id: process_data
    depends: [fetch_data]
    run: ./process.sh
```

Both steps retry up to 3 times and time out after 600 seconds.

```mermaid
flowchart LR
    G[Global base.yaml] --> W[Workspace base.yaml]
    W --> D[DAG defaults]
    D --> S[Step]
```

Each level replaces the fields it sets and keeps the rest. A step value always wins over `defaults`, except for `env` and `preconditions`, which add up. See [Base Configuration Layering](#base-configuration-layering).

## Supported Fields

| Field | Type | When the step also sets it |
|-------|------|----------------------------|
| `retry_policy` | object | Step value replaces the default |
| `continue_on` | string or object | Step value replaces the default |
| `repeat_policy` | object | Step value replaces the default |
| `timeout_sec` | integer | Step value replaces the default |
| `mail_on_error` | boolean | Step value replaces the default |
| `signal_on_stop` | string | Step value replaces the default |
| `env` | array or object | Default entries come first, then the step's |
| `preconditions` | string or array | Default entries come first; all must pass |
| `max_concurrent` | integer | `parallel.max_concurrent` or `foreach.max_concurrent` replaces the default |

Unknown keys fail validation. `secrets` and `untrusted` are set on each step, not in `defaults`. Field formats are in the [YAML Specification](/writing-workflows/yaml-specification#defaults), and retry behavior is in [Durable Execution](/writing-workflows/durable-execution).

## Merge Rules

- **Override fields** (`retry_policy`, `continue_on`, `repeat_policy`, `timeout_sec`, `mail_on_error`, `signal_on_stop`): the default applies only when the step omits the field. A step that sets it, even to `0` or `false`, uses its own value entirely; objects are not merged field by field.
- **Additive fields** (`env`, `preconditions`): default entries are prepended to the step's entries. Both sets apply.
- **Fan-out limit** (`max_concurrent`): applies only to steps that already have `parallel` or `foreach`, and never adds either. It must be an integer from `1` to `1000`; fractions and `${...}` references are rejected. Without a default, such a step runs up to `10` items at a time.
- **Human tasks** inherit `continue_on`, `env`, and `preconditions` only. Process settings such as retry and timeout do not apply to them.

## Examples

### Override or Disable a Default

```yaml
defaults:
  retry_policy:
    limit: 5
    interval_sec: 10
    exit_code: [1]

steps:
  # Inherits limit: 5
  - id: fetch_data
    run: curl -fsS https://api.example.com/data

  # Own policy; the default is ignored
  - id: send_notification
    run: ./notify.sh
    retry_policy:
      limit: 1
      interval_sec: 0

  # Turns retries off for this step
  - id: run_once
    run: ./run-once.sh
    retry_policy:
      limit: 0
      interval_sec: 0
```

### Add Environment and Preconditions

```yaml
defaults:
  env:
    - LOG_LEVEL: info
    - REGION: us-east-1
  preconditions:
    - condition: "${env.ENVIRONMENT}"
      expected: "production"

steps:
  - id: deploy
    run: ./deploy.sh
    env:
      - SERVICE: web-api
    preconditions:
      - eval: "$(git branch --show-current)"
        expected: "main"
```

`deploy` sees `LOG_LEVEL`, `REGION`, and `SERVICE`, and runs only when `ENVIRONMENT` is `production` and the branch is `main`.

### Limit Fan-out

```yaml
defaults:
  max_concurrent: 3

steps:
  - id: process_files
    action: dag.run
    with:
      dag: file_processor
      params: "file=${ITEM}"
    parallel:
      items: [a.csv, b.csv, c.csv, d.csv, e.csv]
    # Up to 3 child runs at a time (inherited)

  - id: notify_users
    foreach:
      items: [alice, bob, carol, dave]
      max_concurrent: 1
      steps:
        - id: send
          run: ./notify.sh ${foreach.item}
    # One item at a time (step value wins)
```

### Handlers and Foreach Bodies

Handlers and steps inside `foreach.steps` follow the same rules as top-level steps:

```yaml
defaults:
  timeout_sec: 300

steps:
  - id: per_region
    foreach:
      items: [us, eu, ap]
      steps:
        - id: deploy
          run: ./deploy.sh ${foreach.item}
          # timeout_sec: 300 (inherited)

handler_on:
  failure:
    run: ./alert.sh
    # timeout_sec: 300 (inherited)
```

## Base Configuration Layering

`defaults` can also be set in [base configuration](/server-admin/base-config). Dagu merges it field by field in the order global `base.yaml`, workspace `base.yaml`, then the DAG:

- A field set at a later level replaces the earlier value. A field a level omits keeps the earlier value, so a DAG that sets only `timeout_sec` still inherits `max_concurrent` from `base.yaml`.
- `env` and `preconditions` add to the earlier entries. Set them to an empty list (`env: []`) to drop the inherited entries.

## Related

- [Error Handling](/writing-workflows/error-handling): `retry_policy` and `continue_on`
- [Durable Execution](/writing-workflows/durable-execution): step retry versus DAG run retry
- [Base Configuration](/server-admin/base-config): shared settings for every DAG
- [YAML Specification](/writing-workflows/yaml-specification#defaults): field reference
