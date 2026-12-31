---
description: Every field of a workflow test file, the fail-closed sources and their fixes, assertion matching, and the text, JSON, and JUnit reports of dagu test.
---

# Workflow Test Reference

This page lists every field of a workflow test file, the errors `dagu test` reports, and its report formats. [Workflow Tests](/writing-workflows/workflow-tests) shows how to write and run tests. `dagu schema test` prints the JSON Schema of the same fields.

```text
test file
├── dag, params, env, secrets
├── real, default_mock
├── mocks.<step key>
│   └── exit_code, stdout, stderr, outputs, condition,
│       results[], precondition, review
└── cases[]
    ├── name, params, env, scheduled_at, trigger, precondition
    ├── real, default_mock, mocks.<step key>
    └── expect
        ├── status, attempts, notifications[]
        └── steps.<step key>
            └── a status, or: status, attempts, outputs,
                stdout, stderr, called_with
```

## The Test File

| Field | Required | Meaning |
|-------|----------|---------|
| `dag` | No | Path of the tested DAG file. A relative path resolves from the directory that holds the test file. Defaults to the DAG beside the test file. |
| `params` | No | Run parameters for every case, by name. |
| `env` | No | DAG-level `env` entries for every case, by name. |
| `secrets` | No | Values for DAG `secrets` entries, by `name`, and for the `{ secret: <ref> }` of SSH and `registry_auths`, by ref. Needed only in a case with a real step. |
| `mocks` | No | Mocks for every case, by step key. |
| `default_mock` | No | A mock for every step and handler that needs one and that `mocks` and `real` do not name. |
| `real` | No | Step keys of the steps that run their real action in every case. |
| `cases` | Yes | The cases. Must not be empty. |

A test file accepts only the fields on this page, at every level. The keys of `params`, `env`, `secrets`, `mocks`, `outputs`, `expect.steps`, and `review.values` are names, not fields.

### Cases

| Field | Required | Meaning |
|-------|----------|---------|
| `name` | Yes | Name of the case. Not empty, and unique in the file. |
| `params` | No | Merged over the file's `params`, by name. |
| `env` | No | Merged over the file's `env`, by name. |
| `scheduled_at` | No | Schedule slot of the run, in the forms `dagu dry --scheduled-at` takes. The run gets that slot's schedule time and window. |
| `trigger` | No | `context.trigger.type` of the run: `manual` (default), `scheduler`, `webhook`, `retry`, `catchup`, `restart`, `backfill`, or `file`. It changes nothing else. |
| `precondition` | No | `met` or `not_met`: the outcome of the DAG-level preconditions that run a command or a substituting `eval`. Valid only when the DAG has one. |
| `mocks` | No | Replaces the file's mock of each step it names, as a whole. |
| `default_mock` | No | Replaces the file's `default_mock`. |
| `real` | No | Added to the file's `real`. |
| `expect` | Yes | [Assertions](#assertions). |

- `params` and `env` values are YAML scalars.
- Each `params` entry is one `name=value` assignment, as `dagu start -- name=value` takes it. A case whose params `dagu start` would reject is invalid. A param given a value does not run its `eval`.
- An `env` entry replaces the DAG's entry of the same name, or adds one. Its value is used as written, without variable expansion.
- A file key and a case key that name the same step, one by `name` and one by `id`, name one step.

### Step Keys

A step key names a step or handler in `mocks`, `real`, and `expect.steps`:

- the `id` or `name` of a step of the tested DAG's first document;
- `handler_on.<event>` for a lifecycle handler: `init`, `success`, `failure`, `abort`, `exit`, or `wait`, including a handler that the [base configuration](/server-admin/base-config) adds.

A key that names no step or handler, or two keys of one map or list that name the same step, make the case invalid. Steps of other documents in the DAG file and `foreach` body steps have no key.

## Mocks

### Result Fields

| Field | Default | Meaning |
|-------|---------|---------|
| `exit_code` | `0` | Exit code of the execution. A non-zero code fails the attempt. |
| `stdout` | empty | Written to the step's stdout exactly as given. Dagu adds no newline. |
| `stderr` | empty | Written to the step's stderr exactly as given. |
| `outputs` | none | Named outputs the execution publishes. See [Mocked outputs](#mocked-outputs). |
| `condition` | none | `met` or `not_met`: the outcome of the step's command-check `repeat_policy.condition` after this execution. |
| `results` | none | One result per execution. Each item takes the fields above, except `results`. |

- A mock with inline result fields is a one-item `results`. A mock sets either, not both, and `results` must not be empty.
- The first attempt takes the first result, and each retry and each repeat iteration takes the next. After the last result, each later execution takes the last result again. A mocked step that repeats without a `limit` stops after its last result instead.
- A result field that a result leaves out takes its default.
- Mock results keep counting across the run attempts of a DAG-level `retry_policy`.

### Step Fields

| Field | Meaning |
|-------|---------|
| `precondition` | `met` or `not_met`: the outcome of each of the step's preconditions that runs a command or a substituting `eval`, after `negate` applies, decided once per step start. Valid only on a step that has one. |
| `review` | How each wait of the step is settled. Valid only on a step that waits for a person. |

Step fields sit beside `results` or the inline result fields, never inside a `results` item.

### Review

| Field | Required | Meaning |
|-------|----------|---------|
| `decision` | Yes | `approve` or `reject`. Settles every wait of the step. |
| `values` | No | The completion input of a `human.task`, or the inputs of an `approval` gate. |

- A `human.task` takes only `approve`. Its `values` are typed as `--inputs-json` types them and must pass its form. Its outputs come from them.
- An `approval` gate takes `approve` or `reject`. `reject` ends the step and the run `rejected`. Each value is a scalar. `values` must give every name `approval.required` lists, and an empty value counts as left out.
- A wait that needs no values is approved automatically when the step's mock sets no `review`.

### Replaced Actions

- A mock replaces the step's action when it sets a result field.
- A mock that sets no result field also replaces the action of a step that is not real and whose action has side effects. The step then succeeds with no output.
- A mock that sets only step fields keeps the real action of a step with a side-effect-free action, and of a real step.
- A mock that sets a result field on a real step or on a `human.task` step makes the case invalid.
- A replaced step starts no process, opens no connection, creates no container, and reads no file, including its `stdin` and an `output` entry with `from: file`.

The side-effect-free actions are `router.route`, `outputs.write`, `log.write`, and `noop`. A `foreach` step is side-effect free when every body step is.

### Mocked Outputs

A step has known outputs when its output names are known before the run: the names its `outputs`, `output_schema`, object-form `output`, `stdout.outputs`, and action declare. A step whose output names are known only during a run, such as a `dag.run`, `parallel`, or manifest-resolved action step, has runtime outputs.

- `outputs` needs a step with an `id`.
- A result with exit code 0 under `mocks` sets every known output and no other name. On a step with runtime outputs, it may set any name that matches `^[A-Za-z][A-Za-z0-9_]*$`.
- A `type: string` output, the default, takes a YAML string. A `type: json` output takes any YAML value, published as JSON. Any other output publishes a YAML string as written and any other value as JSON.
- A result with a non-zero exit code publishes no outputs.
- Dagu does not parse `stdout` or read a file to publish outputs, and it does not check `output_schema` against mocked values.

### The Default Mock

`default_mock` takes the fields of a mock and applies to every step and handler that has a [fail-closed source](#fail-closed-sources) and that `mocks` and `real` do not name.

- On a step whose action has side effects, it replaces the action as `{}` does, with its result fields when it sets any.
- On a step with a side-effect-free action, it replaces the action only when it sets a result field and the step reads a file through `output`, repeats without a limit, or has a command repeat condition that its results decide with `condition`.
- `precondition` applies to a step with a command or substituting `eval` precondition, `condition` to a step with a command repeat condition, and `review` to a wait that needs values. A field that handles none of a step's sources does not apply to it.
- It sets no `outputs`. A step it replaces publishes each known output as an empty string, or `null` for a `type: json` output.
- It does not handle DAG-level preconditions, `params[].eval`, secrets, or the child DAG of a real step.

## Assertions

| Field | Meaning |
|-------|---------|
| `status` | Run status: `succeeded`, `failed`, `aborted`, `partially_succeeded`, or `rejected`. |
| `attempts` | Run attempts, counting retries of a DAG-level `retry_policy`. |
| `steps.<key>` | A step status, or a map with one or more of `status`, `attempts`, `outputs`, `stdout`, `stderr`, and `called_with`. |
| `steps.<key>.status` | `succeeded`, `failed`, `aborted`, `skipped`, `partially_succeeded`, `rejected`, or `not_started`. |
| `steps.<key>.attempts` | Executions of the step's action in every run attempt, counting retries and repeat iterations. |
| `steps.<key>.outputs` | Expected named outputs, by name. |
| `steps.<key>.stdout`, `steps.<key>.stderr` | A map with `contains`, `matches`, or both. |
| `steps.<key>.called_with` | What the step's last execution was called with: `run`, `with`, `env`, or several. See [Called With](#called-with). |
| `notifications` | The notifications the run would have sent. |

- `expect` holds at least one assertion. An empty `steps.<key>` map, an unknown step key or status, and a negative `attempts` make the case invalid.
- A step or handler that never started is `not_started`. A step whose action never ran, such as a skipped step, has 0 attempts, and so does a `human.task` step.
- A case passes when the run reaches a terminal status and every assertion holds. The report lists every failed assertion.

### Matching Rules

| Assertion | Matches when |
|-----------|--------------|
| A string output | The output's text equals the string. |
| A `type: json` output, or an expected value that is not a string | The JSON rule: an object matches when every key it lists matches, recursively, and unlisted keys are ignored. Arrays and scalars match only an equal value, and numbers compare by value. |
| `stdout` or `stderr` `contains` | The stream contains the text. |
| `stdout` or `stderr` `matches` | The RE2 expression matches anywhere in the stream. |
| `notifications` | The run would have sent exactly as many notifications as listed, and each item pairs with a different one, in any order. |

- An output the step did not publish does not match. On a step with known outputs, an assertion on another name makes the case invalid.
- A stream is the step's stdout or stderr of its last execution, as its log holds it, with secrets masked. A step with no execution fails a stream assertion. An invalid `matches` expression makes the case invalid.
- A notification item has `kind`: `mail_on.failure`, `mail_on.success`, `mail_on.wait`, or `mail_on_error`. It may set `to`, a list of recipients compared as a set, and, with `mail_on_error` only, `step`.
- `notifications: []` asserts that the run would send none. Without `notifications`, notifications are not checked.

### Called With

`called_with` checks the call of a step's last execution: the values Dagu resolved for its action, before the action ran or its mock replaced it. It holds for mocked and real steps alike.

| Field | Meaning |
|-------|---------|
| `run` | The resolved command or script of a step written with `run`. A string matches it exactly. A map takes `contains`, `matches`, or both, as a stream assertion does. |
| `with` | The resolved inputs of a step written with `action`, by name. |
| `env` | The variables the step's action receives, by name. |

The last execution is the latest one in all run attempts. A step that was never executed, such as a skipped step or a handler that did not run, fails `called_with` once, whatever it lists.

#### Commands in `run`

- The text to match depends on how the step writes `run`: the whole script for a multi-line `run`, the command without leading and trailing whitespace for a one-line `run`, and one command per line for a list.
- References with a prefix, such as `${steps.<id>.outputs.<name>}`, `${params.<name>}`, and `${env.<name>}`, have their values.
- `$NAME` and `${NAME}` stay as written when a POSIX or Nix shell on the host or in a sandbox fills them in. Where Dagu fills them in, such as in a container, over SSH, or in a quoted JSON body, the variables that the workflow sets have their values. See [References in `run`](/writing-workflows/quoting-and-escaping#quotes-that-reach-dagu).

#### Inputs in `with`

- Each input has its resolved value. For a custom action, these are the inputs that the step passes, not the fields of the action's definition.
- Only the listed inputs are checked. An input that the step does not set does not match.
- A string matches an input with the same text. Any other value matches by the JSON rule of the [matching rules](#matching-rules), with the text of the input read as JSON.

#### Variables in `env`

- The action receives the `env` of the DAG and the step, the secrets, and the [host variables that Dagu passes to steps](/writing-workflows/environment-variables#host-variables).
- The host variables are a fixed list, such as `PATH` and `HOME`, and those that `env_passthrough` and `env_passthrough_prefixes` add. Any other host variable, such as `AWS_SECRET_ACCESS_KEY`, is not set.
- Only the listed names are checked, each against its exact text. A variable that is not set does not match.
- A secret has the value that the step saw. In a case without a real step, that is the placeholder `<secret:NAME>`. In a case with one, it is the value under `secrets`. The report shows it as `*******`.

#### Invalid `called_with`

These make the case invalid, each with an error under its field:

| Mistake | Error |
|---------|-------|
| `run` on a step written with `action` | `the step runs action <action>, which takes no run; assert with` |
| `with` on a command step | `the step runs a command, which takes no with; assert run` |
| `with` on another step not written with `action`, such as one written with the deprecated `type` field | `the step is not written with action, so it takes no with` |
| `run` on a step with no command or script, such as one written with `type` | `the step has no command or script` |
| `called_with` on a `human.task` step | `a human.task step has no action to call` |
| `called_with` on a `foreach` step | `a foreach step calls only its body steps, which have no step key` |
| `called_with` on a step with `nodes` | `a step with nodes resolves its command in the child run of each node; assert on the child DAG's steps` |
| An empty `called_with`, `with`, or `env` | `holds no assertion` |
| A `run` map without `contains` or `matches` | `must set contains, matches, or both` |
| A `matches` value that is not RE2 | `is not a valid RE2 expression: ...` |

## Fail-Closed Sources

A case is invalid, and none of its steps runs, while the DAG has a source in this table that the case does not handle. The rule covers every step and handler, reached or not.

| Source | Error line | Handled by |
|--------|------------|------------|
| A `params[].eval` with command substitution | `Param "<name>" is computed by a command.` | A value under `params` |
| A DAG `secrets` entry, in a case with a real step | `Secret "<name>" needs a test value because a step runs for real.` | A value under the test file's `secrets` |
| A `{ secret: <ref> }`, in a case with a real step | `Credential "<ref>" needs a test value because a step runs for real.` | A value under the test file's `secrets` |
| A DAG-level precondition with a command check or a substituting `eval` | `The DAG has a precondition that runs a command.` | The case's `precondition` |
| A step action with side effects | `Step "<step>" runs <action> but has no mock.` | A mock, `{}` and the default mock included, or the step under `real` |
| A step precondition with a command check or a substituting `eval` | `Step "<step>" has a precondition that runs a command.` | `precondition` in the step's mock or in `default_mock`, or the step under `real` |
| A command-check `repeat_policy.condition` | `Step "<step>" repeats on a condition that runs a command.` | `condition` in every result of the step's mock, or the step under `real` |
| An object-form `output` entry with `from: file` | `Step "<step>" reads its outputs from a file but has no mock.` | A mock that replaces the action, or the step under `real` |
| A side-effect-free step that repeats without a `limit` | `Step "<step>" repeats without a limit but has no mock.` | A mock that sets a result field, or the step under `real` |
| A `foreach` body step with any source above | `Body step "<body>" of step "<step>" runs a command, so step "<step>" needs a mock.`, or what else the body step does | A mock of the `foreach` step |
| A wait that needs values | `Step "<step>" waits for values the test does not give.` | `review` in the step's mock, also for a real step |
| A source above on a lifecycle handler | The same, with `handler_on.<event>` as `<step>` | The same, keyed by `handler_on.<event>` |
| A source above in the child DAG of a real step | `In child DAG "<dag>", which step "<step>" runs for real, ...; mock step "<step>" instead.` | Nothing. Mock the parent step |

- `<step>` and `<body>` are the step's `id`, or its `name` when it has none. `<action>` is the action's name, such as `ssh.run`, or `a command` for a command step.
- The errors list params, secrets, DAG-level preconditions, steps in DAG order, then handlers.
- A wait needs values when completing it with none would fail: a `human.task` whose form has a `required` property without a `default`, or an `approval` with `required` inputs.
- The [JSON report](#json-report) gives each error the label of its source as `source`: `param <name>`, `secret <name>`, `precondition`, `step <step>`, `handler_on.<event>`, `step <step>, body step <body>`, or, in a child DAG, `step <step>, child <dag>, ` followed by the label in the child.

### The Fix

An invalid case ends with `Add this to the case:` and the case fields that handle every listed source, in the order `params`, `precondition`, `mocks`. Missing secrets follow under `Add this to the test file:`. Each source adds:

| Source | Entry |
|--------|-------|
| A step action with side effects, or a `foreach` body step | `{}` on the step or its `foreach` step, with `outputs` set to `""` for each known output, or `null` for a `type: json` one |
| An `output` with `from: file`, or a step that repeats without a limit, on a side-effect-free step | `exit_code: 0`, with `outputs` as above |
| A step precondition | `precondition: met` in the step's mock |
| A command-check repeat condition | A `condition` that stops the step, `not_met` for `while` and `met` for `until`, in each result |
| A wait that needs values | `review` with `decision: approve` and a value for each required name |
| A secret or credential ref | Its name under `secrets` with `""` |
| A DAG-level precondition | The case's `precondition: met` |
| A substituting `params[].eval` | The param's `default`, else its first `enum` value, else `""` |

A required `human.task` value is its first `enum` or `oneOf` value, else `""`, `0`, or `false` by type. A required `approval` input is `TODO`. A value that another form constraint, such as `pattern`, rejects carries the comment `# replace with a value the form accepts`, and the case stays invalid until it is replaced.

### Other Invalid Cases

A case is also invalid when:

- a mock sets `outputs` that [Mocked outputs](#mocked-outputs) rejects, or the default mock sets `outputs`;
- a mock sets `precondition`, `condition`, or `review` on a step that has no such source;
- `real` lists a `foreach` step;
- a `secrets` key names neither a DAG `secrets` entry nor a credential ref of the DAG;
- `trigger`, `scheduled_at`, `precondition`, `condition`, or `decision` has a value this page does not list;
- `expect` breaks a rule of [Assertions](#assertions) or [Called With](#called-with), or a `notifications` item has an unknown `kind` or sets `step` without `mail_on_error`.

The error line names the field by its path in the case, such as `mocks.build.outputs` or `expect.steps.deploy`. The other cases of the file still run.

### Invalid Test Files

A test file is invalid, and none of its cases runs, when:

- it is not valid YAML, or its top level is not a map;
- it has a field this page does not define, or a field of the wrong type;
- `cases` is missing or empty, a case has no `name` or `expect`, or two cases share a `name`;
- its first document has top-level `steps` and no `cases`, which reads as a DAG. The error suggests a name, such as `smoke-test.yaml` for `smoke.test.yaml`;
- the tested DAG file does not exist, `dag` names a test file, or the DAG fails to load as `dagu start` loads it. Each load error is a line that starts with `The tested DAG does not load:`;
- the tested DAG is a `type: build` DAG.

The other test files still run.

## What Changes Under Test

| Behavior | Under test |
|----------|------------|
| Retry and repeat intervals, backoff, and `delay_sec` | Not waited for, except by real steps. The order and count of executions do not change. |
| `timeout_sec` | Applies as in a real run. A replaced action returns at once. |
| A DAG-level `retry_policy` | `dagu test` retries the run in the same case directory, without waiting, with the trigger type `retry`. |
| Run history, logs, artifacts, and `state` | Kept in a new case directory, removed when the case ends unless `--keep` is set. The configured data directory is not read or written, and `state` starts empty. |
| `mail_on` and `mail_on_error` | Not sent. With `-v`, the text report lists each notification the run would have sent. The JSON report always does. |
| OpenTelemetry export | Off. |
| `stdout` and `stderr` redirect files | Written inside the case directory, for every step that is not real. |
| The DAG's `working_dir`, DAG-level `container` and `ssh`, `tools`, and native resource limits | Set up only when the case has a real step. |
| Secrets | Resolved by no provider. A placeholder `<secret:NAME>` without a real step, the test file's value otherwise. Logs and reports mask both. |
| `queue` and `worker_selector` | Ignored. The case runs in the `dagu test` process. |

A case runs beside the live runs of the same DAG. Neither sees the other, and the case's run does not appear in the DAG's history. An interrupted `dagu test` stops the running case, starts no other, and exits with a non-zero status.

## Updating Expectations

`dagu test --update` reruns the selected cases and replaces each case's expected results, its `expect`, with what the run did. It selects test files and cases as `dagu test` does.

- An asserted run `status` or `attempts`, step `status` or `attempts`, or `notifications` list that does not hold takes the run's value. An assertion that holds stays exactly as written, such as `total: 7.0` against a published `"7"`.
- An asserted output takes its published value. For an object, each key it lists takes its published value, recursively, and no key is added. No output assertion is added.
- A step or handler without an assertion gains its status, and `attempts` when above 1, after the case's last step entry, in DAG order and then handler order. A step entry keeps its form: a status stays a status, and a map keeps its fields.
- A `called_with` value that does not hold takes the step's call: a `run` string takes the resolved text, each listed `with` input takes its resolved value, the listed keys only of an object, and each listed variable takes its text. A secret is written as the step saw it, such as `<secret:API_TOKEN>`. No `called_with` is added.
- No assertion is removed. These stay as written and still fail when they do not hold:
  - `stdout` and `stderr` assertions, and a `called_with` `run` given as `contains` or `matches`;
  - a `with` input or variable that the call lacks, and the `called_with` of a step with no execution;
  - an output the step did not publish, a listed key the published object lacks, and an object where the published value is not one;
  - a number that YAML cannot write exactly, such as an integer above 18446744073709551615.
- Only the changed text is rewritten. Comments, quotes, and the other cases stay. A flow-style map or list that gains an entry is rewritten in block style.
- Each rewrite is read back before it is kept, so the file never gets invalid YAML or a value other than the run's.
- A value that contains the value of a host variable is not written. Dagu does not find a changed form of one. See [Values From the Host](#values-from-the-host).
- A test file is written once its selected cases have run, and only when an `expect` changed, through a temporary file renamed over it. It keeps its mode.

The last line under each case says what happened to its `expect`, whether or not the case passes:

| Text report | JSON `update` | Meaning |
|-------------|---------------|---------|
| `Expect updated.` | `updated` | The run changed its text. |
| `Expect unchanged.` | `unchanged` | The run left its text as it was. |
| `Expect kept because <reason>.` | `kept` | It stays as written whatever the run did. |

The reasons are:

- `the case is invalid`
- `the run did not finish`, such as a case that ran longer than `--timeout`
- `the case is written in flow style or uses a YAML anchor, alias, or merge key`, since a rewrite could change another part of the file. A flow-style `expect` or list inside a block-style case is rewritten.
- `the expect could not be rewritten in place`

The report and the exit status are those of the rewritten cases. A rewritten case passes unless an assertion that stays as written fails.

A test file edited while its cases ran is not written. The other test files still run and the report ends as usual. Then an error goes to stderr, `Error: <path> changed while its cases ran, so its expects were not updated`, with the file's absolute path, and the command exits 1, or 2 when a case or file is invalid. An interrupt leaves the test file whose cases were running as it was.

### Values From the Host

A case's run reads the environment of the host, as `dagu start` does. A **host value** is the value of a host variable that the run uses. The run uses a variable in one of two ways:

- The DAG or a step refers to it, such as `HOST_TOKEN` in the `env` entry `TOKEN: ${HOST_TOKEN}`, in `${env.HOST_TOKEN}`, or in a JSON path such as `${HOST_JSON.token}`.
- `env_passthrough` or `env_passthrough_prefixes` passes it to steps.

A test file usually goes into a repository, and a host value can be a password. So `--update` does not write a value that contains one. The assertion stays as written and fails, and the report names the variable to set:

```text
Step "sync" variable "TOKEN" kept as written because it holds the value of host variable SYNC_TOKEN; set TOKEN under env.
```

Set each variable that the line names under the `env` of the case. The run then takes the value from the case. An entry that is built from another one, such as `AUTH: Bearer ${TOKEN}`, needs its own value, because it gets its value while the DAG loads.

#### Which Assertions Stay as Written

- An output, a `called_with` command, an input, or a variable that contains a host value. In an object, only the keys that contain one stay as written, and the other changed keys are updated.
- The whole `notifications` list, when a recipient of a sent notification contains a host value.
- A `called_with` variable that the step takes directly from the host, `HOME` included, because no `env` entry of the DAG, the step, or the case sets it.

#### Which Values Count

- **JSON**: when a host value is JSON, each string and number in it counts too. A number counts in every form that it takes, so `7.36491e5` also counts as `736491`.
- **Short values**: a host value, or a part of a JSON one, that has fewer than four characters counts only when it is the whole value. With `us`, for example, the text `us-east-1` does not count.
- **Not host values**: booleans, empty values, and the variables that Dagu passes to every step. These are its fixed list, such as `PATH` and `HOME`, and the names that start with `DAGU_`, `DAG_`, `LC_`, or `KUBERNETES_`.
- **Changed values**: Dagu does not recognize a host value in another form, such as a part of it (`${HOST_TOKEN#Bearer }`) or an encoded copy, so `--update` can write it to the file. Keep credentials in the DAG's `secrets`, and set other values under the `env` of the case.

## Report

The report goes to stdout. A test file appears by its path relative to the current directory when it is under it, and by its absolute path otherwise.

The text, JSON, and JUnit reports show the values of secrets as `*******`. In failed `outputs` and `called_with` assertions, they also hide [host values](#values-from-the-host). A host value in the recipient of a notification stays readable.

### Text Report

```text
PASS   workflows/release.test.yaml: deploys the built image  0.24s
FAIL   workflows/release.test.yaml: a tag that is not a version skips the deploy  0.17s
       Step "deploy": expected status skipped, got aborted.
ERROR  workflows/ship.test.yaml: ships
       Step "deploy" runs ssh.run but has no mock.
       Add this to the case:
         mocks:
           deploy: {}
ERROR  workflows/cleanup.yaml: DAG does not load
       Step "prune": unknown field "depnds". Did you mean "depends"?

Cases: 1 passed, 1 failed, 1 error
DAGs: 1 does not load, 1 has no tests
```

- Each case starts with a line, in run order: `PASS   <file>: <case>  <duration>`, `FAIL   <file>: <case>  <duration>`, or `ERROR  <file>: <case>` for an invalid case.
- An invalid test file has the one line `ERROR  <file>: test file is invalid`, and its cases do not appear. A [DAG without tests](/writing-workflows/workflow-tests#dags-without-tests) that fails to load has the line `ERROR  <file>: DAG does not load`, after every test file. One that loads has no line.
- The lines under a case or file are indented to align with `<file>`. Each is a sentence.
- Under a case that ran, in this order: one line per failed assertion; with `-v`, `Default mock: <steps>.`, `Approved automatically: <steps>.`, and one `Would send <kind> to <recipients>.` line per notification; `Kept the case directory "<path>".` with `--keep`; and, with `--update`, the [update outcome](#updating-expectations).
- With `--update`, one line for each assertion that stays as written because of a [host value](#values-from-the-host) comes before the update outcome: `<label> kept as written because it holds the value of host variable <names>; set <variables> under env.`
  - `<label>` is `Step "<key>" output "<name>"`, `Step "<key>" command`, `Step "<key>" input "<name>"`, `Step "<key>" variable "<name>"`, or `Notifications`.
  - For more than one host variable, the line says `the values of host variables`.
  - The part after the semicolon is missing when no variable of the step contains the value, and always for `Notifications`.
- Under an invalid case or file: one line per error, then the fix of an invalid case.
- A blank line and the summary end the report: `Cases: <passed> passed`, with `, <failed> failed` and `, <errors> errors` when there are any; `Test files: <n> are invalid` when a test file is invalid; and `DAGs: <n> do not load, <n> have no tests` for the DAGs without tests, each part only when its count is not zero.
- `PASS` is green, and `FAIL` and `ERROR` are red, only on a terminal, or when `FORCE_COLOR` or `CLICOLOR_FORCE` is set. `NO_COLOR` turns color off. Color changes no text.

A failed assertion reads, for example, `Run: expected status succeeded, got failed.`, `Step "deploy": expected status skipped, got aborted.`, `Step "deploy": expected 3 attempts, got 1.`, or `Step "count": output "files" is "2", expected "3".` A case that runs longer than `--timeout` fails with `Did not finish within <timeout>.`, and its assertions are not evaluated.

A failed `called_with` part reads:

- `Step "<key>": called with <text>, expected <text>.`;
- `Step "<key>": called with <text>, expected it to contain <text>.`, or `expected it to match <regexp>.`;
- `Step "<key>": input "<name>" is <value>, expected <value>.`, and `variable "<name>"` for a variable, with `is not set` when the call lacks it;
- `Step "<key>": expected a call, got none.`, for a step with no execution.

Values other than a command are written as JSON, such as `Step "notify": input "headers" is {"Authorization":"Bearer *******"}, expected {"Authorization":"Bearer other"}.`

### JSON Report

`--format json` writes exactly one JSON object to stdout once every case has ended.

| Top-level field | Present | Meaning |
|-----------------|---------|---------|
| `cases` | Always | One object per case that ran or was invalid, in run order. |
| `invalid_files` | When a test file, or a DAG without tests, is invalid | One object per invalid test file, then one per DAG without tests that fails to load, each with `file` and `errors`. |
| `untested_dags` | When a DAG without tests loads | The file of each DAG without tests that loads. |

| Case field | Present | Meaning |
|------------|---------|---------|
| `file` | Always | The test file. |
| `name` | Always | The case name. |
| `result` | Always | `pass`, `fail`, or `invalid`. |
| `duration_ms` | When the case ran | Wall-clock time in milliseconds. |
| `failures` | When `result` is `fail` | Failure objects, run assertions first, then steps in `expect.steps` order, then `notifications`. Within a step, `called_with` comes after the streams: its `run`, `contains`, and `matches`, then its `with` inputs and its variables in the order listed. |
| `errors` | When `result` is `invalid` | Error objects: `source`, the [label](#fail-closed-sources), when there is one, and `message`, the error line of the text report. |
| `fix` | When an invalid case has a fix | The fix for the case, as YAML text. |
| `file_fix` | When the fix has `secrets` | The fix for the test file, as YAML text. |
| `default_mocked` | When the default mock applied | Step labels. |
| `auto_approved` | When a wait was approved automatically | Step labels. |
| `notifications` | When the run would have sent one | Objects with `kind`, `to`, and, for `mail_on_error`, `step`. |
| `case_dir` | With `--keep`, when the case ran | Absolute path of the kept case directory. |
| `update` | With `--update` | `updated`, `unchanged`, or `kept`. See [Updating expectations](#updating-expectations). |
| `update_kept` | With `--update`, when a value stays as written because it holds a host value | Objects with `field`, `variables` (the host variables), `step` for a step assertion, and `env` (the variables to set) when there are any. See [Values From the Host](#values-from-the-host). |

| Failure field | Meaning |
|---------------|---------|
| `step` | The step key, for a step assertion, or the step label, for `limit`. |
| `field` | `status`, `attempts`, `outputs.<name>`, `stdout.contains`, `stdout.matches`, `stderr.contains`, `stderr.matches`, `called_with`, `called_with.run`, `called_with.run.contains`, `called_with.run.matches`, `called_with.with.<name>`, `called_with.env.<name>`, `notifications`, `timeout`, `limit`, or `error`. |
| `expected` | The expected value. For `timeout`, the limit in milliseconds. Absent for `called_with` on a step with no execution. |
| `actual` | The actual value, when there is one. Absent for a `called_with` input or variable the call lacks. |

### JUnit Report

`--format junit` writes exactly one JUnit XML document to stdout once every case has ended, so a CI system shows each case as a test result. For the failing test file of [Reading the Report](/writing-workflows/workflow-tests#reading-the-report):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<testsuites tests="2" failures="1" errors="0" time="0.655">
  <testsuite name="workflows/release.test.yaml" tests="2" failures="1" errors="0" time="0.655">
    <testcase name="deploys the built image" classname="workflows/release.test.yaml" time="0.326">
      <system-out>       Default mock: deploy.&#xA;</system-out>
    </testcase>
    <testcase name="a tag that is not a version skips the deploy" classname="workflows/release.test.yaml" time="0.330">
      <failure message="Step &#34;deploy&#34;: expected status skipped, got aborted.">       Step &#34;deploy&#34;: expected status skipped, got aborted.&#xA;       Default mock: deploy.&#xA;</failure>
    </testcase>
  </testsuite>
</testsuites>
```

- Each test file is a `testsuite` named by its path, and each case a `testcase` with the file as `classname`.
- A failed case has a `failure`, and an invalid case an `error`. Its `message` is the first line of the text report under the case, and its text is all of those lines as `-v` prints them, including the fix of an invalid case. A passing case with report lines, such as `Default mock:`, holds them in `system-out`.
- An invalid test file is a suite with one `testcase` named by the file, holding the file's errors. So is a DAG without tests that fails to load.
- `time` is in seconds, and `0.000` for an invalid case.
- Invalid arguments write no XML.

### Exit Status

| Status | Meaning |
|--------|---------|
| `0` | Every selected case passed, or no case was selected, and every DAG without tests loads. |
| `1` | At least one case failed. |
| `2` | At least one test file, case, or DAG without tests is invalid, or the arguments are invalid. |

The highest status that applies wins. With `--update`, a test file edited during the run makes the command exit 1, or 2, as [Updating Expectations](#updating-expectations) describes.

Invalid arguments are:

- an argument that is neither an existing path nor a DAG name in the DAGs directory;
- a directory argument that holds no test file and no DAG file, or that DAG discovery cannot read;
- a file argument that is neither a test file nor a `.yaml` or `.yml` DAG file;
- a DAG file or DAG name with no test file beside it;
- an invalid `--run` expression, a `--format` other than `text`, `json`, or `junit`, a `--timeout` that is not a positive duration, or an unknown flag;
- `--init` with other than one DAG file, or with `--update`, `--run`, `--keep`, `--format json`, or `--format junit`.
