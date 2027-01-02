---
description: Call one workflow from another with dag.run or dag.enqueue, pass parameters, read results, and fan out one child run per item.
---

# Sub-DAGs

A step with `action: dag.run` starts another workflow as a **child run** and waits for it. Use it to split a large workflow into smaller ones, or to reuse one workflow from several parents.

```mermaid
flowchart LR
  subgraph parent["parent run"]
    prepare --> run_child["run_child: dag.run"] --> report
  end
  subgraph child["child run: data-processor"]
    extract --> load
  end
  run_child -.->|starts and waits| extract
```

The child run has its own run ID, status, logs, and work directory, and it stays linked to the step that started it. The parent step finishes when the child finishes, with the child's result.

## Call a Child DAG

The child can live in the same file after `---`, or in its own file in the DAG directory of the parent's [namespace](/web-ui/namespaces):

```yaml
steps:
  - id: prepare
    run: echo "preparing"

  - id: run_child
    depends: prepare
    action: dag.run
    with:
      dag: data-processor
      params:
        source: orders

  - id: report
    depends: run_child
    run: echo "child finished"

---
name: data-processor
params:
  - name: source
    default: events
steps:
  - id: extract
    run: echo "extracting ${params.source}"

  - id: load
    depends: extract
    run: echo "loading"
```

`with.dag` is required and `with.params` is optional. `dag.run` takes no other `with` fields.

Dagu looks for `with.dag` in this order:

1. A document in the same file whose `name` matches.
2. A DAG in the DAG directory of the parent's namespace, by name (`data-processor`) or by path relative to the directory (`etl/data-processor.yaml`).
3. A DAG in the [library](/web-ui/namespaces#library), `paths.alt_dags_dir`, which all namespaces share.

When Dagu finds no DAG with the name, the step fails with `failed to find DAG "<name>"`. A DAG of another namespace does not count, also not by its path. The child runs in the parent's namespace, with the base config, secrets, and profiles of that namespace. A document after `---` can be called only from its own file. It cannot be started, scheduled, or listed on its own, so move it to its own file once other workflows need it.

A child DAG cannot contain a `human.task` step. Human tasks work only in the run at the top, which no other run started.

## Wait or Queue

| Action | Parent waits | Child run | Use when |
| --- | --- | --- | --- |
| `dag.run` | Yes | Runs as a child of the parent run | Later steps need the child's result |
| `dag.enqueue` | No | Becomes its own top-level run, starting as `queued` | The child is follow-up work the parent does not wait for |

See [Queue Children](#queueing-children-asynchronously) for `dag.enqueue`.

## Pass Parameters {#passing-parameters}

`with.params` is the child's only input. Declare the inputs with `params` in the child and read them as `${params.<name>}`.

```yaml
steps:
  - id: build
    run: printf 'version=%s\n' "1.4.2" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: version

  - id: release
    action: dag.run
    with:
      dag: release-notes
      params:
        version: ${steps.build.outputs.version}
        limit: 100
```

- A map is the preferred form. A string such as `"version=1.4.2 limit=100"` also works.
- A value can hold references to parameters, environment values, and step outputs of the parent. Dagu replaces them before the child starts.
- The child gets each value as plain text, and does not look for references in it.
- Integers keep every digit: `1234567890123456789` stays as written.

See [Parameters](/writing-workflows/parameters) for declaring the child's inputs.

## Read Child Results {#reading-child-results}

Name the child's results in its root `outputs`. The parent reads each one as `${steps.<id>.outputs.<name>}`, where `<id>` is the step that runs the child:

```yaml
steps:
  - id: run_child
    action: dag.run
    with:
      dag: data-processor

  - id: use_result
    run: echo "built ${steps.run_child.outputs.image}"

---
name: data-processor
outputs:
  image: ${steps.build.outputs.image}

steps:
  - id: build
    run: printf 'image=%s\n' "registry.example.com/app:1.4.2" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: image
```

`use_result` waits for `run_child` because of the reference. A child step's own `outputs:` stay inside the child unless root `outputs` names them. See [DAG Outputs](/writing-workflows/yaml-specification#dag-outputs) for when a result is left out.

A child step can also publish a value for the parent directly, with [`outputs.write`](/step-types/outputs) or [`stdout.outputs`](/step-types/outputs#stdout-outputs). The parent reads it the same way. When root `outputs` declares the same name, the parent gets the declared result.

Keep returned values small. Use [Artifacts](/writing-workflows/artifacts) for files and reports. In an [Agent DAG](/writing-workflows/agent#reporting-from-a-sub-workflow), these values are what the model is told about the child run.

### Read the Run ID and Status {#read-the-run-id-and-status}

A `dag.run` step prints a JSON object that describes the child run. Capture it with `output:` and read fields with `${NAME.field}`:

```yaml
steps:
  - id: run_child
    action: dag.run
    with:
      dag: data-processor
    output: CHILD

  - id: use_result
    depends: run_child
    run: |
      echo "run:    ${CHILD.dagRunId}"
      echo "status: ${CHILD.status}"
      echo "image:  ${CHILD.outputValues.image}"
```

| Field | Content |
| --- | --- |
| `name` | Child DAG name. |
| `dagRunId` | Child run ID. |
| `params` | Parameters the child ran with. |
| `outputs` | Variables set by `output: NAME` on child steps, such as `${CHILD.outputs.COMMIT}`. |
| `outputValues` | The results of the child's root `outputs`, and values its steps published with `outputs.write` or `stdout.outputs`. |
| `status` | Final status of the child run. |

## Run Children in Parallel {#running-children-in-parallel}

Add `parallel` to start one child run per item. Each child gets the item as `${ITEM}`, and the step waits for all of them:

```mermaid
flowchart LR
  discover --> a & b & c
  subgraph fanout["step: fanout"]
    a["child run: file=a.csv"]
    b["child run: file=b.csv"]
    c["child run: file=c.csv"]
  end
  a & b & c --> reduce
```

```yaml
steps:
  - id: discover
    run: echo 'files=["a.csv","b.csv","c.csv"]' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: files
        type: json

  - id: fanout
    action: dag.run
    with:
      dag: file-processor
      params:
        file: ${ITEM}
    parallel:
      items: ${steps.discover.outputs.files}
      max_concurrent: 2
    output: RESULTS

  - id: reduce
    depends: fanout
    run: echo "${RESULTS.summary.succeeded} of ${RESULTS.summary.total} succeeded"
```

| Field | Description |
| --- | --- |
| `parallel.items` | 1 to 1000 items: a list, or a reference to a JSON array or to text with several items. `parallel: [a, b]` is the short form. |
| `parallel.separator` | Where to split a text into items: `newline`, `comma`, `semicolon`, `pipe`, `tab`, or `space`. Without it, Dagu decides from the text. |
| `parallel.max_concurrent` | Child runs active at once, `1` to `1000`. Defaults to `defaults.max_concurrent`, or `10`. |

- For object items such as `{account_id: acct_1, region: us-east-1}`, read fields with `${ITEM.account_id}`.
- Without `with.params`, each child receives the item itself as its parameters, so the child declares every field of an object item.
- Items that resolve to the same DAG and the same parameters share one child run. Give each item distinct parameters to get one run per item.
- The step succeeds when every child succeeds, fails when any child fails, and waits when any child waits for a person.

To iterate over an inline list of steps instead of a separate DAG, use [`foreach`](/writing-workflows/control-flow).

### Aggregate Result

`output:` on a `parallel` step captures one JSON object:

```json
{
  "summary": { "total": 3, "succeeded": 3, "failed": 0 },
  "results": [{ "name": "file-processor", "dagRunId": "...", "params": "file=a.csv", "status": "succeeded" }],
  "outputs": [{ "PROCESSED": "a.csv" }]
}
```

`results` follows the item order. `outputs` lists only the children that succeeded, so `outputs[N]` is the Nth successful child, not the Nth item. When a consumer must match outputs to items, have each child include its item in its output.

### Read Child Outputs Without the Aggregate {#reading-child-outputs-without-capturing-the-aggregate}

A finished `parallel` step also publishes the children's outputs as a JSON array, read as `${<step id>.outputs}`:

```yaml
steps:
  - id: fanout
    action: dag.run
    with:
      dag: file-processor
      params:
        file: ${ITEM}
    parallel:
      items: [a.csv, b.csv, c.csv]

  - id: reduce
    depends: fanout
    run: |
      echo "all:   ${fanout.outputs}"
      echo "first: ${fanout.outputs[0].PROCESSED}"
```

- Each entry merges a child's `output:` variables with the results of its root `outputs` and the values it published through `outputs.write` or `stdout.outputs`.
- Failed children have no entry. A successful child that published nothing contributes `{}`.
- The array is readable only in the DAG that declares the step.
- When no child succeeds, or the array exceeds [`max_output_size`](/writing-workflows/data-variables#output-limits), nothing is published and the reference stays as literal text, which most shells reject. Capture the aggregate instead when children are expected to fail.

## Queue Children Asynchronously {#queueing-children-asynchronously}

`dag.enqueue` queues the child run and lets the parent continue at once. The parent never sees the child's result.

```yaml
steps:
  - id: queue_rollup
    action: dag.enqueue
    with:
      dag: customer-rollup
      params:
        customer_id: "42"
      queue: background
    output: QUEUED

  - id: continue
    depends: queue_rollup
    run: echo "Queued ${QUEUED.dagRunId}"
```

- `with.queue` picks the queue. Without it, the child uses its own `queue`, the base config default, or its own local queue. See [Queue Assignment](/writing-workflows/queues).
- One enqueue returns `{name, dagRunId, params, queue, status}`. A `parallel` enqueue returns `{summary: {total, queued}, runs: [...]}`.
- The step fails with `queues are disabled in configuration` when `queues.enabled` is `false`.
- A parent running on a distributed worker cannot enqueue. Run that parent locally with `worker_selector: local`; the child can still go to a worker through its own `worker_selector`.

## Failure Handling

| Child outcome | Parent step |
| --- | --- |
| `succeeded` | `succeeded` |
| `partially_succeeded` | `partially_succeeded` |
| `failed`, `aborted`, or `rejected` | `failed` |
| Waiting for an approval | `waiting` |
| DAG-level `preconditions` not met | `skipped`, or `failed` with `parallel`. The steps after a skipped step are skipped too, unless the skipped step sets `continue_on: skipped`. |

`retry_policy`, `timeout_sec`, `preconditions`, `continue_on`, and `repeat_policy` on the parent step work as on any step. A retry of the parent step continues the child from its failed steps when the parameters are the same, and starts a new child run when they changed. A [push-back](/writing-workflows/human-in-the-loop#push-back) that resets the parent step always starts a new child run. To retry inside the child, set `retry_policy` on the child's own steps.

```yaml
steps:
  - id: optional_child
    action: dag.run
    with:
      dag: nice-to-have
    continue_on:
      failure: true

  - id: next
    depends: optional_child
    run: echo "runs even if the child failed"
```

`approval` on a `dag.run` step pauses after the child finishes, so a reviewer can check its result before downstream steps run. See [Approval Gates](/writing-workflows/approval#gating-a-sub-dag).

## What a Child Run Inherits

| Setting | Behavior |
| --- | --- |
| Working directory | Not inherited. A child without `working_dir` runs in its own work directory (`DAG_RUN_WORK_DIR`), so parallel children never write to the same relative path. |
| `handler_on` from the base config | Not inherited, so a failure alert does not fire again for each child. Declare handlers in the child. See [Lifecycle Handlers](/writing-workflows/lifecycle-handlers#sub-dag-handler-isolation). |
| `tools` | Not inherited. Declare them in the child. See [Tools](/writing-workflows/tools#sub-dags). |
| Environment | A child in the parent's process sees the parent's environment. A child on a worker gets only its own `env`, its parameters, and what `pass_env` sends. |
| Runtime profile | Inherited. See [Runtime Profiles](/writing-workflows/runtime-profiles#sub-dags). |
| Scheduled time | Inherited. See [Scheduled Time](#schedule-slot). |

### Pass Environment Values {#passing-environment-values}

Use `params` for a child's inputs. When a child on a worker needs a value outside its parameters, `pass_env` sends it:

```yaml
steps:
  - id: call_child
    action: dag.run
    with:
      dag: data-processor
    pass_env: [BUILD_ID, REGION]
```

- `pass_env: [NAMES]` sends each name as the calling step sees it, from DAG `env`, step `env`, or an earlier step's output. A name that does not resolve is skipped with a warning.
- `pass_env: true` sends the values the workflow declared at run level. It never sends step `env`, step outputs, secrets, host values such as `HOME`, Dagu values such as `DAG_RUN_ID`, parameters, or runtime profile values.
- `pass_env` adds values. It does not restrict what a child in the parent's process can see.
- It never sends a secret. Declare the secret in the child's own `secrets:` so the child resolves and masks it.
- It is not supported with `dag.enqueue`.

::: details Limits of passed values
Passed values are resolved when the parent step starts the child and are not saved with the child run. A retry or restart of the parent step resolves them again. A child resumed from its own state, such as after an approval inside it or an agent session resume, does not get them, and a later step reads `${NAME}` as plain text. Take such a value as a parameter instead.

A value a run received from its own parent is ordinary run environment, so a nested child can receive it through `pass_env` even when it started as a secret. Declare secrets where they are used.
:::

### Scheduled Time {#schedule-slot}

A child of a scheduled run gets the scheduled time of its parent: `${context.run.scheduled_at}`, the [schedule window](/writing-workflows/runtime-variables#schedule-window), and the timezone. So a shared child DAG without a schedule of its own processes the same window as its parent, also when the parent runs again for a past time. When the parent has no scheduled time, the child has none either.

## Observe and Retry Child Runs {#observing-and-retrying-child-runs}

Click the step that called the child on the canvas, then **Open sub-run**. The child run opens over its parent, with its own steps, logs, and actions.

To retry a step that failed inside it, click the step there, then **Retry step**. This works while the parent is still running. See [A Step in a Child Run](/web-ui/fix-a-failed-run#child-runs).

**Retry** on the root run continues each failed child from its failed steps.

### From the CLI and the REST API {#retry-child-runs-cli}

```bash
# Status of a child run
dagu status --run-id=<root-run-id> --sub-run-id=<child-run-id> etl-daily

# Retry the whole root run; failed children continue from their failed steps
dagu retry --run-id=<root-run-id> etl-daily

# Retry one step inside a child run
dagu retry --run-id=<root-run-id> --sub-run-id=<child-run-id> --step=load etl-daily
```

- `--sub-run-id` requires `--step`. A child run cannot be retried as a top-level run.
- `--downstream` also retries the steps after `--step` inside the child, once the root run has ended. Without it, a child with aborted later steps ends `aborted`, and so does the step that called it.
- `--bypass-preconditions` skips the step preconditions of the retried steps for this retry. See the [CLI reference](/getting-started/cli#retry).
- The REST API serves child runs under the root run: `/api/v1/dag-runs/{name}/{dagRunId}/sub-dag-runs/{subDAGRunId}/...`.

## Root Run Identity

A child run is stored under its root run, the top of the chain at any depth. The CLI, REST API, and UI address it by the root run's name and ID plus the child's own run ID.

Inside a child, `${context.run.root_name}` and `${context.run.root_id}` name the root run, and `${context.run.id}` is the child's own ID. They have no environment variables, so map them in step `env` when a script needs them:

```yaml
steps:
  - id: build_report
    action: dag.run
    with:
      dag: report-builder

---
name: report-builder
steps:
  - id: publish
    env:
      - ROOT_RUN_ID: ${context.run.root_id}
      - RUN_URL: "https://dagu.example.com/dag-runs/${context.run.root_name}/${context.run.root_id}?subDAGRunId=${context.run.id}&dagRunId=${context.run.root_id}&dagRunName=${context.run.root_name}"
    run: ./publish.sh
```

`RUN_URL` opens the child run inside its root run in the UI, the same link notifications use after the server's [`public_url`](/web-ui/notifications#dag-run-links). In a root run these references are unavailable and stay as written.

## Distributed Execution

`worker_selector` on a `dag.run` step sends the child run to a matching worker:

```yaml
steps:
  - id: train
    action: dag.run
    with:
      dag: train-model
    worker_selector:
      gpu: "true"
```

- A DAG with approval steps cannot be dispatched to a worker.
- The worker must be able to load the child DAG. A parent dispatched to a worker without a local DAG cache cannot resolve its children; set `worker_selector: local` on the parent or make the child available to the worker.

See [Distributed Execution](/server-admin/distributed/).

## Related

- [Control Flow](/writing-workflows/control-flow): `foreach`, routing, and conditions.
- [Parameters](/writing-workflows/parameters): declare and validate the child's inputs.
- [Outputs](/writing-workflows/outputs): publish values from steps.
- [Queue Assignment](/writing-workflows/queues): where enqueued children run.
- [YAML Specification](/writing-workflows/yaml-specification#child-dag-actions): field reference.
