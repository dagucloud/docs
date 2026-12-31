---
description: What happens when a step fails, and how retry_policy, continue_on, lifecycle handlers, timeouts, and mail settings change the outcome of a run.
---

# Error Handling

By default, a failed step stops the steps that depend on it, and the run fails. You can change this: retry the step, let the run go on, clean up, or tell somebody. This page shows how these settings work together. Each one has its own page with the details.

```mermaid
flowchart TD
    F["step fails"] --> R(["retries left in retry_policy?"])
    R -->|"yes: wait, retry"| F
    R -->|no| C(["continue_on matches?"])
    C -->|no| X["dependents aborted<br/>run failed"]
    C -->|yes| M(["mark_success?"])
    M -->|no| P["dependents run<br/>run partially_succeeded"]
    M -->|yes| S["step succeeded<br/>dependents run"]
```

- Steps that do not depend on the failed step keep running.
- When the run ends, `handler_on.failure` runs for a failed run and `handler_on.success` for a succeeded or partially succeeded one. `handler_on.exit` runs last.
- When the DAG has a `retry_policy` at its top level, the scheduler starts a failed run again. See [DAG retry](/writing-workflows/durable-execution#root-retry-policy) for when `handler_on.failure` runs then.

## Choose a Setting

| You want to | Use | Reference |
| --- | --- | --- |
| Rerun a step that fails intermittently | `retry_policy` on the step | [Automatic Retries](/writing-workflows/durable-execution#step-retry-policy) |
| Retry a step that hangs | `timeout_sec` with `retry_policy.on_timeout` | [Automatic Retries](/writing-workflows/durable-execution#retry-after-a-timeout) |
| Start an attempt only when the internet, a service, or a file is there | `wait_for` | [Wait Before Each Attempt](/writing-workflows/wait-for) |
| Give every step the same retry rule | `defaults.retry_policy` | [Automatic Retries](/writing-workflows/durable-execution#defaults-retry-policy) |
| Start the whole run again after it fails | `retry_policy` at the top level | [Automatic Retries](/writing-workflows/durable-execution#root-retry-policy) |
| Let dependents run after a failure or an expected exit code | `continue_on` | [Continue On](/writing-workflows/continue-on) |
| Clean up or alert when the run ends | `handler_on` | [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| Email the team when the run fails | `mail_on`, `error_mail`, `mail_on_error` | [Email Notifications](/writing-workflows/email-notifications) |
| Fix a failed step by hand while the run goes on | **Retry step** or **Change status** | [Fix a Failed Run](/web-ui/fix-a-failed-run) |
| Stop a step or run that takes too long | `timeout_sec` | [Timeout Control](/writing-workflows/execution-control#timeout-control) |

To route failures to Slack, Teams, webhooks, or incident tools without editing YAML, use [Notifications](/web-ui/notifications) in the UI.

## Example

```yaml
working_dir: .
mail_on:
  failure: true
error_mail:
  from: dagu@example.com
  to: oncall@example.com
  prefix: "[dagu]"

handler_on:
  failure:
    run: ./page-oncall.sh "${context.dag.name} failed in run ${context.run.id}"
  exit:
    run: ./release-lock.sh

steps:
  - id: download
    run: curl -fsS -o orders.csv https://api.example.com/orders.csv
    retry_policy:
      limit: 3
      interval_sec: 10
      backoff: true

  - id: warm_cache
    run: ./warm-cache.sh
    continue_on: failed

  - id: load
    depends: [download, warm_cache]
    run: ./load.sh orders.csv
    timeout_sec: 600
```

`working_dir: .` makes the `./` scripts resolve next to the DAG file; see [Working Directory](/writing-workflows/basics#working-directory). The `smtp` server comes from the [base configuration](/writing-workflows/email-notifications#base-configuration).

| What happens | Result |
| --- | --- |
| `download` fails twice, then succeeds | The run continues. The step records 2 retries, made after 10 s and 20 s. |
| `download` fails 4 times | `load` ends `aborted` and the run `failed`. `page-oncall.sh` runs, then `release-lock.sh`, then the failure mail is sent. |
| `warm_cache` fails | `load` still runs. The run ends `partially_succeeded`; no failure mail is sent. |
| `load` runs past 600 s | The step fails with exit code 124. To retry it, add a `retry_policy` with `on_timeout: true`. |

## Run Status

| Status | When |
| --- | --- |
| `succeeded` | Every step succeeded or was skipped. A step marked with `continue_on.mark_success` counts as succeeded. |
| `partially_succeeded` | At least one step failed, `continue_on` covered every failure, at least one step succeeded, and no step ended `aborted`. Also when no step failed, but one ended `partially_succeeded`, such as a `foreach` with some failed items. |
| `failed` | A step failed and `continue_on` did not cover it, or a step failed and no step succeeded. Also when the DAG `timeout_sec` expired, a DAG precondition could not be evaluated, or a lifecycle handler failed after the steps succeeded. |
| `aborted` | The run was stopped, its DAG preconditions were not met, or `handler_on.init` failed. |
| `rejected` | A person rejected an [approval](/writing-workflows/approval). |

[Lifecycle Handlers](/writing-workflows/lifecycle-handlers#which-handler-runs) lists which handler each status runs, and [Email Notifications](/writing-workflows/email-notifications#which-mail-is-sent) which mail it sends.

## Related Pages

- [Automatic Retries](/writing-workflows/durable-execution)
- [Fix a Failed Run](/web-ui/fix-a-failed-run)
- [Continue On](/writing-workflows/continue-on)
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers)
- [Email Notifications](/writing-workflows/email-notifications)
- [Reliability Examples](/writing-workflows/examples/reliability)
