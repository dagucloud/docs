---
description: Define named queues in config.yaml to cap how many runs execute at once, see how the scheduler counts slots, and read why a run is still queued.
---

# Queue Configuration

A queue caps how many runs of the DAGs that share it execute at once. Define queues in the server's `config.yaml`; DAGs join one with `queue:`, as [Queue Assignment](/writing-workflows/queues) describes. This page covers the server side: defining queues, how slots are counted, and why a run waits.

```mermaid
flowchart LR
    I["Waiting runs<br/>oldest first"] --> Q["batch queue<br/>2 slots"]
    Q -->|"slot free"| R["Running"]
    Q -->|"all slots used"| W["Stays queued"]

    style I stroke:#3b82f6,stroke-width:1.6px
    style Q stroke:#f59e0b,stroke-width:1.6px
    style R stroke:#22c55e,stroke-width:1.6px
    style W stroke:#ef4444,stroke-width:1.6px
```

## Minimal Example

```yaml
# config.yaml
queues:
  config:
    - name: batch
      max_concurrency: 2
    - name: reporting
      max_concurrency: 3
```

Every DAG with `queue: batch` now shares two slots. A third run waits in `queued` until one of the two finishes. Restart the scheduler after you edit `config.yaml`.

![Queues page with four queues, their capacity in use, and running and queued counts](/queues.png)

The **Queues** page in the Web UI shows each queue's slots in use, running runs, and queued runs.

## Queue Settings

| Key | Default | Description |
| --- | --- | --- |
| `queues.enabled` (`DAGU_QUEUE_ENABLED`) | `true` | Turns the queue system on. |
| `queues.config[].name` | none | Name that DAGs set in `queue:`. |
| `queues.config[].max_concurrency` | `1` | Runs of this queue that execute at once. Values below 1 count as 1. |

`queues.config[].max_active_runs` is the deprecated name of `max_concurrency`, and wins when both are set. The runs waiting in a queue defined in `config.yaml` are kept in `<data_dir>/server/queues`, and those of any other queue in its [namespace's](/web-ui/namespaces) state directory. `paths.queue_dir` (`DAGU_QUEUE_DIR`) only tells the [upgrade from v2](/server-admin/upgrade-to-v3) where v2 kept queued runs. See the [Configuration Reference](/server-admin/reference#queues).

## Which Runs Use a Queue

A queue defined in `config.yaml` is a **global queue**, shared by every [namespace](/web-ui/namespaces): runs from every namespace wait in it under its one limit. Scheduled runs, catch-up runs, enqueued runs, and automatic retries of its DAGs all wait for its slots. See [Which Runs Wait](/writing-workflows/queues#which-runs-wait) for the full list.

A queue name that `config.yaml` does not define, including the queue named after a DAG without `queue:`, is a **local queue**. It belongs to the DAG's namespace, so two namespaces that use a queue of the same name have two queues. It admits one run at a time, and scheduled runs of its DAG start directly instead of waiting in it.

Runs leave a queue in order, oldest first. [Backfill](/writing-workflows/backfill) runs wait behind every other run of the queue.

## How Slots Are Counted

The scheduler checks a queue when its items change or a run ends, and every 30 seconds otherwise. It starts runs while this stays above zero:

```text
free slots = max_concurrency - running local runs - running distributed runs - runs being started
```

- **Running local runs** have a fresh process heartbeat. A crashed run stops sending one, so it does not hold a slot.
- **Running distributed runs** hold a fresh lease from a worker.
- **Runs being started** are launches and worker dispatches that have not reported back yet.

## Queues Disabled

With `queues.enabled: false`:

- `dagu enqueue` and `action: dag.enqueue` fail with `queues are disabled in configuration`.
- Scheduled runs start directly.
- [Catch-up](/writing-workflows/scheduling#catchup-missed-run-replay) does not run. The scheduler logs `DAG has catchup enabled but queues are disabled; catchup will not run` for each DAG with `catchup_window`.

## Enqueue and Dequeue {#cli-enqueue}

```bash
dagu enqueue --queue=batch etl-daily.yaml -- DATE=2026-01-15
dagu dequeue batch --dag-run=etl-daily:my-run-id
```

`--queue` overrides the DAG's `queue:` for that run. `dagu dequeue` removes a queued run from the queue; a new run leaves no history. See [`enqueue`](/getting-started/cli#enqueue) and [`dequeue`](/getting-started/cli#dequeue) for every flag.

## Queued Runtime Conditions

While a run stays `queued`, the scheduler records why in the run's `conditions` field. The Web UI shows it in the run's **Run details** on the [workflow page](/overview/web-ui#start-and-control-runs) and in the queue's item rows. The conditions are cleared once the run leaves `queued`.

A queued run has a `Runnable` condition and one condition that names what holds it back. Each has a `type`, a `status` (`False`, or `Unknown` when the scheduler could not check), a machine-readable `reason`, a `message`, and a `checkedAt` time.

| Reason | Blocking condition | Meaning |
| --- | --- | --- |
| `MaxConcurrencyReached` | `ConcurrencyReady`, `False` | Every slot of the queue is in use. The queue still accepts more runs. |
| `AssignmentPending` | `WorkerAssignmentReady`, `Unknown` | The run is being assigned to a worker. |
| `AssignmentUnavailable` | `WorkerAssignmentReady`, `Unknown` | The scheduler cannot tell whether worker assignment can go ahead. |
| `WorkerDispatchUnavailable` | `WorkerAssignmentReady`, `Unknown` | Dispatch to a worker failed for now. The server log has the error. |
| `NoMatchingWorker` | `WorkerReady`, `False` | No healthy worker matches the run's `worker_selector`. |
| `NoAvailableWorker` | `WorkerReady`, `False` | No healthy worker is available. |
| `AttemptIdentityMissing` | `RunRecordReady`, `False` | The queued attempt lacks the identity that worker assignment needs. |
| `DAGSnapshotUnavailable` | `RunRecordReady`, `False` | The run's stored DAG snapshot cannot be read. |
| `LaunchFailed` | `StartObserved`, `False` | A local launch failed before the run reported that it started. |
| `ExecutableMissing` | `StartObserved`, `False` | The `dagu` executable that launches local runs is gone, for example because the binary was deleted while the scheduler kept running. Local runs stay queued until it exists again, usually after a scheduler restart. Distributed runs in the same queue still start. |
| `StartupNotObserved` | `StartObserved`, `False` | The run started, but no heartbeat, lease, or status change arrived in time. |
| `RunLivenessUnavailable` | `StartObserved`, `Unknown` | The scheduler could not check liveness during startup. No `Runnable` condition is written. |
| `QueueStateUnavailable` | `QueueReady`, `Unknown` | The scheduler could not read the queue state. |

A newer observation replaces the stored condition of the same type. An unchanged one refreshes `checkedAt` at most once a minute.

## Related

- [Queue Assignment](/writing-workflows/queues): `queue:` in a DAG and `dag.enqueue`.
- [Scheduling](/writing-workflows/scheduling): catch-up and overlap policies.
- [Worker Labels](/server-admin/distributed/worker-labels): routing queued runs to workers.
- [Troubleshooting](/server-admin/troubleshooting): runs that stay queued.
