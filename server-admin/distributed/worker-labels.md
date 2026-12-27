---
description: Label workers by what they have or where they run, and route DAGs and sub-DAGs to matching workers with worker_selector.
---

# Worker Labels

Labels describe what a worker has or where it runs, such as `gpu=true` or `region=eu`. A DAG's `worker_selector` names the labels it needs, and the coordinator gives the run only to a worker that has all of them.

```mermaid
flowchart LR
  S["worker_selector: gpu=true"] -->|match| A["Worker A: gpu=true"]
  S -.-x|no gpu| B["Worker B: region=eu"]
  S -.-x|gpu=false| C["Worker C: gpu=false"]
```

## Label a Worker

When you [add a worker in the UI](./workers/add-and-remove#from-system-status), enter its labels in the **Add worker** dialog. On the command line, pass them as comma-separated `key=value` pairs, or `key` for a label with no value:

```bash
dagu worker \
  --worker.coordinators=coordinator-1:50055 \
  --worker.labels=gpu=true,memory=64g,region=us-east-1
```

Or in the worker's `config.yaml`:

```yaml
worker:
  coordinators:
    - coordinator-1:50055
  labels:
    gpu: "true"
    memory: "64g"
    region: "us-east-1"
```

`DAGU_WORKER_LABELS="gpu=true,region=us-east-1"` also works.

Labels follow the [DAG label rules](/writing-workflows/labels#label-format), and keys and values are lowercased. A worker with an invalid label, or two keys that differ only in case, does not start, and the error names the labels.

## Send a DAG to a Worker {#dag-level-worker-selector}

Set `worker_selector` at the top of the DAG file to send the whole run to a matching worker:

```yaml
worker_selector:
  gpu: "true"

steps:
  - run: nvidia-smi
  - run: python train.py
    dependencies: train.py
```

Files beside the DAG, such as `train.py`, reach the worker as [file dependencies](/writing-workflows/file-dependencies).

## How Labels Match {#matching}

- **Every selector entry must match.** The worker needs each key with the same value. Keys and values compare without case, so `gpu: "True"` matches `gpu=true`.
- **Extra labels are fine.** A worker with `gpu=true,region=eu` matches a selector of `gpu: "true"`.
- **An empty value** such as `gpu: ""` matches a worker without that key, or with the key and no value.
- **An empty selector**, or none, matches any worker. Whether such a DAG goes to a worker at all depends on [`default_execution_mode`](./#local-or-distributed).

When no healthy worker matches, the run waits as **Queued**. A run that was neither enqueued nor scheduled fails after `coordinator.worker_wait_timeout`. See [How a Run Reaches a Worker](./#how-a-run-reaches-a-worker).

## Send a Sub-DAG to a Worker {#step-level-worker-selector}

On a `dag.run` or `dag.enqueue` step, `worker_selector` sends the child run to a matching worker, wherever the parent runs:

```yaml
steps:
  - action: dag.run
    with:
      dag: train-model
    worker_selector:
      gpu: "true"

  - action: dag.run
    with:
      dag: aggregate-results
    worker_selector:
      cpu-optimized: "true"
```

Any other step with `worker_selector`, an inline `run:` step included, fails validation. Parent and child decide independently; see [Sub-DAGs](./#sub-dag-dispatch).

### One Worker per Parallel Item

On a [`parallel`](/writing-workflows/sub-dags#running-children-in-parallel) step, Dagu reads the selector once for each item, with the item as `${ITEM}`. This sends each item to its own worker:

```yaml
steps:
  - id: drain
    action: dag.run
    with:
      dag: drain-host
      params:
        mode: safe
    worker_selector:
      host: ${ITEM}
    parallel:
      items: [server-a, server-b, server-c]
```

Each item becomes its own child run, even when the items differ only in the selector.

## Keep a DAG on the Server {#worker-selector-local}

`worker_selector: local` keeps the DAG on the server, whatever [`default_execution_mode`](./#default-execution-mode) and any labels inherited from `base.yaml` say:

```yaml
worker_selector: local

steps:
  - run: curl -fsS http://localhost:8080/api/v1/health
```

`local` is the only string that `worker_selector` accepts, in any mix of upper and lower case. Any other string fails validation.

If `base.yaml` sets `local`, a DAG can still set labels of its own, and then runs on a matching worker.

## Example: Desktop Workers

[Computer steps](/step-types/computer) operate the desktop of the worker that runs them. Run a worker in the signed-in session of each desktop host, check the host, and label the worker:

```bash
# On the Windows host, in the user's session
dagu computer check
dagu worker --worker.coordinators=coordinator-1:50055 --worker.labels=desktop=finance
```

Route computer DAGs with a DAG-level selector. A step-level `worker_selector` on `computer.run` fails validation.

```yaml
worker_selector:
  desktop: finance

llm:
  provider: anthropic
  model: claude-opus-5

steps:
  - id: post
    action: computer.run
    with:
      do:
        - act: Post invoice INV-0001 in the ERP client
```
