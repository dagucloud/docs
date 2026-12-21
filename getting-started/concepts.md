---
description: The model behind every workflow. How a DAG file orders its steps, how steps share data, what a run records, what each status means, and which processes run workflows.
---

# Core Concepts

A DAG is a YAML file that lists steps and the order they run in. Each start creates a run, which executes the steps and keeps each step's status, log, and outputs in files.

```mermaid
flowchart LR
  T["Trigger<br/>CLI, UI, schedule"] --> R["Run<br/>with a run ID"]
  D["DAG file<br/>etl-daily.yaml"] --> R
  R --> S["Steps<br/>in depends order"]
  S --> F[("Status, logs,<br/>outputs")]
```

## Define Steps and Their Order

Save this as `etl-daily.yaml`. The DAG takes its name, `etl-daily`, from the file:

```yaml
schedule: "0 2 * * *"   # every day at 02:00

steps:
  - id: extract
    run: echo "extracting orders"

  - id: transform
    depends: extract
    run: echo "transforming"

  - id: validate
    depends: extract
    run: echo "checking the schema"

  - id: load
    depends: [transform, validate]
    run: echo "loading the warehouse"
```

```mermaid
flowchart LR
  extract --> transform --> load
  extract --> validate --> load
```

- **`depends` sets the order.** A step starts when every step it names has succeeded. `transform` and `validate` wait only for `extract`, so they run at the same time. Steps without `depends` start at once.
- **A step runs a command or an action.** `run:` takes a shell command. `action:` calls a [built-in action](/writing-workflows/#built-in-actions), such as `http.request` or `ssh.run`, with its inputs under `with:`.

## Pass Data Between Steps

Each `run:` step starts its own shell, so a variable or `cd` in one step is gone in the next. Steps share data in two ways:

- **Files.** Steps start in the run's working directory: `working_dir` if the DAG sets it, otherwise a new directory for each run.
- **Outputs.** A step writes `name=value` to `$DAGU_OUTPUT_FILE`, and later steps read the value as `${steps.<id>.outputs.<name>}`.

```yaml
steps:
  - id: extract
    run: printf 'rows=%s\n' 1200 >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: rows

  - id: report
    run: echo "loaded ${steps.extract.outputs.rows} rows"
```

`report` waits for `extract` because it reads its output. See [Outputs](/writing-workflows/outputs).

## Start a Run

Start a run with `dagu start etl-daily.yaml`, with **Start** on the workflow page, or through the [REST API](/web-ui/api#start-dag). A `schedule`, a [webhook](/server-admin/authentication/webhooks), a file in a [watched folder](/writing-workflows/watched-folders), or a [parent DAG](/writing-workflows/sub-dags) can also start one.

Each run gets its own run ID. Its status, step logs, and outputs are files under the [Dagu home](/overview/architecture#where-data-lives), so the UI also shows runs started from the terminal.

::: warning Schedules need the scheduler
A `schedule` fires only while `dagu start-all` or `dagu scheduler` runs. On a host that runs only `dagu start`, the DAG never starts on its own.
:::

## Read a Run's Status

When a step fails, the steps that depend on it never run and end as `aborted`. Steps on other branches finish, and the run ends as `failed`. In this run, `validate` failed, so `load` never ran:

![The etl-daily run graph: extract and transform succeeded in green, validate failed in red with exit status 1, and load, which depends on validate, was aborted in pink.](/concepts-failed-run.png)

Select a step in the list under the graph to read its log. To change what a failure does, set [`retry_policy`](/writing-workflows/durable-execution) to try the step again, or [`continue_on`](/writing-workflows/continue-on) to let later steps run anyway.

| Status | On a run | On a step |
| --- | --- | --- |
| `queued` | Waits for a free slot in its [queue](/writing-workflows/queues). | |
| `running` | Steps are executing. | The command or action is executing. |
| `retrying` | | Failed, and waits for its next `retry_policy` attempt. |
| `waiting` | A step waits for a person. | Waits for an [approval or a human task](/writing-workflows/human-in-the-loop). |
| `succeeded` | Every step succeeded or was skipped. | Exited with status 0, or the action succeeded. |
| `partially_succeeded` | A step failed, `continue_on` let the run go on, and the rest finished. | Part of its own work failed, such as some items of a `foreach`. |
| `failed` | A step failed and was not allowed to continue. | Exited non-zero, or the action failed. |
| `aborted` | Someone stopped it, or it passed its timeout. | Stopped, or never ran because a step it depends on failed. |
| `skipped` | | Its [precondition](/writing-workflows/control-flow#conditions) was false, or a step it depends on was skipped. |
| `rejected` | A person rejected a waiting step. | A person rejected it. |

## Retry a Failed Run

Select **Retry** on the run, or pass its run ID to `dagu retry`. `dagu history etl-daily` lists run IDs.

```bash
dagu retry --run-id=035IOnSZT9QkFDDWfsnikD etl-daily
```

A retry runs the steps that did not succeed, and the steps after them, under the same run ID. Steps that succeeded keep their results. To run every step again, start a new run.

## Choose Which Processes to Run

One `dagu` binary provides every process, and they share state through files.

| Command | Runs | Use it to |
| --- | --- | --- |
| `dagu start` | One run, in the foreground | Run a DAG from a terminal, a script, or CI. |
| `dagu start-all` | The UI, REST API, scheduler, and coordinator | Serve the UI and fire schedules on one host. |
| `dagu worker` | Runs that the coordinator hands to it | Spread runs across machines. |

`dagu server`, `dagu scheduler`, and `dagu coordinator` run the parts of `start-all` on their own. See [Architecture](/overview/architecture) and [Deployment Models](/overview/deployment-models).

## Related

- [Workflow Basics](/writing-workflows/basics): parallel branches, scripts, and failure handling
- [Error Handling](/writing-workflows/error-handling): retries, `continue_on`, and lifecycle handlers
- [CLI Reference](/getting-started/cli): every command and flag
