---
description: Retry failed or hung steps with retry_policy and backoff, wait for a service before each attempt, set a default for every step, and let the scheduler start a failed run again.
---

# Automatic Retries

Dagu can retry a failed step, or the whole run. Use a step retry for a problem that goes away by itself, such as a network error. Use a DAG retry when the workflow has to start from its first step again.

| Level | YAML | Runs again | When |
| --- | --- | --- | --- |
| Step | `retry_policy` on the step | The step | While the run goes on |
| Step default | `defaults.retry_policy` | Every step and handler without its own policy | While the run goes on |
| DAG | `retry_policy` at the top level | The whole run, under the same run ID | After the run failed. The scheduler starts it. |

One pass through a run is an **attempt**. A step retry stays in the current attempt. A DAG retry starts a new one.

For a retry that you start yourself, in the UI, with `dagu retry`, or through the API, see [Fix a Failed Run](/web-ui/fix-a-failed-run). It does not count against the limits on this page, and also works for one failed step [while the run goes on](/web-ui/fix-a-failed-run#retry-step). To start a new run after every run ends, whatever its status, use [`restart_policy`](/writing-workflows/services). It cannot be combined with a top-level `retry_policy`.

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
| `on_timeout` | No | `true` also retries a step that reached its own `timeout_sec`. The default is `false`. See [Retry After a Timeout](#retry-after-a-timeout). |

`limit` and `interval_sec` also accept a reference such as `${params.retries}`. Its value must be an integer when the step starts.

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

### Retry After a Timeout {#retry-after-a-timeout}

A network call can hang without an error, for example after a laptop wakes up from sleep. Give the step a `timeout_sec` to end the call, and set `on_timeout` to try again:

```yaml
working_dir: .

steps:
  - id: publish
    run: ./publish.sh
    timeout_sec: 300
    retry_policy:
      limit: 3
      interval_sec: 60
      on_timeout: true
```

- `timeout_sec` counts for each attempt, not for all of them together.
- An attempt that timed out may have done part of its work, so the command must be safe to run again.
- `exit_code` does not have to list 124. It still decides which other failures are retried.
- Only the `timeout_sec` of the step itself counts. When the `timeout_sec` of the DAG ends the step, there is no retry.

### Wait for a Service Before Each Attempt {#wait-for}

While a laptop is offline or a service is down, every attempt fails, and the retries are soon used up. With `wait_for`, an attempt starts only once the service can be reached:

```yaml
working_dir: .

steps:
  - id: publish
    run: ./publish.sh
    wait_for: https://api.github.com
    retry_policy:
      limit: 3
      interval_sec: 60
```

The step waits before its first attempt, before each retry, and before each repetition of a `repeat_policy`. The wait does not count against `limit`, and the `timeout_sec` of the step starts only after it.

| Address | The attempt starts when |
| --- | --- |
| `https://host/path`, `http://host/path` | The server responds. A status such as `401` or `404` counts too, and Dagu does not follow redirects. With `https://`, the certificate must be valid. |
| `tcp://host:port` | A connection opens. Use it for databases, SSH, or mail servers. |

- **Prefer `https://`.** The login page of a Wi-Fi network can answer an `http://` address in place of the service.
- **Where it checks.** Dagu itself checks every 5 seconds, on the host that executes the run. So `localhost` is that host, also for a step in a container.
- **What you see.** The step is running, and names what it waits for, such as **Waiting for api.github.com**. Its log has the reason, such as a refused connection.
- **How long it waits.** By default, the wait has no limit. A stop ends it, and so does the `timeout_sec` of the DAG.

`wait_for` can hold references, such as `${params.api_url}`. To wait in a step of its own, or for a certain status, use [`wait.http`](/step-types/wait#wait-for-http-readiness).

### What Is Not Retried

- A step that hits its own `timeout_sec`, unless [`on_timeout`](#retry-after-a-timeout) is `true`. It fails with exit code 124.
- A step that timed out while its child run may still be running. Another attempt could run the child twice.
- A step ended by the DAG `timeout_sec` or a stop request. It is `aborted`.
- A failure whose exit code is not in `exit_code`.
- A failure after an action that may already have had an effect, because the step got no confirmation. An example is a [computer step](/step-types/computer#safety) that pressed a button, when the application did not answer in time.
- A step whose child run a person rejected.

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

## Top-Level `retry_policy` {#root-retry-policy}

A `retry_policy` at the top level starts the whole run again after an attempt ends `failed`:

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
| `limit` | Yes | none | Maximum scheduler retries. `0` turns off a policy inherited from `base.yaml`. |
| `interval_sec` | No | `60` | Seconds to wait after the failed attempt finished. |
| `backoff` | No | fixed | Same rules as the step field. |
| `max_interval_sec` | No | `3600` | Cap on the wait. |

Values must be integers or numeric strings, fixed when the DAG loads; references are rejected. There is no `exit_code` field.

### When the Scheduler Retries a Run

```mermaid
flowchart LR
    A["attempt 1 fails"] -->|"found by a scan,<br/>every 30 s"| S["scheduler"]
    S -->|"after interval_sec"| B["attempt 2, same run ID"]
```

The scheduler retries a run when all of this is true:

- The scheduler is running, and `scheduler.retry_failure_window` is greater than `0`. See [Retry Window](#retry-window).
- It is a top-level run, not a sub-DAG run.
- The failed attempt is the latest one of the run.
- No step failed after an action that may already have had an effect, and no person rejected a child run. See [What Is Not Retried](#what-is-not-retried).

A retry can wait longer while the DAG is suspended or the scheduler is [paused](/writing-workflows/scheduling#pausing-the-scheduler).

The scheduler looks for failed runs when it starts and every 30 seconds after that. So a retry can start up to about 30 seconds after its wait ends. The wait counts from the time at which the failed attempt finished, or from its creation or start time when the finish time is missing.

### Handlers and Mail of a Failed Attempt

- `handler_on.failure` waits for the last attempt that `limit` allows, and earlier failed attempts skip it. When a step failed after an action that may already have had an effect, or a person rejected a child run, it runs at once, because no retry follows.
- `handler_on.exit` runs on every attempt.
- Failure mail from [`mail_on`](/writing-workflows/email-notifications) is sent for every failed attempt.

### Retry Window

`scheduler.retry_failure_window` in the [server configuration](/server-admin/reference#scheduler) sets how far back the scheduler looks for failed runs. The default is `24h`; `0` turns DAG retries off. The window counts from the original date of the run, not from its latest attempt, so a long series of retries can fall out of it.

The `base.yaml` that Dagu creates on first start contains a top-level `retry_policy` as a comment. Remove the comment signs to retry the failed runs of every DAG.

## Related Pages

- [Error Handling](/writing-workflows/error-handling)
- [Continue On](/writing-workflows/continue-on)
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers)
- [Timeout Control](/writing-workflows/execution-control#timeout-control)
- [Wait](/step-types/wait)
- [Services](/writing-workflows/services)
