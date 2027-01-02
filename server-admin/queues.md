---
description: Define named queues in config.yaml to cap how many runs execute at once, watch and dequeue their runs on the Queues page, and read why a run is still queued.
---

# Queues

A queue caps how many runs execute at once across the DAGs that share it. Use one to keep heavy workflows from running at the same time, or to protect a database that they all use. Define queues in the server's `config.yaml`, and add DAGs to one with `queue:`, as [Queue Assignment](/writing-workflows/queues) describes.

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

Two runs of the DAGs with `queue: batch` can now execute at once: the queue has two **slots**. A third run waits in `queued` until one of the two finishes, and runs leave the queue oldest first. Restart the scheduler after you edit `config.yaml`.

| Key | Default | Description |
| --- | --- | --- |
| `queues.enabled` (`DAGU_QUEUE_ENABLED`) | `true` | Turns the queue system on |
| `queues.config[].name` | none | Name that DAGs set in `queue:` |
| `queues.config[].max_concurrency` | `1` | Runs of this queue that execute at once |

See the [Configuration Reference](/server-admin/reference#queues) for deprecated keys and where queued runs are kept.

## Which Runs Use a Queue

A queue defined in `config.yaml` is a **global queue**, shared by every [namespace](/web-ui/namespaces) under its one limit. Scheduled, catch-up, and enqueued runs of its DAGs, and their automatic retries, wait for its slots. See [Which Runs Wait](/writing-workflows/queues#which-runs-wait).

A DAG without `queue:`, or with a name that `config.yaml` does not define, gets a **local queue** of its own. It belongs to the DAG's namespace, so two namespaces that use the same queue name have two queues. It admits one run at a time. Scheduled runs on the server start directly instead of waiting in it. Scheduled runs for [workers](/server-admin/distributed/) wait in it.

[Backfill](/writing-workflows/backfill) runs wait behind every other run of the queue.

## Queues Page

**Queues** in the navigation shows how many slots each queue uses and how many runs wait:

![The Queues page with four queues from config.yaml: etl has 1 of 1 slot in use and 3 runs queued, reporting has 2 of 2 in use and 1 queued, and backups and notifications show No activity](/queues-page.png)

Click a queue to see its running runs, and its queued runs in the order they will start, each with why it waits:

![The etl queue: warehouse-load runs in the queue's one slot, and orders-etl, crm-sync, and a backfill run of warehouse-load wait behind it, each with the reason Max Concurrency Reached. crm-sync is selected, so Dequeue selected is enabled.](/queue-detail.png)

### See Why a Run Waits

Each queued run ends with a line such as:

> **Cannot start**: The DAG-run cannot start because the queue active-run concurrency limit has been reached. Reason: Max Concurrency Reached Checked Dec 21, 10:09:03

**Max Concurrency Reached** means every slot is in use, and the run starts when one frees up. **Assignment Pending** means the run is being assigned to a worker. Any other reason points to a problem, such as no worker that matches the run. Look it up in [Reasons a Run Stays Queued](#queued-runtime-conditions).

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

`--queue` overrides the DAG's `queue:` for that run. `dagu dequeue` without `--dag-run` removes the run of the addressed namespace that is next in line. In the UI, **Start** on a workflow page enqueues the run by default. See [`enqueue`](/getting-started/cli#enqueue) and [`dequeue`](/getting-started/cli#dequeue).

## Reasons a Run Stays Queued {#queued-runtime-conditions}

The queue's page and the **Run details** of the run show the reason in words, such as **No Matching Worker** for `NoMatchingWorker`:

| Reason | Meaning |
| --- | --- |
| `MaxConcurrencyReached` | Every slot of the queue is in use. The queue still accepts more runs. |
| `AssignmentPending` | The run is being assigned to a worker. |
| `AssignmentUnavailable` | The scheduler cannot tell whether worker assignment can go ahead. |
| `WorkerDispatchUnavailable` | Handing the run to a worker failed for now. The server log has the error. |
| `NoMatchingWorker` | No healthy worker matches the run's `worker_selector`, or none of the matching workers runs the [chat steps](/writing-workflows/chat-steps#chat-steps-on-workers) of the run. |
| `NoAvailableWorker` | No healthy worker is available. |
| `AttemptIdentityMissing` | The stored record of the run lacks the IDs that worker assignment needs. |
| `DAGSnapshotUnavailable` | The copy of the DAG that was stored with the run cannot be read. |
| `LaunchFailed` | Starting the run on the server failed before the run reported that it started. |
| `ExecutableMissing` | The `dagu` program that starts runs on the server is gone, for example because it was deleted while the scheduler kept running. These runs stay queued until it exists again, usually after a scheduler restart. Runs for workers in the same queue still start. |
| `StartupNotObserved` | The run was started, but showed no sign of life in time: no heartbeat, no report from a worker, and no status change. |
| `RunLivenessUnavailable` | The scheduler could not check whether the run started. |
| `QueueStateUnavailable` | The scheduler could not read the queue. |

::: details The `conditions` field of the API
The API returns the reason in the `conditions` of a queued run. Each condition has a `type`, a `status`, a `reason`, a `message`, and a `checkedAt` time. The condition `Runnable` says whether the run can start, and a second condition with the same reason names what blocks it:

| Reason | Type | Status |
| --- | --- | --- |
| `MaxConcurrencyReached` | `ConcurrencyReady` | `False` |
| `AssignmentPending`, `AssignmentUnavailable`, `WorkerDispatchUnavailable` | `WorkerAssignmentReady` | `Unknown` |
| `NoMatchingWorker`, `NoAvailableWorker` | `WorkerReady` | `False` |
| `AttemptIdentityMissing`, `DAGSnapshotUnavailable` | `RunRecordReady` | `False` |
| `LaunchFailed`, `ExecutableMissing`, `StartupNotObserved` | `StartObserved` | `False` |
| `RunLivenessUnavailable` | `StartObserved` | `Unknown` |
| `QueueStateUnavailable` | `QueueReady` | `Unknown` |

`RunLivenessUnavailable` comes without a `Runnable` condition.
:::

## How Slots Are Counted

The scheduler checks a queue when its items change or a run ends, and every 30 seconds otherwise. It starts runs while this stays above zero:

```text
free slots = max_concurrency - running local runs - running distributed runs - runs being started
```

- **Running local runs** execute on the server and report regularly that they are alive. A crashed run stops reporting, so it does not hold a slot.
- **Running distributed runs** execute on a worker that still reports them.
- **Runs being started** were launched or given to a worker, and have not reported back yet.

## Turn Queues Off {#queues-disabled}

With `queues.enabled: false`, scheduled runs start directly, `dagu enqueue` and `action: dag.enqueue` fail, and [catch-up](/writing-workflows/scheduling#catchup-missed-run-replay) does not run.

## Related

- [Queue Assignment](/writing-workflows/queues): `queue:` in a DAG and `dag.enqueue`.
- [Scheduling](/writing-workflows/scheduling): catch-up and overlap policies.
- [Services](/writing-workflows/services): DAGs that restart through their queue.
- [Worker Labels](/server-admin/distributed/worker-labels): routing queued runs to workers.
- [Troubleshooting](/server-admin/troubleshooting): runs that stay queued.
