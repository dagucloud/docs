---
description: Hold a step, retry or settle a failed step, and act on a waiting step while the other steps of the same run go on.
---

# Change a Running Run

You can act on single steps while a run is going. The run does not stop, and the steps that you leave alone are not touched.

| Action | Applies to | Effect |
|---|---|---|
| [Hold](#hold) | A step that has not started | The step does not start until you release it |
| [Release](#hold) | A step on hold | The step can start again |
| [Retry step](#retry) | A failed step | The step runs again, then the steps that its failure blocked |
| [Set the status](#set-status) | A failed step | The step counts as succeeded or skipped, and the steps that its failure blocked run |
| Approve, push back, reject, complete | A step that [waits for a person](/writing-workflows/human-in-the-loop) | The run goes on with what the decision allows |
| Send a message, end a chat | A [chat step](/writing-workflows/chat-steps) that waits | The next turn runs, or the chat ends |

All of them need permission to run the DAG.

## Hold a Step {#hold}

Hold a step to look at something before it runs, such as a deployment later in the run.

```bash
dagu hold    --run-id=<run-id> --step=deploy release
dagu release --run-id=<run-id> --step=deploy release
```

In the UI, select the step and use **Hold** and **Release**. Over REST, send `{"hold": true}` or `{"hold": false}` to `PUT /dag-runs/{name}/{dagRunId}/steps/{stepName}/hold`.

- The step shows **On hold** once the run reaches it. The steps after it wait, and other steps go on.
- When nothing else is left to do, the run shows **Waiting** and its process exits. A release continues it.
- A retry of the run or of an earlier step keeps the hold. A retry of the held step removes it and runs the step.
- A new run has no holds.

## Retry a Failed Step {#retry}

Fix the cause, then retry the step. The rest of the run does not have to finish first.

```bash
dagu retry --run-id=<run-id> --step=upload etl
```

In the UI, use **Retry step**. The step runs again in the same attempt, and the steps that its failure blocked follow. When they succeed, the run succeeds.

The retry is refused, with the reason, when:

- a later step already used the failed result, for example under `continue_on: failed`
- the failure was already retried
- a precondition of the step is not met now
- the run is being stopped, or all of its steps have ended

`--downstream` and a retry without `--step` need a run that has ended.

## Set the Status of a Failed Step {#set-status}

When you did the work of a failed step yourself, set the step to succeeded instead of running it again. The steps that its failure blocked then run in the same run.

In the UI, use **Change status** on the failed step. Over REST, name the failure with the `failureId` from the run details. `outputs` gives the later steps the values that they read:

```bash
curl -X PATCH "$DAGU_URL/dag-runs/etl/$RUN/steps/upload/status" -H "$AUTH" \
  -H "Content-Type: application/json" \
  -d '{"status": 4, "failureId": "<failureId>", "outputs": {"FILE_URL": "s3://bucket/day.csv"}}'
```

- While the run is going, only a failed step can be set, to succeeded (`4`), skipped (`5`), or partially succeeded (`6`). `outputs` needs succeeded. The UI offers succeeded without outputs.
- Outputs are stored as given. Do not put secrets in them.
- The request is refused when a later step already used the failed result, or when the `failureId` is no longer the latest failure of the step.
- A human task, a build step, a failed router, and the steps of an agent DAG cannot be set while the run is going.
- Once the run has ended, any step but a human task can be set, and `failureId` is optional.

## Child Runs

Add `--sub-run-id=<child-run-id>` for a step of a [child run](/writing-workflows/sub-dags), at any depth. A failed step can be retried after its child run has ended, too: only that child run runs again, and a parallel step keeps the results of its other children. The status of a step can be set only while its child run is running, or once the root run has ended.

A few steps can be changed only once the root run waits or has ended, such as those below a call with `repeat_policy` or `nodes`. The refusal says so.

## Workers

The same actions work for a run on a [worker](/server-admin/distributed/). The run takes a change about a second later. The coordinator and the worker must run a version that supports it; an older one refuses the change, and nothing happens.

When a run does not confirm a change within seven seconds, for example because its worker cannot reach the coordinator, the request ends with a message that says so. The run can still apply the change. Read the run before you try again.

An agent DAG takes decisions only when it waits, and its steps cannot be held.

## Related

- [Human-in-the-Loop](/writing-workflows/human-in-the-loop): steps that wait for a person
- [Durable Execution](/writing-workflows/durable-execution): automatic retries
- [`dagu hold` and `dagu release`](/getting-started/cli#hold), [`dagu retry`](/getting-started/cli#retry)
