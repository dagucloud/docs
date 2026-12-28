---
description: Test a DAG with dagu test. Mock the steps with side effects, run the steps you want to check, and assert statuses, outputs, logs, and calls.
---

# Workflow Tests

A workflow test runs a DAG with its side effects replaced and checks how the run ends. The test file sits beside the DAG. Steps you list under `real` run for real. Every other step that would reach the outside world, such as a deploy, an API call, or a mail, returns a scripted result instead. Each case asserts the run status, step statuses, outputs, logs, and the values a step was called with.

```mermaid
flowchart LR
  case["test case"] --> handled{"every side effect<br>mocked or real?"}
  handled -->|no| error["ERROR, with a fix to paste"]
  handled -->|yes| run["run the DAG"]
  run --> expect{"expect holds?"}
  expect -->|yes| pass["PASS"]
  expect -->|no| fail["FAIL"]
```

`dagu test` runs each case through the same runner as `dagu start`. Dependencies, preconditions, routing, retries, `continue_on`, handlers, and status propagation behave as in a real run, and the DAG needs no change. A forgotten mock never reaches a real system: the case is reported invalid and nothing runs.

This page shows how to write and run tests. The [Workflow Test Reference](/writing-workflows/workflow-test-reference) lists every field, error, and report format. [Testing Examples](/writing-workflows/examples/testing) has complete tests for retries, handlers, routing, and sub-DAGs.

## Quick Start

A DAG and its test file, side by side:

::: code-group

```yaml [workflows/release.yaml]
steps:
  - id: build
    run: ./build.sh
    outputs:
      - name: image_tag

  - id: check
    run: echo "${steps.build.outputs.image_tag}" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$'

  - id: deploy
    depends: check
    run: ./deploy.sh "${steps.build.outputs.image_tag}"
```

```yaml [workflows/release.test.yaml]
real: [check]
default_mock: {}
mocks:
  build:
    outputs:
      image_tag: v1.2.3
cases:
  - name: deploys the built image
    expect:
      status: succeeded
      steps:
        deploy:
          called_with:
            run: ./deploy.sh "v1.2.3"
  - name: a tag that is not a version stops the deploy
    mocks:
      build:
        outputs:
          image_tag: latest
    expect:
      status: failed
      steps:
        check: failed
        deploy: aborted
```

:::

```bash
dagu test workflows/
```

```text
PASS   workflows/release.test.yaml: deploys the built image  0.42s
PASS   workflows/release.test.yaml: a tag that is not a version stops the deploy  0.36s

Cases: 2 passed
```

- `check` is under `real`, so its `grep` runs.
- `build` is mocked with the tag it publishes. `default_mock: {}` mocks every other step, here `deploy`. Neither `build.sh` nor `deploy.sh` runs.
- The first case checks the exact command `deploy` would have run.
- In the second case, the real `check` rejects `latest` and fails, so `deploy` ends `aborted`.

## Where Test Files Live {#where-test-files-live}

A test file ends in `.test.yaml` or `.test.yml` and sits beside the DAG it tests:

```text
workflows/
  release.yaml
  release.test.yaml        # tests release.yaml
  etl/
    daily.yaml
    daily.test.yaml        # tests etl/daily.yaml
```

- `release.test.yaml` tests `release.yaml`, or `release.yml` when there is no `release.yaml`.
- Set `dag` to test another file. A relative path resolves from the test file's directory.
- Keep one test file per DAG. Its scenarios are its `cases`.

### Test Files Are Not DAGs

DAG discovery skips every `*.test.yaml` and `*.test.yml` file, so the DAG list and the scheduler never see one, and `dagu start release.test` fails with a pointer to `dagu test`. A DAG that already has such a name stops running on its schedule. Rename it, for example from `smoke.test.yaml` to `smoke-test.yaml`. The server logs a warning at startup for such a file, and `dagu test` reports it as an invalid test file. See [Upgrades](/server-admin/upgrades#upgrading-from-2-27-0-or-earlier).

## Run Tests {#running-tests}

| Argument | Runs |
| --- | --- |
| A test file | That file. |
| A DAG file, such as `release.yaml` | The test files beside it. |
| A DAG name, such as `release` | The test files beside that DAG in the DAGs directory. |
| A directory | Every test file under it, and a load check of every DAG in it. |
| Nothing | The DAGs directory of the [namespace](/web-ui/namespaces#choose-a-namespace), as a directory argument. |

```bash
dagu test workflows/release.test.yaml         # one test file
dagu test --run 'failed build' workflows/     # cases whose name matches an RE2 expression
dagu test --timeout 30s workflows/            # fail a case after 30s (default 5m)
dagu test -v workflows/                       # also list default mocks, auto-approvals, notifications
dagu test --keep workflows/                   # keep each case directory and print its path
dagu test --format junit workflows/           # JUnit XML for CI (or json)
```

Test files run one at a time, and so do the cases in each file. Each case runs in its own temporary directory with its own run history and logs; the configured data directory is not touched. See [What Changes Under Test](/writing-workflows/workflow-test-reference#what-changes-under-test) and the [CLI Reference](/getting-started/cli#test).

### DAGs Without Tests {#dags-without-tests}

A directory argument also loads every DAG in it that has no test file, as `dagu start` would, without running any step. One command in CI therefore catches a DAG that no longer loads:

```text
PASS   workflows/release.test.yaml: deploys the built image  0.55s
PASS   workflows/release.test.yaml: a tag that is not a version stops the deploy  0.35s
ERROR  workflows/cleanup.yaml: DAG does not load
       Step "prune": unknown field "depnds". Did you mean "depends"?

Cases: 2 passed
DAGs: 1 does not load, 1 has no tests
```

- The checked DAGs are the ones the server loads from that directory, by the `dag_discovery` settings. Other YAML, such as Kubernetes manifests in a subfolder, is not checked.
- Child DAGs called by a fixed name through `dag.run`, `dag.enqueue`, or `parallel` are checked too.
- A DAG file or DAG name argument runs only that DAG's tests.

### Reading the Report {#reading-the-report}

Each case gets one line, `PASS`, `FAIL`, or `ERROR` for an invalid case, with the details indented below it. If the second quick-start case expected `deploy: skipped`:

```text
PASS   workflows/release.test.yaml: deploys the built image  0.42s
FAIL   workflows/release.test.yaml: a tag that is not a version skips the deploy  0.28s
       Step "deploy": expected status skipped, got aborted.

Cases: 1 passed, 1 failed
```

A failed case lists every failed assertion, not only the first. An invalid case lists its errors and a [fix to paste](#the-fix-ready-to-paste).

## Write a Test File {#writing-a-test-file}

Fields at the top apply to every case. A case can set its own `params`, `env`, `mocks`, `real`, and `default_mock`, plus `trigger`, `scheduled_at`, and `precondition`. Each case needs a unique `name` and an `expect`:

```yaml
dag: deploy.yaml              # default: the DAG beside this file
params: { env: staging }      # run parameters
env: { REGION: eu-west-1 }    # DAG env entries
secrets: { API_TOKEN: fake }  # only when a step runs for real
real: [check]                 # steps that run for real
default_mock: {}              # mock for every other step
mocks:                        # scripted results, by step key
  build: { outputs: { image_tag: v1.2.3 } }

cases:
  - name: a failed build stops the deploy
    params: { env: prod }     # merged over the file's params
    mocks:                    # replaces the file's mock per step
      build: { exit_code: 1 }
    trigger: scheduler        # see the reference for more
    expect:
      status: failed
      steps:
        deploy: aborted
```

A case's `params` and `env` merge over the file's by name, its `mocks` replace the file's mock of each step they name, and its `real` adds to the file's.

`mocks`, `real`, and `expect.steps` name a step by its `id` or `name`, and a lifecycle handler as `handler_on.<event>`, such as `handler_on.failure`. A key that names no step makes the case invalid. See [The Test File](/writing-workflows/workflow-test-reference#the-test-file) for every field.

## Steps That Run for Real {#steps-that-run-for-real}

Each step in a case is handled one of these ways:

| Step | In the case |
| --- | --- |
| Listed under `real` | Runs its real action, as in `dagu start`. |
| A `router.route`, `outputs.write`, `log.write`, or `noop` step | Runs for real without a line in `real`. These read only their inputs. |
| Named under `mocks` | Returns the mock's scripted result. |
| Any other step, with `default_mock` set | Takes the default mock. |
| Any other step | The case is invalid, and nothing runs. |

Put a step under `real` when the case should check its own logic, such as a script that validates or transforms a value. Mock the steps that reach a system outside the test.

- A real step runs in the DAG's `working_dir`, or in a fresh run directory inside the case directory, and reads the host, such as the tools on `PATH`.
- A real step's outputs, stdout, and stderr are the ones it produces, so assertions on them check its own work.
- A case with a real step needs a value for every DAG secret. See [Secrets](#secrets).
- A [`js.run`](/step-types/js) step needs a line in `real`. Its script runs in Dagu's sandbox, with no network, filesystem, or environment access.
- A real `dag.run` or `parallel` step runs its child DAG, and the child takes no mocks. Mock the parent step when the child has side effects.

## Mocks {#mocks}

A mock scripts what a step's action returns: `exit_code`, `stdout`, `stderr`, `outputs`, and `condition` for a repeat condition. `{}` is a valid mock that succeeds with exit code 0 and no output.

A mocked step keeps everything around its action. Retries read its exit code, `continue_on` and status propagation apply, `output: VAR` captures its stdout, and its `env`, `with`, and `run` resolve as in a real run. It starts no process, opens no connection, and reads no file.

### Results per Execution {#results-per-execution}

`results` scripts each execution in turn. The first attempt takes the first result, each retry or repeat takes the next, and the last result repeats after that:

::: code-group

```yaml [workflows/poll.yaml]
steps:
  - id: poll
    run: ./poll.sh
    repeat_policy:
      repeat: while
      condition: test -f pending.flag
      interval_sec: 30
      limit: 10
```

```yaml [workflows/poll.test.yaml]
cases:
  - name: polls until nothing is pending
    mocks:
      poll:
        results:
          - condition: met
          - condition: met
          - condition: not_met
    expect:
      steps:
        poll:
          status: succeeded
          attempts: 3
```

:::

`condition` decides the repeat check after each execution, so `test -f pending.flag` never runs. The case finishes at once: tests do not wait for repeat or retry intervals. A mock sets either `results` or inline result fields, not both.

### Mocked Outputs

A step that declares outputs, through `outputs`, `output_schema`, `stdout.outputs`, object-form `output`, or its action, must get every declared output from a successful mock, and no other name. A `type: json` output takes any YAML value. See [Mocked Outputs](/writing-workflows/workflow-test-reference#mocked-outputs).

### The Default Mock {#the-default-mock}

Start every test file with `default_mock: {}`. It mocks every step that needs a mock and that `mocks` and `real` do not name, so a step added to the DAG later does not break every case. It never runs anything real.

```text
$ dagu test -v workflows/
PASS   workflows/release.test.yaml: every step succeeds by default  0.22s
       Default mock: build, check, deploy.

Cases: 1 passed
```

- `-v` lists the steps it replaced, so unscripted steps stay visible.
- It sets no outputs. A declared output is published as an empty string.
- A step precondition that runs a command still needs `precondition` in a mock or in `default_mock`.
- It does not handle DAG-level preconditions, `params[].eval`, or secrets. The [fix](#the-fix-ready-to-paste) shows what they need.

### Preconditions

A precondition that compares values, such as `${steps.plan.outputs.risk}` against `expected`, evaluates as in a real run. A precondition that runs a command is decided by the test instead:

::: code-group

```yaml [workflows/migrate.yaml]
preconditions:
  - condition: test -f /etc/release.lock
    negate: true
steps:
  - id: migrate
    preconditions:
      - condition: test -f migrations/pending
    run: ./migrate.sh
  - id: notify
    depends: migrate
    run: ./notify.sh
```

```yaml [workflows/migrate.test.yaml]
default_mock: {}
mocks:
  migrate:
    precondition: not_met
cases:
  - name: nothing pending skips the migration
    precondition: met
    expect:
      status: succeeded
      steps:
        migrate: skipped
        notify: skipped
  - name: a release lock aborts the run
    precondition: not_met
    expect:
      status: aborted
      steps:
        migrate: not_started
```

:::

- `precondition` in a step's mock decides that step's command checks, after `negate`. `not_met` skips the step.
- `precondition` in a case decides the DAG-level command checks. `not_met` aborts the run before any step starts.

### Steps That Wait for a Person

An `approval` gate or a `human.task` step waits as in a real run: the run reaches `waiting` and `handler_on.wait` runs. The test then settles the wait, and nothing waits for a person.

- A wait that needs no values is approved automatically. `-v` lists it under `Approved automatically`.
- A wait that needs values, such as an `approval` with `required` inputs, takes `review` in the step's mock.

::: code-group

```yaml [workflows/gate.yaml]
steps:
  - id: release
    run: ./release.sh
    approval:
      prompt: Ship it?
  - id: announce
    depends: release
    run: ./announce.sh
    approval:
      prompt: Announce it?
      input: [channel]
      required: [channel]
```

```yaml [workflows/gate.test.yaml]
default_mock: {}
mocks:
  announce:
    review:
      decision: approve
      values:
        channel: releases
cases:
  - name: an approved release is announced
    expect:
      status: succeeded
      steps:
        announce: succeeded
  - name: a rejected release ends the run
    mocks:
      release:
        review:
          decision: reject
    expect:
      status: rejected
      steps:
        release: rejected
        announce: not_started
```

:::

`reject` ends an approval step and the run as `rejected`. A `human.task` takes only `approve`, and its `values` must pass its form. See [Approval Gates](/writing-workflows/approval) and [Human Tasks](/writing-workflows/human-tasks).

### Sub-DAG, Parallel, and Foreach Steps {#sub-dag-parallel-and-foreach-steps}

- A mock of a `dag.run`, `dag.enqueue`, or `parallel` step replaces its child runs. No child starts or is queued, and the mock's result and `outputs` become the step's.
- A mock of a `foreach` step replaces the whole loop. Body steps take no mock of their own, and `real` cannot list a `foreach` step.
- A `foreach` whose body steps are all side-effect free runs for real over items from mocked upstream outputs.

## Assertions {#assertions}

`expect` needs at least one assertion. A step without an entry is not checked. A case passes when the run finishes and every assertion holds.

| Assertion | Checks |
| --- | --- |
| `status` | Run status: `succeeded`, `failed`, `aborted`, `partially_succeeded`, or `rejected`. |
| `attempts` | Run attempts, counting a DAG-level `retry_policy`. |
| `steps.<key>: <status>` | A step status, including `skipped` and `not_started`. |
| `steps.<key>.attempts` | Executions of the step, counting retries and repeats. |
| `steps.<key>.outputs` | Published outputs. A map checks only the keys it lists. |
| `steps.<key>.stdout`, `.stderr` | `contains` text, `matches` an RE2 expression, or both. |
| `steps.<key>.called_with` | The resolved `run`, `with` inputs, or `env` of the step. See [below](#what-a-step-was-called-with). |
| `notifications` | Mails the run would have sent. `[]` asserts none. |

::: code-group

```yaml [workflows/report.yaml]
mail_on:
  failure: true
error_mail:
  from: dagu@example.com
  to: oncall@example.com
steps:
  - id: count
    run: ./count.sh
    outputs:
      - name: files
  - id: summary
    depends: count
    action: log.write
    with:
      message: ${steps.count.outputs.files} files changed
  - id: check
    depends: summary
    run: ./check.sh
```

```yaml [workflows/report.test.yaml]
default_mock: {}
mocks:
  count:
    outputs:
      files: "3"
cases:
  - name: the summary reports the count
    expect:
      status: succeeded
      steps:
        summary:
          stdout:
            contains: 3 files changed
      notifications: []
  - name: a failed check sends one mail
    mocks:
      check:
        exit_code: 1
    expect:
      status: failed
      notifications:
        - kind: mail_on.failure
          to: [oncall@example.com]
```

:::

`summary` runs its real `log.write` action with the mocked count, so the stdout assertion checks the message the DAG builds. No mail is sent under test. An output or stream assertion on a mocked step only checks what the test supplied, so use them on steps that run for real.

### What a Step Was Called With {#what-a-step-was-called-with}

`called_with` checks the values Dagu resolved for a step from params, upstream outputs, `env`, and secrets, even when the step's action is mocked. With the quick-start DAG, a wrong tag reaching `deploy` reads:

```text
FAIL   workflows/release.test.yaml: a wrong tag reaches the deploy  0.20s
       Step "deploy": called with ./deploy.sh "v1.2.4", expected ./deploy.sh "v1.2.3".
```

| Field | Holds |
| --- | --- |
| `run` | The resolved command or script. References such as `${params.X}` and `${env.X}` take their values, and `$NAME` stays for a POSIX shell on the host or in a sandbox. A string must match exactly; a map takes `contains` or `matches`. |
| `with` | The resolved inputs of an `action` step, such as `http.request` headers. Only listed inputs and keys are checked. |
| `env` | The variables the step receives, by name. A secret shows as `<secret:NAME>` when no step runs for real. |

A step that never ran, such as a skipped step, fails `called_with`. See [Called With](/writing-workflows/workflow-test-reference#called-with) for every rule.

### Keep Assertions Stable

Assert only the part of a value the case is about, so a new flag in a command does not break the test:

- `run: { contains: 2026-02-28 }` checks only the date a step gets.
- `body: { total: 200 }` under `with` checks one field of a JSON request body.
- Compare the whole value when all of it matters: `contains: prod` also matches `./deploy.sh preprod`.

## When a Case Is Invalid {#the-fail-closed-rule}

Tests are **fail-closed**: a case is invalid, and nothing runs, while the DAG has something that would run a command or reach a real system and the case does not handle it. This covers every step and handler, reached or not, so the result does not depend on the branch a case takes.

| The DAG has | Handle it with |
| --- | --- |
| A step action with side effects | A mock, `default_mock`, or `real` |
| A precondition or repeat condition that runs a command | `precondition` or `condition` in the mock, or `real` |
| A wait that needs values | `review` in the mock |
| A `params[].eval` with command substitution | A value under `params` |
| A DAG-level precondition that runs a command | The case's `precondition` |
| A secret, in a case with a real step | A value under the test file's `secrets` |

[Fail-Closed Sources](/writing-workflows/workflow-test-reference#fail-closed-sources) lists every source and its error line.

### The Fix, Ready to Paste {#the-fix-ready-to-paste}

An invalid case lists every unhandled source at once and ends with YAML that handles them:

```text
ERROR  workflows/ship.test.yaml: ships
       Param "build_date" is computed by a command.
       Step "deploy" runs ssh.run but has no mock.
       Step "handler_on.failure" runs mail.send but has no mock.
       Add this to the case:
         params:
           build_date: ""
         mocks:
           deploy: {}
           handler_on.failure: {}

Cases: 0 passed, 1 error
```

Paste the lines under `Add this to the case:` into the case, then edit the neutral values (`{}`, `""`, `precondition: met`, `decision: approve`) into the scenario the case tests. A missing secret appears under `Add this to the test file:` instead.

## Secrets {#secrets}

Under test, no secret provider is read: no vault, registry, file, or environment variable.

- Without a real step, each DAG secret resolves to the placeholder `<secret:NAME>`, masked in logs and reports like a real secret.
- With a real step, the test file's `secrets` needs a value for every DAG secret and every `{ secret: <ref> }` of SSH and `registry_auths`, since Dagu cannot tell which one the real step reads.

```yaml
# workflows/publish.test.yaml
secrets:
  API_TOKEN: fake-token
default_mock: {}
cases:
  - name: lint runs for real
    real: [lint]
    expect:
      steps:
        lint:
          stdout:
            contains: lint passed
```

Test files are committed, so `secrets` holds fake values. A step that needs a real credential to pass belongs under a mock, not under `real`.

## Write Tests Faster {#writing-tests-faster}

### Generate a Test File {#generate-a-test-file}

```bash
dagu test --init workflows/release.yaml
```

This writes `workflows/release.test.yaml` with `default_mock: {}` and one case, `initial`, that expects what a run with those mocks did:

```yaml
default_mock: {}
cases:
  - name: initial
    expect:
      status: succeeded
      steps:
        build: succeeded
        check: succeeded
        deploy: succeeded
```

- It adds `mocks` and `params` only for what the default mock cannot handle, plus a value for each required parameter.
- It never replaces an existing test file. With one beside the DAG, it writes nothing and exits 2.
- The `initial` case records what the neutral mocks did, not what the DAG should do. List the steps to run under `real`, mock the results a scenario needs, and add cases.

### Update Expectations After a Change {#update-expectations-after-a-change}

When you change a DAG on purpose, its tests still expect the old behavior. `dagu test --update` reruns the cases and rewrites each `expect` from the new run. Review the result with `git diff` before you commit.

For example, add `continue_on: { failure: true }` to `check` in the quick start. The second case now fails, and `--update` rewrites it:

```diff
     expect:
-      status: failed
+      status: partially_succeeded
       steps:
         check: failed
-        deploy: aborted
+        deploy: succeeded
+        build: succeeded
```

- Steps without an expected status gain one. Expectations that still hold, and comments, stay as written.
- No assertion is removed. One it cannot rewrite, such as a `stdout` check, stays and still fails.
- A value that came from a host environment variable is not copied into the file. The report names the variable to set under the case's `env`. See [Values From the Host](/writing-workflows/workflow-test-reference#values-from-the-host).
- Each case ends with `Expect updated.`, `Expect unchanged.`, or `Expect kept because <reason>.` See [Updating Expectations](/writing-workflows/workflow-test-reference#updating-expectations).

### When the DAG Changes

With `default_mock: {}`, a step added to the DAG takes the default mock, and `-v` lists it. Without it, the new step makes every case invalid, and each case prints its fix.

### Editor Support {#editor-support}

`dagu schema test` prints the JSON Schema of test files. Save it next to your DAGs and point the editor at it:

```bash
dagu schema test > workflow-test.schema.json
```

```yaml
# yaml-language-server: $schema=./workflow-test.schema.json
default_mock: {}
cases:
  - name: deploys
    expect:
      status: succeeded
```

A running server also serves the schema at `/assets/workflow-test.schema.json`. Regenerate the file after upgrading. The schema catches unknown fields and wrong types; `dagu test` also checks what only the DAG can tell, such as a mock for a step that does not exist.

### With an AI Coding Tool

The [Dagu skill](/ai/skills) teaches coding agents to write test files, including `--init` and `--update`. Ask for the test, and tell the agent to run `dagu test <dag file>` after each edit. The report gives it each failed assertion and a fix for each invalid case. Review the cases it writes: a passing case shows what the DAG does, not what it should do.

## Running Tests in CI {#running-tests-in-ci}

| Exit code | Meaning |
| --- | --- |
| `0` | Every selected case passed, and every DAG without tests loads. |
| `1` | A case failed. |
| `2` | A test file, case, or DAG is invalid, or the arguments are. |

`dagu test workflows/` also fails on any DAG that does not load, so CI needs no separate `dagu validate` step. For GitHub Actions, see [Test DAGs on Pull Requests](/getting-started/installation/github-actions#test-dags-on-pull-requests).

- `--format junit` writes JUnit XML that CI systems show as test results. See [JUnit Report](/writing-workflows/workflow-test-reference#junit-report).
- `--format json` writes one JSON object to stdout. `dagu test --format json workflows/ | jq '.cases[] | select(.result != "pass")'` lists the cases that did not pass. See [JSON Report](/writing-workflows/workflow-test-reference#json-report).

## Example: An Agent Pipeline {#example-an-agent-pipeline}

A pipeline plans a change with a coding agent, implements it with retries, runs the tests, and routes on the planned risk:

::: code-group

```yaml [workflows/change.yaml]
params:
  - name: task
    type: string
    required: true
steps:
  - id: plan
    run: agent plan "${params.task}"
    outputs:
      - name: risk
  - id: implement
    depends: plan
    run: agent implement
    retry_policy:
      limit: 2
      interval_sec: 60
  - id: test
    depends: implement
    run: make test
  - id: route
    depends: test
    action: router.route
    with:
      value: ${steps.plan.outputs.risk}
      routes:
        high: [review]
        low: [merge]
  - id: review
    run: agent review
  - id: merge
    run: gh pr merge --auto
handler_on:
  failure:
    action: mail.send
    with:
      from: dagu@example.com
      to: oncall@example.com
      subject: change failed
      message: change failed
```

```yaml [workflows/change.test.yaml]
params:
  task: Add retries to the uploader
default_mock: {}
mocks:
  plan:
    outputs:
      risk: low
cases:
  - name: low risk merges without review
    expect:
      status: succeeded
      steps:
        merge: succeeded
        review: skipped
        handler_on.failure: not_started

  - name: high risk goes to review
    mocks:
      plan:
        outputs:
          risk: high
    expect:
      steps:
        review: succeeded
        merge: skipped

  - name: flaky implement passes on the third attempt
    mocks:
      implement:
        results:
          - exit_code: 1
          - exit_code: 1
          - exit_code: 0
    expect:
      steps:
        implement:
          status: succeeded
          attempts: 3

  - name: failing tests stop the run
    mocks:
      test:
        exit_code: 2
    expect:
      status: failed
      steps:
        test: failed
        route: aborted
        handler_on.failure: succeeded
```

:::

`route` runs its real `router.route` action, so the cases test the routing the DAG defines. No agent, `make`, or `gh` command runs, and the flaky case does not wait for the 60-second retry intervals. Only `plan`, whose output the router reads, needs a mock of its own.

## Scope

- A case is one run of the DAG in the `dagu test` process, plus the retries of its DAG-level `retry_policy`. `queue` and `worker_selector` are ignored, and the restart loop of a [service](/writing-workflows/services) does not apply.
- `type: agent` DAGs are outside workflow tests, and a test of a `type: build` DAG is invalid.
- A mock replaces a whole action. HTTP and other services are not simulated, and cases make no timing assertions.
- `foreach` body steps and the steps of a real step's child run take no mocks.
- Push-back on a waiting step and seeding `state` are not part of a case.
