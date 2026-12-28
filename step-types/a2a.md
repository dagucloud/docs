---
description: Delegate work to a remote A2A agent from a workflow step with a2a.send and a2a.get_task, over JSON-RPC and HTTPS and without a model.
---

# A2A

`a2a.send` gives work to a remote agent that speaks the [A2A protocol](https://github.com/a2aproject/A2A) (Agent2Agent). `a2a.get_task` asks how far the work is and gets its result. Neither needs a model.

The agent answers `a2a.send` in one of two ways:

- **A Task**: work that goes on after the answer. Read it with `a2a.get_task` in a step with `repeat_policy` until it ends.
- **A Message**: a complete answer. There is nothing to wait for.

Use these actions when a separately deployed agent does the work and the workflow only submits, waits, and uses the result. To call a tool on an MCP server, use [MCP Call](/step-types/mcp). To run a coding agent CLI as a step, use [Coding Agents](/step-types/harness/). To serve your own DAGs as agents that others call, see [Publish a Workflow](/ai/a2a/publish).

The agent must offer A2A 1.0 with JSON-RPC over HTTPS.

## Basic Usage

Send a request, poll the task until it ends, and print its report:

```yaml
env:
  - A2A_URL: https://agents.example.com/diagnostics

secrets:
  - name: A2A_TOKEN
    provider: env
    key: A2A_TOKEN

steps:
  - id: send
    action: a2a.send
    with:
      agent_url: ${A2A_URL}
      message: Diagnose TICKET-123
      headers:
        Authorization: Bearer ${A2A_TOKEN}
    output: SEND

  - id: wait
    depends: send
    action: a2a.get_task
    with:
      agent_url: ${A2A_URL}
      task_id: ${SEND.task_id}
      history_length: 0
      headers:
        Authorization: Bearer ${A2A_TOKEN}
    output: TASK
    repeat_policy:
      repeat: until
      condition: ${TASK.state}
      expected: "re:^(completed|failed|canceled|rejected|input-required|auth-required)$"
      interval_sec: 10
      limit: 360
      on_limit: fail

  - id: report
    depends: wait
    env:
      - STATE: ${TASK.state}
      - REPORT: ${TASK.artifacts[0].parts[0].text}
    run: |
      test "$STATE" = completed || { echo "task ended as $STATE" >&2; exit 1; }
      printf '%s\n' "$REPORT"
```

- `send` succeeds as soon as the agent accepts the message. `${SEND.task_id}` names the task.
- `wait` polls every 10 seconds. `history_length: 0` keeps each poll small.
- `report` checks for `completed` itself, because a task's state never fails the polling step.

Text from the agent is data. Pass it to scripts through `env`, as above, never inline in `run`, so quotes or `$(...)` in it cannot change the command.

## Task States

`state` is one of:

| State | Meaning |
| --- | --- |
| `submitted`, `working` | Still running. Keep polling. |
| `completed` | Done. Read `artifacts`. |
| `failed`, `canceled`, `rejected` | Ended without a result. |
| `input-required`, `auth-required` | The agent is waiting for someone. |
| `unspecified` | The agent gave no state, or one that A2A 1.0 does not have. |

The step succeeds whatever the state, so a later step must check for `completed`. Poll until the task has ended or the agent is waiting for someone, as in [Basic Usage](#basic-usage). With `on_limit: fail`, the polling step fails when the repeat limit ends the loop first.

## Direct Messages

An agent can answer `a2a.send` with a Message instead of a Task. The output then has `kind: message` and the reply in `text`. A Message ends the exchange, so there is nothing to poll. Branch on `${SEND.kind}`:

```yaml
env:
  - A2A_URL: https://agents.example.com/diagnostics

steps:
  - id: send
    action: a2a.send
    with:
      agent_url: ${A2A_URL}
      message: Summarize TICKET-123
    output: SEND

  - id: use_message
    depends: send
    preconditions:
      - condition: ${SEND.kind}
        expected: message
    env:
      - REPLY: ${SEND.text}
    run: |
      printf 'agent replied: %s\n' "$REPLY"

  - id: wait
    depends: send
    preconditions:
      - condition: ${SEND.kind}
        expected: task
    action: a2a.get_task
    with:
      agent_url: ${A2A_URL}
      task_id: ${SEND.task_id}
      history_length: 0
    output: TASK
    repeat_policy:
      repeat: until
      condition: ${TASK.state}
      expected: "re:^(completed|failed|canceled|rejected|input-required|auth-required)$"
      interval_sec: 10
```

## How the Steps Reach the Agent {#how-it-works}

An agent describes itself in an Agent Card, a JSON file that also names the URL for requests. Each time one of the steps runs, it:

1. Reads the card at `<agent_url>/.well-known/agent-card.json`. When the path of `agent_url` ends in `.json`, that URL is the card itself.
2. Sends one request to the first interface in the card that uses JSON-RPC and A2A 1.0.
3. Writes the result to stdout as one JSON object.

So each poll makes two requests.

```mermaid
sequenceDiagram
    participant S as a2a.send
    participant G as a2a.get_task
    participant A as Remote agent
    S->>A: Read Agent Card
    S->>A: SendMessage
    A-->>S: Task (task_id, state) or Message
    Note over G: A new run can start here<br/>with a saved task_id
    loop repeat_policy until the state ends
        G->>A: Read Agent Card
        G->>A: GetTask(task_id)
        A-->>G: state, artifacts
    end
```

## Recover a Task in a New Run

To resume a task in a new run, for example after Dagu restarted between sending and polling, save `task_id` and `tenant` from the `a2a.send` output. A DAG that starts at `a2a.get_task` with those values and the same `agent_url` reads the same task and sends nothing:

```yaml
env:
  - A2A_URL: https://agents.example.com/diagnostics

params:
  - TASK_ID: task-123
  - TENANT: ""

secrets:
  - name: A2A_TOKEN
    provider: env
    key: A2A_TOKEN

steps:
  - id: wait
    action: a2a.get_task
    with:
      agent_url: ${A2A_URL}
      task_id: ${TASK_ID}
      tenant: ${TENANT}
      history_length: 0
      headers:
        Authorization: Bearer ${A2A_TOKEN}
    output: TASK
    repeat_policy:
      repeat: until
      condition: ${TASK.state}
      expected: "re:^(completed|failed|canceled|rejected|input-required|auth-required)$"
      interval_sec: 10

  - id: verify
    depends: wait
    env:
      - STATE: ${TASK.state}
    run: test "$STATE" = completed
```

Start it with `dagu start recover.yaml -- TASK_ID=task-123`. Credentials come from secrets again; they are not stored with the task. If Dagu stops after the agent accepted a message but before `task_id` was saved, the task ID is lost.

## Retries and Duplicate Work

`a2a.send` sends `SendMessage` once per step execution and never retries on its own. When a failure leaves open whether the agent received the message, such as a dropped connection, a lost response, a 5xx status, or a timeout, the error says `Outcome unknown` and the error output carries `message_id`.

What a second attempt sends:

| Second attempt | Message ID | Duplicate work |
| --- | --- | --- |
| Step `retry_policy` | Same | Only if the agent does not deduplicate by message ID |
| `repeat_policy` on `a2a.send` | New | Yes |
| A retry or rerun of the whole run | New | Yes |

Poll with `repeat_policy` on `a2a.get_task`, which only reads and is safe to retry. To keep one ID across runs, set `message_id`, for example `${DAG_RUN_ID}-delegate`. A 401, 403, or A2A error proves the agent did not accept the message, so those errors carry no `Outcome unknown` note.

## Credentials

Put credentials in `headers` and read them from [secrets](/writing-workflows/secrets), which Dagu masks in step logs.

- `headers` go to the Agent Card request, and to the JSON-RPC request only when its origin (scheme, host, and port) matches `agent_url`. `https://h` and `https://h:443` are the same origin.
- With `headers` set, a card that advertises a JSON-RPC endpoint on another origin fails with `discovery`. Without `headers`, that endpoint is used.
- Redirects are never followed, and only `https` is used.
- Set `agent_url` in the DAG, for example in `env`, not from a parameter. Credentials go to whatever origin `agent_url` names, so a parameter would let whoever starts a run send them to their own server.

An agent can repeat a credential in its answer. The step writes `***` in its place, in its output and in error messages. It masks:

- the value of a header whose name contains `auth`, `cookie`, `key`, `token`, `secret`, or `password`, in any case
- the part of that value after the first space, such as the token in `Bearer <token>`
- the JSON-escaped form of each

Other header values, such as `X-Region: us`, are left alone. Masking applies to string values, not to object keys.

## Configuration

Both actions:

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `agent_url` | Yes | | Absolute `https` URL of the agent. User info, a query string, and a fragment are rejected. |
| `headers` | No | | Headers for the Agent Card and JSON-RPC requests. `Content-Type`, `Accept`, `A2A-Version`, `Host`, `Content-Length`, `Idempotency-Key`, and `X-Idempotency-Key` are rejected. |
| `tenant` | No | Card interface's tenant | Tenant to route the request to. |

`a2a.send`:

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `message` | Yes | | Text of the user message. |
| `context_id` | No | | Context to continue, such as the `context_id` of an earlier answer. |
| `message_id` | No | Derived ID | `messageId` to send, as written. Must not be empty. The default stays the same for the same run attempt, step, repeat index, `foreach` item, and message. |
| `return_immediately` | No | `true` | Ask the agent to answer at once. With `false`, it answers when the task ends, so set `timeout_sec` long enough for the whole task. |

`a2a.get_task`:

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `task_id` | Yes | | ID of the task to read, such as `${SEND.task_id}`. |
| `history_length` | No | Agent's default | Number of most recent history messages to return. `0` returns none. Without it, the agent can return the whole history on every poll. Accepts a reference that resolves to an integer. |

Unknown fields fail validation. `task_id`, `context_id`, `message_id`, and `tenant` must be at most 512 characters without control characters. Header values must not contain line breaks.

## Output

A Task answer, from either action:

| Field | Description |
| --- | --- |
| `kind` | `task` or `message`. |
| `agent_url` | The `agent_url` the step called. |
| `tenant` | The tenant, when one applies. |
| `task_id`, `context_id` | IDs to read the task again or to continue the context. |
| `state` | The task state. See [Task States](#task-states). |
| `status_message` | The agent's status message, or `null`. |
| `history` | Messages of the task, as the agent wrote them. |
| `artifacts` | Results of the task, as the agent wrote them, such as `${TASK.artifacts[0].parts[0].text}`. |
| `metadata` | The task's metadata, when the agent sent any. |
| `sent_message_id` | `a2a.send` only. ID of the message the step sent. |

```json
{"kind": "task", "agent_url": "https://agents.example.com/diagnostics", "task_id": "task-1", "context_id": "ctx-1", "state": "working", "status_message": null, "history": [], "artifacts": [], "sent_message_id": "a3f0c1"}
```

A Message answer has `kind: message`, `message_id`, `context_id`, `task_id` (empty when absent), `role`, `parts`, `text` (the text parts joined by newlines), and `sent_message_id`.

Numbers keep the digits the agent wrote, so integers beyond 2<sup>53</sup> reach later steps unchanged.

## Errors and Limits

The step fails when the call fails. stdout then holds the error kind:

```json
{"error": {"kind": "auth", "message": "agent rejected credentials (HTTP 401)"}}
```

The step error starts with `a2a.send: <kind> error:` or `a2a.get_task: <kind> error:`. Text quoted from the agent or its Agent Card is cut to 1 KiB.

| Kind | Meaning |
| --- | --- |
| `discovery` | The Agent Card is missing, malformed, an A2A 0.3 card, without a JSON-RPC 1.0 interface, or advertises an endpoint that cannot be used. |
| `auth` | HTTP 401 or 403, or an A2A unauthenticated or unauthorized error. |
| `not_found` | The task does not exist: wrong `task_id`, agent, or tenant. |
| `remote` | Another A2A error from the agent. |
| `protocol` | A redirect, or a response that is not a valid A2A answer. |
| `transport` | A network failure, a response lost mid-body, or HTTP 400 or above without an A2A error. |
| `timeout` | The step or DAG timeout elapsed. |
| `canceled` | The run was stopped. |
| `output_limit` | The result is larger than the output capture limit. |

- **Timeouts.** Without `timeout_sec` on the step, the card request and the call share the DAG timeout, or 60 seconds when none applies. Stopping or timing out the local run does not cancel the remote task.
- **Output limit.** With `output`, a result over the DAG's `max_output_size` (1 MB by default) fails with `output_limit` instead of capturing a truncated value. Raise the limit, drop `output`, or set `history_length`. For `a2a.send`, the agent already accepted the message, so the error names `message_id` and, for a Task, its `task_id`: read that task instead of sending again.
- **Outbound A2A steps.** `a2a.send` and `a2a.get_task` do not support:
  - streaming or push notifications
  - canceling or listing tasks
  - extended Agent Cards
  - the gRPC and HTTP+JSON bindings
  - A2A versions other than 1.0
  - plain `http`

Need one of these? [Request it](https://github.com/dagucloud/dagu/issues).
