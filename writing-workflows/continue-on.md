---
description: Let dependent steps run after a step fails, exits with an expected code, prints a known message, or is skipped, using continue_on.
---

# Continue On

By default, the dependents of a failed step end `aborted` and the run ends `failed`. `continue_on` on a step lets its dependents run anyway: after any failure, after specific exit codes or output, or after the step is skipped.

```yaml
steps:
  - id: fetch_prices
    run: echo "fetched 120 prices"

  - id: warm_cache
    run: |
      echo "cache node unreachable" >&2
      exit 1
    continue_on: failed

  - id: publish
    depends: [fetch_prices, warm_cache]
    run: echo "published 120 prices"
```

`warm_cache` fails, `publish` still runs, and the run ends `partially_succeeded`:

![Run graph: warm_cache failed, and publish still ran](/continue-on-run-graph.png)

## Syntax

The string form covers the common cases:

```yaml
working_dir: .

steps:
  - id: clear_cache
    run: rm -rf /tmp/cache/*
    continue_on: failed     # dependents run if this step fails

  - id: optional_import
    run: ./import.sh
    preconditions:
      - condition: "${IMPORT_ENABLED}"
        expected: "true"
    continue_on: skipped    # dependents run if this step is skipped
```

Examples that call a local script set `working_dir: .`, so the script resolves next to the DAG file; see [Working Directory](/writing-workflows/basics#working-directory).

The object form sets conditions and how the step is recorded:

```yaml
working_dir: .

steps:
  - id: scan
    run: ./security-scan.sh
    continue_on:
      exit_code: [4, 8]
      output: ["re:^LOW SEVERITY"]
      mark_success: true
```

| Field | Type | Dependents run when the step |
| --- | --- | --- |
| `failure` | boolean | Fails for any reason. `failed` is accepted as a synonym key. |
| `skipped` | boolean | Is skipped, for example by its preconditions |
| `exit_code` | integer or list | Fails with one of these exit codes |
| `output` | string or list | Fails and printed a line on stdout that matches a pattern |
| `mark_success` | boolean | Changes how a matching failure is recorded; see [below](#mark-success) |

Any one matching condition is enough.

## Conditions

### `failure` {#failure}

```yaml
working_dir: .

steps:
  - id: notify_slack
    run: ./notify-slack.sh
    continue_on:
      failure: true
```

Equivalent to `continue_on: failed`.

### `exit_code`

Many tools use a non-zero exit code for a result that is not an error. List those codes:

```yaml
working_dir: .

steps:
  - id: detect_changes
    run: git diff --quiet HEAD~1 -- config/
    continue_on:
      exit_code: [1]   # 1 means "there are changes"
      mark_success: true

  - id: deploy_config
    depends: detect_changes
    run: ./deploy-config.sh
```

Any other non-zero code still stops the dependents. A step stopped by its `timeout_sec` exits with code 124.

### `output`

Patterns are matched against each line of the step's stdout. A plain string matches when the line contains it; a pattern starting with `re:` is a regular expression. Matching is case-sensitive.

```yaml
working_dir: .

steps:
  - id: migrate
    run: ./migrate.sh
    continue_on:
      output:
        - "already exists"
        - "re:^NOTICE: .* will be created$"
```

A pattern that is not a valid regular expression is rejected when the DAG loads. So is the [`num:` prefix](/writing-workflows/control-flow#numeric-comparison), which `continue_on` does not support; to match text that starts with `num:`, write `re:num:`.

### `skipped`

A step skipped by its preconditions normally skips its dependents too. `continue_on: skipped` lets them run. See [Control Flow](/writing-workflows/control-flow#continue-on-skipped) for skip behavior.

## How the Outcome Is Recorded {#mark-success}

When every other step succeeds:

| Setting | Failed step shows | Run ends | Handler |
| --- | --- | --- | --- |
| No `continue_on` match | `failed`; dependents `aborted` | `failed` | `failure` |
| Match without `mark_success` | `failed` | `partially_succeeded` | `success` |
| Match with `mark_success: true` | `succeeded` | `succeeded` | `success` |

`partially_succeeded` also needs at least one step that succeeded; a run whose only finished step failed ends `failed`. `mark_success` without another condition has no effect.

Use `mark_success` when the exit code or message means "not an error", as in the `git diff` example above. Without it, every run with changes would end `partially_succeeded`.

## With Retries

`retry_policy` runs first. `continue_on` decides only after the last attempt fails:

```yaml
steps:
  - id: call_api
    run: curl -fsS https://api.example.com/sync
    retry_policy:
      limit: 3
      interval_sec: 5
    continue_on:
      exit_code: [22]   # an HTTP error after every retry is acceptable
```

See [Error Handling](/writing-workflows/error-handling) for the full order of retries, `continue_on`, run status, and handlers.

## Run a Fallback

To run a step only when another one failed, let the failure continue and check its exit code:

```yaml
working_dir: .

steps:
  - id: primary_export
    run: ./export.sh --source primary
    continue_on: failed

  - id: fallback_export
    depends: primary_export
    run: ./export.sh --source replica
    preconditions:
      - condition: "${primary_export.exit_code}"
        expected: "re:^[1-9][0-9]*$"
```

## Related Pages

- [Error Handling](/writing-workflows/error-handling)
- [Automatic Retries](/writing-workflows/durable-execution)
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers)
- [Control Flow](/writing-workflows/control-flow)
