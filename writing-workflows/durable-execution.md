---
description: Retry failed steps inside a run with retry_policy and backoff, set a default for every step, and let the scheduler start a failed run again.
---

# Durable Execution

Dagu retries at two levels. A step `retry_policy` reruns one step inside the current attempt. A root `retry_policy` makes the scheduler start a new attempt of the whole run after it fails.

```mermaid
flowchart LR
    A["attempt 1 fails"] -->|"found by a scan,<br/>every 30 s"| S["scheduler"]
    S -->|"after interval_sec"| B["attempt 2, same run ID"]
```

| Level | YAML | Reruns | New attempt | Needs the scheduler |
| --- | --- | --- | --- | --- |
| Step | `steps[].retry_policy` | One step | No | No |
| Step default | `defaults.retry_policy` | Every step and handler without its own policy | No | No |
| DAG | Root `retry_policy` | The whole run, under the same run ID | Yes | Yes |

A manual retry with `dagu retry`, the UI, or the API is separate and does not use these budgets. A failed step can be retried by hand [while the run goes on](/writing-workflows/change-a-running-run#retry). To start a new run after every run ends, whatever its status, use [`restart_policy`](/writing-workflows/services); it cannot be combined with a root `retry_policy`.

## Step `retry_policy` {#step-retry-policy}

```yaml
steps:
  - id: fetch
    run: curl -fsS https://api.example.com/data
    retry_policy:
      limit: 5
      interval_sec: 2
      exit_code: [22, 28]
      backoff: true
      max_interval_sec: 30
```

| Field | Required | Description |
| --- | --- | --- |
| `limit` | Yes | Retries after the first failure. `3` means at most 4 attempts. |
| `interval_sec` | Yes | Seconds before the first retry. |
| `exit_code` | No | Retry only on these exit codes. Omitted means any non-zero code. |
| `backoff` | No | Multiply the wait after each retry. `true` means `2.0`; a number must be greater than `1.0`. Omitted, `false`, or `0` keeps the wait fixed. |
| `max_interval_sec` | No | Cap on the wait when `backoff` is set. |

`limit` and `interval_sec` also accept a reference such as `${params.retries}`, resolved when the step starts; it must resolve to an integer.

### Backoff Schedule {#exponential-backoff}

The wait before retry *n* (counting from 0) is `interval_sec × backoff^n`, capped at `max_interval_sec`. The example above runs at most 6 times:

| Attempt | Wait before it |
| --- | --- |
| 1 (first run) | none |
| 2 | 2 s |
| 3 | 4 s |
| 4 | 8 s |
| 5 | 16 s |
| 6 | 30 s (32 s capped) |

### What Is Not Retried

- A step that hits its own `timeout_sec`. It fails with exit code 124.
- A step ended by the DAG `timeout_sec` or a stop request. It is `aborted`.
- A failure whose exit code is not in `exit_code`.
- A failure after an action the step could not confirm, such as a [computer step](/step-types/computer#safety) press the application did not answer in time.

After the last attempt fails, [`continue_on`](/writing-workflows/continue-on) decides whether the dependents run. The step's attempts share one [work directory](/writing-workflows/data-flow#files), so files an earlier attempt wrote are still there.

## `defaults.retry_policy` {#defaults-retry-policy}

`defaults.retry_policy` is copied into every step and lifecycle handler that has no `retry_policy` of its own. A step's own policy replaces the default as a whole; fields are not merged.

```yaml
working_dir: .
defaults:
  retry_policy:
    limit: 2
    interval_sec: 5
    exit_code: [1, 28]

handler_on:
  failure:
    run: ./alert.sh     # inherits the default

steps:
  - id: fetch
    run: curl -fsS https://api.example.com/data   # inherits the default

  - id: deploy
    depends: fetch
    run: ./deploy.sh
    retry_policy:          # replaces the default
      limit: 5
      interval_sec: 10

  - id: notify
    depends: deploy
    run: ./notify.sh
    retry_policy:          # turns retries off for this step
      limit: 0
      interval_sec: 0
```

`working_dir: .` makes the `./` scripts resolve next to the DAG file; see [Working Directory](/writing-workflows/basics#working-directory).

Put `defaults.retry_policy` in [`base.yaml`](/server-admin/base-config) to apply it to every DAG.

## Root `retry_policy` {#root-retry-policy}

A root `retry_policy` starts the whole run again after an attempt ends `failed`:

```yaml
working_dir: .
retry_policy:
  limit: 2
  interval_sec: 60
  backoff: true
  max_interval_sec: 900

steps:
  - id: job
    run: ./job.sh
```

This allows two more attempts: the first about 60 s after the failure, the second about 120 s after the next failure. Each one runs every step again under the same run ID.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `limit` | Yes | | Maximum scheduler retries. `0` turns off a policy inherited from `base.yaml`. |
| `interval_sec` | No | `60` | Seconds to wait after the failed attempt finished. |
| `backoff` | No | fixed | Same rules as the step field. |
| `max_interval_sec` | No | `3600` | Cap on the wait. |

Values must be integers or numeric strings, fixed when the DAG loads; references are rejected. There is no `exit_code` field.

**Requirements.** The scheduler must be running, and `scheduler.retry_failure_window` must be greater than `0`. Only a top-level run is retried, not a sub-DAG run, and only when the failed attempt is its latest one. A run whose step failed after an unconfirmed action is not retried, and its `handler_on.failure` runs at once.

**Timing.** The scheduler scans for failed runs when it starts and every 30 seconds after that, so a retry can start up to about 30 seconds after its wait ends. The wait is measured from the failed attempt's finish time, or its creation or start time when that is missing.

**Handlers and mail.** While retries remain, a failed attempt skips `handler_on.failure`; it runs only on the last allowed attempt. `handler_on.exit` runs on every attempt. Failure mail from [`mail_on`](/writing-workflows/email-notifications) is sent for every failed attempt. Only scheduler retries count against `limit`.

### Retry Window

`scheduler.retry_failure_window` in the [server configuration](/server-admin/reference#scheduler) sets how far back the scheduler looks for failed runs. The default is `24h`; `0` turns DAG retries off. The window is measured from the run's original date, not its latest attempt, so a long series of retries can fall out of it.

A `base.yaml` that Dagu creates on first start contains a commented-out root `retry_policy`. DAG retries stay off until you enable it.

## Related Pages

- [Error Handling](/writing-workflows/error-handling)
- [Continue On](/writing-workflows/continue-on)
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers)
- [Timeout Control](/writing-workflows/execution-control#timeout-control)
- [Services](/writing-workflows/services)
