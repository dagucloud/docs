---
description: Copyable workflows for retrying transient failures, getting through a lost connection, alerting and cleaning up with lifecycle handlers, tolerating optional steps and known exit codes, and retrying a whole run.
---

# Reliability Examples

Complete workflows that recover from transient failures and report the ones they cannot fix. [Error Handling](/writing-workflows/error-handling) and [Automatic Retries](/writing-workflows/durable-execution) explain the fields. Examples that run a script such as `./load.sh` set `working_dir: .`, so the script sits beside the DAG file; without it, steps start in an empty [per-run directory](/writing-workflows/basics#working-directory).

| Example | Field |
| --- | --- |
| [Retry transient errors, then alert](#retry-on-failure) | `retry_policy`, `handler_on` |
| [Get through a lost connection](#lost-connection) | `wait_for`, `on_timeout` |
| [Keep going when an optional step fails](#continue-on-failure) | `continue_on: failed` |
| [Accept a known exit code](#continue-on-exit-code) | `continue_on.exit_code`, `mark_success` |
| [Retry the whole run later](#retry-the-whole-run) | root `retry_policy` |

## Retry Transient Errors, Then Alert {#retry-on-failure}

A nightly import that retries the fetch on HTTP errors and timeouts, alerts when the run fails, and always removes its lock file.

```yaml
working_dir: .

steps:
  - id: fetch
    run: ./fetch-orders.sh
    timeout_sec: 300
    retry_policy:
      limit: 5
      interval_sec: 10
      backoff: true
      max_interval_sec: 120
      exit_code: [22, 28]   # curl: HTTP error, timeout

  - id: load
    depends: [fetch]
    run: ./load-orders.sh

handler_on:
  failure:
    run: ./alert.sh "orders import failed"
  exit:
    run: rm -f /tmp/orders-import.lock
```

In this run, `fetch` failed twice with exit code 22 and succeeded on the third attempt. `load` then failed, so `onFailure` sent the alert and `onExit` removed the lock:

![Run graph: fetch succeeded after 2 retries, load failed, and the onFailure and onExit handlers ran](/examples-retry-handlers-graph.png)

Retries wait 10, 20, 40, 80, then 120 seconds. Any other exit code fails `fetch` at once. An attempt still running after 300 seconds is stopped with exit code 124, which this policy does not retry. The next example does. See [Step `retry_policy`](/writing-workflows/durable-execution#step-retry-policy) and [Lifecycle Handlers](/writing-workflows/lifecycle-handlers).

## Get Through a Lost Connection {#lost-connection}

An upload from a laptop that sleeps and changes networks. It waits while the connection is gone, and tries again when an attempt hangs or fails.

```yaml
working_dir: .

steps:
  - id: build_report
    run: ./build-report.sh

  - id: upload
    depends: [build_report]
    run: ./upload-report.sh
    wait_for: https://storage.example.com
    timeout_sec: 300
    retry_policy:
      limit: 3
      interval_sec: 60
      on_timeout: true
```

`build_report` needs no network and runs at once. `upload` starts when `storage.example.com` answers. When the connection drops during the upload, the attempt ends after 300 seconds at the latest, and the next one waits for the service again. The time offline uses up no retry. See [Wait for a Service Before Each Attempt](/writing-workflows/durable-execution#wait-for).

## Keep Going When an Optional Step Fails {#continue-on-failure}

Warm a cache if possible, but publish the report either way.

```yaml
working_dir: .

steps:
  - id: build_report
    run: ./build-report.sh

  - id: warm_cache
    depends: [build_report]
    run: ./warm-cdn-cache.sh
    continue_on: failed

  - id: publish
    depends: [warm_cache]
    run: ./publish-report.sh
```

If `warm_cache` fails, `publish` still runs and the run ends `partially_succeeded`. `continue_on: skipped` does the same for a step skipped by its preconditions. See [Continue On](/writing-workflows/continue-on).

## Accept a Known Exit Code {#continue-on-exit-code}

`rsync` exits with 24 when source files vanish during the copy, which is normal for a live upload directory.

```yaml
working_dir: .

steps:
  - id: sync_uploads
    run: rsync -a /srv/uploads/ backup.example.com:/srv/uploads/
    continue_on:
      exit_code: [24]
      mark_success: true

  - id: verify
    depends: [sync_uploads]
    run: ./verify-backup.sh
```

With exit code 24, `sync_uploads` is recorded as succeeded and `verify` runs. Any other non-zero exit code fails the run. `continue_on.output` matches lines of stdout instead of exit codes. See [Continue On](/writing-workflows/continue-on).

## Retry the Whole Run Later {#retry-the-whole-run}

When a failure means an upstream system is down, retry the entire run instead of one step.

```yaml
working_dir: .

retry_policy:
  limit: 3
  interval_sec: 300
  backoff: true

handler_on:
  failure:
    run: ./alert.sh "warehouse sync failed after 3 retries"

steps:
  - id: extract
    run: ./extract-warehouse.sh

  - id: load
    depends: [extract]
    run: ./load-warehouse.sh
```

After a failed attempt, the scheduler starts a new attempt of the same run about 5, 10, then 20 minutes later. The failure handler runs only on the last allowed attempt. This needs a running scheduler. See [Top-Level `retry_policy`](/writing-workflows/durable-execution#root-retry-policy).
