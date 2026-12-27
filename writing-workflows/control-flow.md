---
description: Order steps, run them in parallel, gate them with conditions, route on a value, iterate over items, and repeat a step until a condition holds.
---

# Control Flow

By default, a step runs once, after the steps that it depends on. Other fields decide whether it runs, how many times, and for which items. This page shows each pattern with a small working example; the [YAML Specification](/writing-workflows/yaml-specification) lists every field.

## Pattern Map

```mermaid
flowchart LR
    extract --> clean_a & clean_b
    clean_a & clean_b --> merge
    merge --> route{route}
    route -->|valid| publish
    route -->|invalid| alert
```

`extract` runs first, `clean_a` and `clean_b` run in parallel, `merge` waits for both, and `route` sends the run to `publish` or `alert`.

| Pattern | Use it to | Field |
| --- | --- | --- |
| [Sequence](#run-steps-in-order) | Run a step after another | `depends`, or `type: chain` |
| [Parallel and fan-in](#run-steps-in-parallel) | Run independent steps at once, then join them | `depends: [a, b]` |
| [Condition](#conditions) | Run a step or a DAG only when a value matches or a command succeeds | `preconditions` |
| [Router](#router) | Pick the next steps from a value | `action: router.route` |
| [Foreach](#foreach) | Run a few steps once per item | `foreach` |
| [Child DAG per item](#dynamic-iteration) | Run a child workflow once per item | `parallel` with `dag.run` |
| [Continue on](#continue-on-skipped) | Keep going after a failure or a skip | `continue_on` |
| [Repeat](#repeat) | Run a step again while or until something holds | `repeat_policy` |

## Sequence and Parallel {#dependencies}

In the default `graph` type, a step starts once every step in its `depends` list has succeeded. Steps with no dependency between them run at the same time.

### Run Steps in Order

```yaml
working_dir: .
steps:
  - id: download
    run: curl -fsSL -o data.zip https://example.com/data.zip
  - id: extract
    run: unzip -o data.zip
    depends: download
  - id: load
    run: ./load.sh
    depends: extract
```

For a plain sequence, `type: chain` runs the steps in the order they are listed, with no `depends`. See [Workflow Basics](/writing-workflows/basics#shell-commands). The examples set `working_dir: .` so `./load.sh` and the other scripts resolve next to the DAG file; see [Working Directory](/writing-workflows/basics#working-directory).

### Run Steps in Parallel

```yaml
working_dir: .
steps:
  - id: extract
    run: ./extract.sh
  - id: clean_a
    run: ./clean.sh a
    depends: extract
  - id: clean_b
    run: ./clean.sh b
    depends: extract
  - id: merge
    run: ./merge.sh
    depends: [clean_a, clean_b]
```

`clean_a` and `clean_b` start together when `extract` succeeds. `merge` waits for both.

- A step that reads `${steps.<id>.outputs.<name>}` waits for that step, also without `depends`. `dagu validate -v` lists each dependency that Dagu adds this way.
- When a dependency fails or is skipped, the step does not run, unless [`continue_on`](#continue-on-skipped) lets it.
- To cap how many steps of a run execute at once, set [`max_active_steps`](/writing-workflows/execution-control#maximum-active-steps).

<a id="conditional-execution"></a>

## Conditions

`preconditions` lists conditions that Dagu checks before a step, or the whole DAG, starts. All of them must hold. Otherwise the step is skipped, and a skipped step does not fail the run.

Dagu checks the conditions of a step once, when its dependencies allow it to start, and not again for retries or repeats.

### Match a Value

```yaml
working_dir: .
params:
  - ENVIRONMENT: staging
steps:
  - id: deploy
    run: ./deploy.sh
    preconditions:
      - condition: "${params.ENVIRONMENT}"
        expected: production
```

With `expected`, `condition` is a value, not a command. `expected` has three forms:

| `expected` | Holds when |
| --- | --- |
| `production` | A line of the value equals the text exactly |
| `re:^release-[0-9]+$` | The Go regular expression matches a line of the value |
| `num:>=0.8` | The whole value is a number that satisfies the comparison. See [Compare Numbers](#numeric-comparison). |

`$()` and backticks in `condition` stay literal text. To compare the output of a command, use `eval`:

```yaml
working_dir: .
steps:
  - id: deploy
    run: ./deploy.sh
    preconditions:
      - eval: "$(git branch --show-current)"
        expected: main
```

### Run a Command Check

Without `expected`, `condition` runs as a command in the step's shell. Exit code 0 means the condition holds:

```yaml
working_dir: .
steps:
  - id: process
    run: ./process.sh /data/input.csv
    preconditions:
      - condition: "test -f /data/input.csv"
```

### Negate a Condition {#negated-conditions}

`negate: true` inverts the result. The step runs when the condition does not hold:

```yaml
working_dir: .
steps:
  - id: start_service
    run: ./start-service.sh
    preconditions:
      - condition: "pgrep -f my-service"
        negate: true          # start only when the service is not running
```

A condition that Dagu cannot evaluate, such as an `eval` command that fails, fails the step, also with `negate`.

### Fail Instead of Skip {#failing-on-unmet-conditions}

<a id="fail-instead-of-skip"></a>

To fail the run when a condition does not hold, check it in a step whose command exits with an error, and make the later steps depend on that step:

```yaml
working_dir: .
params:
  - mode: production
steps:
  - id: guard
    run: test "${params.mode}" = production
  - id: deploy
    depends: guard
    run: ./deploy.sh
```

With any other `mode`, `guard` fails and `deploy` does not start.

### Gate the Whole DAG {#dag-level-conditions}

Put `preconditions` at the top level to decide about the whole run. Dagu checks them before `handler_on.init` and before any step. It checks them again when the run is retried, and when it goes on after a wait for a person:

```yaml
working_dir: .
preconditions:
  - eval: "$(date +%u)"
    expected: "re:[1-5]"      # Monday to Friday
steps:
  - id: daily_job
    run: ./daily-job.sh
```

- **Not met:** no step runs and the run ends `aborted`. When a `dag.run` step started the run, that step ends `skipped`, or `failed` when it uses `parallel`.
- **Cannot be evaluated:** the run ends `failed`.

To skip a scheduled run when one already succeeded since the previous scheduled time, use [`skip_if_successful`](/writing-workflows/scheduling#skip-redundant-runs).

### Find Out Why a Step Was Skipped

The run log names each condition that is not met (`Condition was not met`) or cannot be evaluated (`Condition failed to evaluate`), with secret values masked.

## Router

`router.route` compares one value with several patterns, and runs the steps listed under every pattern that matches. Patterns use the same three forms as [`expected`](#match-a-value):

```yaml
working_dir: .
params:
  - ENVIRONMENT: staging
steps:
  - id: route
    action: router.route
    with:
      value: ${params.ENVIRONMENT}
      routes:
        production: [deploy_prod]
        "re:^(staging|dev)$": [deploy_preview]
        "re:.*": [notify]
  - id: deploy_prod
    run: ./deploy.sh prod
  - id: deploy_preview
    run: ./deploy.sh preview
  - id: notify
    run: echo "Deployed ${params.ENVIRONMENT}"
```

With `staging`, both `deploy_preview` and `notify` run, because every matching route runs. `deploy_prod` ends `skipped`.

- When no pattern matches, every listed step is skipped, and the run still succeeds.
- Steps after a skipped one are skipped too, unless they also depend on the router or on a step that ran after it. See [Steps After the Targets](/step-types/router#steps-after-the-targets).
- A router does not work in a `type: chain` DAG.

[Router](/step-types/router) has the rest of the rules, such as routes on numbers and one step under several routes. To route on a model's answer, pair it with [`decision.evaluate`](/step-types/decision).

## Foreach

`foreach` runs a list of steps once for each item, inside the same run. The steps under `foreach.steps` are its body. Use it for per-item work that does not need its own run history.

```mermaid
flowchart LR
    items["items: us, eu, ap"] --> us["check (us)"] & eu["check (eu)"] & ap["check (ap)"]
    us & eu & ap --> agg["REGION_STATUS<br/>aggregate JSON"]
```

```yaml
steps:
  - id: per_region
    foreach:
      items: [us, eu, ap]
      as: region
      max_concurrent: 2
      steps:
        - id: check
          run: printf 'status=ok-%s\n' "${foreach.region}" >> "$DAGU_OUTPUT_FILE"
          outputs:
            - name: status
      collect:
        status: ${steps.check.outputs.status}
    output: REGION_STATUS
```

Two items run at a time. `REGION_STATUS` holds a JSON object with `summary` (`total`, `succeeded`, `failed`), one `items` entry per item with its `index`, `key`, and `status`, and the `outputs` that `collect` copied from each successful item, in item order.

- **Item references.** Body steps read `${foreach.<as>}` (`${foreach.item}` by default), a top-level field with `${foreach.<as>.field}`, `${foreach.index}`, and `${foreach.key}`.
- **Items.** A YAML list, or a string that resolves to a JSON array. An empty list succeeds without running the body. At most 1,000 items.
- **Status.** When every item succeeds, the step succeeds. When some fail, it ends `partially_succeeded`, and the steps after it run. When every item fails, it fails.
- **Scope.** Body steps depend only on other body steps. Steps outside the body read the collected JSON, not the outputs of body steps.

| Field | Description |
| --- | --- |
| `items` | Required. The items, as described above. |
| `steps` | Required. The body: the steps to run for each item. |
| `as` | Name of the item under `foreach.`. Default: `item`. It cannot be `index` or `key`. |
| `key` | Expression for a unique, stable key per item. Default: the item's index. |
| `max_concurrent` | How many items run at once, `1` to `1000`. Default: `defaults.max_concurrent`, or else `10`. |
| `collect` | Values to copy from each successful item, as output names and expressions. |

## Child DAGs {#nested-workflows}

<a id="multiple-dags-in-one-file"></a>

A step can run another workflow, called its child DAG. `dag.run` waits for the child and takes its result; `dag.enqueue` queues the child as its own run and continues at once. The child can be a file of its own, or stand in the same file after `---`. See [Sub-DAGs](/writing-workflows/sub-dags) for parameters, outputs, and failure handling.

### One Child Run per Item {#dynamic-iteration}

`parallel` on a `dag.run` or `dag.enqueue` step starts one child run per item. `${ITEM}` is the current item:

```yaml
steps:
  - id: list_files
    run: printf 'files=a.csv,b.csv,c.csv\n' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: files
  - id: process_files
    action: dag.run
    with:
      dag: process-file
      params: "file=${ITEM}"
    parallel:
      items: ${steps.list_files.outputs.files}
      max_concurrent: 2
  - id: summarize
    depends: process_files
    action: js.run
    with:
      input: ${process_files.outputs}
      script: |
        return input.map((child) => child.ROWS);
---
name: process-file
params:
  - name: file
    default: ""
steps:
  - id: count
    run: wc -l < "${params.file}"
    output: ROWS
```

`${process_files.outputs}` is a JSON array of each successful child's outputs, in item order.

- **Items.** A list, a JSON array, or text split on commas, line breaks, and other separators; `parallel.separator` picks one. Between 1 and 1,000 items.
- **Status.** With `dag.run`, any failed child fails the step. With `dag.enqueue`, the step succeeds once every child is queued.
- **Foreach or parallel.** `foreach` keeps per-item work inline and light. `parallel` gives each item its own run, logs, and history, and can run them on distributed workers.

See [Run Children in Parallel](/writing-workflows/sub-dags#running-children-in-parallel) for object items, aggregate output, and limits.

## Continue After a Failure or Skip {#continue-on-skipped}

By default, when a step fails, the steps that depend on it end `aborted`, and the run fails. When a step is skipped, the steps that depend on it end `skipped`. `continue_on` lets them run:

```yaml
working_dir: .
steps:
  - id: enable_feature
    run: ./enable-feature.sh
    preconditions:
      - condition: "${FEATURE_FLAG}"
        expected: enabled
    continue_on: skipped
  - id: process
    run: ./process.sh        # runs whether or not enable_feature ran
    depends: enable_feature
```

Use `continue_on: failed` to go on after a failure. `continue_on` can also match only some exit codes or messages, and can record a failed step as succeeded. See [Continue On](/writing-workflows/continue-on).

## Repeat

`repeat_policy` runs a step again and again, for example to poll until a job is done. A condition, the exit code, or a `limit` ends the loop.

```mermaid
flowchart LR
    run[Run the step] --> check{Check}
    check -->|repeat| wait[Wait interval_sec]
    wait --> run
    check -->|stop or limit reached| done[Step ends]
```

```yaml
working_dir: .
steps:
  - id: wait_for_export
    run: ./export-status.sh
    output: EXPORT_STATUS
    repeat_policy:
      repeat: until
      condition: "${EXPORT_STATUS}"
      expected: done
      interval_sec: 30
      limit: 20
```

The step runs, then every 30 seconds, until the script prints `done` or it has run 20 times. The check happens after each execution, never before the first.

### While and Until {#repeat-until-mode}

`while` repeats while the check holds. `until` repeats until it holds. What Dagu checks depends on the fields that you set. The first row that applies counts:

| Policy sets | `while` repeats when | `until` repeats when |
| --- | --- | --- |
| `condition` and `expected` | The value matches | The value does not match |
| `condition` only | The command exits 0 | The command exits non-zero |
| `exit_code: [...]` | The step's exit code is in the list | The exit code is not in the list |
| None of these | The execution succeeded | The execution failed |

`expected` takes the same literal, `re:`, and `num:` forms as a precondition, so `expected: "num:<=10"` waits for a number to drop. A condition that cannot be evaluated stops the loop and fails the step. To poll an HTTP job, see [Poll an Asynchronous Job](/step-types/http#poll-an-asynchronous-job).

### Stop at a Limit {#fail-at-the-limit}

`limit` caps the total number of executions, counting the first. At the limit the step keeps the result of its last execution, so an `until` loop that never saw its condition can still succeed. `on_limit: fail` fails it instead:

```yaml
working_dir: .
steps:
  - id: wait_for_tests
    run: ./test-status.sh
    output: TEST_STATUS
    repeat_policy:
      repeat: until
      condition: "${TEST_STATUS}"
      expected: passed
      interval_sec: 60
      limit: 30
      on_limit: fail
  - id: open_pr
    depends: wait_for_tests
    run: ./open-pr.sh
```

After the 30th execution, the condition is checked once more. If it still does not hold, the step fails with `repeat limit 30 reached; condition not met` and `open_pr` does not run. `on_limit: fail` requires `repeat: until`, a `condition`, and a `limit`.

### Back Off Between Runs {#exponential-backoff-for-repeats}

`backoff` multiplies the wait after each execution, and `max_interval_sec` caps it:

```yaml
steps:
  - id: wait_for_port
    run: nc -z localhost 8080
    repeat_policy:
      repeat: until
      exit_code: [0]
      interval_sec: 2
      backoff: 2            # true means 2.0; any value must be above 1.0
      max_interval_sec: 60
      limit: 10
```

The wait after execution *n* is `interval_sec × backoff^n`, capped at `max_interval_sec`: here 4s, 8s, 16s, 32s, then 60s.

### Repeat Index {#repeat-index}

Each execution sees its zero-based index as `${context.step.repeat_index}` and as the environment variable `DAG_RUN_STEP_REPEAT_INDEX`:

```yaml
steps:
  - id: fetch_pages
    run: curl -fsS -o "page-${context.step.repeat_index}.json" "https://api.example.com/items?page=${context.step.repeat_index}"
    repeat_policy:
      repeat: while         # repeat while the fetch succeeds
      interval_sec: 1
      limit: 5              # pages 0 to 4
```

- Dagu fills in `run`, `script`, `with`, `stdin`, and step `env` again for every execution.
- `repeat_policy.condition` sees the index of the execution that has finished.
- `stdout`, `stderr`, `preconditions`, and the `repeat_policy` and `retry_policy` settings are filled in once, before the first execution, so they see `0`.
- A retry keeps the index of the execution it retries.

### Continuous Steps {#repeat-without-a-limit}

A step with a `repeat` mode and no `limit` is a continuous step. It repeats until its condition ends it or the run stops. Use it for a check that never ends, such as a health check every second:

```yaml
steps:
  - id: heartbeat
    run: curl -fsS --max-time 5 https://example.com/health
    repeat_policy:
      repeat: until
      condition: test -f /tmp/stop-heartbeat    # create this file to stop
      interval_sec: 1
```

When a `condition` decides the loop, a failed execution does not end it.

The **Continuous** tab in the Activity panel of the workflow page shows the availability over 24 hours, 7, 30, and 365 days, a chart of the executions that you can zoom, and the events. The [REST API](/web-ui/api) serves the same data under `/api/v1/dag-runs/{name}/{dagRunId}/steps/{stepName}/` as `samples`, `events`, and `availability`.

A continuous step keeps less than other steps, so that it does not fill the disk:

| Record | What is kept |
| --- | --- |
| Samples: start, duration, exit code, and the last stderr line of a failure | Per second for 24 hours, then a summary per minute for 7 days, per hour for 30 days, and per day forever |
| Events: start, stop, the first failure of an outage, recovery, and one failure per hour of a long outage | Forever |
| Log | At most four parts of 2 MiB. The last execution and failed executions stay as long as their part does. |
| Status of the run | Updated at most once a minute, and at once on a failure, recovery, stop, retry, or end of run |

- A run that crashes loses at most the last minute of samples.
- A run on a distributed worker has no samples.

### Stopping a Repeating Step

A run stopped between executions, while the step waits for `interval_sec` or checks its condition, cancels the next execution, and the step and the run end `aborted`. An execution already running can finish within the DAG's [cleanup time](/writing-workflows/execution-control#cleanup-timeout), and the step keeps that result.

### `repeat_policy` Fields {#repetition}

| Field | Description |
| --- | --- |
| `repeat` | `while` or `until`. `true` means `while`. |
| `condition` | A value (with `expected`) or a command to check after each execution |
| `expected` | Literal text, `re:` pattern, or `num:` comparison for `condition` |
| `exit_code` | Exit codes checked instead of a condition |
| `interval_sec` | Seconds to wait before the next execution. Default: `0`. |
| `limit` | Maximum executions, counting the first. Without it, the step is a [continuous step](#repeat-without-a-limit). |
| `on_limit` | `fail` fails an `until` loop that reaches `limit` with its condition unmet. Default: `succeed`. |
| `backoff` | Wait multiplier above `1.0`; `true` means `2.0` |
| `max_interval_sec` | Cap on the wait when `backoff` is set |

`interval_sec`, `limit`, and `max_interval_sec` accept a reference such as `${env.POLL_INTERVAL}` or `${params.limit}`. The value must be an integer when the step starts, or the step fails. These fields run no commands. To compute the number with a command, use a parameter with [`eval`](/writing-workflows/parameters#dynamic-defaults-with-eval) and reference the parameter.

To retry a failed step instead of repeating a successful one, use [`retry_policy`](/writing-workflows/durable-execution#step-retry-policy). A retry runs before the repeat decision.

## Compare Numbers {#numeric-comparison}

In `expected` and in router patterns, the prefix `num:` compares numbers instead of text, with `>`, `>=`, `<`, or `<=`. It needs no shell, so it works the same on Windows:

```yaml
steps:
  - id: score
    run: echo 0.87
    output: CONFIDENCE
  - id: auto_approve
    depends: score
    preconditions:
      - condition: "${CONFIDENCE}"
        expected: "num:>=0.8"
    run: echo "Confident enough to skip review"
```

- `10` is greater than `9`, and `0.90` is the same as `0.9`. Whitespace around the value does not matter.
- To ask for one exact value, use a literal `expected`. There is no operator for "equal".
- For a range, write two entries, such as `num:>0.1` and `num:<0.9`. Both must hold.
- The number can come from a reference, such as `num:>=${params.threshold}`. The reference must be the whole number: `num:>=0.${threshold}` is rejected.

::: warning A value that is not a number fails the step
When the comparison is false, the step is skipped. When the value is not one number, the step **fails**, so a wrong value never counts as an answer. This happens with an empty value, a value of several lines, or a reference without a value. A second condition does not prevent the failure, because Dagu checks every condition.
:::
