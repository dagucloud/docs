---
description: Define named queues in config.yaml to cap how many runs execute at once, watch and dequeue their runs on the Queues page, and read why a run is still queued.
---

# Queues

A queue caps how many runs of the DAGs that share it execute at once. Define queues in the server's `config.yaml`; DAGs join one with `queue:`, as [Queue Assignment](/writing-workflows/queues) describes. This page covers the server side: defining queues, watching and clearing them on the **Queues** page of the UI, how slots are counted, and why a run waits.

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

## Queue Settings

| Key | Default | Description |
| --- | --- | --- |
| `queues.enabled` (`DAGU_QUEUE_ENABLED`) | `true` | Turns the queue system on. |
| `queues.config[].name` | none | Name that DAGs set in `queue:`. |
| `queues.config[].max_concurrency` | `1` | Runs of this queue that execute at once. Values below 1 count as 1. |

`queues.config[].max_active_runs` is the deprecated name of `max_concurrency`, and wins when both are set. Queue files live in `{data_dir}/queue`; move them with `paths.queue_dir` (`DAGU_QUEUE_DIR`). See the [Configuration Reference](/server-admin/reference#queues).

## Which Runs Use a Queue

A queue defined in `config.yaml` is a **global queue**. Scheduled runs, catch-up runs, enqueued runs, and automatic retries of its DAGs all wait for its slots. See [Which Runs Wait](/writing-workflows/queues#which-runs-wait) for the full list.

A queue name that `config.yaml` does not define, including the queue named after a DAG without `queue:`, is a **local queue**. It admits one run at a time, and scheduled runs of its DAG start directly instead of waiting in it.

Runs leave a queue in order, oldest first. [Backfill](/writing-workflows/backfill) runs wait behind every other run of the queue.

## Queues Page

**Queues** in the navigation shows each queue's slots in use and its backlog. The list and each queue's page update on their own, and the refresh button reloads them at once.

![The Queues page with four queues from config.yaml: etl has 1 of 1 slot in use and 3 runs queued, reporting has 2 of 2 in use and 1 queued, and backups and notifications show No activity](/queues-page.png)

Each card shows one queue:

| Part | Shows |
| --- | --- |
| Name and summary | The queue's name, and a summary such as `3 queued, 1 running`, or **No activity** |
| **Capacity** | Slots in use out of `max_concurrency`, such as `1/1 in use`. The bar turns amber while runs wait. |
| **Running** | Runs that hold a slot now |
| **Queued** | Runs waiting for a slot. A `+`, as in `500+`, marks a lower bound: the page stops counting at 500 waiting runs. |

- **Search queues...** filters the cards by queue name. The count next to the refresh button then reads, for example, `1 of 5 queues`.
- **Which queues appear:** every queue in `config.yaml`, idle ones included. A local queue appears only while it has a running or queued run, and its capacity is always 1.
- **Service DAGs:** a [service DAG](/writing-workflows/services) that does not set `queue` has a card of its own under **Service DAGs**. The card shows the service's state, such as `Up for 20s` and **Running**, instead of counts. The other cards then appear under **Queues**.

### Open a Queue

Click a card to open the queue's page, at `/queues/<name>`.

![The etl queue: warehouse-load runs in the queue's one slot, and orders-etl, crm-sync, and a backfill run of warehouse-load wait behind it, each with the reason Max Concurrency Reached. crm-sync is selected, so Dequeue selected is enabled.](/queue-detail.png)

- **The figures at the top** count the runs `running` and `queued`, and show the slots in use out of the limit as `capacity` and as a share in `util`. The page of a service DAG shows the service's state instead of `capacity` and `util`.
- **Running** lists the runs that hold a slot, with when each started.
- **Queued** lists the waiting runs in the order they leave the queue. Each row shows when the run was queued, its slot under **Scheduled** when it has one, and why it waits. The first 20 runs load at once, and more load as you scroll down. **End of queued items** marks the end.
- **All runs** filters the queued list. **Without backfills** hides the runs a [backfill](/writing-workflows/backfill) queued, and **Backfill runs only** shows only them. A backfill run has a **Backfill** tag next to its name.
- **Continue scanning** appears when a filter matches none of the first 500 queued runs: the list shows **No visible queued items were returned for this queue.**, and the button reads the next 500.
- **Click a row** to open the run over the queue. `Up` and `Down` step through the runs, and `Esc` returns to the queue. `Ctrl`/`Cmd`+click opens the run in a new tab.

### See Why a Run Waits

Each row in **Queued** ends with a line that says why the run has not started:

> **Cannot start**: The DAG-run cannot start because the queue active-run concurrency limit has been reached. Reason: Max Concurrency Reached Checked Dec 21, 10:09:03

- **The label**, here **Cannot start**, names what holds the run back.
- **The message** explains it in a sentence.
- **Reason:** is the condition's `reason` with spaces added: `Max Concurrency Reached` is `MaxConcurrencyReached`. Look it up in [Queued Runtime Conditions](#queued-runtime-conditions).
- **Checked** is when the scheduler last checked the run. A run queued a moment ago has no line until the scheduler first checks it.

**Run details** on the run's [workflow page](/overview/web-ui#start-and-control-runs) shows the same conditions.

### Dequeue Runs

Dequeuing takes runs off the queue before they start.

1. On the queue's page, tick the runs to remove in **Queued**. **Select all loaded**, or the box in the header row, ticks every loaded run, and **Clear selection** unticks them.
2. Select **Dequeue selected**. The dialog lists the runs you ticked.
3. Confirm with the button that names your count, such as **Dequeue 2 Runs**.
4. The dialog marks each run **Succeeded**, **Skipped**, or **Failed**. Select **Close**.

- **Skipped** means the run had already left the queue: it started, or someone else removed it.
- **Failed runs stay ticked**, so you can try again.
- **Changing the filter** unticks every run.
- **A running run cannot be dequeued.** Open it and stop it instead.
- **For one run,** you can also open the run, select the **X** next to its run chip (**Remove this run from the queue**), and confirm with **Dequeue**.
- **A dequeued run that never started is deleted**, so it leaves no entry in the run history. A queued restart of a service DAG stays in the history as `aborted` and counts as an operator stop; see [Stopping a Service](/writing-workflows/services#stopping-a-service).
- **Dequeuing needs** the `operator` role or higher (see [Roles](/server-admin/authentication/user-management#roles)) and `permissions.run_dags`, which is on by default. With `run_dags` off, the page shows no checkboxes and no dequeue buttons.

## Enqueue and Dequeue {#cli-enqueue}

In the UI, select **Start** on the workflow page. **Enqueue** is ticked by default, so the **Enqueue** button adds the run to the DAG's queue. To remove runs, see [Dequeue Runs](#dequeue-runs).

From the CLI:

```bash
dagu enqueue --queue=batch etl-daily.yaml -- DATE=2026-01-15
dagu dequeue batch --dag-run=etl-daily:my-run-id
dagu dequeue batch
```

`--queue` overrides the DAG's `queue:` for that run. `dagu dequeue` with `--dag-run` removes that run, and without it, the run next in line. A run that never started leaves the run history, as in the UI. See [`enqueue`](/getting-started/cli#enqueue) and [`dequeue`](/getting-started/cli#dequeue) for every flag.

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

## Queued Runtime Conditions

While a run stays `queued`, the scheduler records why in the run's `conditions` field. The UI shows it in the run's **Run details** on the [workflow page](/overview/web-ui#start-and-control-runs) and in the queue's **Queued** list, as [See Why a Run Waits](#see-why-a-run-waits) describes. The conditions are cleared once the run leaves `queued`.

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
- [Services](/writing-workflows/services): DAGs that restart through their queue.
- [Worker Labels](/server-admin/distributed/worker-labels): routing queued runs to workers.
- [Troubleshooting](/server-admin/troubleshooting): runs that stay queued.
