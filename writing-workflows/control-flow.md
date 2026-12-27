---
description: Order steps, run them in parallel, gate them with conditions, route on a value, iterate over items, and repeat a step until a condition holds.
---

# Control Flow

Steps run in the order their dependencies allow. Fields on a step decide whether it runs, how many times, and for which items. This page shows each pattern with a small working example; the [YAML Specification](/writing-workflows/yaml-specification) lists every field.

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
| [Condition](#conditions) | Run a step or a DAG only when a value matches | `preconditions` |
| [Router](#router) | Pick branches from a runtime value | `action: router.route` |
| [Foreach](#foreach) | Run inline steps once per item | `foreach` |
| [Child DAG per item](#dynamic-iteration) | Run a child workflow once per item | `parallel` with `dag.run` |
| [Repeat](#repeat) | Run a step again while or until something holds | `repeat_policy` |
| [Continue on](#continue-on-skipped) | Keep going after a failure or a skip | `continue_on` |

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

- **Inferred dependencies.** A step that reads `${steps.<id>.outputs.<name>}` depends on that step without listing it. `dagu validate -v` prints each inferred edge.
- **Failed or skipped dependency.** When a dependency fails, its dependents do not run and end `aborted`. When it is skipped, they end `skipped`. [`continue_on`](#continue-on-skipped) changes both.
- **Concurrency.** `max_active_steps` caps how many steps of a run execute at once. See [Execution Control](/writing-workflows/execution-control#maximum-active-steps).

<a id="conditional-execution"></a>

## Conditions

`preconditions` gate a step, or the whole DAG, before it starts. Every entry must hold. An unmet condition skips the step, and a skipped step does not fail the run.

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
| `num:>=0.8` | The whole value is a number that satisfies the comparison |

`$()` and backticks in `condition` stay literal text. To compute the value with a command, use `eval`:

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

A step's preconditions are checked once, when its dependencies allow it to start, and not again for retries or repeats.

### Compare Numbers {#numeric-comparison}

The `num:` prefix compares numbers instead of text, with `>`, `>=`, `<`, or `<=`. It needs no shell, so it works the same on Windows:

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

- **Both sides are numbers.** `0.9` is greater than `0.45`, though the text `"0.9"` sorts after `"0.45"`. Surrounding whitespace is ignored; a multi-line value is never a number.
- **No equality operator.** Use a literal `expected` for an exact match.
- **Threshold from a variable.** `num:>=${params.threshold}` works when the reference is the whole number. `num:>=0.${threshold}` is rejected.
- **Ranges.** Two entries combine with AND: `num:>0.1` and `num:<0.9` together gate the middle band.

::: warning A non-numeric value fails the step
A comparison that does not hold skips the step. A value that is not a number at all, such as empty text or an unresolved reference, is an evaluation error and **fails** the step, so a numeric gate never lets work through unchecked. Guard a value that may be missing with an earlier precondition.
:::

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

`negate` never turns an evaluation error into a pass.

### Fail Instead of Skip {#failing-on-unmet-conditions}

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

Top-level `preconditions` are checked once per run attempt, before `handler_on.init` and before any step:

```yaml
working_dir: .
preconditions:
  - eval: "$(date +%u)"
    expected: "re:[1-5]"      # Monday to Friday
steps:
  - id: daily_job
    run: ./daily-job.sh
```

- **Not met:** no step runs and the run ends `aborted`. When the DAG is a child of a `dag.run` step, that step ends `skipped`.
- **Evaluation error:** the run ends `failed`.

To skip a scheduled run when one already succeeded since the previous slot, use [`skip_if_successful`](/writing-workflows/scheduling#skip-redundant-runs).

### Fail Instead of Skip

An unmet precondition skips the step and the run can still succeed. To fail the run when a condition does not hold, use a guard step whose command exits non-zero:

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

The run log names each condition that is not met (`Condition was not met`) or cannot be evaluated (`Condition failed to evaluate`), with secret values masked.

## Router

`router.route` resolves a value once and runs the target steps of every route whose pattern matches. Patterns use the same three forms as `expected`:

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

- **No match** skips every target, and the run still succeeds.
- **Steps after a skipped target** are skipped too, unless they also depend on the router or on a step that ran after it. See [Steps After the Targets](/step-types/router#steps-after-the-targets).
- **One step under several routes** runs once when any of them matches.
- **`num:` routes** fail the router, and run no target, when the value is not a number.
- **Graph only.** Router steps need `type: graph`, the default.

See [Router](/step-types/router) for route dependencies, numeric routes, and the router's log output. To route on a model's answer, pair it with [`decision.evaluate`](/step-types/decision).

## Foreach

`foreach` runs an inline list of body steps once for each item, inside the same run. Use it for per-item work that does not need its own run history.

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
- **Status.** Every item succeeds: the step succeeds. Some fail: it is `partially_succeeded` and its dependents run. Every item fails: it fails.
- **Scope.** Body steps depend only on other body steps. Later top-level steps read the aggregate, not body outputs.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `items` | Yes | - | A list, or a reference that resolves to a JSON array |
| `steps` | Yes | - | Body steps run for each item |
| `as` | No | `item` | Name of the item under `foreach.`; cannot be `index` or `key` |
| `key` | No | Item index | Expression for a unique, stable key per item |
| `max_concurrent` | No | `defaults.max_concurrent`, else `10` | Item bodies running at once, `1` to `1000` |
| `collect` | No | - | Output names mapped to expressions copied from each successful item |

## Child DAGs {#nested-workflows}

A step can run another workflow. `dag.run` waits for the child and takes its result; `dag.enqueue` queues the child as its own run and continues at once. See [Sub-DAGs](/writing-workflows/sub-dags) for parameters, outputs, and failure handling.

### Multiple DAGs in One File

Separate DAGs with `---` and call the others by name:

```yaml
steps:
  - id: daily
    action: dag.run
    with:
      dag: data-processor
      params: "type=daily"
---
name: data-processor
params:
  - name: type
    default: batch
steps:
  - id: process
    run: echo "Processing ${params.type} data"
```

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

See [Running Children in Parallel](/writing-workflows/sub-dags#running-children-in-parallel) for object items, aggregate output, and limits.

## Repeat

`repeat_policy` runs a step again after each execution until its mode, its condition, or its `limit` ends the loop.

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

`while` repeats while the check holds. `until` repeats until it holds. The check is the first of these the policy sets:

| Policy sets | `while` repeats when | `until` repeats when |
| --- | --- | --- |
| `condition` and `expected` | The value matches | The value does not match |
| `condition` only | The command exits 0 | The command exits non-zero |
| `exit_code: [...]` | The step's exit code is in the list | The exit code is not in the list |
| Neither | The execution succeeded | The execution failed |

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

`run`, `script`, `with`, `stdin`, and step `env` resolve again for every execution. `repeat_policy.condition` sees the index of the execution that just finished. `stdout`, `stderr`, `preconditions`, and the `repeat_policy` and `retry_policy` settings resolve once, before the first execution, so they see `0`. A retry keeps the index of the execution it retries.

### Continuous Steps {#repeat-without-a-limit}

A step with a `repeat` mode and no `limit` is a continuous step. It repeats until its condition ends it or the run stops, and is built to run a check every second for years:

```yaml
steps:
  - id: heartbeat
    run: curl -fsS --max-time 5 https://example.com/health
    repeat_policy:
      repeat: until
      condition: test -f /tmp/stop-heartbeat    # create this file to stop
      interval_sec: 1
```

A failed check does not end the loop when a `condition` decides it. To bound disk and memory, a continuous step records differently:

| Record | What is kept |
| --- | --- |
| Samples | Start, duration, exit code, and the last stderr line of a failure. Per second for 24 hours, then per-minute summaries for 7 days, per-hour for 30 days, per-day forever. |
| Events | Start, stop, the first failure of each outage, recovery, and a failure event every hour of a long outage. Never expire. |
| Log | At most four 2 MiB segments. The last execution and failed executions are kept while their segment is. |
| Status | Written at most once a minute, and at once on a failure, recovery, stop, retry, or end of run. |

The **Continuous** tab of the workflow page's Activity panel shows availability over 24 hours, 7, 30, and 365 days, a zoomable chart of executions, and the events. The [REST API](/web-ui/api) serves the same data under `/api/v1/dag-runs/{name}/{dagRunId}/steps/{stepName}/` as `samples`, `events`, and `availability`. A run that crashes loses at most the last minute of samples. Samples are kept in the run's local record, so a run executed on a distributed worker has none.

### Stopping a Repeating Step

A run stopped between executions, while the step waits for `interval_sec` or checks its condition, cancels the next execution, and the step and the run end `aborted`. An execution already running can finish within the DAG's [cleanup time](/writing-workflows/execution-control#cleanup-timeout), and the step keeps that result.

### `repeat_policy` Fields {#repetition}

| Field | Default | Description |
| --- | --- | --- |
| `repeat` | - | `while` or `until`. `true` means `while`. |
| `condition` | - | A value (with `expected`) or a command to check after each execution |
| `expected` | - | Literal text, `re:` pattern, or `num:` comparison for `condition` |
| `exit_code` | - | Exit codes checked instead of a condition |
| `interval_sec` | `0` | Seconds to wait before the next execution |
| `limit` | No limit | Maximum executions, counting the first. No limit makes a [continuous step](#repeat-without-a-limit). |
| `on_limit` | `succeed` | `fail` fails an `until` loop that reaches `limit` with its condition unmet |
| `backoff` | - | Wait multiplier above `1.0`; `true` means `2.0` |
| `max_interval_sec` | - | Cap on the wait when `backoff` is set |

`interval_sec`, `limit`, and `max_interval_sec` accept a reference such as `${env.POLL_INTERVAL}` or `${params.limit}`. It must resolve to an integer when the step starts, or the step fails. Command substitution does not run there; compute the value in a param `eval` and reference the param.

To retry a failed step instead of repeating a successful one, use [`retry_policy`](/writing-workflows/durable-execution#step-retry-policy). A retry runs before the repeat decision.

## Continue After a Failure or Skip {#continue-on-skipped}

By default, the dependents of a failed step end `aborted` and the run fails. The dependents of a skipped step end `skipped`. `continue_on` lets them run:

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

| `continue_on` | Dependents run when the step |
| --- | --- |
| `failed` | Fails |
| `skipped` | Is skipped by its preconditions |
| `exit_code: [1, 2]` | Fails with one of these exit codes |
| `output: ["WARN", "re:^SKIP"]` | Fails and printed a matching line on stdout |
| `mark_success: true` | (With another setting) is also recorded as succeeded |

See [Continue On](/writing-workflows/continue-on) for the matching rules and how `continue_on` interacts with retries and handlers.
