---
title: A2A Messages and Tasks
description: Send params to a published A2A agent, reply with plain text, wait for or stream the result, resend safely, and cancel the task.
---

# Messages and Tasks

A message starts a run of a published workflow, and the task is that run. This page covers what a caller can send, what comes back, and how to stop it. `A2A_CURL` and `DAGU_URL` in the commands come from [Call the Agent](/ai/a2a/publish#_4-call-the-agent).

## Send Parameters

A message holds exactly one part. The part decides the workflow's params:

| Part | Example | Params of the run |
| --- | --- | --- |
| Data | `{"data": {"TEXT": "one two three"}}` | The JSON object, as with a REST start |
| Text | `{"text": "one two three"}` | `TEXT=one two three`, through `text_param` |

- Params are validated as for any run. Invalid params start no run.
- A text part needs `text_param` in the publishing file.
- The Agent Card lists the accepted params and the output types under `capabilities.extensions`.

[Message Rules](/ai/a2a/reference#message-rules) lists every field a message needs.

## Reply With Plain Text

Chat clients show a data part as raw JSON, such as `{"summary": "3 words"}`. To reply with text, name the workflow's output in `text_output`:

```yaml
# dags/a2a/summarize.yaml
dag: summarize
text_param: TEXT
text_output: summary
```

The `outputs` artifact of a completed task then holds one text part:

```json
{
  "artifactId": "outputs",
  "name": "outputs",
  "parts": [{ "text": "3 words", "mediaType": "text/plain" }]
}
```

- The workflow must have exactly one root output, and its step must declare it as a string: an `outputs` entry of type `string` or with no type, or a `type: string` property of `output_schema`, such as a chat step's reply. Otherwise the publishing file is invalid.
- The Agent Card adds `text/plain` to `defaultOutputModes`.
- A task whose run used an earlier version of the workflow, with other outputs or a non-string output, keeps the data part.
- A caller that reads the data part, such as the `result` step in [Call From Another Server](/ai/a2a/call), reads `parts[0].text` instead.

## Answer at Once or Wait

`SendMessage` waits while the run works. It returns when one of these happens:

- the run ends
- the run waits for a person, such as an [approval](/writing-workflows/approval)
- `a2a.max_wait` passes, 30 seconds by default

It then answers with the task as it is. To get the task back at once, send `"configuration": {"returnImmediately": true}` in `params`. For long workflows, answer at once and poll `GetTask`, or [stream the task](#stream-a-task).

## Stream a Task

With `SendStreamingMessage`, the caller gets each change as it happens instead of polling. It takes the same `params` as `SendMessage` and answers with server-sent events. Requires Dagu v2.31.0 or later.

```bash
curl -N -K "$A2A_CURL" -X POST "$DAGU_URL/a2a/agents/summarize" \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0", "id": 1, "method": "SendStreamingMessage",
    "params": {"message": {
      "messageId": "ticket-124", "role": "ROLE_USER",
      "parts": [{"text": "The disk on db-1 is full"}]
    }}
  }'
```

The `result` of each event holds one of these, in this order:

| Key | Sent |
| --- | --- |
| `task` | Once, first |
| `statusUpdate` | On each change of the task's state |
| `artifactUpdate` | Once, with the `outputs` artifact, when the task completes with outputs |
| `statusUpdate` | Last, with the final state |

- The stream closes when the task ends or `a2a.max_wait` passes, 30 seconds by default. If the last state is not final, continue with `SubscribeToTask` and `"params": {"id": "<task ID>"}`. It starts from the task as it is now.
- `stream_progress: true` in the [publishing file](/ai/a2a/reference#publishing-file) also sends the tool calls of [ACP agent](/step-types/harness/acp) steps as `statusUpdate` events. Each has only an ID, the kind of tool, and its status, never its input or result.

## Retry a Message

A message ID makes a send safe to repeat. Resend the same `messageId` with the same params, and Dagu answers with the original task. It does not start a second run.

- Reuse the `messageId` when a response was lost. A step `retry_policy` on `a2a.send` does this for you.
- The replay must come from the same caller, to the same agent.
- It works while the run is kept in history and the params still resolve the same.
- The same `messageId` with other params gets an `InvalidParamsError`.

Step retries work as usual inside the run. Once the run ends, Dagu does not retry or rerun it. To run the workflow again, send a new message with a new `messageId`.

## Cancel a Task

Canceling stops the run behind a task that is queued or running. A task that has ended cannot be canceled.

To try it, publish a slow workflow as the agent `slow`:

```yaml
# dags/slow.yaml
steps:
  - run: sleep 120
```

```yaml
# dags/a2a/slow.yaml
dag: slow
```

Send it a message that answers at once, and keep the task ID. Each try needs a new `messageId`. This uses `jq` to read the ID:

```bash
TASK_ID=$(curl -s -K "$A2A_CURL" -X POST "$DAGU_URL/a2a/agents/slow" \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0", "id": 1, "method": "SendMessage",
    "params": {
      "message": {"messageId": "slow-'"$(date +%s)"'", "role": "ROLE_USER", "parts": [{"data": {}}]},
      "configuration": {"returnImmediately": true}
    }
  }' | jq -er '.result.task.id') || { echo "No task ID came back."; unset TASK_ID; }
```

If no task ID came back, stop and send the message again without `jq` to read the error. Otherwise, cancel the task while it runs:

```bash
curl -K "$A2A_CURL" -X POST "$DAGU_URL/a2a/agents/slow" \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{"jsonrpc": "2.0", "id": 2, "method": "CancelTask", "params": {"id": "'"${TASK_ID:?no task ID}"'"}}'
```

| Run when canceled | Result |
| --- | --- |
| Queued | Removed from the queue. |
| Running or waiting for a person | Stopped. The answer can still say working, so poll until it says canceled. |
| Still starting | Not canceled yet. Try again once it runs. |
| Ended | `TaskNotCancelableError`. |

## Group Messages in a Context

A caller can send the same `contextId` with several messages, such as those of one conversation or ticket. Each message still starts its own run. The workflow reads which context it belongs to:

| Reference | Value |
| --- | --- |
| `${context.a2a.context_id}` | The `contextId` the caller sent, or the task ID without one. Also `DAGU_A2A_CONTEXT_ID` in the environment. From v2.30. |
| `${context.a2a.context_key}` | A key for this caller, agent, and `contextId`. From v2.31.0. |

Two callers can send the same `contextId`, so use `context_key` to name stored state, such as an agent's session. It identifies the context and grants no access. In a script, read the ID as `"$DAGU_A2A_CONTEXT_ID"`, since the caller chose its text.

## Who Can Read or Cancel a Task

A task belongs to the caller that created it. That is the service account, or the user who owns the key.

- Another key of the same service account can read and cancel the task. So you can [rotate](/server-admin/authentication/service-accounts#rotate-a-key) a caller's key without losing its tasks.
- Reading a task also needs access to the run's workspace. It does not need permission to run the workflow.
- Canceling a task also needs permission to run the workflow.
- Both need the agent to stay published. A retired agent still counts as published.
- A read or cancel that fails these checks gets `TaskNotFoundError`.
