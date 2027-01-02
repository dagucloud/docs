---
description: Pause a workflow until a person approves a step, fills in a form, or talks with an agent. Choose the kind of step, notify reviewers, and see how the run goes on.
---

# Human-in-the-Loop

A workflow can stop at a step and wait for a person, for example to check a staging deployment before production, or to ask where a release should go. When someone has answered, the run goes on from there.

![A run waiting for approval: the approve step shows Waiting and the canvas offers Open actions](/hitl-waiting-run.png)

## Choose a Kind of Step {#choosing-a-step-form}

| You want a person to | Use |
|---|---|
| Check what a step did, then approve it, send it back, or reject the run | [Approval gate](/writing-workflows/approval) |
| Make a decision or enter values before the next steps, or review the results of several steps | [Human task](/writing-workflows/human-tasks) |
| Talk with an AI agent, turn by turn | [Chat step](/writing-workflows/chat-steps) |

To stop a single run before a step, without a change to the YAML, [hold the step](/web-ui/hold-a-step).

### Approval Gate

Add `approval` to a step that does work. The step runs first, and when it has succeeded, it waits for a person. Here, the production deployment starts only after someone has approved the staging deployment:

```yaml
steps:
  - id: deploy_staging
    run: ./deploy.sh staging
    approval:
      prompt: Verify staging before production

  - id: deploy_prod
    depends: [deploy_staging]
    run: ./deploy.sh production
```

- The reviewer approves the step, sends it back to run again, or rejects the run.
- The gate can also ask for text values. Later steps read them as environment variables.
- A gate also works in a [sub-DAG](/writing-workflows/sub-dags), a workflow that a step of another workflow starts. It does not work in a DAG that selects [workers](/server-admin/distributed/workers/) with `worker_selector`.

### Human Task

A step with `action: human.task` runs no command. It shows a prompt and, if you add one, a form. Here, the deployment goes to the environment that the person chose:

```yaml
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

- The person completes the task. With `with.push_back`, the person can also send earlier work back. A human task cannot be rejected.
- Dagu checks the values against the form. Later steps read them as outputs of the step.
- A human task works in a run on a worker, but not in a sub-DAG.

## While a Step Waits {#lifecycle}

The step shows **Waiting**, and the steps that depend on it do not start. Other branches of the run go on. When nothing else can run, the run shows **Waiting** too, and its process ends, so it uses no slot of a worker.

A waiting step has no timeout. It waits until a person does one of these things:

- **Approve or complete:** The step succeeds, and the steps that depend on it can run.
- **Push back:** An earlier step, or the step itself, runs again with the feedback of the reviewer. Then the step waits again. See [Send Work Back](#push-back).
- **Reject:** The step with the approval gate becomes `Rejected`, the steps that depend on it never run, and the run ends `Rejected`. If other steps are still running, they and the steps after them finish first.
- **Stop the run:** Every waiting step ends `Aborted`. See [Stop a Waiting Run](#stopping-a-waiting-run).

A step whose command fails does not wait for approval. It fails like any other step.

When a step of a sub-DAG waits, the runs that called the sub-DAG wait with it. The run at the top, which no other run called, is the **root run**.

## Answer a Waiting Step {#acting-on-a-waiting-step}

In the UI, open the run and select **Open actions**. The **Actions** tab has these buttons:

- **Approval gate:** **Approve**, **Retry** to send the step back, and **Reject**
- **Human task:** **Complete task**, and **Request changes** to send the work back

You can also answer from other places:

- **REST API:** See [Approval Endpoints](/web-ui/api#approval-endpoints) and [Human Task Endpoints](/web-ui/api#human-task-endpoints).
- **MCP:** Use [`dagu_execute`](/mcp/tools#deciding-waiting-steps) with `approve` or `push_back`, and with `reject` for an approval gate.
- **CLI:** Use [`dagu human-task complete`](/getting-started/cli#human-task-complete) and [`dagu human-task push-back`](/getting-started/cli#human-task-push-back). There is no command for approval gates. [Request it](https://github.com/dagucloud/dagu/issues) if you need one.

For a chat step, see [Talk to a Chat Step](/writing-workflows/chat-steps#talk-to-a-chat-step).

You need permission to run DAGs in the workspace of the run. The run records who answered: the signed-in user for the UI, the REST API, and MCP, and the user of the operating system for the CLI.

## Notify Reviewers {#notifying-reviewers}

The **Review** column of the [Cockpit](/web-ui/cockpit) lists the root runs that wait for a person, without any setup. To send a message when a run starts to wait, use one of these:

- **[Notification rule](/web-ui/notifications):** Include the **Waiting** event in a rule in the UI.
- **[Email](/writing-workflows/email-notifications):** Set `mail_on.wait: true` and configure `wait_mail` in the DAG.
- **[Lifecycle handler](/writing-workflows/lifecycle-handlers):** Let `handler_on.wait` run a step. Its variable `DAG_WAITING_STEPS` holds the names of the waiting steps and of the steps [on hold](/web-ui/hold-a-step), separated by commas.

This DAG sends an email and runs a script:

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

The handler and the email run each time the run starts to wait, also when it waits again after an answer.

## Send Work Back {#push-back}

With a **push-back**, the reviewer sends the work back with feedback instead of accepting it. One step and every step that depends on it run again with this feedback, and then the reviewer is asked again.

```mermaid
flowchart LR
    R[Step that runs again first] --> D[Steps that depend on it]
    D --> W{Reviewer}
    W -- approve or complete --> N[Next steps]
    W -- push back with feedback --> R
```

- **Approval gate:** The reviewer can always push back, with **Retry** in the UI. The step of the gate runs again first, or an earlier step that [`approval.rewind_to`](/writing-workflows/approval#push-back) names. Keys in `approval.input` become environment variables. Without `approval.input`, the feedback can have any keys and is in `DAG_PUSHBACK` alone.
- **Human task:** The reviewer can push back when the task sets [`with.push_back`](/writing-workflows/human-tasks#requesting-changes), with **Request changes** in the UI. `with.push_back.rewind_to` names the earlier step that runs again first, and `with.push_back.form` defines the feedback.

The steps that run again lose their previous results, including completed human tasks and approval decisions. Dagu counts the push-backs. This number is the **iteration**.

### Use the Feedback in a Step {#push-back-context}

Every step that runs again because of a push-back receives:

| Variable | Value |
|---|---|
| One variable per declared feedback key, such as `FEEDBACK` | The feedback value, as a string |
| `DAG_PUSHBACK` | JSON with the iteration, latest feedback, and history, kept within 30 KiB. See [format](/writing-workflows/runtime-variables#push-back-context-dag-pushback). |
| `DAG_PUSHBACK_ITERATION`, `${context.pushback.iteration}` | The current iteration |
| `DAG_PUSHBACK_PREVIOUS_STDOUT_FILE` | Path to the step's previous stdout log, when it had one |

The feedback of one push-back, as a JSON object, must fit in 16 KiB. Dagu refuses a larger push-back and leaves the run as it is.

These AI steps get the feedback even if their prompt does not mention it:

- A [`chat.completion`](/step-types/llm/) step continues its previous conversation, with the feedback as the next user message.
- A [`harness.run`](/step-types/harness/) step gets the feedback at the end of its prompt, with the path of a file that holds its previous stdout. An [`agent.run`](/step-types/harness/agent-run) step gets the last 8 KiB of that stdout instead of the path. A [chat step](/writing-workflows/chat-steps) with a coding agent gets neither, because the agent remembers the earlier turns.

An AI step that runs for the first time after a push-back has nothing to revise, so its prompt stays as written. If the model needs the feedback there, put it into the prompt, such as `${FEEDBACK}`.

[Outer Loops](/ai/loops/outer-loop) shows how to review the work of a coding agent with push-backs.

### Push-Backs and Sub-DAGs

When a step that calls a sub-DAG runs again, it starts a new child run, and every step of the child runs again. The earlier child run stays in the list with its logs, but you can no longer act on it. If it was waiting, it ends `Aborted`.

A run that `dag.enqueue` started is independent and goes on. The step enqueues another one.

## How the Run Goes On {#resuming}

A run goes on when a person answers a waiting step. An **answer** is an approval, a rejection, a push-back, a completed human task, a chat message, the end of a chat, or the reply to a question of a coding agent. The run keeps its run ID, and these rules apply:

- **Steps that have finished do not run again** and keep their results. Only a push-back resets finished steps. A failed, aborted, or rejected step runs again only when you [retry it](/web-ui/fix-a-failed-run#retry-step).
- **The DAG definition stays the same.** The run uses the one that it started with, not later changes to the YAML file.
- **Other waiting steps keep waiting.** The run executes the steps that can run now, then shows `Waiting` again. If no step can run yet, Dagu stores the answer, and the run keeps waiting until a step can run or no step waits for a person any more.
- **A run that is still busy goes on without a break.** The new steps start beside the running ones.
- **A run that shows `Waiting` starts again.** It checks the preconditions of the DAG and runs `handler_on.init` once more.

In a [build workflow](/writing-workflows/incremental-workflows), a step that declares `inputs` does not resume the run while another step still waits.

### When You Need a Scheduler

An answer to a human task always resumes a waiting run through the queue. Every other answer starts the run at once, unless the DAG belongs to an enabled [global queue](/server-admin/queues), which the server configuration defines.

A run that goes through a queue needs a running scheduler, which `dagu start-all` includes.

## Stop a Waiting Run {#stopping-a-waiting-run}

To end a waiting run without an answer, stop its root run with **Stop** in the UI, [`dagu stop --run-id <id> <dag>`](/getting-started/cli#stop), the [REST API](/web-ui/api#stop-or-cancel-dag-run), or MCP `dagu_execute` `stop`. The run ends `Aborted` without running anything: waiting steps become `Aborted`, steps that have not started never run, and waiting sub-DAG runs end `Aborted` too.

A waiting sub-DAG run cannot be stopped on its own. When you retry a stopped run, its human tasks open again.

## When No Worker Is Up {#no-worker}

A run may need a [worker](/server-admin/distributed/workers/) to go on. If no matching worker is up when a person answers, Dagu stores the answer, and the run waits for a worker without a time limit. It resumes within seconds after one starts. To end the wait, [stop the run](#stopping-a-waiting-run).

- **Status:** The run shows `Queued` but takes no queue slot. If the step is in a sub-DAG run, that run and the runs that called it keep showing `Waiting` instead.
- **Notifications:** The wait for a worker does not run `handler_on.wait` again, and sends no email or notification.
- **Scheduler:** The scheduler resumes the run, so it must be running. Without it, Dagu keeps an approval, a rejection, and an answer to a human task for later. It refuses every other answer.
- **Library DAGs:** A DAG in the library directory (`paths.alt_dags_dir`) cannot wait for a worker. Dagu refuses a chat message, the end of a chat, and a push-back of an approval gate.
- **OpenCode sessions:** A [managed OpenCode session](/step-types/harness/opencode#managed-sessions) continues only on the worker that started it. While this worker is down, Dagu refuses the reply, and the question stays open.

A worker can also stop just as the run resumes. A root run then stays queued for the next worker and keeps its queue slot. A sub-DAG run on a worker of its own waits up to `coordinator.worker_wait_timeout`, 2 minutes by default. Then it shows `Waiting` again until a worker is up, and `handler_on.wait`, its email, and the notifications run once more.

## If a Run Does Not Resume {#interrupted-resume}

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
