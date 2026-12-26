---
description: Pause a workflow until a person approves a step, fills in a form, or sends the work back, and choose between approval gates and human tasks.
---

# Human-in-the-Loop

A run can stop at a step until a person acts on it. Use an [approval gate](/writing-workflows/approval) to review what a step just produced, a [human task](/writing-workflows/human-tasks) to collect a decision or typed values before work continues, and a [chat step](/writing-workflows/chat-steps) to talk with an agent turn by turn.

![A run waiting for approval: the approve step shows Waiting and the canvas offers Open actions](/hitl-waiting-run.png)

While a step waits, the run shows **Waiting** and the canvas offers **Open actions**. Once nothing else can run, the run releases its process or worker slot. A waiting step has no timeout.

## Choosing a Step Form

::: code-group

```yaml [Approval gate]
steps:
  - id: deploy_staging
    run: ./deploy.sh staging
    approval:
      prompt: Verify staging before production

  - id: deploy_prod
    depends: [deploy_staging]
    run: ./deploy.sh production
```

```yaml [Human task]
steps:
  - id: choose_target
    action: human.task
    with:
      prompt: Choose the deployment target
      form:
        type: object
        properties:
          environment:
            type: string
            enum: [staging, production]
        required: [environment]

  - id: deploy
    run: ./deploy.sh '${steps.choose_target.outputs.environment}'
```

:::

| | Approval gate | Human task |
|---|---|---|
| YAML | `approval` on an executable step | Standalone step, `action: human.task` |
| Before waiting | Runs the step's command or action | Runs nothing |
| Reviewer actions | Approve, push back, reject | Complete; push back when `with.push_back` is set |
| Collected values | String inputs, exported as environment variables | Typed form values, published as step outputs |
| Where it runs | Root DAGs and sub-DAGs; the DAG cannot set `worker_selector` | Root DAGs only, locally or on a distributed worker |
| Act from | UI, REST API, MCP | UI, REST API, MCP, local CLI |

Pick the approval gate when a person checks a command's output or must be able to reject the run. Pick the human task when later steps need typed values, or when a person reviews results that several earlier steps produced.

## Step Lifecycle {#lifecycle}

```mermaid
stateDiagram-v2
    direction LR
    state "Not Started" as NotStarted
    [*] --> NotStarted
    NotStarted --> Running: approval gate
    NotStarted --> Waiting: human task
    Running --> Waiting: command succeeds
    Running --> Failed: command fails
    Waiting --> Succeeded: approve or complete
    Waiting --> NotStarted: push back
    Waiting --> Rejected: reject
    Waiting --> Aborted: stop the run
```

- **Waiting**: the step and the run show `Waiting`. Steps that depend on the waiting step stay `Not Started`. Independent branches keep running, and when nothing else can run, the run stops and releases its process or worker slot. If the run needs a worker and none is up when a person acts, it [waits for one](/writing-workflows/chat-steps#no-worker).
- **Succeeded**: an approval or a completion lets dependent steps run. See [Resuming](#resuming).
- **Push back**: the restart point and every step after it return to `Not Started`, run again with the reviewer's feedback, and the step waits again. See [Push-back](#push-back).
- **Rejected**: approval gates only. Dependents never run, and the run ends `Rejected`. In a run that still runs other steps, those that do not depend on the gate finish first.
- **Aborted**: [stopping the run](#stopping-a-waiting-run) ends every waiting step.

A gate step that fails never waits. It fails like any other step.

## Acting on a Waiting Step

| | Approval gate | Human task |
|---|---|---|
| UI | **Actions** tab: **Approve**, **Retry** (push back), **Reject** | **Actions** tab: **Complete task**, **Request changes** |
| REST API | [Approval Endpoints](/web-ui/api#approval-endpoints) | [Human Task Endpoints](/web-ui/api#human-task-endpoints) |
| MCP | [`dagu_execute`](/mcp/tools#deciding-waiting-steps) `approve`, `push_back`, `reject` | [`dagu_execute`](/mcp/tools#deciding-waiting-steps) `approve`, `push_back` |
| CLI | Not available; [request it](https://github.com/dagucloud/dagu/issues) | [`dagu human-task complete`](/getting-started/cli#human-task-complete), [`push-back`](/getting-started/cli#human-task-push-back) |

Acting on a waiting step requires permission to run DAGs in its workspace. The run records who acted: the authenticated user for the UI, REST API, and MCP, and the OS user for the local CLI.

## Notifying Reviewers

| Channel | Setup |
|---|---|
| [Cockpit](/web-ui/cockpit) | The **Review** column lists root runs waiting for a person. No setup. |
| [Notification rules](/web-ui/notifications) | Include the **Waiting** event in a rule. |
| [Wait handler](/writing-workflows/lifecycle-handlers) | `handler_on.wait` runs a step. `DAG_WAITING_STEPS` holds the comma-separated names of the waiting steps and those [on hold](/writing-workflows/change-a-running-run#hold). |
| [Wait email](/writing-workflows/email-notifications) | Set `mail_on.wait: true` and configure `wait_mail`. |

```yaml
mail_on:
  wait: true

wait_mail:
  from: dagu@example.com
  to:
    - approvers@example.com
  prefix: "[REVIEW REQUIRED]"

handler_on:
  wait:
    run: './notify-slack.sh "Review required: $DAG_WAITING_STEPS"'

steps:
  - id: deploy_staging
    run: ./deploy.sh staging
    approval:
      prompt: Verify staging before production

  - id: deploy_prod
    depends: [deploy_staging]
    run: ./deploy.sh production
```

The wait handler and the wait email run each time the run enters `Waiting`, including after a resume.

## Push-back

Push-back sends the work back instead of accepting it. A restart point and every step downstream of it run again with the reviewer's feedback, then the checkpoint opens again.

```mermaid
flowchart LR
    R[Restart point] --> D[Downstream steps]
    D --> W{Reviewer}
    W -- approve or complete --> N[Next steps]
    W -- push back with feedback --> R
```

| | Approval gate | Human task |
|---|---|---|
| Enabled by | Always available | [`with.push_back`](/writing-workflows/human-tasks#requesting-changes) |
| Restart point | The step itself, or [`approval.rewind_to`](/writing-workflows/approval#push-back) | `with.push_back.rewind_to`, an upstream step |
| Feedback keys | Free-form; `approval.input` limits what the step sees | Fields of `with.push_back.form` |
| UI action | **Retry** | **Request changes** |

Each push-back increments the iteration. Previous results of the reset steps are discarded, including completed human-task input and approval decisions.

When a reset step calls a [child run](/writing-workflows/sub-dags), a new child run starts and all of its steps run again. The earlier child run stays listed with its logs. It takes no decision, message, hold, or retry anymore, and is aborted if it waits. A run that `dag.enqueue` started is independent: it goes on, and a new one is enqueued.

### Push-back Context

Every step that runs again because of a push-back receives:

| Variable | Value |
|---|---|
| One variable per feedback key, such as `FEEDBACK` | The feedback value, as a string |
| `DAG_PUSHBACK` | JSON with the iteration, latest feedback, and history, kept within 30 KiB. See [format](/writing-workflows/runtime-variables#push-back-context-dag-pushback). |
| `DAG_PUSHBACK_ITERATION`, `${context.pushback.iteration}` | The current iteration |
| `DAG_PUSHBACK_PREVIOUS_STDOUT_FILE` | Path to the step's previous stdout log, when it had one |

The feedback of one push-back, as a JSON object, must fit in 16 KiB because it travels as environment variables. A larger push-back is rejected before the run changes.

AI steps get the feedback without wiring. A [`chat.completion`](/step-types/llm/) step continues its previous conversation with the feedback as the next user message. A [`harness.run`](/step-types/harness/) step gets a push-back block appended to its prompt, with the previous stdout passed as a file path. A step running for the first time after a push-back has nothing to revise, so its prompt stays as written; reference the feedback in the prompt, such as `${FEEDBACK}`, if the model needs it.

[Outer Loops](/ai/loops/outer-loop) builds coding-agent review on push-back.

## Resuming

While other steps run, the run takes the decision itself and goes on in the same attempt. Nothing resumes, and the steps that the decision allows start at once.

A run that shows `Waiting` has no process. The decision is stored with the run, which then resumes as a new attempt of the same DAG run:

- Completed steps keep their results and do not run again.
- The attempt uses the DAG definition stored with the run. Edits to the YAML file after the run started do not apply.
- DAG-level preconditions are checked again and `handler_on.init` runs again.

A decision resumes the run as soon as one step can run, even while other steps keep waiting. The resumed attempt runs that branch and returns to `Waiting` for the rest. When the step that became ready declares build `inputs`, the run instead stays `Waiting` until no manual step remains.

A decision never runs a failed, aborted, or rejected step again. Only a [retry](/writing-workflows/change-a-running-run#retry) does.

Human tasks always resume through the queue. Approval gates start directly unless the DAG belongs to an enabled [global queue](/server-admin/queues). Queued resumes need a running scheduler.

### Stopping a Waiting Run

Stop a waiting root run with **Stop** in the UI, [`dagu stop --run-id <id> <dag>`](/getting-started/cli#stop), the [REST API](/web-ui/api#stop-or-cancel-dag-run), or MCP `dagu_execute` `stop`. The run ends `Aborted` without running anything: waiting steps become `Aborted`, steps that have not started never run, and waiting sub-DAG runs end `Aborted` too.

A waiting sub-DAG run cannot be stopped on its own; stop its root run. Retrying a stopped run opens its human tasks again.

## Related

- [Approval Gates](/writing-workflows/approval): review a step's output, approve, push back, or reject
- [Human Tasks](/writing-workflows/human-tasks): typed forms, generated outputs, and the CLI
- [Chat Steps](/writing-workflows/chat-steps): talk with an agent in a step, turn by turn
- [Change a Running Run](/writing-workflows/change-a-running-run): hold and retry steps while a run is going
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers): `handler_on.wait`
- [Cockpit](/web-ui/cockpit): the review queue across runs
