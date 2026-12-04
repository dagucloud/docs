---
description: Workflow test examples for dagu test, covering real steps, stdout, failure handlers, retries, parameters, routing, sub-DAGs, continue_on, and schedule dates.
---

# Testing Examples

Each example is a DAG and its test file. Save both in `workflows/` and run `dagu test workflows/`. [Workflow Tests](/writing-workflows/workflow-tests) explains how tests work.

Every test file starts with `default_mock: {}`. It mocks each step that a case does not name, so the scripts the DAG calls do not have to exist, and a step added later does not break the tests. Steps listed under `real` run for real. Most assertions check only the part of a command, body, or log that the case is about, so they keep passing when the rest changes.

| Example | Field |
| --- | --- |
| [Run a step for real](#run-a-step-for-real) | `real`, `called_with` |
| [Check what a step prints](#check-what-a-step-prints) | `stdout` |
| [Alert when the build fails](#alert-when-the-build-fails) | `handler_on.failure` |
| [Succeed after retries](#succeed-after-retries) | `results`, `attempts` |
| [Tag only production releases](#tag-only-production-releases) | `params`, `called_with.run` |
| [Route on a step's output](#route-on-a-step-s-output) | `router.route` |
| [Mock a sub-DAG](#mock-a-sub-dag) | `dag.run` |
| [Continue after an optional step fails](#continue-after-an-optional-step-fails) | `continue_on` |
| [Load the previous day](#load-the-previous-day) | `scheduled_at` |

## Run a Step for Real {#run-a-step-for-real}

Test the script that totals the day's orders, with the fetch and the post mocked.

```yaml
# workflows/sales.yaml
steps:
  - id: fetch
    run: curl -fsS https://api.example.com/orders/today
    output: ORDERS
  - id: total
    depends: fetch
    action: js.run
    with:
      input: ${ORDERS}
      script: |
        return input.reduce((sum, order) => sum + order.amount, 0);
    output: TOTAL
  - id: post
    depends: total
    action: http.request
    with:
      method: POST
      url: https://hooks.example.com/sales
      body: '{"total": ${TOTAL}}'
```

```yaml
# workflows/sales.test.yaml
real: [total]
default_mock: {}
mocks:
  fetch:
    stdout: '[{"amount": 120}, {"amount": 80}]'
cases:
  - name: posts the day's total
    expect:
      steps:
        post:
          called_with:
            with:
              body:
                total: 200
  - name: a day without orders posts zero
    mocks:
      fetch:
        stdout: '[]'
    expect:
      status: succeeded
      steps:
        post:
          called_with:
            with:
              body:
                total: 0
```

```text
$ dagu test workflows/sales.yaml
PASS   workflows/sales.test.yaml: posts the day's total  0.20s
PASS   workflows/sales.test.yaml: a day without orders posts zero  0.20s

Cases: 2 passed
```

`total` runs its real script on the mocked orders. `fetch` and `post` are mocked, so no request is sent. The mocked `stdout` of `fetch` becomes `ORDERS`. A map under `body` reads the body as JSON and checks only the keys it lists, so the test keeps passing when the body gains a field. Remove the initial `0` from `reduce` and both cases fail. See [Steps That Run for Real](/writing-workflows/workflow-tests#steps-that-run-for-real).

## Check What a Step Prints {#check-what-a-step-prints}

Test the line a step prints from an earlier step's output.

```yaml
# workflows/summary.yaml
steps:
  - id: count
    run: ./count.sh
    outputs:
      - name: files
  - id: summary
    depends: count
    run: echo "${steps.count.outputs.files} files changed"
```

```yaml
# workflows/summary.test.yaml
real: [summary]
default_mock: {}
mocks:
  count:
    outputs:
      files: "3"
cases:
  - name: the summary reports the count
    expect:
      steps:
        summary:
          stdout:
            contains: 3 files changed
```

`summary` runs for real on the mocked count. `stdout` takes `contains`, `matches`, or both, so the test keeps passing when the step prints more lines. A mocked step prints only the `stdout` of its mock, so check the stdout of steps that run for real. See [Assertions](/writing-workflows/workflow-test-reference#assertions).

## Alert When the Build Fails {#alert-when-the-build-fails}

Test that the failure handler runs only when the build fails.

```yaml
# workflows/build.yaml
steps:
  - id: build
    run: make build
handler_on:
  failure:
    run: ./notify.sh "build failed"
```

```yaml
# workflows/build.test.yaml
default_mock: {}
cases:
  - name: a passing build sends no alert
    expect:
      status: succeeded
      steps:
        handler_on.failure: not_started
  - name: a failed build sends an alert
    mocks:
      build:
        exit_code: 1
    expect:
      status: failed
      steps:
        handler_on.failure: succeeded
```

`default_mock: {}` mocks the build and the failure handler. A case checks the handler by its key, `handler_on.failure`, and `not_started` means it never ran. See [Step Keys](/writing-workflows/workflow-test-reference#step-keys).

## Succeed After Retries {#succeed-after-retries}

Test that a flaky fetch succeeds within its retries and fails once they run out.

```yaml
# workflows/fetch.yaml
steps:
  - id: fetch
    run: curl -fsS https://api.example.com/data
    retry_policy:
      limit: 3
      interval_sec: 30
```

```yaml
# workflows/fetch.test.yaml
default_mock: {}
cases:
  - name: succeeds on the third try
    mocks:
      fetch:
        results:
          - exit_code: 1
          - exit_code: 1
          - exit_code: 0
    expect:
      steps:
        fetch:
          status: succeeded
          attempts: 3
  - name: fails after three retries
    mocks:
      fetch:
        exit_code: 1
    expect:
      status: failed
      steps:
        fetch:
          attempts: 4
```

`results` gives each attempt its result in turn. The test does not wait 30 seconds between retries. `limit: 3` allows three retries, so a step that keeps failing runs four times. See [Results per Execution](/writing-workflows/workflow-tests#results-per-execution).

## Tag Only Production Releases {#tag-only-production-releases}

Test that only a `prod` run tags the release.

```yaml
# workflows/deploy.yaml
params:
  - name: env
    default: staging
steps:
  - id: deploy
    run: ./deploy.sh ${params.env}
  - id: tag_release
    depends: deploy
    preconditions:
      - condition: ${params.env}
        expected: prod
    run: git tag release
```

```yaml
# workflows/deploy.test.yaml
default_mock: {}
cases:
  - name: staging skips the release tag
    expect:
      steps:
        tag_release: skipped
  - name: prod tags the release
    params:
      env: prod
    expect:
      steps:
        deploy:
          called_with:
            run: ./deploy.sh prod
        tag_release: succeeded
```

A case sets its own `params`. The precondition compares values, so it is checked as in a real run. `called_with` compares the whole command `deploy` would have run, because all of it matters here: `contains: prod` would also pass `./deploy.sh preprod`. See [What a Step Was Called With](/writing-workflows/workflow-tests#what-a-step-was-called-with).

## Route on a Step's Output {#route-on-a-step-s-output}

Test that each severity reaches the right step.

```yaml
# workflows/triage.yaml
steps:
  - id: check
    run: ./check.sh
    outputs:
      - name: severity
  - id: route
    depends: check
    action: router.route
    with:
      value: ${steps.check.outputs.severity}
      routes:
        "high": [page_oncall]
        "low": [open_ticket]
  - id: page_oncall
    run: ./page.sh
  - id: open_ticket
    run: ./ticket.sh
```

```yaml
# workflows/triage.test.yaml
default_mock: {}
cases:
  - name: high severity pages on-call
    mocks:
      check:
        outputs:
          severity: high
    expect:
      steps:
        page_oncall: succeeded
        open_ticket: skipped
  - name: low severity opens a ticket
    mocks:
      check:
        outputs:
          severity: low
    expect:
      steps:
        page_oncall: skipped
        open_ticket: succeeded
```

The router has no side effects, so it runs for real on the mocked `severity` and needs no mock. A step the router does not pick ends `skipped`. See [Steps That Run for Real](/writing-workflows/workflow-tests#steps-that-run-for-real).

## Mock a Sub-DAG {#mock-a-sub-dag}

Test what a parent passes to its child DAG, and what happens when the child fails.

```yaml
# workflows/nightly.yaml
params:
  - name: date
    required: true
steps:
  - id: etl
    action: dag.run
    with:
      dag: etl
      params:
        date: ${params.date}
  - id: report
    depends: etl
    run: ./report.sh
```

```yaml
# workflows/nightly.test.yaml
params:
  date: 2026-12-01
default_mock: {}
cases:
  - name: passes the date to the ETL run
    expect:
      steps:
        etl:
          called_with:
            with:
              params:
                date: 2026-12-01
        report: succeeded
  - name: a failed ETL run stops the report
    mocks:
      etl:
        exit_code: 1
    expect:
      status: failed
      steps:
        report: aborted
```

The default mock replaces the child run, so the `etl` DAG does not run and does not have to exist. `called_with` checks the params the child would have received. When `etl` fails, `report` never starts and ends `aborted`. See [Sub-DAG, Parallel, and Foreach Steps](/writing-workflows/workflow-tests#sub-dag-parallel-and-foreach-steps).

## Continue After an Optional Step Fails {#continue-after-an-optional-step-fails}

Test that a failed cache clear does not stop the backup.

```yaml
# workflows/cleanup.yaml
steps:
  - id: clear_cache
    run: ./clear-cache.sh
    continue_on: failed
  - id: backup
    depends: clear_cache
    run: ./backup.sh
```

```yaml
# workflows/cleanup.test.yaml
default_mock: {}
cases:
  - name: a failed cache clear does not stop the backup
    mocks:
      clear_cache:
        exit_code: 1
    expect:
      status: partially_succeeded
      steps:
        clear_cache: failed
        backup: succeeded
```

A mocked step keeps its `continue_on`. The run ends `partially_succeeded` because one step failed. See [Mocks](/writing-workflows/workflow-tests#mocks).

## Load the Previous Day {#load-the-previous-day}

Test that each scheduled run loads the day before its slot.

```yaml
# workflows/daily-load.yaml
schedule: "0 2 * * *"
dates:
  yesterday: -1d
steps:
  - id: load
    run: ./load.sh ${dates.yesterday}
```

```yaml
# workflows/daily-load.test.yaml
default_mock: {}
cases:
  - name: the March 1 run loads February 28
    scheduled_at: 2026-03-01
    expect:
      steps:
        load:
          called_with:
            run:
              contains: 2026-02-28
```

`scheduled_at` runs the case as the run of the March 1 slot. `contains` checks only the date, so the test keeps passing when `load.sh` gains a flag. Add a case for each date the schedule must get right, such as the first day of a month or a year. See [Cases](/writing-workflows/workflow-test-reference#cases).
