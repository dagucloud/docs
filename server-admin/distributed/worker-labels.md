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

## Matching

- **Every selector entry must match.** The worker needs each key with the same value. Keys and values compare without case, so `gpu: "True"` matches `gpu=true`.
- **Extra labels are fine.** A worker with `gpu=true,region=eu` matches a selector of `gpu: "true"`.
- **An empty value** such as `gpu: ""` matches a worker without that key, or with the key and no value.
- **An empty selector**, or none, matches any worker. Whether such a DAG goes to a worker at all depends on [`default_execution_mode`](./#local-or-distributed).

When no healthy worker matches, the coordinator holds the run as **Queued** for up to `coordinator.worker_wait_timeout`, then fails it. See [How a Run Reaches a Worker](./#how-a-run-reaches-a-worker).

## Label a Worker

Pass labels as comma-separated `key=value` pairs, or `key` for a label with no value:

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

## DAG-Level `worker_selector`

Set it at the top of a DAG file to send the whole run to a matching worker:

```yaml
worker_selector:
  gpu: "true"

steps:
  - run: nvidia-smi
  - run: python train.py
    dependencies: train.py
```

Files beside the DAG, such as `train.py`, reach the worker as [file dependencies](/writing-workflows/file-dependencies).

## Step-Level `worker_selector`

On a `dag.run` or `dag.enqueue` step, `worker_selector` sends the child run to a matching worker, apart from where the parent runs:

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

Any other step with `worker_selector`, an inline `run:` step included, fails validation. Parent and child decide independently; see [Sub-DAG Dispatch](./#sub-dag-dispatch).

### One Worker per Parallel Item

On a [`parallel`](/writing-workflows/sub-dags#running-children-in-parallel) step, the selector resolves once per item, with the item as `${ITEM}`. This pins each item to its own worker:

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

## `worker_selector: local`

The string `local`, in any case, keeps the DAG on the server, whatever `default_execution_mode` and any labels say:

```yaml
worker_selector: local

steps:
  - run: curl -fsS http://localhost:8080/api/v1/health
```

`local` is the only string value allowed. Any other string fails validation.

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
