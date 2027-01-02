---
description: Set retry, timeout, environment, preconditions, and other step settings once under defaults, and override them per step.
---

# Step Defaults

`defaults` holds settings that every step of a DAG gets, so that you write a retry rule or a timeout only once. Lifecycle handlers and the steps inside a `foreach` get them too. A step that needs another value sets the field itself.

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

## Supported Fields

| Field | When the step also sets it |
|-------|----------------------------|
| `retry_policy`, `continue_on`, `repeat_policy`, `timeout_sec`, `mail_on_error`, `signal_on_stop` | The value of the step replaces the default as a whole. This also holds for `0` and `false`, and the fields of an object are not merged. |
| `env`, `preconditions` | Both apply. The default entries come first, then those of the step. All preconditions must hold. |
| `max_concurrent` | `parallel.max_concurrent` or `foreach.max_concurrent` of the step replaces the default. |
| `wait_for`, `wait_timeout_sec`, `on_wait_timeout` | Each field of the step replaces the same field of the default, and the others still apply. So a step with its own `wait_for` keeps the default `wait_timeout_sec`. `wait_for: none` turns the wait off. See [Wait Before Each Attempt](/writing-workflows/wait-for#defaults-for-every-step). |

Any other key fails validation. For example, `secrets` is set on each step. The [YAML Specification](/writing-workflows/yaml-specification#defaults) has the format of each field, and [Automatic Retries](/writing-workflows/durable-execution) explains retries.

<a id="merge-rules"></a>

- **`max_concurrent`** has an effect only on steps with `parallel` or `foreach`. It is an integer from `1` to `1000`, without fractions and `${...}` references. Without a default, such a step runs up to `10` items at a time.
- **Human tasks** take only `continue_on`, `env`, and `preconditions` from `defaults`, because they run no process to retry or time out.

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

### Limit Parallel Items {#limit-fan-out}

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

## Defaults for Every DAG {#base-configuration-layering}

`defaults` can also stand in the [base configuration](/server-admin/base-config) of a [namespace](/web-ui/namespaces), for all DAGs of that namespace. Dagu reads the levels in this order:

```mermaid
flowchart LR
    B[Namespace base.yaml] --> D[DAG defaults]
    D --> S[Step]
```

- A field set at a later level replaces the earlier value. A field that a level leaves out keeps the earlier value, so a DAG that sets only `timeout_sec` still inherits `max_concurrent` from `base.yaml`.
- `env` and `preconditions` add to the earlier entries. Set them to an empty list (`env: []`) to drop the inherited entries.

## Related

- [Error Handling](/writing-workflows/error-handling): `retry_policy` and `continue_on`
- [Automatic Retries](/writing-workflows/durable-execution): step retry versus DAG run retry
- [Base Configuration](/server-admin/base-config): shared settings for every DAG of a namespace
- [YAML Specification](/writing-workflows/yaml-specification#defaults): field reference
