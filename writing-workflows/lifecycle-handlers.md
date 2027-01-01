---
description: Run setup, alerts, cleanup, and follow-up work at fixed points of a run with handler_on init, success, failure, abort, wait, and exit handlers.
---

# Lifecycle Handlers

`handler_on` runs extra steps at fixed points of a run: before the first step, when the run ends with a given status, when it pauses for a person, and last of all. Use handlers for setup, alerts, cleanup, and follow-up work that should not sit inside the main steps.

```mermaid
flowchart LR
    I["init"] --> S["steps"]
    S --> H["success, failure,<br/>or abort"]
    H --> E["exit"]
    S -->|"pauses for a person"| W["wait"]
```

Handlers run one at a time. One status handler runs, chosen by how the run ended; see [Which Handler Runs](#which-handler-runs). `exit` runs after every outcome except a pause: a run that waits for a person runs only `wait`, and the other handlers run when it resumes and ends.

## Example

```yaml
working_dir: .

handler_on:
  init:
    run: ./acquire-lock.sh daily-load
  success:
    run: ./notify.sh "${context.dag.name} succeeded"
  failure:
    run: ./page-oncall.sh "${context.dag.name} failed" "${context.paths.log_file}"
  abort:
    run: ./rollback.sh
  wait:
    run: ./notify.sh "Waiting for approval of $DAG_WAITING_STEPS"
  exit:
    run: ./release-lock.sh daily-load

steps:
  - id: extract
    run: ./extract.sh
  - id: load
    depends: extract
    run: ./load.sh
```

Each handler is a single step: `run`, `action` with `with`, `env`, `timeout_sec`, `retry_policy`, and the other step fields work as usual. `action: human.task` is not allowed in a handler. `working_dir: .` makes the scripts resolve next to the DAG file; see [Working Directory](/writing-workflows/basics#working-directory).

## Which Handler Runs {#which-handler-runs}

| Handler | Runs when | `${context.run.status}` |
| --- | --- | --- |
| `init` | The DAG preconditions passed, before the first step | `running` |
| `success` | The run ended `succeeded` or `partially_succeeded` | `succeeded`, `partially_succeeded` |
| `failure` | The run ended `failed` or `rejected`, including a DAG `timeout_sec` | `failed`, `rejected` |
| `abort` | The run was stopped, its DAG preconditions were not met, or `init` failed | `aborted` |
| `wait` | The run paused for a [human task](/writing-workflows/human-tasks), an [approval](/writing-workflows/approval), or a [step on hold](/web-ui/hold-a-step) | `waiting` |
| `exit` | Last, after the status handler, whatever the outcome except a pause | The final status |

With a top-level [`retry_policy`](/writing-workflows/durable-execution#root-retry-policy), a failed attempt skips `failure` while DAG retries remain; it runs on the last allowed attempt. `exit` runs on every attempt.

## Execution Rules

- The run stays running until its handlers finish.
- When `init` fails, no step runs and the run ends `aborted`.
- A handler that fails turns a `succeeded` run into `failed`.
- When the DAG `timeout_sec` ends a run, the handlers still run, each limited only by its own `timeout_sec`.
- A handler follows its [`retry_policy`](/writing-workflows/durable-execution#step-retry-policy) as a step does, and only its last attempt counts. A stop of the run does not end its retries.
- `defaults.retry_policy` applies to handlers that have no `retry_policy` of their own.
- A handler can [wait](/writing-workflows/wait-for#handlers) for the internet, a service, or a file with `wait_for`. Without `wait_timeout_sec`, it waits for an hour at most, so that it does not keep the run from ending for days. `defaults.wait_for` applies to handlers too.
- A stop of the run ends the wait of a handler after one full round of checks. When a condition is not met, the handler fails without a retry, or is skipped with `on_wait_timeout: skip`. See [A Handler After a Stop](/writing-workflows/wait-for#a-handler-after-a-stop).
- When a person rejects an [approval](/writing-workflows/approval) while the run is `Waiting`, the run ends at once and no handler runs. When other steps still run at that moment, `failure` and `exit` run after they finish.
- Handler logs appear with the step logs of the run.

## Read Run Information

| Value | In YAML fields | In the script environment |
| --- | --- | --- |
| Final status | `${context.run.status}` | `$DAG_RUN_STATUS` |
| Run ID, DAG name, log file | `${context.run.id}`, `${context.dag.name}`, `${context.paths.log_file}` | `$DAG_RUN_ID`, `$DAG_NAME`, `$DAG_RUN_LOG_FILE` |

Two more values are only in the script environment, as step names with commas between them:

- `$DAG_WAITING_STEPS`, in `wait`: the steps that wait for a person or are on hold.
- `$DAG_FAILED_STEPS`, in `success`, `failure`, `abort`, and `exit`: the steps that failed. It is empty when none failed.

`$DAG_FAILED_STEPS` includes steps that continued under `continue_on: failed`, so a `success` handler can see them too. A step cut off by a stop or the DAG `timeout_sec` ends `aborted` and is not listed.

Handlers cannot read step outputs. `dagu validate` warns that `${steps.<id>.outputs.<name>}` in a handler is left unchanged, and the shell then fails with `bad substitution`. To pass a value from a step, write it to a file in the run's work directory, where the handler can read it:

```yaml
handler_on:
  success:
    run: echo "loaded $(cat rows.txt) rows"

steps:
  - id: load
    run: echo 120 > rows.txt
```

See [Runtime Variables](/writing-workflows/runtime-variables) for every run value.

## Sub-DAG Handler Isolation {#sub-dag-handler-isolation}

A sub-DAG started with `dag.run` or `dag.enqueue` does not inherit `handler_on` from the [base configuration](/server-admin/base-config). Otherwise, a failure alert in `base.yaml` would go out once for the parent and again for every child. A child that needs handlers defines them itself:

```yaml
handler_on:
  failure:
    run: echo "parent failed"

steps:
  - id: transform
    action: dag.run
    with:
      dag: transform-data
---
name: transform-data
handler_on:
  failure:
    run: echo "transform-data failed"

steps:
  - id: process
    run: echo "processing"
```

## Common Handlers

**Email the team.** Use [`mail.send`](/step-types/mail) in a handler for a custom message, or [`mail_on`](/writing-workflows/email-notifications) for the standard status mail:

```yaml
handler_on:
  failure:
    action: mail.send
    with:
      from: dagu@example.com
      to: oncall@example.com
      subject: "${context.dag.name} failed"
      message: "Run ${context.run.id} failed. Log: ${context.paths.log_file}"
```

**Start a follow-up workflow.**

```yaml
handler_on:
  success:
    action: dag.run
    with:
      dag: refresh-dashboards
      params:
        source_run: ${context.run.id}
```

## Related Pages

- [Error Handling](/writing-workflows/error-handling)
- [Email Notifications](/writing-workflows/email-notifications)
- [Automatic Retries](/writing-workflows/durable-execution)
- [YAML Specification](/writing-workflows/yaml-specification#lifecycle-handlers)
