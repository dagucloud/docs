---
description: Pause a workflow until a person approves a step, fills in a form, or sends the work back, and choose between approval gates and human tasks.
---

# Human-in-the-Loop

A run can stop at a step until a person acts on it. Use an [approval gate](/writing-workflows/approval) to review what a step just produced, a [human task](/writing-workflows/human-tasks) to collect a decision or typed values before work continues, and a [chat step](/writing-workflows/chat-steps) to talk with an agent turn by turn.

![A run waiting for approval: the approve step shows Waiting and the canvas offers Open actions](/hitl-waiting-run.png)

While a step waits, the other branches of the run go on. When nothing else can run, the run shows **Waiting** and its process ends, so it uses no worker slot. The canvas then offers **Open actions**. A waiting step has no timeout.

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

- **Waiting**: steps that depend on the waiting step stay `Not Started`. Other branches go on.
- **Approve or complete**: the step succeeds, and the steps that depend on it can run. See [Resuming](#resuming).
- **Push back**: an earlier step, or the step itself, runs again with the feedback of the reviewer. Then the step waits again. See [Push-back](#push-back).
- **Reject**: only an approval gate has this action. Steps that depend on the gate never run, and the run ends `Rejected`. If other steps are still running, they and the steps after them finish first.
- **Stop the run**: every waiting step ends `Aborted`. See [Stopping a Waiting Run](#stopping-a-waiting-run).

A step whose command fails does not wait for approval. It fails like any other step.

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
| [Wait handler](/writing-workflows/lifecycle-handlers) | `handler_on.wait` runs a step. `DAG_WAITING_STEPS` holds the comma-separated names of the waiting steps and those [on hold](/web-ui/hold-a-step). |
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

When a step that calls a [sub-DAG](/writing-workflows/sub-dags) runs again, it starts a new child run, and every step of the child runs again. The earlier child run stays in the list with its logs, but you can no longer act on it. If it was waiting, it ends `Aborted`. A run that `dag.enqueue` started is independent and goes on. The step enqueues another one.

### Push-back Context

Every step that runs again because of a push-back receives:

| Variable | Value |
|---|---|
| One variable per feedback key, such as `FEEDBACK` | The feedback value, as a string |
| `DAG_PUSHBACK` | JSON with the iteration, latest feedback, and history, kept within 30 KiB. See [format](/writing-workflows/runtime-variables#push-back-context-dag-pushback). |
| `DAG_PUSHBACK_ITERATION`, `${context.pushback.iteration}` | The current iteration |
| `DAG_PUSHBACK_PREVIOUS_STDOUT_FILE` | Path to the step's previous stdout log, when it had one |

The feedback of one push-back, as a JSON object, must fit in 16 KiB because it travels as environment variables. A larger push-back is rejected before the run changes.

AI steps get the feedback without wiring. A [`chat.completion`](/step-types/llm/) step continues its previous conversation with the feedback as the next user message. A [`harness.run`](/step-types/harness/) step gets a push-back block appended to its prompt, with the previous stdout passed as a file path. A [chat step](/writing-workflows/chat-steps) with a coding agent gets no such path, because the agent remembers the earlier turns. A step running for the first time after a push-back has nothing to revise, so its prompt stays as written; reference the feedback in the prompt, such as `${FEEDBACK}`, if the model needs it.

[Outer Loops](/ai/loops/outer-loop) builds coding-agent review on push-back.

## Resuming

A run goes on when a person answers a waiting step. An **answer** is an approval, a rejection, a push-back, a completed human task, a chat message, the end of a chat, or the reply to a question of a coding agent. The run keeps its run ID, and these rules apply:

- **Steps that have finished do not run again** and keep their results. Only a push-back resets finished steps. A failed, aborted, or rejected step runs again only when you [retry it](/web-ui/fix-a-failed-run#retry-step).
- **The DAG definition stays the same.** The run uses the one that it started with, not later changes to the YAML file.
- **Other waiting steps keep waiting.** The run executes the steps that can run now, then shows `Waiting` again.

If the run is still running other steps, the new steps start beside them.

If the run shows `Waiting`, Dagu starts it again when a step can run, or when no step waits for a person any more. Otherwise Dagu stores the answer, and the run keeps waiting. When the run starts again, it checks the preconditions of the DAG and runs `handler_on.init` once more.

An answer to a human task always resumes the run through the queue. Every other answer starts the run at once, unless the DAG belongs to an enabled [global queue](/server-admin/queues). A run that goes through a queue needs a running scheduler.

In a [build workflow](/writing-workflows/incremental-workflows), a step that declares `inputs` does not resume the run while another step still waits.

### When No Worker Is Up {#no-worker}

A run may need a [worker](/server-admin/distributed/workers/) to go on. If no matching worker is up when a person answers, Dagu stores the answer, and the run waits for a worker without a time limit. It resumes within seconds after one starts. To end the wait, [stop the run](#stopping-a-waiting-run).

- **Status:** The run shows `Queued` but takes no queue slot. If the step is in a sub-DAG run, that run and the runs that called it keep showing `Waiting` instead.
- **Notifications:** The wait for a worker does not run `handler_on.wait` again, and sends no email or notification.
- **Scheduler:** The scheduler resumes the run, so it must be running. Without it, Dagu keeps an approval, a rejection, and an answer to a human task for later. It refuses every other answer.
- **Library DAGs:** A DAG in the library directory (`paths.alt_dags_dir`) cannot wait for a worker. Dagu refuses a chat message, the end of a chat, and a push-back of an approval gate.
- **OpenCode sessions:** A [managed OpenCode session](/step-types/harness/opencode#managed-sessions) continues only on the worker that started it. While this worker is down, Dagu refuses the reply, and the question stays open.

A worker can also stop just as the run resumes. A root run then stays queued for the next worker and keeps its queue slot. A sub-DAG run on a worker of its own waits up to `coordinator.worker_wait_timeout`, 2 minutes by default. Then it shows `Waiting` again until a worker is up, and `handler_on.wait`, its email, and the notifications run once more.

### If a Run Does Not Resume {#interrupted-resume}

Dagu stores an answer first and resumes the run second. If the resume fails with an error, the kind of answer decides whether Dagu keeps it:

| Answer | Kept? | What to do |
|---|---|---|
| Approval or rejection | Yes | Do not decide again. A running scheduler tries again by itself. For an approval in a root run, you can also select **Retry resume** on the **Actions** tab. |
| Completion or push-back of a human task | Yes | Select **Retry queue** on the **Actions** tab, or repeat the same CLI command. Nobody has to enter the values again. |
| Push-back of an approval gate | No | The step waits as before. Push it back again. |
| Chat message or end of a chat | No | The step waits as before. Send the message or end the chat again. |
| Reply to a managed OpenCode session | No | The question stays open. Reply again. |

While a kept answer waits for its resume, the UI shows **Approval saved; resume failed.** or **Tasks saved; resume failed.** The REST API can also resume the run after an [approval](/web-ui/api#approval-endpoints) or a [human task](/web-ui/api#retry-human-task-resume-queue). You can repeat each of these actions safely: it never starts the run twice.

**If the server or `dagu chat` stops** after it has stored an answer, the answer is kept, whatever its kind. The scheduler resumes the run, usually within two minutes. For a human task, use **Retry queue** instead. Before you send a message again, check that the step waits for one.

**If the scheduler cannot resume the run,** it tries six times and then logs `Gave up resuming a DAG run after its manual action`. The answer stays stored. Fix the error that the log names, then continue the run with `dagu retry --run-id <run-id> <dag>`. Use this command too when no scheduler runs, or when the DAG is in the library directory.

**For a sub-DAG run,** also name the step to run: `dagu retry --run-id <root-run-id> --sub-run-id <id> --step <step> <root-dag>`. A sub-DAG run resumes only while its root run waits. Once the root run has ended, only a reply to a managed OpenCode session still resumes it.

### Stopping a Waiting Run

Stop a waiting root run with **Stop** in the UI, [`dagu stop --run-id <id> <dag>`](/getting-started/cli#stop), the [REST API](/web-ui/api#stop-or-cancel-dag-run), or MCP `dagu_execute` `stop`. The run ends `Aborted` without running anything: waiting steps become `Aborted`, steps that have not started never run, and waiting sub-DAG runs end `Aborted` too.

A waiting sub-DAG run cannot be stopped on its own; stop its root run. Retrying a stopped run opens its human tasks again.

## Related

- [Approval Gates](/writing-workflows/approval): review a step's output, approve, push back, or reject
- [Human Tasks](/writing-workflows/human-tasks): typed forms, generated outputs, and the CLI
- [Chat Steps](/writing-workflows/chat-steps): talk with an agent in a step, turn by turn
- [Hold a Step](/web-ui/hold-a-step): stop one run before a step, without YAML
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers): `handler_on.wait`
- [Cockpit](/web-ui/cockpit): the review queue across runs
