---
description: Copyable control-flow workflows for conditional steps, routing on a value, per-item loops, child runs per file, polling until done, approval gates, and worker placement.
---

# Control Flow Examples

Complete workflows that decide whether a step runs, which branch runs, and how many times. [Control Flow](/writing-workflows/control-flow) explains each field. Examples that run a script such as `./load.sh` set `working_dir: .`, so the script sits beside the DAG file; without it, steps start in an empty [per-run directory](/writing-workflows/basics#working-directory).

| Example | Field |
| --- | --- |
| [Publish only from the main branch](#conditional-execution) | `preconditions` |
| [Load a file by its type](#routing-based-on-value) | `router.route` |
| [Check every region](#check-every-region) | `foreach` |
| [Import each file in its own run](#parallel-distributed-tasks) | `parallel` with `dag.run` |
| [Wait for an export to finish](#repeat-until-condition) | `repeat_policy` |
| [Approve before production](#approve-before-production) | `approval` |
| [Train on a GPU worker](#dispatch-to-specific-workers) | `worker_selector` |

## Publish Only From the Main Branch {#conditional-execution}

Run the tests on every branch, but publish only from `main`.

```yaml
working_dir: .

steps:
  - id: test
    run: make test

  - id: publish
    depends: [test]
    run: ./publish.sh
    preconditions:
      - eval: "$(git branch --show-current)"
        expected: main
```

On any other branch, `publish` is skipped and the run still succeeds. Add `negate: true` to invert a condition, or move `preconditions` to the top level to gate the whole run. See [Conditions](/writing-workflows/control-flow#conditions).

## Load a File by Its Type {#routing-based-on-value}

Send a file to the loader that matches its extension.

```yaml
working_dir: .

params:
  - name: FILE
    default: /data/inbox/orders.csv

steps:
  - id: route
    action: router.route
    with:
      value: ${params.FILE}
      routes:
        're:\.csv$': [load_csv]
        're:\.json$': [load_json]

  - id: load_csv
    run: ./load-csv.sh '${params.FILE}'

  - id: load_json
    run: ./load-json.sh '${params.FILE}'
```

![Run graph: route sends orders.csv to load_csv, and load_json is skipped](/examples-router-graph.png)

Targets of routes that do not match are skipped, and so are the steps that follow only them. When no route matches, every target is skipped and the run still succeeds. See [Router](/step-types/router).

## Check Every Region {#check-every-region}

Run the same health check once per region, two at a time, and collect the results in one JSON value.

```yaml
steps:
  - id: check_regions
    foreach:
      items: [us-east-1, eu-west-1, ap-northeast-1]
      as: region
      max_concurrent: 2
      steps:
        - id: probe
          run: |
            curl -fsS -o /dev/null -w 'latency=%{time_total}\n' \
              "https://${foreach.region}.api.example.com/health" >> "$DAGU_OUTPUT_FILE"
          outputs:
            - name: latency
      collect:
        latency: ${steps.probe.outputs.latency}
    output: REGION_HEALTH

  - id: report
    depends: [check_regions]
    run: printf '%s\n' "$REGION_HEALTH"
```

`report` prints the aggregate, shortened here:

```json
{
  "summary": { "total": 3, "succeeded": 3, "failed": 0 },
  "items": [{ "index": 0, "key": "0", "status": "succeeded", "outputs": { "latency": "0.21" } }],
  "outputs": [{ "latency": "0.21" }, { "latency": "0.48" }, { "latency": "0.35" }]
}
```

If some regions fail, `check_regions` ends `partially_succeeded` and `report` still runs. See [Foreach](/writing-workflows/control-flow#foreach).

## Import Each File in Its Own Run {#parallel-distributed-tasks}

Start one child run per CSV file, at most four at a time. Each child has its own logs and history and can run on a distributed worker.

```yaml
steps:
  - id: list_files
    run: ls /data/inbox/*.csv
    output:
      files:
        from: stdout

  - id: import
    action: dag.run
    with:
      dag: import-file
      params:
        FILE: ${ITEM}
    parallel:
      items: ${steps.list_files.outputs.files}
      separator: newline
      max_concurrent: 4
---
name: import-file
working_dir: .
params:
  - name: FILE
    type: string
    required: true
steps:
  - id: load
    run: ./load.sh '${params.FILE}'
```

`import` fails if any child run fails. Use `foreach` instead when the per-item work does not need its own run. See [Running Children in Parallel](/writing-workflows/sub-dags#running-children-in-parallel).

## Wait for an Export to Finish {#repeat-until-condition}

Start a long export, check its status every 30 seconds, and download it when it is done.

```yaml
working_dir: .

steps:
  - id: start_export
    run: ./start-export.sh
    output:
      export_id:
        from: stdout

  - id: wait_for_export
    run: ./export-status.sh '${steps.start_export.outputs.export_id}'
    output: EXPORT_STATUS
    repeat_policy:
      repeat: until
      condition: "${EXPORT_STATUS}"
      expected: done
      interval_sec: 30
      limit: 60
      on_limit: fail

  - id: download
    depends: [wait_for_export]
    run: ./download-export.sh '${steps.start_export.outputs.export_id}'
```

`wait_for_export` repeats until the status script prints `done`. After 60 checks (30 minutes) without `done`, `on_limit: fail` fails the step and `download` does not run. See [Repeat](/writing-workflows/control-flow#repeat).

## Approve Before Production {#approve-before-production}

Deploy to staging, then pause until a person approves and enters a change ticket.

```yaml
working_dir: .

steps:
  - id: deploy_staging
    run: ./deploy.sh staging
    approval:
      prompt: Check staging, then approve the production deploy.
      input: [CHANGE_TICKET]
      required: [CHANGE_TICKET]

  - id: deploy_production
    depends: [deploy_staging]
    run: ./deploy.sh production --ticket "${env.CHANGE_TICKET}"
```

After `deploy_staging` succeeds, the run waits. The reviewer approves from the run's **Actions** tab, and `CHANGE_TICKET` becomes an environment variable for `deploy_production`. See [Approval Gates](/writing-workflows/approval).

## Train on a GPU Worker {#dispatch-to-specific-workers}

Run the training step on a distributed worker labeled `gpu=true`, and keep the rest of the workflow on the main instance.

```yaml
working_dir: .

steps:
  - id: train
    action: dag.run
    with:
      dag: train-model
      params:
        DATASET: s3://ml-data/2026-12/

  - id: announce
    depends: [train]
    run: ./post-to-chat.sh "Training finished"
---
name: train-model
worker_selector:
  gpu: "true"
params:
  - name: DATASET
    type: string
    required: true
steps:
  - id: train
    run: python train.py --data '${params.DATASET}'
```

The child run is dispatched to a worker whose labels match; on a server without a coordinator it runs locally. `worker_selector: local` keeps a workflow on the main instance even when the server dispatches everything to workers by default. See [Distributed Execution](/server-admin/distributed/) and [Worker Labels](/server-admin/distributed/worker-labels).
