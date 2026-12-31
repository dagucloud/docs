---
description: Write a workflow as YAML, run it from the CLI or UI, and find the page for each workflow feature.
---

# Writing Workflows

A workflow, or DAG, is a YAML file with a `steps` list. Each step runs a shell command or a built-in action, and `depends` sets the order. Start with one command, then add a schedule, parameters, retries, and handlers when the workflow needs them.

## Start With One Command

Save this as `hello.yaml`:

```yaml
steps:
  - run: echo "Hello from Dagu"
```

Run it:

```bash
dagu start hello.yaml
```

That is a complete workflow. [Workflow Basics](/writing-workflows/basics) grows it into a graph with parallel branches and explains what happens when a step fails.

## How a Workflow Runs

Every trigger creates a **DAG run**: one execution of the file with its own run ID, step statuses, logs, and outputs.

```mermaid
flowchart LR
  cli["dagu start"] --> run
  ui["UI or REST API"] --> run
  sched["schedule"] --> run
  watch["watched folder"] --> run
  parent["parent DAG"] --> run
  run(["DAG run"]) --> steps["steps, in depends order"]
  steps --> record["status, logs, outputs"]
```

The scheduler, UI, and REST API are parts of the server, which `dagu start-all` starts. `dagu start` runs a workflow directly from the command line, also when no server runs.

## Anatomy of a Workflow

Most workflows use a few top-level fields around `steps`:

```yaml
description: Load yesterday's orders into the warehouse
labels: [etl, team=data]
schedule: "0 2 * * *"
working_dir: .

params:
  - name: date
    type: string
    default: "2026-12-01"

steps:
  - id: extract
    run: ./extract.sh "${params.date}"
    retry_policy:
      limit: 3
      interval_sec: 30

  - id: load
    depends: extract
    run: ./load.sh

handler_on:
  failure:
    run: ./notify-oncall.sh
```

| Part | Fields | Read |
| --- | --- | --- |
| What runs and in which order | `steps`, `depends`, `type` | [Workflow Basics](/writing-workflows/basics) |
| When it runs | `schedule`, `watch`, `calendar` | [Scheduling](/writing-workflows/scheduling), [Watched Folders](/writing-workflows/watched-folders) |
| Inputs | `params`, `env`, `dotenv`, `secrets` | [Parameters](/writing-workflows/parameters), [Environment Variables](/writing-workflows/environment-variables), [Secrets](/writing-workflows/secrets) |
| Failure behavior | `retry_policy`, `wait_for`, `continue_on`, `timeout_sec`, `handler_on` | [Automatic Retries](/writing-workflows/durable-execution), [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| Where steps run | `working_dir`, `container`, `tools`, `queue` | [Container](/writing-workflows/container), [Tools](/writing-workflows/tools), [Queue Assignment](/writing-workflows/queues) |
| Organization | `description`, `group`, `labels` | [Labels](/writing-workflows/labels) |

The [YAML Specification](/writing-workflows/yaml-specification) lists every field.

## Develop and Run

Start the server with your workflow folder and open <http://localhost:8080>:

```bash
dagu start-all --dags .
```

Each workflow page shows the graph, live step status, logs, run history, and buttons to start, stop, and retry runs.

![A finished etl-daily run in the UI: the step graph, run activity, and step timeline](/workflow-basics-run-graph.png)

On the command line:

| Command | What it does |
| --- | --- |
| `dagu validate etl.yaml` | Check fields, types, and step references without running anything. |
| `dagu dry etl.yaml` | Simulate a run without executing commands. |
| `dagu test etl.test.yaml` | Run [workflow tests](/writing-workflows/workflow-tests) with step actions mocked. |
| `dagu start etl.yaml -- date=2026-12-02` | Run now, with parameter overrides after `--`. |
| `dagu start --only load etl.yaml` | Run selected steps and record the rest as skipped. |
| `dagu history etl` | List recent runs of a workflow. |

## Commands and Actions

`run` executes shell text. For work with structured inputs, set `action` and pass its inputs under `with`. Actions use the same `depends`, retries, conditions, statuses, and logs as commands.

```yaml
steps:
  - id: fetch_rates
    action: http.request
    with:
      method: GET
      url: https://api.example.com/rates

  - id: report
    depends: fetch_rates
    action: docker.run
    with:
      image: python:3.13-slim
      command: python -c "print('rates fetched')"
```

### Built-in Actions

| Need | Action | Page |
| --- | --- | --- |
| Run a container or a Kubernetes job | `docker.run`, `kubernetes.run` | [Docker](/step-types/docker), [Kubernetes](/step-types/kubernetes) |
| Run commands or copy files over SSH | `ssh.run`, `sftp.upload` | [SSH](/step-types/ssh), [SFTP](/step-types/sftp) |
| Call an API | `http.request` | [HTTP](/step-types/http) |
| Query a database | `postgres.query`, `sqlite.query` | [SQL](/step-types/sql/) |
| Transform JSON or data | `jq.filter`, `js.run`, `data.convert` | [jq](/step-types/jq), [JavaScript](/step-types/js), [Data](/step-types/data) |
| Move files | `s3.upload`, `file.copy`, `archive.extract` | [S3](/step-types/s3), [File](/step-types/file), [Archive](/step-types/archive) |
| Branch to selected steps | `router.route` | [Router](/step-types/router) |
| Call another workflow | `dag.run` | [Sub-DAGs](/writing-workflows/sub-dags) |
| Wait for a person | `human.task` | [Human Tasks](/writing-workflows/human-tasks) |
| Run a coding agent or an LLM | `harness.run`, `chat.completion` | [Coding agents](/step-types/harness/), [LLM](/step-types/llm/) |

The Actions section of the sidebar covers every action.

::: tip Container runtime access
Container actions need a Docker-compatible daemon. If Dagu itself runs in Docker, [mount the host socket](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker).
:::

## Find the Next Topic

| When you want to | Read |
| --- | --- |
| Pass parameters, outputs, and files between steps | [Data & Variables](/writing-workflows/data-variables) |
| Add conditions, loops, parallel iteration, or routing | [Control Flow](/writing-workflows/control-flow) |
| Split a workflow into reusable parts | [Sub-DAGs](/writing-workflows/sub-dags) |
| Skip holidays or run on business days | [Business Calendars](/writing-workflows/business-calendars) |
| Keep a workflow running like a service | [Services](/writing-workflows/services) |
| Reuse unchanged file-producing steps | [Build Workflows](/writing-workflows/incremental-workflows) |
| Send local scripts to distributed workers | [File Dependencies](/writing-workflows/file-dependencies) |
| Test failure paths without running real commands | [Workflow Tests](/writing-workflows/workflow-tests) |
| Start from a copyable workflow | [Examples](/writing-workflows/examples) |
