---
description: Test how a DAG behaves with dagu test. A test file beside the DAG runs the steps it lists for real, mocks the rest, and asserts run and step statuses, outputs, logs, and notifications.
---

# Workflow Tests

A workflow test runs a DAG and checks how the run ends. A test file sits beside the DAG it tests. Steps listed under `real` run their real commands, such as a script or a check. Every other step with side effects, such as a deploy, an API call, or a notification, is replaced by a mock that returns a scripted result. Each case states what the run must end with: the run status, step statuses, attempts, outputs, logs, the values a step was called with, and the notifications the run would send.

`dagu test` runs each case through the same runner as `dagu start`. Dependencies, preconditions, routing, retries, repeats, `continue_on`, handlers, and status propagation behave as in a real run. Only the mocked actions differ. The DAG needs no change to be testable.

A missing mock never reaches a real system. When a step with side effects has no mock and is not listed as real, the case is invalid and nothing runs.

This page shows how to write and run tests. [Workflow Test Reference](/writing-workflows/workflow-test-reference) lists every field, error, and report format. [Testing Examples](/writing-workflows/examples/testing) has tests for common cases, such as retries, handlers, and sub-DAGs.

## Requirements

- Dagu v2.28.1 or later. v2.28.0 runs the same test files, but prints an older report and does not check DAGs without tests.

## Quick Start

Save a DAG and its test file in one directory:

```yaml
# workflows/release.yaml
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

```yaml
# workflows/release.test.yaml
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

Run the tests:

```bash
dagu test workflows/
```

```text
PASS   workflows/release.test.yaml: deploys the built image  0.42s
PASS   workflows/release.test.yaml: a tag that is not a version stops the deploy  0.36s

Cases: 2 passed
```

`check` is listed under `real`, so its `grep` runs. `build` is mocked with the tag it publishes. [`default_mock: {}`](#the-default-mock) mocks every other step, here `deploy`, and `dagu test -v` lists it under each case. Neither `build.sh` nor `deploy.sh` runs.

- In the first case, `build` publishes `v1.2.3` from its mock, and the real `check` accepts it. `called_with` checks the command `deploy` would have run.
- In the second case, `build` publishes `latest`. The real `check` rejects it and fails. `deploy` then ends `aborted`, not `skipped`, because Dagu aborts the steps that depend on a failed step.

## Where Test Files Live

A test file ends in `.test.yaml` or `.test.yml` and sits beside the DAG it tests:

```text
workflows/
  release.yaml
  release.test.yaml
  etl/
    daily.yaml
    daily.test.yaml
```

- `release.test.yaml` and `release.test.yml` test `release.yaml`, or `release.yml` when there is no `release.yaml`.
- `dag` names another DAG file. A relative path resolves from the directory that holds the test file.
- One test file per DAG is the convention. Its scenarios are its `cases`.
- Moving or renaming a DAG together with its test file keeps a test without `dag` working. A test that sets `dag` needs the new path.

### Test Files Are Not DAGs

DAG discovery, the DAGs directory watcher, and DAG name lookup skip every file whose name ends in `.test.yaml` or `.test.yml`. The DAG list does not show a test file, the scheduler never runs one, and a change to one reloads nothing. `dagu start release.test` fails with a message that names `dagu test`.

A DAG that already has such a name becomes a test file after the upgrade and stops running on its schedule. Rename it, for example from `smoke.test.yaml` to `smoke-test.yaml`, and update whatever starts it by its old name, such as a `dag.run` step or a script that runs `dagu start`. See [Upgrades](/server-admin/upgrades#upgrading-from-2-27-0-or-earlier).

`dagu scheduler`, `dagu server`, and `dagu start-all` log a warning at startup for each such file whose first document has top-level `steps` and no `cases`. `dagu test` reports the file as an invalid test file with the same hint:

```text
ERROR  workflows/smoke.test.yaml: test file is invalid
       The file reads as a DAG, with steps and no cases, but Dagu treats it as a test file and does not run it as a DAG; rename it, for example to smoke-test.yaml.

Cases: 0 passed
Test files: 1 is invalid
```

## Running Tests

```bash
dagu test [flags] [<test file, DAG file, DAG name, or directory>...]
```

- A test file argument runs that file.
- A DAG file argument, a `.yaml` or `.yml` file that is not a test file, runs the test files beside it: `release.yaml` runs `release.test.yaml` and `release.test.yml`, whichever exist.
- An argument that is not an existing path is a DAG name, resolved as `dagu start` resolves one: `release` runs the test files beside `release.yaml` in the DAGs directory.
- A DAG with no test file is an error that names the command to write one:

  ```text
  Error: workflows/plain.yaml has no test file; write one with: dagu test --init workflows/plain.yaml
  ```

- A directory argument runs every test file under it, at any depth. Directories whose names start with `.` are skipped, and so are `skills` and `workspaces` directly under it. Symbolic links under it are not followed.
- A directory argument also checks the DAGs in it that have no test file. See [DAGs Without Tests](#dags-without-tests).
- Without an argument, `dagu test` uses the DAGs directory of the loaded configuration the same way.
- A directory argument that holds no test file and no DAG file is an error: `Error: empty/ has no test file or DAG file`.
- Test files run one at a time, in path order. The cases of a file run one at a time, in file order.
- A test file that more than one argument selects runs once. An invalid test file or case does not stop the others.
- Each case runs in its own temporary directory, which holds its run history and logs. The configured data directory is not read or written. See [What changes under test](/writing-workflows/workflow-test-reference#what-changes-under-test).

```bash
dagu test workflows/release.test.yaml         # One test file
dagu test workflows/release.yaml              # The test files beside a DAG
dagu test release                             # The same, by DAG name in the DAGs directory
dagu test --run 'failed build' workflows/     # Cases whose name matches an RE2 expression
dagu test --timeout 30s workflows/            # Fail a case that runs longer than 30s (default 5m)
dagu test -v workflows/                       # Also list default mocks, approvals, and notifications
dagu test --keep workflows/                   # Keep each case directory and print its path
dagu test --format json workflows/            # One JSON object for CI
dagu test --format junit workflows/           # JUnit XML for CI test reports
```

See the [CLI Reference](/getting-started/cli#test) for every flag.

### DAGs Without Tests

`dagu test workflows/` also loads each DAG in `workflows/` that no test file tests, as `dagu start` would load it, and runs none of its steps. A DAG that fails to load, such as one with a misspelled field, is an error, so one command in CI checks every DAG. The quick start directory with two more DAGs, `report.yaml` and a `cleanup.yaml` that misspells `depends`:

```text
PASS   workflows/release.test.yaml: deploys the built image  0.55s
PASS   workflows/release.test.yaml: a tag that is not a version stops the deploy  0.35s
ERROR  workflows/cleanup.yaml: DAG does not load
       Step "prune": unknown field "depnds". Did you mean "depends"?

Cases: 2 passed
DAGs: 1 does not load, 1 has no tests
```

- The DAGs are the files the server loads from the directory, by the `dag_discovery` settings of the configuration: the `.yaml` and `.yml` files at its top, and with `dag_discovery.recursive`, the ones below it too. Test files are not DAGs. A file the server would not load, such as a Kubernetes manifest in `workflows/k8s/`, is not checked.
- The child DAGs that a DAG calls by a fixed name, through `dag.run`, `dag.enqueue`, or `parallel`, are checked too, wherever they are.
- A DAG file argument or a DAG name checks no DAG without tests. It runs only the test files beside the DAG.

### Reading the Report

Each case starts with one line: `PASS`, `FAIL`, or `ERROR` for an invalid case, then the test file and the case name, and, for a case that ran, its duration. The lines under it give the details. A blank line and the summary end the report.

When the second case of the quick start expects `deploy: skipped` and is named `a tag that is not a version skips the deploy`, the report reads:

```text
PASS   workflows/release.test.yaml: deploys the built image  0.42s
FAIL   workflows/release.test.yaml: a tag that is not a version skips the deploy  0.28s
       Step "deploy": expected status skipped, got aborted.

Cases: 1 passed, 1 failed
```

A failed case lists every failed assertion, not only the first. An invalid case lists its errors and ends with the [fix](#the-fix-ready-to-paste). With `-v`, the report also lists, under each case that ran, the steps that took the [default mock](#the-default-mock), the waits [approved automatically](#steps-that-wait-for-a-person), and the notifications the run would have sent.

The labels are colored on a terminal. Output to a pipe or a file, CI logs included, has no color unless `FORCE_COLOR` or `CLICOLOR_FORCE` is set, and `NO_COLOR` turns it off.

## Writing a Test File

Fields at the top of a test file apply to every case: `params`, `env`, `secrets`, `mocks`, `default_mock`, and `real`. A case sets its own `params`, `env`, `mocks`, `default_mock`, and `real`, plus `trigger`, `scheduled_at`, `precondition`, and the required `name` and `expect`.

- A case's `params` and `env` merge over the file's, by name.
- A case's mock of a step replaces the file's mock of that step as a whole. Fields of the two mocks do not merge.
- A case's `real` adds to the file's.

`mocks`, `real`, and `expect.steps` name a step by its `id` or `name`, and a lifecycle handler as `handler_on.<event>`, such as `handler_on.failure`. A key that names no step or handler makes the case invalid. See [Workflow Test Reference](/writing-workflows/workflow-test-reference#the-test-file) for every field.

## Steps That Run for Real

A step listed under `real` runs its real action, as in `dagu start`. List the steps whose own logic a case should check, such as a script that validates or transforms a value. Mock the steps that reach a system outside the test, such as a deploy, an API call, or a notification. The quick start runs `check` and mocks `build` and `deploy`:

```yaml
real: [check]
```

- A case's `real` adds to the file's.
- Only a line in `real` runs a step with side effects.
- A [`js.run`](/step-types/js) step also needs a line in `real`. Its script runs in Dagu's sandbox, which has no network, filesystem, or environment access, so a real `js.run` step tests the script on the case's inputs and reaches no other system. See [Run a Step for Real](/writing-workflows/examples/testing#run-a-step-for-real).
- A real step runs as in a real run: in the DAG's `working_dir`, or, when the DAG sets none, in a new run work directory inside the case directory. It reads the host, such as the tools on the `PATH`.
- A real step's outputs, `stdout`, and `stderr` are the ones it produces, so assertions on them check the step's own work.
- A mock on a real step may set step fields, such as `precondition` or `review`, but no result field.
- A case with a real step needs a value for every DAG secret. See [Secrets](#secrets).
- A real `dag.run` or `parallel` step runs its child DAG in the case, and the child takes no mocks, so a child step with side effects makes the case invalid. Mock the parent step instead.

Four actions read only their inputs and write only their stdout, stderr, and outputs. They run for real without a line in `real`:

- `router.route`, including a router written with the `value` and `routes` step fields
- `outputs.write`
- `log.write`
- `noop`

A test therefore exercises the routing and outputs the DAG defines, from the outputs of earlier steps. Every other action has side effects, including command steps, `decision.evaluate`, which calls a model provider, and `wait.duration`.

## Mocks

A mock replaces what a step's action returns. Its result fields, `exit_code`, `stdout`, `stderr`, `outputs`, and `condition`, script one execution. Its step fields, `precondition` and `review`, script what happens around the action. `{}` is a valid mock: on a step with side effects, it succeeds with exit code 0 and no output.

A mocked step keeps everything around its action. Retries read its exit code, `continue_on` and status propagation apply, string-form `output: VAR` captures its `stdout`, and its `env`, `with`, and `run` fields resolve as in a real run. It starts no process, opens no connection, creates no container, and reads no file.

### Results per Execution

`results` scripts each execution in turn: the first attempt takes the first result, and each retry and each repeat iteration takes the next. After the last result, later executions take the last result again.

```yaml
# workflows/poll.yaml
steps:
  - id: poll
    run: ./poll.sh
    repeat_policy:
      repeat: while
      condition: test -f pending.flag
      interval_sec: 30
      limit: 10
```

```yaml
# workflows/poll.test.yaml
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

`condition` decides the command-check repeat condition after each execution, so `test -f pending.flag` never runs. `met` keeps a `while` step repeating and stops an `until` step. The case passes at once: Dagu does not wait for repeat or retry intervals. A step that retries takes its results the same way, as the [agent pipeline](#example-an-agent-pipeline) shows.

A mock sets either `results` or inline result fields, not both. Step fields sit beside `results`, never inside an item.

### Mocked Outputs

A step that declares outputs, through `outputs`, `output_schema`, object-form `output`, `stdout.outputs`, or its action, has known outputs. A mock with exit code 0 sets every known output and no other name. A missing or extra name makes the case invalid, as a real run would fail the step. A `type: json` output takes any YAML value. See [Mocked outputs](/writing-workflows/workflow-test-reference#mocked-outputs) for the rules.

### The Default Mock

Start every test file with `default_mock: {}`. It mocks every step that needs a mock and that `mocks` and `real` do not name, so a step added to the DAG later takes it instead of making every case invalid. It never runs an action with side effects, so the test still reaches no real system. Mock a step yourself only when a case depends on what it returns.

```yaml
# workflows/release.test.yaml
default_mock: {}
cases:
  - name: every step succeeds by default
    expect:
      status: succeeded
```

```text
$ dagu test -v workflows/
PASS   workflows/release.test.yaml: every step succeeds by default  0.22s
       Default mock: build, check, deploy.

Cases: 1 passed
```

`-v` lists the steps it applied to, so the steps a test never scripted stay visible. It sets no `outputs`: `build` publishes `image_tag` as an empty string. A step named under `mocks` takes its own mock instead.

`{}` replaces actions only. A step precondition that runs a command still needs `precondition` in the step's mock, or in `default_mock`, and the default mock never handles DAG-level preconditions, `params[].eval`, or secrets. Until they are handled, the case is invalid and prints the [fix](#the-fix-ready-to-paste).

### Preconditions

A precondition that compares a value, such as `${steps.plan.outputs.risk}` with `expected`, evaluates as in a real run, against mocked outputs and the case's params and env. A precondition that runs a command, or an `eval` with command substitution, runs only on a [real step](#steps-that-run-for-real) whose mock sets no `precondition`. Otherwise the test decides its outcome:

```yaml
# workflows/migrate.yaml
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

```yaml
# workflows/migrate.test.yaml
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

- `precondition` in a mock decides the step's command conditions, after `negate` applies. `not_met` skips the step. The step's value conditions still evaluate.
- `precondition` in a case decides the DAG-level command conditions. `not_met` aborts the run before any step starts.

### Steps That Wait for a Person

A `human.task` step or a step with `approval` waits as in a real run: the run reaches `waiting`, and `handler_on.wait` runs. The test then settles each wait and the run resumes. Nothing waits for a person.

- A wait that needs no values is approved automatically, and `dagu test -v` lists it under `Approved automatically`.
- A wait that needs values takes `review` in the step's mock: a `human.task` whose form has a `required` property without a `default`, or an `approval` with `required` inputs.

```yaml
# workflows/gate.yaml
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

```yaml
# workflows/gate.test.yaml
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

In the first case, the gate of `release` needs no values, so it is approved automatically, and `dagu test -v` reports `Approved automatically: release.` The gate of `announce` takes its `review`. `reject` on an approval gate ends the step and the run `rejected`. A `human.task` takes only `approve`, and its `values` must pass its form. See [Approval Gates](/writing-workflows/approval) and [Human Tasks](/writing-workflows/human-tasks).

### Sub-DAG, Parallel, and Foreach Steps

- A mock of a `dag.run`, `dag.enqueue`, or `parallel` step replaces its child runs. No child starts or is queued. The mock's result and `outputs` are the step's.
- A mock of a `foreach` step replaces the whole construct: items, body, and aggregate status. Individual body steps take no mock, and `real` takes no `foreach` step.
- A `foreach` step whose body steps are all side-effect free runs for real, over items from mocked upstream outputs.

## Assertions

`expect` holds at least one assertion: the run `status` or `attempts`, an entry under `steps`, or `notifications`. A step entry is a status, or a map of `status`, `attempts`, `outputs`, `stdout`, `stderr`, and `called_with`. A step without an entry is not checked. A case passes when the run reaches a terminal status and every assertion holds.

```yaml
# workflows/report.yaml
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
      - name: stats
        type: json
  - id: summary
    depends: count
    action: log.write
    with:
      message: ${steps.count.outputs.files} files changed
  - id: check
    depends: summary
    run: ./check.sh
```

```yaml
# workflows/report.test.yaml
default_mock: {}
mocks:
  count:
    outputs:
      files: "3"
      stats:
        files: 3
        lines: 40
cases:
  - name: the summary reports the count
    expect:
      status: succeeded
      steps:
        summary:
          stdout:
            contains: 3 files changed
            matches: '^\d+ files changed'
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

`summary` runs its real `log.write` action with the mocked count, so the stream assertion checks the message the DAG builds. `notifications: []` asserts that the first case would send no mail. The second case asserts the failure mail. No mail is sent under test.

An output or stream assertion on a mocked step checks only what the test supplied. Both are most useful on steps that run for real. See [Assertions](/writing-workflows/workflow-test-reference#assertions) for status values and matching rules.

### What a Step Was Called With

`called_with` checks the values Dagu resolved for a step's action from params, upstream outputs, env, and secrets, before the action ran or its mock replaced it. A test can therefore check the data that reaches a step whose action never runs. With the [quick start](#quick-start) DAG:

```yaml
# workflows/release.test.yaml
real: [check]
default_mock: {}
mocks:
  build:
    outputs:
      image_tag: v1.2.3
cases:
  - name: deploys the built tag
    expect:
      steps:
        deploy:
          called_with:
            run: ./deploy.sh "v1.2.3"
  - name: a wrong tag reaches the deploy
    mocks:
      build:
        outputs:
          image_tag: v1.2.4
    expect:
      steps:
        deploy:
          called_with:
            run: ./deploy.sh "v1.2.3"
```

```text
PASS   workflows/release.test.yaml: deploys the built tag  0.20s
FAIL   workflows/release.test.yaml: a wrong tag reaches the deploy  0.20s
       Step "deploy": called with ./deploy.sh "v1.2.4", expected ./deploy.sh "v1.2.3".

Cases: 1 passed, 1 failed
```

- `run` is the command or script of a step written with `run`, resolved as in a real run: `${steps.<id>.outputs.<name>}`, `${params.<name>}`, and `${env.<name>}` take their values, and `$NAME` and `${NAME}` stay for the shell, except inside a [single-quoted span](/writing-workflows/quoting-and-escaping#quotes-that-reach-dagu), where Dagu resolves them. A string matches it exactly, and a map takes `contains`, `matches`, or both.
- `with` holds the resolved inputs of a step written with `action`, such as the `headers` of an `http.request` step. Only the listed inputs, and the listed keys of an object, are checked, including an object written as JSON text, such as a request `body`.
- `env` holds the variables the step's action receives: the DAG's and the step's `env`, secrets, and the host variables Dagu passes to steps. Only the listed names are checked.
- A secret compares as the step saw it: `<secret:NAME>` in a case without a real step.
- The assertion reads the step's last execution. A step that never ran, such as a skipped step, fails it.

See [Called with](/writing-workflows/workflow-test-reference#called-with) for every rule and error.

### Keep Assertions Stable

Check the part of a value that the case is about. A test that compares a whole command fails when the command gains a flag, even though the value under test is still right.

- `run`, `stdout`, and `stderr` take `contains`, `matches`, or both. `run: { contains: 2026-02-28 }` checks only the date a step gets.
- A map under `with`, or for a `type: json` output, checks only the keys it lists. `body: { total: 200 }` checks one field of a JSON request body.
- Compare the whole value when all of it matters: `contains: prod` also passes `./deploy.sh preprod`.

[Testing Examples](/writing-workflows/examples/testing) shows each of these in a complete test.

## The Fail-Closed Rule

A case is invalid, and nothing runs, when the DAG has something that would run a command or reach a real system and the case does not handle it:

- a step action with side effects;
- a precondition or repeat condition that runs a command;
- an object-form `output` that reads a file;
- a side-effect-free step that repeats without a limit;
- a wait that needs values;
- a `params[].eval` with command substitution;
- a secret, in a case with a real step.

The rule covers every step and handler, reached or not, so the outcome does not depend on the branch a case takes. [Fail-closed sources](/writing-workflows/workflow-test-reference#fail-closed-sources) lists each error label and what it asks for.

### The Fix, Ready to Paste

The error of an invalid case lists every unhandled source at once and ends with YAML that handles them:

```yaml
# workflows/ship.yaml
params:
  - name: env
    default: prod
  - name: build_date
    eval: $(date +%F)
steps:
  - id: build
    run: ./build.sh
  - id: deploy
    depends: build
    action: ssh.run
    with:
      host: prod.example.com
      user: deploy
      command: ./deploy.sh
handler_on:
  failure:
    action: mail.send
    with:
      from: dagu@example.com
      to: oncall@example.com
      subject: ship failed
      message: ship failed
```

```yaml
# workflows/ship.test.yaml
mocks:
  build: {}
cases:
  - name: ships
    expect:
      status: succeeded
```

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

`env` has no command substitution, so it needs nothing. Paste the lines under `Add this to the case:` into the case, merged with the fields it already has, and the case runs. A missing secret value appears under `Add this to the test file:`, for the test file's `secrets`.

The fix uses neutral values: `{}` for an action, `""` for each declared output, `precondition: met`, a `condition` that stops a repeat, and `review` with `decision: approve` and a value for each required input. Edit them into the scenario the case tests.

## Secrets

Secrets never resolve through their providers under test. No registry, vault, file, or environment variable is read.

- A case without a real step needs no secret values. Each DAG `secrets` entry resolves to the placeholder `<secret:NAME>`, which is masked in logs like a secret value.
- A case with a real step needs a value in the test file's `secrets` for every DAG `secrets` entry and every SSH credential ref, since Dagu cannot tell which of them the real step reads. A missing one makes the case invalid.

```yaml
# workflows/publish.yaml
secrets:
  - name: API_TOKEN
    ref: prod/publish-token
steps:
  - id: lint
    run: echo "lint passed"
  - id: publish
    depends: lint
    run: ./publish.sh
```

```yaml
# workflows/publish.test.yaml
secrets:
  API_TOKEN: fake-token
default_mock: {}
cases:
  - name: publishes with every step mocked
    expect:
      status: succeeded
  - name: lint runs for real
    real: [lint]
    expect:
      steps:
        lint:
          stdout:
            contains: lint passed
```

The first case would pass without `secrets`: `API_TOKEN` would resolve to its placeholder. The second case runs `lint` for real, so it needs a value for `API_TOKEN`. Without one, it is invalid:

```text
ERROR  workflows/publish.test.yaml: lint runs for real
       Secret "API_TOKEN" needs a test value because a step runs for real.
       Add this to the test file:
         secrets:
           API_TOKEN: ""
```

Test files are committed with the DAGs, so their `secrets` hold fake values. A step that needs a real credential to pass belongs under a mock, not under `real`. A committed test file holds no secret value, and a case's secrets do not depend on the host that runs it. Other values can: a DAG `env` entry such as `TOKEN: ${HOST_TOKEN}` reads the host under test too, unless the case sets `TOKEN` under `env`. A real step reads the host as it does in a real run.

## Writing Tests Faster

### Generate a Test File

`dagu test --init` writes the test file of a DAG beside it. With `workflows/release.yaml` from the quick start and no test file beside it:

```bash
dagu test --init workflows/release.yaml
```

It prints `workflows/release.test.yaml` and writes:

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

- It starts with `default_mock: {}`, even when no step needs a mock, so a step added to the DAG later needs no new entry.
- `mocks` and `params` hold only what the default mock cannot handle, as the [fix](#the-fix-ready-to-paste) would print it, such as `precondition: met` for a step precondition that runs a command, plus a value for each required param without a default.
- The `initial` case expects what a run with those mocks did: the run status, every step's and handler's status, attempts above 1, and any notifications.
- It never replaces a test file. With one beside the DAG, it writes nothing and exits 2.
- `--timeout` bounds the run. `--update`, `--run`, `--keep`, and `--format json` or `junit` are rejected with it.

The default mock replaces every step, `check` included. List the steps a case should run for real under `real`. The written case records what the neutral mocks did, not what the DAG should do. On the [agent pipeline](#example-an-agent-pipeline), the default mock publishes `risk` as an empty string, which matches no route, so `initial` expects `review` and `merge` to be `skipped`. Mock the steps whose results a scenario needs, add cases, and remove the step entries a case does not care about.

When the case is still invalid, such as a form value marked `# replace with a value the form accepts`, the file expects `status: succeeded`, the case's report follows the path, and `dagu test --init` exits 2.

### Update Expectations After a Change

When you change a DAG on purpose, its tests fail, because they still expect the old behavior. `dagu test --update` reruns the cases and replaces the expected results in the test file with what the DAG does now. Check the change with `git diff` before you commit it.

For example, add `continue_on` to `check` in the [quick start](#quick-start) DAG, so a tag that is not a version no longer stops the deploy:

```diff
   - id: check
     run: echo "${steps.build.outputs.image_tag}" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$'
+    continue_on:
+      failure: true
```

The second case still expects the old behavior, so it fails:

```text
PASS   workflows/release.test.yaml: deploys the built image  0.43s
FAIL   workflows/release.test.yaml: a tag that is not a version stops the deploy  0.44s
       Run: expected status failed, got partially_succeeded.
       Step "deploy": expected status aborted, got succeeded.

Cases: 1 passed, 1 failed
```

Update the test file:

```bash
dagu test --update workflows/release.test.yaml
```

```text
PASS   workflows/release.test.yaml: deploys the built image  0.46s
       Expect updated.
PASS   workflows/release.test.yaml: a tag that is not a version stops the deploy  0.40s
       Expect updated.

Cases: 2 passed
```

`git diff` shows what changed in the test file:

```diff
         deploy:
           called_with:
             run: ./deploy.sh "v1.2.3"
+        build: succeeded
+        check: succeeded
   - name: a tag that is not a version stops the deploy
     mocks:
       build:
         outputs:
           image_tag: latest
     expect:
-      status: failed
+      status: partially_succeeded
       steps:
         check: failed
-        deploy: aborted
+        deploy: succeeded
+        build: succeeded
```

- The second case now expects the new behavior: the run ends `partially_succeeded`, and `deploy` succeeds.
- Steps without an expected status gain one, such as `build` and `check`.
- Expectations that still hold, and comments, stay as they were.
- It never deletes an expectation. One it cannot rewrite, such as a `stdout` check, stays and still fails.
- It does not copy values from your machine into the test file. When a value comes from a host environment variable, such as a token the DAG reads from `SYNC_TOKEN`, it stays as written, and the report says which variable to set under the case's `env`:

  ```text
  Step "sync" variable "TOKEN" kept as written because it holds the value of host variable SYNC_TOKEN; set TOKEN under env.
  ```

  See [Values from the host](/writing-workflows/workflow-test-reference#values-from-the-host).
- `--run` updates only the cases it selects.
- Each case's report ends with `Expect updated.`, `Expect unchanged.`, or `Expect kept because` and the reason the case was left as it was, such as an invalid case. See [Updating expectations](/writing-workflows/workflow-test-reference#updating-expectations).

### When the DAG Changes

In a test file with `default_mock: {}`, a step added to the DAG takes the default mock, and `dagu test -v` lists it under each case. Mock it yourself when a case depends on what it returns. In a test file without `default_mock`, the new step makes every case invalid, and each case prints the [fix](#the-fix-ready-to-paste) for it.

### Editor Support

Dagu publishes a JSON Schema for test files, so an editor with YAML schema support validates and completes them. `dagu schema test` prints it; save it beside your DAGs:

```bash
dagu schema test > workflow-test.schema.json
```

Write the file again after upgrading Dagu, since the schema follows the binary. `dagu schema test <path>` prints one part, such as `dagu schema test cases.expect` for the assertions.

A running Dagu server also serves it at `/assets/workflow-test.schema.json`, under the server's base path, so an editor can use that URL instead of a file.

Name the schema in the first line of a test file:

```yaml
# yaml-language-server: $schema=./workflow-test.schema.json
default_mock: {}
cases:
  - name: deploys
    expect:
      status: succeeded
```

Or map every test file to it in VS Code `settings.json`, with the YAML extension:

```json
{
  "yaml.schemas": {
    "./workflow-test.schema.json": ["*.test.yaml", "*.test.yml"]
  }
}
```

The schema rejects unknown fields and wrong types. `dagu test` stays the authority: it also checks what only the DAG can tell, such as a mock for a step the DAG lacks.

### With an AI Coding Tool

The [Dagu skill](/ai/skills) teaches an AI coding tool how to write test files, including `--init` and `--update`. Install it with the GitHub CLI:

```bash
gh skill install dagucloud/dagu dagu --scope user
```

gh asks which tool to install it for, such as Codex, Cursor, Gemini CLI, GitHub Copilot, or OpenCode. A tool that cannot install skills can read [`llms.txt`](/ai/skills#point-a-tool-at-llms-txt) instead.

Then ask for the test and tell the tool how to check it:

```text
Write a test file for workflows/release.yaml that runs check for real and covers a tag that is not a version.
Run `dagu test workflows/release.yaml` after each edit.
```

`dagu test` shows the tool what is wrong: each failed assertion with the expected and actual values, and a fix ready to paste for an invalid case. Review the cases it writes. A passing case shows what the DAG does, not what it should do.

## Running Tests in CI

`dagu test` runs headless. It exits 0 when every selected case passed, 1 when a case failed, and 2 when a test file, a case, a DAG without tests, or the arguments are invalid. The highest status that applies wins.

`dagu test workflows/` checks every DAG the server loads from `workflows/`. A tested DAG that does not load makes its test file invalid, and a DAG without tests that does not load is an error of its own, as [DAGs Without Tests](#dags-without-tests) shows. Either fails the job, so CI needs no separate `dagu validate` step.

To run the tests on every pull request in GitHub Actions, see [Test DAGs on Pull Requests](/getting-started/installation/github-actions#test-dags-on-pull-requests).

`--format json` writes exactly one JSON object to stdout once every case has ended, and logs go to stderr. For the failing test file of [Reading the Report](#reading-the-report):

```json
{"cases":[{"file":"workflows/release.test.yaml","name":"deploys the built image","result":"pass","duration_ms":326,"default_mocked":["deploy"]},{"file":"workflows/release.test.yaml","name":"a tag that is not a version skips the deploy","result":"fail","duration_ms":310,"failures":[{"step":"deploy","field":"status","expected":"skipped","actual":"aborted"}],"default_mocked":["deploy"]}]}
```

To list only the cases that did not pass:

```bash
dagu test --format json workflows/ | jq '.cases[] | select(.result != "pass")'
```

See [JSON report](/writing-workflows/workflow-test-reference#json-report) for every field.

`--format junit` writes a JUnit XML report instead, which CI systems such as GitHub Actions and GitLab show as test results. See [JUnit report](/writing-workflows/workflow-test-reference#junit-report).

## Example: An Agent Pipeline

A pipeline plans a change with a coding agent, implements it with retries, runs the tests, and routes on the planned risk:

```yaml
# workflows/change.yaml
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

```yaml
# workflows/change.test.yaml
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

`route` runs its real `router.route` action, so the cases test the routing the DAG defines. No agent, `make`, or `gh` command runs, and the flaky case finishes without waiting for either 60-second retry interval. `default_mock: {}` covers `implement`, `test`, `review`, `merge`, and the failure handler, so only `plan`, whose risk the routing reads, needs a mock of its own.

## Limits

- A case runs the DAG locally, in the `dagu test` process. Scheduler, queue, coordinator, and worker behavior, and the restart loop of a [service](/writing-workflows/services), are out of scope.
- `type: agent` DAGs are not covered, and a test of a `type: build` DAG is invalid.
- `foreach` body steps and the steps of a real step's child run take no mocks.
- A mock replaces a whole action. Dagu does not virtualize HTTP or other services, and a test makes no timing assertions.
- Push-back of a waiting step, seeding `state`, and the Web UI, REST API, and MCP are not covered.
