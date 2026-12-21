---
description: Define named queues in config.yaml to cap how many runs execute at once, watch and dequeue their runs on the Queues page, and read why a run is still queued.
---

# Queues

A queue caps how many runs execute at once across the DAGs that share it. Define queues in the server's `config.yaml`, and add DAGs to one with `queue:`, as [Queue Assignment](/writing-workflows/queues) describes.

## Define a Queue

```yaml
# config.yaml
queues:
  config:
    - name: batch
      max_concurrency: 2
    - name: reporting
      max_concurrency: 3
```

Every DAG with `queue: batch` now shares two slots. A third run waits in `queued` until one of the two finishes, and runs leave the queue oldest first. Restart the scheduler after you edit `config.yaml`.

| Key | Default | Description |
| --- | --- | --- |
| `queues.enabled` (`DAGU_QUEUE_ENABLED`) | `true` | Turns the queue system on |
| `queues.config[].name` | none | Name that DAGs set in `queue:` |
| `queues.config[].max_concurrency` | `1` | Runs of this queue that execute at once |

See the [Configuration Reference](/server-admin/reference#queues) for the queue directory and deprecated keys.

## Which Runs Use a Queue

A queue defined in `config.yaml` is a **global queue**. Scheduled, catch-up, and enqueued runs of its DAGs, and their automatic retries, wait for its slots. See [Which Runs Wait](/writing-workflows/queues#which-runs-wait).

A DAG without `queue:`, or with a name that `config.yaml` does not define, gets a **local queue** of its own. It admits one run at a time, and its scheduled runs start directly instead of waiting in it.

[Backfill](/writing-workflows/backfill) runs wait behind every other run of the queue.

## Queues Page

**Queues** in the navigation shows how many slots each queue uses and how many runs wait:

![The Queues page with four queues from config.yaml: etl has 1 of 1 slot in use and 3 runs queued, reporting has 2 of 2 in use and 1 queued, and backups and notifications show No activity](/queues-page.png)

Click a queue to see its running runs, and its queued runs in the order they will start, each with why it waits:

![The etl queue: warehouse-load runs in the queue's one slot, and orders-etl, crm-sync, and a backfill run of warehouse-load wait behind it, each with the reason Max Concurrency Reached. crm-sync is selected, so Dequeue selected is enabled.](/queue-detail.png)

### See Why a Run Waits

Each queued run ends with a line such as:

> **Cannot start**: The DAG-run cannot start because the queue active-run concurrency limit has been reached. Reason: Max Concurrency Reached Checked Dec 21, 10:09:03

**Max Concurrency Reached** means every slot is in use, and the run starts when one frees up. Any other reason points to a problem, such as no worker that matches the run. Look it up in [Queued Runtime Conditions](#queued-runtime-conditions).

### Dequeue Runs

To remove runs before they start, tick them in **Queued**, select **Dequeue selected**, and confirm.

- **A dequeued run that never started is deleted**, and leaves no entry in the run history.
- **A running run cannot be dequeued.** Open it and stop it instead.
- **Dequeuing needs** the `operator` role. See [Roles](/server-admin/authentication/user-management#roles).

## Enqueue and Dequeue from the CLI {#cli-enqueue}

```bash
dagu enqueue --queue=batch etl-daily.yaml -- DATE=2026-01-15
dagu dequeue batch --dag-run=etl-daily:my-run-id
dagu dequeue batch
```

`--queue` overrides the DAG's `queue:` for that run. `dagu dequeue` without `--dag-run` removes the run next in line. In the UI, **Start** on a workflow page enqueues the run by default. See [`enqueue`](/getting-started/cli#enqueue) and [`dequeue`](/getting-started/cli#dequeue).

## How Slots Are Counted

The scheduler checks a queue when its items change or a run ends, and every 30 seconds otherwise. It starts runs while this stays above zero:

```text
free slots = max_concurrency - running local runs - running distributed runs - runs being started
```

- **Running local runs** have a fresh process heartbeat. A crashed run stops sending one, so it does not hold a slot.
- **Running distributed runs** hold a fresh lease from a worker.
- **Runs being started** are launches and worker dispatches that have not reported back yet.

## Queues Disabled

With `queues.enabled: false`, scheduled runs start directly, `dagu enqueue` and `action: dag.enqueue` fail, and [catch-up](/writing-workflows/scheduling#catchup-missed-run-replay) does not run.

## Queued Runtime Conditions

While a run stays `queued`, the scheduler records why in the run's `conditions` field, which the queue's page and the run's **Run details** show. Each condition has a `type`, a `status`, a `reason`, a `message`, and a `checkedAt` time.

| Reason | Blocking condition | Meaning |
| --- | --- | --- |
| `MaxConcurrencyReached` | `ConcurrencyReady`, `False` | Every slot of the queue is in use. The queue still accepts more runs. |
| `AssignmentPending` | `WorkerAssignmentReady`, `Unknown` | The run is being assigned to a worker. |
| `AssignmentUnavailable` | `WorkerAssignmentReady`, `Unknown` | The scheduler cannot tell whether worker assignment can go ahead. |
| `WorkerDispatchUnavailable` | `WorkerAssignmentReady`, `Unknown` | Dispatch to a worker failed for now. The server log has the error. |
| `NoMatchingWorker` | `WorkerReady`, `False` | No healthy worker matches the run's `worker_selector`, or none of the matching workers runs the [chat steps](/writing-workflows/chat-steps#chat-steps-on-workers) of the run. |
| `NoAvailableWorker` | `WorkerReady`, `False` | No healthy worker is available. |
| `AttemptIdentityMissing` | `RunRecordReady`, `False` | The queued attempt lacks the identity that worker assignment needs. |
| `DAGSnapshotUnavailable` | `RunRecordReady`, `False` | The run's stored DAG snapshot cannot be read. |
| `LaunchFailed` | `StartObserved`, `False` | A local launch failed before the run reported that it started. |
| `ExecutableMissing` | `StartObserved`, `False` | The `dagu` executable that launches local runs is gone, for example because the binary was deleted while the scheduler kept running. Local runs stay queued until it exists again, usually after a scheduler restart. Distributed runs in the same queue still start. |
| `StartupNotObserved` | `StartObserved`, `False` | The run started, but no heartbeat, lease, or status change arrived in time. |
| `RunLivenessUnavailable` | `StartObserved`, `Unknown` | The scheduler could not check liveness during startup. No `Runnable` condition is written. |
| `QueueStateUnavailable` | `QueueReady`, `Unknown` | The scheduler could not read the queue state. |

## Related

- [Queue Assignment](/writing-workflows/queues): `queue:` in a DAG and `dag.enqueue`.
- [Scheduling](/writing-workflows/scheduling): catch-up and overlap policies.
- [Services](/writing-workflows/services): DAGs that restart through their queue.
- [Worker Labels](/server-admin/distributed/worker-labels): routing queued runs to workers.
- [Troubleshooting](/server-admin/troubleshooting): runs that stay queued.
