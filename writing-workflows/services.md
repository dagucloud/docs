---
description: Keep a DAG running as a service with restart_policy. The scheduler starts a new run after each run ends, with backoff, one run at a time.
---

# Services

A service is a DAG that Dagu keeps running, such as a queue consumer or a relay. Set `restart_policy`, and the scheduler starts the first run, then a new run after each one ends, instead of following a cron schedule.

```yaml
working_dir: .
restart_policy: always
restart_wait_sec: 5
steps:
  - id: consume
    run: python3 worker.py
```

```mermaid
flowchart LR
    queue[Scheduler queues<br/>a run] --> run[Run]
    run -->|ends| stop{Operator stop with<br/>unless-stopped?}
    stop -->|no| wait[Wait restart_wait_sec,<br/>doubled after quick failures]
    wait --> queue
    stop -->|yes| idle[Stays stopped]
```

The scheduler must be running (`dagu start-all` or `dagu scheduler`), and queues must be enabled, because a service's runs go through its queue. Each run has the trigger type `restart` (`${context.trigger.type}`).

![Service DAGs on the Executions page: a running service up for a few seconds, and a failing service with its failure count and next restart](/services-cards.png)

## Restart Policies

| Value | Meaning |
| --- | --- |
| `no` (default) | Not a service |
| `always` | A new run follows each run, whatever its status |
| `unless-stopped` | Like `always`, except that no run follows a run an operator stopped |

Values are case-insensitive.

## When Runs Start

- **First run.** Queued as soon as the scheduler finds a service with no run.
- **Later runs.** `restart_wait_sec` after the previous run ended, plus a few seconds to queue and start it.
- **Scheduler restart or failover.** The new scheduler works out what is due from the stored runs, without starting a second run.
- **File changes** apply without restarting the scheduler. A new `restart_wait_sec` applies at once. Removing `restart_policy` or deleting the file starts no new run, and the active run keeps going. A renamed file starts at once next to the old run.

### Backoff

Each run in a row that does not succeed within 10 seconds of its start doubles the wait, up to 5 minutes. With `restart_wait_sec: 5`, the waits are 5, 10, 20, 40 seconds, and so on.

A run that succeeds, or that lasts longer than 10 seconds, resets the wait. A `restart_wait_sec` above 5 minutes is never doubled. The count is kept in memory, so a scheduler that takes over starts it again.

## Stopping a Service

| Action | `always` | `unless-stopped` |
| --- | --- | --- |
| `dagu stop`, or **Stop** in the UI or API | A new run follows after the wait | Stays stopped until a run is started by hand |
| `dagu dequeue` of a queued restart | A new run follows after the wait | Stays stopped until a run is started by hand |
| Suspend the DAG | The active run keeps going; no new run until resumed | Same |
| [Pause the scheduler](/writing-workflows/scheduling#pausing-the-scheduler) | The active run keeps going; no new run until resumed | Same |

To stop an `always` service for good, suspend it, then stop the active run. On resume, a new run starts once the wait has passed since the latest run ended.

With `unless-stopped`, only an operator's request counts as a stop. A failed or killed run, an unmet DAG-level precondition, a scheduler shutdown that aborts runs, and a queued restart dropped because the DAG was suspended all lead to a restart after the wait.

## One Run at a Time

A service has one run at a time, since a second copy usually means a port conflict or work done twice. While its latest run is running, queued, or waiting for a person, every manual start is refused:

| Surface | Refused | Result |
| --- | --- | --- |
| CLI | `dagu start` (also with `--only` and `--from-run-id`), `dagu enqueue`, `dagu retry` | Non-zero exit |
| API and UI | Start, synchronous start, enqueue, runs from an inline spec, retry, reschedule, edited retry | `409` with code `conflict` |
| MCP | `start`, `enqueue`, `retry` in `dagu_execute` | `conflict` |
| Webhooks | Trigger | `409` with code `conflict` |

```text
Error: a DAG with a restart_policy has one run at a time: run 019a... of DAG worker is running
```

With no active run, these all work; that is how a stopped `unless-stopped` service comes back, and a new run follows it when it ends. `dagu restart` is always refused for a service: stop the active run instead.

::: details Edge cases
- A run that waits for a worker counts as active for 5 minutes.
- The current definition decides whether a DAG is a service. A retry of a run from before `restart_policy` was added is refused, and so is an inline spec that leaves it out but has a service's name.
- A run started under another name with `--name` belongs to another DAG and is not refused.
- If a manual start and a restart race on one host, the second fails. A queued run that loses ends as `failed`, and the DAG restarts after the run that won.
- Starts on two workers can still race, and runs from before `restart_policy` was added can overlap. No new run starts until all of them end, and it follows the one that ended last.
:::

## Requirements

A service DAG:

- sets `restart_wait_sec` to at least `1`, in its file or through the base configuration
- defines no `schedule` in its file, in any form
- defines no DAG-level `retry_policy` in its file

`restart_policy` cannot be set in a [base configuration](/server-admin/base-config), since it would turn every DAG into a service. A `schedule` or DAG-level `retry_policy` inherited from the base configuration is ignored. Everything else works as usual, including `queue`, `timeout_sec`, `handler_on`, `preconditions`, `worker_selector`, and step-level `retry_policy` and `repeat_policy`.

## History

Each restart adds a run, so a period of days does not bound the history. A service keeps its latest 100 runs by default. `hist_retention_runs` applies from its file or the base configuration, and `hist_retention_days` only from its file.

A longer [`dag_runs.retention_days`](/server-admin/delete-old-runs#server-wide-retention) of the server extends a `hist_retention_days` from the file. When the scheduler removes the runs past that retention, it keeps the service's 10 newest runs, which record whether it was stopped.

## Failures

- **The run process dies.** The DAG restarts once [zombie detection](/writing-workflows/scheduling#zombie-detection) marks the run failed. A process killed while it writes its status can hold the DAG's run lock until the lock goes stale, which adds to this.
- **A worker is lost.** In [distributed execution](/server-admin/distributed/), the run is marked failed when its lease goes stale, and the new run can go to another worker.
- **A run never starts.** A run left queued or not started by a crash is marked failed after 5 minutes when no process, worker, queue item, or pending dispatch will still start it. The DAG restarts after it.

While the scheduler is down, nothing fails such a run, and a queued one keeps refusing manual starts. Remove it with `dagu dequeue <queue-name> --dag-run=<dag-name>:<run-id>`.

## Costs to Plan For

- A service run holds a queue slot, and a worker slot in distributed execution, for as long as it lives. Size the queue's concurrency for it.
- `handler_on` and notifications fire for every run. A service that keeps failing sends one per attempt, spaced by the backoff.

## In the UI {#in-the-web-ui}

- **Workflow list.** A service shows **Enabled**, **Stopped** after an operator stopped an `unless-stopped` service, or **Suspended**, where a scheduled workflow shows **Live**. The switch suspends and resumes it.
- **Service cards.** The Overview, the Cockpit, and the Executions page leave service runs out of their lists and show a card per service under **Service DAGs**: its state, how long it has been up or when it restarts, and why it keeps failing. On the Executions page, a card opens the service's workflow page, and the arrow on it lists its latest runs.
- **Needs attention.** A service that keeps failing, or whose run waits for approval, is listed under **Needs attention** on the Overview.
- **Queues.** The Queues page lists the queue of each service that does not set `queue` apart from the other queues.

## In the API

`GET /api/v1/service-dags` lists services with their state, the error of a failed latest run, the failures in a row, and when the next run is due or why none comes. `excludeServiceDAGRuns=true` keeps every run of a service out of `GET /api/v1/dag-runs`. See the [API reference](/web-ui/api#list-service-dags).

## A Health Probe

A service can be one long run that repeats a check, with a restart as the fallback when the check fails:

```yaml
working_dir: .
restart_policy: always
restart_wait_sec: 15
steps:
  - id: check
    run: ./check.sh
    repeat_policy:
      repeat: while
      exit_code: [0]
      interval_sec: 10
handler_on:
  failure:
    run: ./alert.sh
```

## Related Features

| Feature | Use it to |
| --- | --- |
| [`schedule.restart`](/writing-workflows/scheduling#restart-schedule) | Restart a running DAG at set times |
| [DAG `retry_policy`](/writing-workflows/durable-execution) | Retry a failed run a limited number of times |
| [Step `repeat_policy`](/writing-workflows/control-flow#repeat) | Repeat a step inside one run |
| [`container.restart_policy`](/writing-workflows/container) | Set the Docker restart policy of a container |
