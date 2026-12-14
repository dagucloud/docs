---
description: Publish Dagu DAGs as A2A 1.0 agents, so other AI agents can discover them, send them work, and read the results with an API key.
---

# Publish DAGs as A2A Agents

A2A (Agent2Agent) is an open protocol for AI agents to call each other. One agent finds another through a JSON description, sends it a message, and follows the work as a task until it ends. Dagu implements [A2A 1.0](https://a2a-protocol.org/v1.0.0/specification/).

Publishing a DAG as an agent lets any A2A client run it. A support agent can start your diagnostics workflow. Another Dagu server can hand work to yours. The DAG keeps its retries, approvals, logs, and history, and the caller gets the DAG's outputs back.

This page covers the server side. To call an A2A agent from a workflow step, see [A2A steps](/step-types/a2a).

Requires Dagu v2.29.0 or later.

## How It Works

```mermaid
sequenceDiagram
    participant C as Caller
    participant D as Dagu
    participant R as Run of the DAG
    C->>D: Read the Agent Card (API key)
    D-->>C: Name, inputs, outputs, endpoint
    C->>D: SendMessage (API key)
    D->>R: Start a run
    D-->>C: Task (id, state)
    loop until the task ends
        C->>D: GetTask(id)
        D-->>C: state, outputs
    end
```

Three terms come up on this page:

- **Agent Card.** A JSON document that describes an agent: its name, inputs, outputs, and where to send messages. Callers read it first.
- **Message.** What the caller sends. Dagu turns it into the DAG's parameters and starts a run.
- **Task.** The work the message started. In Dagu, a task is one run of the published DAG. Its ID is the run ID.

Each published DAG is one agent. A small YAML file, the publishing file, decides which DAGs are published and how callers see them.

## Set Up

The steps below publish a DAG named `summarize` and call it with `curl`.

### 1. Turn On A2A

Add these settings to the server's `config.yaml` and restart the server:

```yaml
public_url: https://dagu.example.com   # the address callers use
a2a:
  enabled: true
```

- `public_url` is required. Dagu builds every agent URL from it. Without it, the server does not start.
- Use the address callers reach, including any reverse-proxy path, such as `https://example.com/dagu`.
- Serve it over HTTPS when the caller is another Dagu server. The `a2a.send` step calls only `https` URLs.

The same settings as environment variables are `DAGU_PUBLIC_URL` and `DAGU_A2A_ENABLED=true`.

### 2. Publish a DAG

Any DAG can be published. Its params become the agent's inputs. Its root [`outputs`](/writing-workflows/yaml-specification) become the task's result.

```yaml
# dags/summarize.yaml
description: Counts the words of a text.
params:
  - name: TEXT
    type: string
    default: hello from dagu
outputs:
  summary: ${count.outputs.summary}
steps:
  - id: count
    env:
      - INPUT: ${TEXT}
    run: |
      words=$(printf '%s' "$INPUT" | wc -w | tr -d ' ')
      printf 'summary=%s words\n' "$words" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: summary
```

Create the publishing file in the `a2a` folder inside your DAGs folder:

```yaml
# dags/a2a/summarize.yaml
dag: summarize
name: Summarize
description: Counts the words of a text.
tags: [example]
text_param: TEXT
```

| Field | Required | Meaning |
| --- | --- | --- |
| `dag` | Yes | Name of the DAG to publish. |
| `name` | No | Name shown to callers. Defaults to the DAG's name. |
| `description` | No | Description shown to callers. Defaults to the DAG's description. |
| `tags` | No | List of words that help callers find the agent. |
| `text_param` | No | Param that a plain-text message fills. Without it, callers must send JSON. |
| `retired` | No | `true` stops new messages. Existing tasks stay readable. See [Retire or Remove an Agent](#retire-or-remove-an-agent). |

The file name is the agent ID. Here it is `summarize`, so the agent lives at `/a2a/agents/summarize`.

- The ID uses letters, digits, `_`, and `-`, up to 64 characters.
- The extension is `.yaml`.
- Each DAG can be published by one file only.

Check the files before callers use them:

```bash
dagu validate dags/a2a
```

The server reads publishing files as they change. Adding, editing, or deleting one needs no restart. [Git Sync](/server-admin/git-sync) tracks them with your DAGs.

### 3. Create a Key for the Caller

Callers authenticate with an API key that accepts the **A2A** surface. Use a [service account](/server-admin/authentication/service-accounts) for it, so the caller has its own identity.

1. Open **Administration** > **Service Accounts** and click **Create account**.
2. Name it, for example `agent-gateway`, and give it the `operator` role. That role can run DAGs.
3. On the account's page, click **Create key**.
4. Under **Accepted Surfaces**, check only **A2A**.
5. Click **Create key** and copy the key. It is shown only once.

![Service account page with one API key that accepts only A2A](/auth-service-account.png)

The A2A surface opens only the A2A endpoints. The same key cannot call the REST API or MCP.

The caller can run only DAGs its account may run. Agents it may not run look as if they do not exist.

### 4. Call the Agent

Store the key in a curl config file, so it stays out of the command line:

```bash
printf 'header = "Authorization: Bearer %s"\n' "$A2A_KEY" > a2a.curl
chmod 600 a2a.curl
```

Read the Agent Card:

```bash
curl -K a2a.curl \
  https://dagu.example.com/a2a/agents/summarize/.well-known/agent-card.json
```

Send a message. The text fills the `TEXT` param, because the publishing file sets `text_param: TEXT`:

```bash
curl -K a2a.curl -X POST https://dagu.example.com/a2a/agents/summarize \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0", "id": 1, "method": "SendMessage",
    "params": {"message": {
      "messageId": "ticket-123", "role": "ROLE_USER",
      "parts": [{"text": "The disk on db-1 is full"}]
    }}
  }'
```

Dagu starts a run and waits for it to end, up to 30 seconds. The answer is the task:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "task": {
      "id": "4DFqKQFeipslIOufaVBtMS",
      "contextId": "4DFqKQFeipslIOufaVBtMS",
      "status": { "state": "TASK_STATE_COMPLETED" },
      "artifacts": [{
        "artifactId": "outputs",
        "name": "outputs",
        "parts": [{ "data": { "summary": "6 words" }, "mediaType": "application/json" }]
      }]
    }
  }
}
```

The DAG's outputs are in the `outputs` artifact. A task that is still running answers with its current state. Read it again later with `GetTask`:

```bash
curl -K a2a.curl -X POST https://dagu.example.com/a2a/agents/summarize \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{"jsonrpc": "2.0", "id": 2, "method": "GetTask", "params": {"id": "4DFqKQFeipslIOufaVBtMS"}}'
```

## Send Parameters

A message holds exactly one part. The part decides the DAG's params:

| Part | Example | Params of the run |
| --- | --- | --- |
| Data | `{"data": {"TEXT": "one two three"}}` | The JSON object, as with a REST start |
| Text | `{"text": "one two three"}` | `TEXT=one two three`, the param named by `text_param` |

Params are validated as for any run. Invalid params start no run and get an `InvalidParamsError`. The Agent Card lists the accepted params under `capabilities.extensions`, with the DAG's output names and types.

Large integers lose precision in a data part. Send numbers beyond 2^53 as strings.

## Send a Message Safely Twice

The `messageId` makes a send safe to repeat. When a caller resends the same `messageId` with the same params, Dagu answers with the existing task. It does not start a second run.

- Reuse the `messageId` when you retry after a lost response.
- A new piece of work needs a new `messageId`.
- The same `messageId` with other params gets an `InvalidParamsError`.

## Answer at Once or Wait

By default, `SendMessage` waits while the run works, up to `a2a.max_wait` (30 seconds). It then answers with the task as it is at that moment.

- Send `"configuration": {"returnImmediately": true}` in `params` to get the task back at once.
- For long DAGs, answer at once and poll `GetTask` every few seconds.
- A run can wait for a person, such as an [approval](/writing-workflows/approval). Its task shows as working, with the message "The run waits for a person in Dagu."

## Cancel a Task

```bash
curl -K a2a.curl -X POST https://dagu.example.com/a2a/agents/summarize \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{"jsonrpc": "2.0", "id": 3, "method": "CancelTask", "params": {"id": "4DFqKQFeipslIOufaVBtMS"}}'
```

- A queued run is removed from the queue.
- A running or waiting run is stopped. The answer can still say working; poll until it says canceled.
- A run that is still starting cannot be canceled yet. Try again once it runs.
- A task that has ended gets `TaskNotCancelableError`.

## Who Can Read a Task

A task belongs to the caller that created it: the service account, or the user who owns the key. Another key of the same service account can read and cancel it. A key of another account gets `TaskNotFoundError`.

So you can [rotate](/server-admin/authentication/service-accounts#rotate-a-key) a caller's key without losing its tasks.

## Call From Another Dagu Server

A workflow on another Dagu server calls the agent with `a2a.send`, then polls with `a2a.get_task`:

```yaml
env:
  - A2A_URL: https://dagu.example.com/a2a/agents/summarize

secrets:
  - name: A2A_TOKEN
    provider: env
    key: A2A_TOKEN

steps:
  - id: send
    action: a2a.send
    with:
      agent_url: ${A2A_URL}
      message: one two three four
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
      expected: "re:^(completed|failed|canceled|rejected)$"
      interval_sec: 2
      limit: 60

  - id: show
    depends: wait
    run: echo "${TASK.artifacts[0].parts[0].data.summary}"
```

[A2A steps](/step-types/a2a) explains each field, retries, and errors.

## Find Published Agents

The AI Catalog lists every agent the key may run, with a link to each Agent Card:

```bash
curl -K a2a.curl https://dagu.example.com/.well-known/ai-catalog.json
```

```json
{
  "specVersion": "0.9",
  "host": { "displayName": "Dagu" },
  "entries": [{
    "identifier": "https://dagu.example.com/a2a/agents/summarize/.well-known/agent-card.json",
    "type": "application/a2a-agent-card+json",
    "url": "https://dagu.example.com/a2a/agents/summarize/.well-known/agent-card.json",
    "displayName": "Summarize",
    "description": "Counts the words of a text.",
    "tags": ["example"]
  }]
}
```

Invalid publishing files and retired agents are left out. Run `dagu validate` on the folder to see why a file is not listed. The server log also names each invalid file.

## See the Runs

Runs started over A2A show **A2A** in the **Trigger** column of **Executions**, with the caller's name. The run ID is the task ID.

![Executions list with two runs of summarize, each triggered by A2A from agent-gateway](/a2a-runs.png)

A run started over A2A cannot be retried. A retry would change the task the caller already holds. Send a new message instead.

`SendMessage` and `CancelTask` are recorded in the [audit log](/server-admin/server#audit-logging) as `a2a_send_message` and `a2a_cancel_task`, with the caller and the key's name.

## Retire or Remove an Agent

| Goal | Do this | Effect |
| --- | --- | --- |
| Stop new work, keep old tasks | Set `retired: true` in the publishing file | New messages are refused. The Agent Card and catalog entry disappear. Existing tasks stay readable. |
| Remove the agent | Delete the publishing file | Every agent URL answers `404`. Runs stay in history. |

Neither change deletes a run. A task stays readable as long as its run is kept.

## Reference

### Configuration

| Key | Environment variable | Default | Meaning |
| --- | --- | --- | --- |
| `a2a.enabled` | `DAGU_A2A_ENABLED` | `false` | Serve published DAGs as A2A agents. |
| `public_url` | `DAGU_PUBLIC_URL` | none | Address callers use. Required when `a2a.enabled` is `true`. |
| `a2a.max_wait` | `DAGU_A2A_MAX_WAIT` | `30s` | Longest time `SendMessage` waits for a run to end. Must be greater than 0. |
| `paths.a2a_dir` | `DAGU_A2A_DIR` | `{dags_dir}/a2a` | Folder of publishing files. Must not be the DAGs folder. |

A2A needs [builtin authentication](/server-admin/authentication/builtin) and the queue, which is on by default. While queues are turned off, new messages are refused.

### Endpoints

All paths are under `public_url`. Each needs an API key that accepts A2A.

| Method and path | Purpose |
| --- | --- |
| `GET /a2a/agents/{id}/.well-known/agent-card.json` | Agent Card |
| `POST /a2a/agents/{id}` | A2A 1.0 JSON-RPC |
| `GET /.well-known/ai-catalog.json` | AI Catalog of the agents the key may run |

While `a2a.enabled` is `false`, these paths answer `404`.

### Methods

| Method | Supported |
| --- | --- |
| `SendMessage` | Yes |
| `GetTask` | Yes |
| `CancelTask` | Yes |
| `ListTasks`, `SendStreamingMessage`, `SubscribeToTask`, `GetExtendedAgentCard`, push notifications | No. They answer `UnsupportedOperationError`. |

A message continues no earlier task, so `taskId` in a message is refused. A `contextId` is kept and returned on the task.

### Task States

| Run status | Task state |
| --- | --- |
| Queued, not started | `TASK_STATE_SUBMITTED` |
| Running | `TASK_STATE_WORKING` |
| Waiting for a person | `TASK_STATE_WORKING`, with a status message |
| Succeeded, partially succeeded | `TASK_STATE_COMPLETED` |
| Failed | `TASK_STATE_FAILED` |
| Aborted | `TASK_STATE_CANCELED` |
| Rejected | `TASK_STATE_REJECTED` |

- A completed task of a DAG with `outputs` has one artifact, `outputs`, with the values as JSON.
- Outputs that are missing, skipped, or masked are left out.
- When the outputs are larger than the DAG's `max_output_size`, the artifact is left out and the status message says so.
- Failed, canceled, and rejected tasks have a short status message and no artifact. Read the run's logs in Dagu for details.

### Errors

| Case | Answer |
| --- | --- |
| No key, an unknown or expired key, or a key without the A2A surface | HTTP `401` |
| Unknown or deleted agent, or one the key may not run | HTTP `404` |
| Agent Card of a retired agent | HTTP `404` |
| Request body over 1 MiB | HTTP `413` |
| Invalid message or params, or a `messageId` reused with other params | `InvalidParamsError` |
| `taskId` in a message, a new message to a retired agent, or an unsupported method | `UnsupportedOperationError` |
| A new message while the DAG is a service that already runs, queues are off, or the server is shutting down | `UnsupportedOperationError` |
| Unknown task, or a task of another caller | `TaskNotFoundError` |
| Cancel of a task that has ended, or of a run that is still starting | `TaskNotCancelableError` |
| Internal failure | `InternalError` |

## Related

- [A2A steps](/step-types/a2a): call A2A agents from a workflow
- [Service Accounts](/server-admin/authentication/service-accounts)
- [API Keys](/server-admin/authentication/api-keys#accepted-surfaces)
- [A2A 1.0 specification](https://a2a-protocol.org/v1.0.0/specification/)
