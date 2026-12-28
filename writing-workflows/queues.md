---
description: Assign a DAG to a named queue to cap how many runs of the DAGs that share it execute at once, from a DAG file, base.yaml, or enqueue time.
---

# Queue Assignment

A queue caps how many runs execute at once, for example to protect a database that several DAGs use. Set `queue` in each of these DAGs to the name of the queue. The queue has as many slots as its `max_concurrency`, and further runs wait in `queued` until a slot is free. Queues are defined in the server's `config.yaml`; see [Queues](/server-admin/queues).

```yaml
working_dir: .
queue: batch
schedule: "*/10 * * * *"

steps:
  - id: process
    run: ./process-batch.sh
```

```mermaid
flowchart LR
    sched[Scheduled run] --> q[batch queue, 2 at once]
    enq[dagu enqueue] --> q
    retry[Automatic retry] --> q
    q -->|slot free| r1[Running]
    q -->|full| w[Waits in queued]
```

![The Queues page with four queues from config.yaml, their capacity in use, and running and queued counts](/queues-page.png)

## Which Runs Wait

In a queue that `config.yaml` defines, a **global queue**, these runs wait for a free slot:

- scheduled runs and [catch-up](/writing-workflows/scheduling#catchup-missed-run-replay) runs
- automatic retries from a DAG-level `retry_policy`
- runs added with `dagu enqueue`, **Enqueue** in the UI, the API, or `dag.enqueue`
- [backfill](/writing-workflows/backfill) runs, behind every other run of the queue

A queued run can show why it has not started, such as the queue's limit or no matching worker. See [Reasons a Run Stays Queued](/server-admin/queues#queued-runtime-conditions).

## DAGs Without a Queue {#behavior-without-a-queue}

A DAG without `queue`, and without a default from `base.yaml`, has a **local queue** named after the DAG, which lets one run of that DAG execute at a time. The limit cannot be changed. Its scheduled runs on the server start directly and do not wait in this queue. Its scheduled runs for [workers](/server-admin/distributed/) do.

## Set a Default Queue for Every DAG {#default-queue-via-base-config}

Set `queue` in the [base configuration](/server-admin/base-config) of a [namespace](/web-ui/namespaces). This one is the default namespace's:

```yaml
# ~/.config/dagu/base.yaml
queue: default
```

Every DAG of the namespace uses this queue unless it sets its own `queue`. Define the queue in `config.yaml`.

## Queue Names from Params

`queue` can contain `${params.*}`, `${env.*}`, and consts, as `worker_selector` can. The values of a run then decide which queue it joins. Here, each test device has its own queue:

```yaml
params:
  - name: DEVICE_ID
    type: string
    required: true

worker_selector:
  device: ${params.DEVICE_ID}
queue: bench-${params.DEVICE_ID}

steps:
  - id: flash
    run: ./flash.sh "${params.DEVICE_ID}"
```

A run with `DEVICE_ID=a` joins `bench-a`, and one with `DEVICE_ID=b` joins `bench-b`. A name that `config.yaml` does not define is a local queue, so each device gets one run at a time.

- Dagu works out the name before the run starts. Retries and restarts keep that queue.
- A `${params.NAME}` the DAG does not declare fails validation with `queue name reads a param the DAG does not declare`.
- The final name must not be empty, `.` or `..`, or contain a path separator, a control character, or an unresolved `${...}`.
- `--queue`, the API's `queue`, and the `with.queue` of a `dag.enqueue` step replace the whole value.
- `dagu stop <DAG>` without a run ID finds the DAG's runs in every queue.

## Choose Another Queue for One Run {#overriding-at-enqueue-time}

`--queue` on `dagu enqueue` replaces the DAG's `queue` for that run:

```bash
dagu enqueue --queue=high-priority etl-daily.yaml
```

See the CLI reference for [`enqueue`](/getting-started/cli#enqueue) and [`dequeue`](/getting-started/cli#dequeue).

## Enqueue a DAG from a Workflow {#enqueueing-from-a-workflow}

`action: dag.enqueue` queues another DAG and does not wait for it:

```yaml
params:
  - name: customer_id
    required: true

steps:
  - id: queue_customer_rollup
    action: dag.enqueue
    with:
      dag: customer-rollup
      params:
        customer_id: ${params.customer_id}
      queue: background
```

- `with.queue` replaces the child's queue for that run. Without it, the child's own `queue`, the base default, or its local queue applies.
- The step succeeds once the child run is saved and queued.
- With `queues.enabled: false` in `config.yaml`, the step fails with `queues are disabled in configuration`. Queues are enabled by default.

Use `action: dag.run` when the parent must wait for the child's result. A `dag.run` child starts directly, so its queue's `max_concurrency` does not limit it.
