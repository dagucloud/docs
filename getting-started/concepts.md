---
description: The Dagu mental model in one page. DAGs and steps, runs and their statuses, step lifecycle, and the server, scheduler, coordinator, and worker processes.
---

# Core Concepts

A workflow is a YAML file that lists steps and the order they run in. Each time it starts, Dagu creates a run with its own ID, status, logs, and outputs, and keeps all of it in files. This page explains those pieces and the processes that execute them.

```mermaid
flowchart LR
  file["DAG file (YAML)"] -->|start| run["Run with a run ID"]
  run --> steps["Steps"]
  steps --> state[("Status, logs, outputs")]
```

| Term | Meaning |
| --- | --- |
| **DAG** | A workflow defined in one YAML file. Its name is the file name without `.yaml`, unless `name:` sets one. |
| **Step** | One unit of work: a shell command (`run:`) or a built-in action (`action:` with `with:` inputs). |
| **Dependency** | `depends:` on a step. The step starts after the steps it names succeed. |
| **Run** | One execution of a DAG, with a run ID, a status, a log per step, and outputs. Also called a DAG run. |
| **Attempt** | One try of a run. `dagu retry` adds an attempt under the same run ID. |
| **Schedule** | Cron expressions in `schedule:` that start runs automatically. |
| **Queue** | Limits how many runs execute at once. The others wait in it for their turn. |

## DAGs and Steps

DAG stands for directed acyclic graph: steps point to the steps they depend on, and the dependencies cannot form a loop. This DAG extracts data, then transforms and validates it in parallel, then loads it:

```yaml
# etl-daily.yaml
schedule: "0 2 * * *"
steps:
  - id: extract
    run: printf 'rows=%s\n' 1200 >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: rows

  - id: transform
    run: echo "transforming ${steps.extract.outputs.rows} rows"
    depends: extract

  - id: validate
    run: echo "checking the schema"
    depends: extract

  - id: load
    run: echo "loading the warehouse"
    depends: [transform, validate]
```

```mermaid
flowchart LR
  extract --> transform --> load
  extract --> validate --> load
```

- **Order comes from `depends`.** Steps without `depends` start at once, in parallel. Set `type: chain` at the top of the file to run steps one after another in file order instead.
- **Steps pass data through outputs.** `extract` writes `rows=1200` to `$DAGU_OUTPUT_FILE`, and `transform` reads it as `${steps.extract.outputs.rows}`. See [Outputs](/writing-workflows/outputs).
- **A step runs a command or an action.** `run:` executes a shell command. `action:` calls a built-in action, such as an HTTP request, a container, or an SSH command:

```yaml
steps:
  - id: health_check
    action: http.request
    with:
      method: GET
      url: https://example.com/health
```

Built-in actions are listed under [Actions](/step-types/shell). Lifecycle handlers (`handler_on:`) run extra steps when a run succeeds, fails, or exits. See [Lifecycle Handlers](/writing-workflows/lifecycle-handlers).

## Runs

A run starts in one of these ways, and each one records its trigger:

| Trigger | How it starts a run |
| --- | --- |
| CLI | `dagu start etl-daily.yaml` runs it in the foreground. `dagu enqueue` adds it to a queue. |
| UI and REST API | The **Start** button, or `POST /api/v1/dags/{name}/start` |
| Schedule | A `schedule:` cron expression, while the scheduler runs |
| Webhook | An HTTP request to the DAG's [webhook](/server-admin/authentication/webhooks) |
| Watched folder | A file arriving in a [watched folder](/writing-workflows/watched-folders) |
| Sub-DAG | A step in a parent DAG calls it. See [Sub-DAGs](/writing-workflows/sub-dags). |

A run moves through these statuses:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> queued
  [*] --> running
  queued --> running
  running --> waiting
  waiting --> running
  waiting --> rejected
  running --> succeeded
  running --> partially_succeeded
  running --> failed
  running --> aborted
```

| Status | Meaning |
| --- | --- |
| `not_started` | The DAG has no run yet. |
| `queued` | The run waits in a queue for its turn. |
| `running` | Steps are executing. |
| `waiting` | Nothing else can run until a person acts: a step needs an approval, a [human task](/writing-workflows/human-tasks), or a message, or is [on hold](/web-ui/hold-a-step). |
| `succeeded` | Every step finished successfully. |
| `partially_succeeded` | A step failed, `continue_on` let the run go on, and the rest finished. |
| `failed` | A step failed and stopped the run. |
| `aborted` | Someone stopped the run, for example with `dagu stop` or the **Stop** button. |
| `rejected` | A person rejected a waiting step. |

`succeeded`, `partially_succeeded`, `failed`, `aborted`, and `rejected` are final. `dagu retry` reruns a finished run under the same run ID as a new attempt, and `dagu restart` starts a running DAG again with a new run ID. See the [CLI Reference](/getting-started/cli#retry). In the UI, you can also [retry a failed step](/web-ui/fix-a-failed-run) or [hold a step](/web-ui/hold-a-step) while the run goes on.

## Step Lifecycle

Each step has its own status. A step starts when every step it depends on has finished successfully:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> not_started
  not_started --> running
  not_started --> skipped: precondition false
  not_started --> aborted: dependency failed
  running --> retrying: retry_policy
  retrying --> running
  running --> waiting: approval
  waiting --> succeeded
  waiting --> rejected
  not_started --> on_hold: held
  on_hold --> not_started: released
  running --> succeeded
  running --> partially_succeeded
  running --> failed
```

| Step status | Meaning |
| --- | --- |
| `not_started` | The step waits for its dependencies. |
| `running` | The command or action is executing. |
| `retrying` | The step failed and waits for its next `retry_policy` attempt. |
| `waiting` | The step waits for a person's approval or input. |
| `on_hold` | The run reached a step that a person [holds](/web-ui/hold-a-step). It starts once released. |
| `succeeded` | The step finished with exit code 0, or the action succeeded. |
| `partially_succeeded` | Some of the step's own work failed, such as some items of a loop or some runs of a sub-DAG. |
| `failed` | The command exited non-zero or the action failed. |
| `aborted` | The step was stopped, or did not run because a step it depends on failed. |
| `skipped` | A [precondition](/writing-workflows/control-flow) was not met, so the step did not run. |
| `rejected` | A person rejected the step. |

In the UI, each step's color shows its status. In this run, `render` failed, so `send` never ran and shows as aborted; `archive` was skipped by its precondition; `cleanup` succeeded; and the `onFailure` handler ran:

![Run graph in the UI with succeeded, failed, aborted, and skipped steps, and a failure handler](/concepts-step-statuses.png)

## Processes

On one machine, `dagu start-all` is all you need. It runs the server, the scheduler, and the coordinator in one process. Every process comes from the same `dagu` binary and keeps its state in files under `DAGU_HOME`; there is no database or message broker.

| Process | Command | Role |
| --- | --- | --- |
| Server | `dagu server` | Serves the UI, the REST API, and the [MCP](/mcp/) endpoint for AI clients on port 8080. |
| Scheduler | `dagu scheduler` | Starts runs at their scheduled times, and starts queued runs when it is their turn. |
| Coordinator | `dagu coordinator` | Hands runs to workers, over gRPC on port 50055. |
| Worker | `dagu worker` | Takes runs from the coordinator, executes them on its machine, and reports status and logs back. |

A run executes in a `dagu start` process of its own. From the CLI, that is the command you typed. The server and the scheduler start one for each run.

To spread runs across machines, add [workers](/server-admin/distributed/) and choose which workflows run on them. The server and the scheduler hand those runs to the coordinator, which passes them to workers and records what the workers report. See [Deployment Models](/overview/deployment-models) and [Architecture](/overview/architecture). Without workers, you can leave the coordinator out with `DAGU_COORDINATOR_ENABLED=false`.

```mermaid
flowchart LR
  cli["CLI<br/>dagu start"] --> local["Run on<br/>this machine"]
  server["Server<br/>UI, REST API"] --> local
  scheduler["Scheduler<br/>cron, queues"] --> local
  server -. distributed .-> coord["Coordinator"]
  scheduler -. distributed .-> coord
  coord --> worker["Run on<br/>a worker"]
  local --> files[("DAGU_HOME<br/>status, logs")]
  coord --> files
```

## Related

- [Quickstart](/getting-started/quickstart): run a first workflow end to end
- [Writing Workflows](/writing-workflows/): what a workflow file can do
- [CLI Reference](/getting-started/cli): every command and flag
- [Deployment Models](/overview/deployment-models): one server, temporary workers, or distributed workers
