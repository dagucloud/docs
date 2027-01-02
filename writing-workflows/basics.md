---
description: The workflow mental model. Steps, depends, parallel branches, scripts, working directories, and what happens to a run when a step fails.
---

# Workflow Basics

A workflow is a list of steps. Each step runs a command or a built-in action, and `depends` names the steps that must succeed first. Dagu starts every step whose dependencies have succeeded, so steps that do not depend on each other run in parallel.

```mermaid
flowchart LR
  extract --> transform
  extract --> validate
  transform --> load
  validate --> load
  load --> notify
```

`transform` and `validate` both wait only for `extract`, so they run at the same time. `load` waits for both. This page builds that workflow from one line of YAML.

## Your First Workflow

Save this as `hello.yaml`:

```yaml
steps:
  - run: echo "Hello from Dagu!"
```

Run it:

```bash
dagu start hello.yaml
```

A name, schedule, or parameter block is not required. The DAG name defaults to the file name, `hello`.

## Steps {#steps}

A step does one unit of work. Give it an `id` when another step depends on it or reads its output.

```yaml
steps:
  - id: extract
    description: Pull yesterday's orders
    run: echo "extracting orders"

  - id: fetch_rates
    action: http.request
    with:
      method: GET
      url: https://api.example.com/rates
```

| Field | Purpose |
| --- | --- |
| `id` | Name used by `depends` and `${steps.<id>.outputs.<name>}`. Letters, digits, and `_`, starting with a letter, at most 40 characters. Use `fetch_rates`, not `fetch-rates`. |
| `run` | Shell command or script. See [Scripts and Shells](#scripts). |
| `action` + `with` | Built-in action and its inputs, such as `http.request`, `docker.run`, or `dag.run`. See [Built-in Actions](/writing-workflows/#built-in-actions). |
| `depends` | Step IDs that must succeed first. A string or a list. |
| `description` | Text shown in the UI. |

A step without `id` gets a generated name from its kind and position, such as `cmd_1`, `script_2`, or `http_3`. Other steps cannot reliably refer to a generated name, so set `id` on every step you reference.

## Dependencies {#dependencies}

### Run Steps in Order

`depends` makes a step wait for another step:

```yaml
working_dir: .

steps:
  - id: download
    run: ./download.sh

  - id: process
    depends: download
    run: ./process.sh

  - id: upload
    depends: process
    run: ./upload.sh
```

`working_dir: .` runs the commands from the folder that holds the YAML file, so `./download.sh` resolves next to it. See [Working Directory](#working-directory).

### Fan Out and Join

Steps with no path between them run in parallel. A step that lists several dependencies waits for all of them:

```yaml
steps:
  - id: extract
    run: echo "extracting orders"

  - id: transform
    depends: extract
    run: echo "transforming"

  - id: validate
    depends: extract
    run: echo "validating schema"

  - id: load
    depends: [transform, validate]
    run: echo "loading warehouse"

  - id: notify
    depends: load
    run: echo "done"
```

This is the graph at the top of the page. In the UI, the run shows each step's state as it happens: `extract` has succeeded, `transform` and `validate` are running side by side, and `load` and `notify` have not started.

![A running workflow: extract succeeded, transform and validate running in parallel, load and notify waiting](/workflow-basics-running.png)

Parallel steps need no setting of their own. To cap how many steps run at once, set `max_active_steps` at the top level (see [Maximum Active Steps](/writing-workflows/execution-control#maximum-active-steps)).

A step that reads another step's output, such as `${steps.extract.outputs.count}`, waits for that step even without `depends`. `dagu validate -v` lists each dependency that Dagu adds this way.

### Run Every Step in Listed Order {#shell-commands}

`type: chain` runs steps one after another in the order they are written. Chain workflows cannot use `depends`.

```yaml
type: chain

steps:
  - run: echo "first"
  - run: echo "second"
  - run: echo "third"
```

Without `type`, the workflow is a `graph`: steps with no `depends` all start at once.

## Run Lifecycle

Every start creates a **DAG run** with its own run ID, logs, and status. A run moves through these states:

```mermaid
flowchart LR
  start(( )) --> queued
  start --> running
  queued --> running
  running <-->|person responds| waiting
  waiting --> rejected
  running --> succeeded
  running --> partially_succeeded
  running --> failed
  running --> aborted
```

| Run status | Meaning |
| --- | --- |
| `queued` | Accepted, but not started yet, for example because its [queue](/writing-workflows/queues) is full. |
| `running` | At least one step is running or ready to run. |
| `waiting` | Paused at an approval or human task. The run resumes in place when a person responds. |
| `succeeded` | Every step succeeded or was skipped. |
| `partially_succeeded` | Some steps failed but were allowed to continue with `continue_on`, and the rest finished. |
| `failed` | A step failed and was not allowed to continue, or the workflow ran into its `timeout_sec`. |
| `aborted` | Stopped by a user or a cancel request, or the [preconditions of the workflow](/writing-workflows/control-flow#dag-level-conditions) were not met. |
| `rejected` | A person rejected an approval step. |

### When a Step Fails

- Steps that depend on the failed step do not run. They end as `aborted` with the error `upstream failed`.
- Steps on other branches keep running to completion.
- The run ends as `failed`, and the `handler_on.failure` step runs if you defined one.

Change this per step:

| You want | Use |
| --- | --- |
| Try the step again before failing | [`retry_policy`](/writing-workflows/durable-execution) |
| Let downstream steps run anyway | [`continue_on`](/writing-workflows/continue-on) |
| Stop a step that runs too long | `timeout_sec` (see [Execution Control](/writing-workflows/execution-control#timeout-control)) |
| Run cleanup or alerts at the end | [`handler_on`](/writing-workflows/lifecycle-handlers) |
| Apply the same setting to every step | [`defaults`](/writing-workflows/step-defaults) |

```yaml
defaults:
  timeout_sec: 600

steps:
  - id: fetch
    run: curl -fsS https://api.example.com/orders -o orders.json
    retry_policy:
      limit: 3
      interval_sec: 10

  - id: enrich
    depends: fetch
    run: ./enrich.sh orders.json
    continue_on:
      failure: true

  - id: publish
    depends: enrich
    run: ./publish.sh

handler_on:
  failure:
    run: ./notify-oncall.sh
```

`fetch` gets three more attempts, ten seconds apart. If `enrich` fails, `publish` still runs and the run ends as `partially_succeeded`.

## Scripts and Shells {#scripts}

`run` takes three shapes:

| Shape | Behavior |
| --- | --- |
| One line | A single shell command. |
| Several lines (YAML `\|`) | One script. On Unix-like shells, Dagu adds `-e`, so the script stops at the first failing command. |
| A list | Commands run in order and stop at the first failure. |

```yaml
steps:
  - id: build
    run: |
      npm ci
      npm run build
      npm test
    env:
      - NODE_ENV: production
```

Putting several commands in one step shares its `env`, `working_dir`, and `retry_policy`. A retry starts the script from the top, so split the commands into separate steps when you need to resume from the middle.

A script that starts with a shebang runs with that interpreter:

```yaml
steps:
  - run: |
      #!/usr/bin/env python3
      import platform
      print(platform.python_version())
```

### Choose the Shell {#shell}

Commands run through `$SHELL`, or `sh` when it is unset (PowerShell on Windows). Set `shell` at the top level for every step, or `with.shell` on one step:

```yaml
shell: ["/bin/bash", "-o", "pipefail"]

steps:
  - id: count_errors
    run: grep ERROR app.log | wc -l

  - id: list_files
    run: ls -la
    with:
      shell: /bin/zsh
      shell_args: ["-e"]
```

A step-level `with.shell` turns off the automatic `-e`, so add it to `with.shell_args` when you want it. See [Shell](/step-types/shell#configure-the-shell) for platform details.

`run` is shell text. Dagu replaces `${params.X}`, `${env.X}`, and `${steps.X.outputs.Y}` before the command starts and leaves `$(...)` and backticks for the shell. It also leaves `$VAR` to a POSIX shell on the host or in a sandbox. In a container, over SSH, or with another shell, Dagu fills in the variables that the workflow sets. See [References in `run`](/writing-workflows/quoting-and-escaping#quotes-that-reach-dagu).

## Working Directory {#working-directory}

Without `working_dir`, each run's steps start in a fresh per-run work directory, exposed as `DAG_RUN_WORK_DIR`. So two runs never write over each other's files.

To run a script stored beside the DAG file, name it through [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir), always in quotes:

```yaml
steps:
  - id: load
    run: sh "$DAG_DIR/scripts/load.sh" > out.csv
```

Set `working_dir` when steps work in a project folder. A relative value resolves from the directory that holds the DAG file.

```yaml
working_dir: /srv/shop

steps:
  - id: build
    run: make build

  - id: inspect_input
    working_dir: /data/input  # this step only
    run: ls -la
```

To send the files beside the DAG to distributed workers, use [`dependencies`](/writing-workflows/file-dependencies). It is a different field from `depends`.

## Environment Variables

Set variables for every step at the top level, or for one step. A step value overrides the top-level value with the same name.

```yaml
env:
  - ENVIRONMENT: production
  - LOG_LEVEL: info

steps:
  - id: smoke_test
    run: echo "Testing $ENVIRONMENT at $LOG_LEVEL"
    env:
      - LOG_LEVEL: debug
```

Steps do not see the server's full environment. See [Environment Variables](/writing-workflows/environment-variables) for what is passed through, `.env` files, and secrets.

## Pass Values Between Steps

A step publishes named values by writing `name=value` lines to `$DAGU_OUTPUT_FILE` and declaring them under `outputs`. Later steps read them with `${steps.<id>.outputs.<name>}`:

```yaml
steps:
  - id: get_version
    run: printf 'version=%s\n' "$(git rev-parse --short HEAD)" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: version

  - id: build
    run: docker build -t "app:${steps.get_version.outputs.version}" .
```

`build` waits for `get_version` because it reads its output. See [Outputs](/writing-workflows/outputs) for JSON values, files, and size limits.

## Organize Workflows

Top-level metadata controls how a workflow appears in the UI and CLI:

```yaml
description: Extract orders and load the warehouse
group: Analytics
labels: [etl, team=data]

steps:
  - run: echo "extracting"
```

`group` groups workflows in the DAG list. `labels` filter workflows and runs. See [Labels](/writing-workflows/labels).

## Related

- [Parameters](/writing-workflows/parameters): accept typed inputs at start time.
- [Control Flow](/writing-workflows/control-flow): conditions, loops, routing, and sub-DAGs.
- [Data & Variables](/writing-workflows/data-variables): every way to pass data.
- [Error Handling](/writing-workflows/error-handling): retries, continue rules, and handlers in depth.
- [YAML Specification](/writing-workflows/yaml-specification): every field.
