---
description: Publish Dagu workflows as A2A 1.0 agents that other AI agents can find, run, and read results from.
---

# Publish DAGs as A2A Agents

A2A (Agent2Agent) is an open protocol for AI agents to call each other. Dagu serves [A2A 1.0](https://a2a-protocol.org/v1.0.0/specification/) over JSON-RPC, a simple request and response format sent over HTTP.

Publishing a workflow (a DAG) as an agent lets other agents run it. A support agent can start your diagnostics workflow. Another Dagu server can hand work to yours. The workflow keeps its step retries, approvals, logs, and history. The caller gets the workflow's outputs back.

This page covers the server side. To call an A2A agent from a workflow step, see [A2A steps](/step-types/a2a).

Requires Dagu v2.29.0 or later. Per-namespace agents and their URLs require v3.0; see [Namespaces](#namespaces).

## How It Works

Four terms come up on this page:

- **Agent Card.** A JSON document that describes an agent: its name, inputs, outputs, and where to send messages. Callers read it first.
- **Message.** What the caller sends. Dagu turns it into the workflow's parameters, its named inputs, and starts a run.
- **Task.** The work a message started. In Dagu, a task is one run of the published workflow. The task ID is the run ID.
- **Artifact.** A result attached to a task. Dagu returns the workflow's outputs as one artifact named `outputs`.

```mermaid
sequenceDiagram
    participant C as Caller
    participant D as Dagu
    participant R as Run of the DAG
    C->>D: Read the Agent Card (API key)
    D-->>C: Name, inputs, outputs, endpoint
    C->>D: SendMessage (API key)
    D->>R: Start a run
    D-->>C: Task (it may already be complete)
    loop while the task is not finished
        C->>D: GetTask(id) (API key)
        D-->>C: State, and outputs once complete
    end
```

Each published workflow is one agent. A small YAML file, the publishing file, names the workflow and how callers see it.

## Before You Start

- The server uses [builtin authentication](/server-admin/authentication/builtin), the default. Callers need an API key.
- Queues are on, the default. A2A starts runs through the queue.
- The scheduler runs, so queued runs start. `dagu start-all` runs it. With `dagu server`, also run `dagu scheduler`.
- The workflow is a DAG of the namespace that publishes it, here the default namespace, and passes `dagu validate`.
- Callers outside your machine reach Dagu over HTTPS, through your HTTPS endpoint or [TLS settings](/server-admin/authentication/tls).

## Set Up

The steps below publish a workflow named `summarize` and call it with `curl`.

### 1. Turn On A2A

Add these settings to the server's `config.yaml` and restart the server:

```yaml
public_url: https://dagu.example.com
a2a:
  enabled: true
```

`public_url` is the address callers use. Dagu builds every agent URL from it. Without it, the server does not start. For a server behind a path prefix, see [Configuration](#configuration).

### 2. Publish a Workflow

The workflow's params become the agent's inputs. Its root [`outputs`](/writing-workflows/yaml-specification#dag-outputs) become the task's result.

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

Create the publishing file in the default namespace's publishing folder, which `paths.a2a_dir` names. By default it is `a2a` inside the default namespace's DAGs folder. Other namespaces publish from their own folder; see [Namespaces](#namespaces).

```yaml
# dags/a2a/summarize.yaml
dag: summarize
name: Summarize
description: Counts the words of a text.
tags: [example]
text_param: TEXT
```

- The file name is the agent ID, here `summarize`.
- `dag` names the workflow. It is the only required field.
- `text_param` lets callers send plain text. It names a declared param, here `TEXT`.

Every field is in the [publishing file reference](#publishing-file).

Check that folder on the server host, with the server's config file and environment:

```bash
dagu validate --config /etc/dagu/config.yaml /var/lib/dagu/dags/a2a   # your paths.a2a_dir
```

The server reads publishing files as they change. Adding, editing, or deleting one needs no restart.

### 3. Create a Key for the Caller

Use a [service account](/server-admin/authentication/service-accounts), so the caller has its own identity.

1. Open **Service Accounts** and click **Create account**.
2. Name it `agent-gateway`.
3. Give it **Operator**, the role that runs workflows: as its **Server-wide role**, or under **Namespace roles** for the namespace that publishes the agent, here `default`.
4. Click **Create account**. The account's page opens.
5. Click **Create key** and name the key `a2a-caller`.
6. Under **Accepted Surfaces**, check only **A2A**.
7. Click **Create key** and copy the key. It is shown only once.

![Service account page with the key a2a-caller, which accepts only A2A](/auth-service-account.png)

The A2A surface opens only the A2A endpoints. The same key cannot call the REST API or MCP.

### 4. Call the Agent

Save the key in a new private file that `curl` reads. The prompt hides the key, so it stays out of your shell history:

```bash
DAGU_URL=https://dagu.example.com   # your public_url

printf 'A2A key: '; stty -echo; read -r A2A_KEY; stty echo; echo
A2A_CURL=$(mktemp)                  # a new file only you can read
printf 'header = "Authorization: Bearer %s"\n' "$A2A_KEY" > "$A2A_CURL"
unset A2A_KEY
```

**Find the agent.** Read its Agent Card. Before v3.0, leave `default/` out of this URL and the ones below:

```bash
curl -K "$A2A_CURL" "$DAGU_URL/a2a/agents/default/summarize/.well-known/agent-card.json"
```

**Send a message.** The text fills `TEXT`, because the publishing file sets `text_param: TEXT`:

```bash
curl -K "$A2A_CURL" -X POST "$DAGU_URL/a2a/agents/default/summarize" \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0", "id": 1, "method": "SendMessage",
    "params": {"message": {
      "messageId": "ticket-123", "role": "ROLE_USER",
      "parts": [{"text": "The disk on db-1 is full"}]
    }}
  }'
```

The answer is the task. Here the run already finished. See [Answer at Once or Wait](#answer-at-once-or-wait) for how long Dagu waits.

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

**Track the task.** When the state is not final yet, read the task again every few seconds. This is called polling. Set `TASK_ID` to the task's `id`:

```bash
TASK_ID=4DFqKQFeipslIOufaVBtMS
curl -K "$A2A_CURL" -X POST "$DAGU_URL/a2a/agents/default/summarize" \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{"jsonrpc": "2.0", "id": 2, "method": "GetTask", "params": {"id": "'"$TASK_ID"'"}}'
```

Read the `outputs` artifact only when the state is `TASK_STATE_COMPLETED`. Even then, it can be absent. See [Task States](#task-states).

## Send Parameters

A message holds exactly one part. The part decides the workflow's params:

| Part | Example | Params of the run |
| --- | --- | --- |
| Data | `{"data": {"TEXT": "one two three"}}` | The JSON object, as with a REST start |
| Text | `{"text": "one two three"}` | `TEXT=one two three`, through `text_param` |

- Params are validated as for any run. Invalid params start no run.
- A text part needs `text_param` in the publishing file.
- The Agent Card lists the accepted params and the output types under `capabilities.extensions`.

[Message Rules](#message-rules) lists every field a message needs.

## Retry a Message

A message ID makes a send safe to repeat. Resend the same `messageId` with the same params, and Dagu answers with the original task. It does not start a second run.

- Reuse the `messageId` when a response was lost. A step `retry_policy` on `a2a.send` does this for you.
- The replay must come from the same caller, to the same agent.
- It works while the run is kept in history and the params still resolve the same.
- The same `messageId` with other params gets an `InvalidParamsError`.

Step retries work as usual inside the run. Once the run ends, Dagu does not retry or rerun it. To run the workflow again, send a new message with a new `messageId`.

## Answer at Once or Wait

`SendMessage` waits while the run works. It returns when one of these happens:

- the run ends
- the run waits for a person, such as an [approval](/writing-workflows/approval)
- `a2a.max_wait` passes, 30 seconds by default

It then answers with the task as it is. To get the task back at once, send `"configuration": {"returnImmediately": true}` in `params`. For long workflows, answer at once and poll `GetTask`.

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
TASK_ID=$(curl -s -K "$A2A_CURL" -X POST "$DAGU_URL/a2a/agents/default/slow" \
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
curl -K "$A2A_CURL" -X POST "$DAGU_URL/a2a/agents/default/slow" \
  -H 'A2A-Version: 1.0' -H 'Content-Type: application/json' \
  -d '{"jsonrpc": "2.0", "id": 2, "method": "CancelTask", "params": {"id": "'"${TASK_ID:?no task ID}"'"}}'
```

| Run when canceled | Result |
| --- | --- |
| Queued | Removed from the queue. |
| Running or waiting for a person | Stopped. The answer can still say working, so poll until it says canceled. |
| Still starting | Not canceled yet. Try again once it runs. |
| Ended | `TaskNotCancelableError`. |

## Who Can Read or Cancel a Task

A task belongs to the caller that created it. That is the service account, or the user who owns the key.

- Another key of the same service account can read and cancel the task. So you can [rotate](/server-admin/authentication/service-accounts#rotate-a-key) a caller's key without losing its tasks.
- Reading a task also needs a role in the agent's namespace. It does not need permission to run the workflow.
- Canceling a task also needs permission to run the workflow.
- Both need the agent to stay published. A retired agent still counts as published.
- A read or cancel that fails these checks gets `TaskNotFoundError`.

## Namespaces

Each [namespace](/web-ui/namespaces) publishes its own agents, and its agents run its DAGs.

```text
paths.a2a_dir/summarize.yaml               ──▶  /a2a/agents/default/summarize
                                                /a2a/agents/summarize
<namespaces_dir>/billing/a2a/summarize.yaml  ──▶  /a2a/agents/billing/summarize
```

| Namespace | Publishing folder | Agent URL |
| --- | --- | --- |
| Default | `paths.a2a_dir`, by default `a2a` in the default namespace's DAG folder | `/a2a/agents/default/{id}`, and `/a2a/agents/{id}` as before v3.0 |
| Any other, such as `billing` | `a2a` next to the namespace's DAGs: `<namespaces_dir>/billing/a2a` | `/a2a/agents/billing/{id}` |

- The Agent Card is at the agent URL plus `/.well-known/agent-card.json`. The card's JSON-RPC URL always names the namespace, also for a card read at `/a2a/agents/{id}`.
- The namespace name in a URL matches without regard to case.
- An agent ID is unique within its namespace. Two namespaces can each publish `summarize`. They are two agents, each with its own tasks.
- `dag` in a publishing file names a DAG of its namespace. A [library](/web-ui/namespaces#library) DAG cannot be published, since its runs cannot be queued. The client gets `404`, as for a missing DAG, and the server log says the DAG is a library DAG.
- A run that an agent starts belongs to the agent's namespace and waits in that namespace's queue.
- A namespace's `a2a` folder syncs with the namespace's [Git Sync](/server-admin/git-sync), together with its DAGs.
- The Agent Card, the catalog entry, and `SendMessage` need permission to run the DAG in the agent's namespace, from a server-wide role or a role in that namespace. A namespace the caller cannot see, and one that does not exist, answer `404` on every path, as an unknown agent does.

Check a namespace's publishing file on the server host:

```bash
dagu validate --config /etc/dagu/config.yaml \
  /var/lib/dagu/namespaces/billing/a2a/summarize.yaml   # <namespaces_dir>/<namespace>/a2a/<file>.yaml
```

## Call From Another Dagu Server

A workflow on another Dagu server calls the agent with `a2a.send`, then polls with `a2a.get_task`.

The calling server needs the `a2a-caller` key as `A2A_TOKEN`. Set it in the environment of the calling Dagu process, or read it from another [secret provider](/writing-workflows/secrets).

```yaml
env:
  - A2A_URL: https://dagu.example.com/a2a/agents/default/summarize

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
      on_limit: fail

  - id: result
    depends: wait
    action: js.run
    with:
      input: ${TASK}
      script: |
        if (input.state !== "completed") throw new Error("task ended as " + input.state);
        const outputs = (input.artifacts || []).find((a) => a.name === "outputs");
        if (!outputs) throw new Error("the task has no outputs");
        return outputs.parts[0].data;
    output: RESULT
```

- `a2a.send` sends text, so the publishing file needs `text_param`.
- The `wait` step fails if the task has not ended after 60 reads.
- The `result` step fails unless the task completed with an `outputs` artifact. Later steps read `${RESULT.summary}`.

[A2A steps](/step-types/a2a) explains each field, retries, and errors.

## Find Published Agents

The AI Catalog lists the agents of every namespace whose DAGs the key may run, with a link to each Agent Card. Entries are ordered by namespace, then by agent ID:

```bash
curl -K "$A2A_CURL" "$DAGU_URL/.well-known/ai-catalog.json"
```

```json
{
  "specVersion": "0.9",
  "host": { "displayName": "Dagu" },
  "entries": [{
    "identifier": "https://dagu.example.com/a2a/agents/default/summarize/.well-known/agent-card.json",
    "type": "application/a2a-agent-card+json",
    "url": "https://dagu.example.com/a2a/agents/default/summarize/.well-known/agent-card.json",
    "displayName": "Summarize",
    "description": "Counts the words of a text.",
    "tags": ["example"]
  }]
}
```

Invalid publishing files and retired agents are left out. Run `dagu validate` on the folder or file to see why a file is not listed. The server log also names each invalid file. A namespace whose publishing folder cannot be read is left out, and the server log says why.

## See the Runs

Runs started over A2A show **A2A** in the **Trigger** column of **Executions** in the agent's namespace, with the caller's name. The run ID is the task ID.

![Executions list with two runs of summarize, each triggered by A2A from agent-gateway](/a2a-runs.png)

When [audit logging](/server-admin/server#audit-logging) is on and licensed, `SendMessage` and `CancelTask` are recorded as `a2a_send_message` and `a2a_cancel_task`. Each entry names the caller, the key, and the agent's namespace.

## Retire or Remove an Agent

| Goal | Do this | Effect |
| --- | --- | --- |
| Stop new work, keep old tasks | Set `retired: true` in the publishing file | New messages are refused. The Agent Card and catalog entry disappear. Existing tasks stay readable with `GetTask`. |
| Remove the agent | Delete the publishing file | Every agent URL answers `404`, for tasks too. Runs stay in history. |

Neither change deletes a run. The `a2a.get_task` step reads the Agent Card first, so it cannot read the tasks of a retired agent. Call `GetTask` directly instead.

## Reference

### Configuration

| Key | Environment variable | Default | Meaning |
| --- | --- | --- | --- |
| `a2a.enabled` | `DAGU_A2A_ENABLED` | `false` | Serve published workflows as A2A agents. |
| `public_url` | `DAGU_PUBLIC_URL` | none | Address callers use, including any `base_path`. Required when `a2a.enabled` is `true`. |
| `base_path` | `DAGU_BASE_PATH` | none | Path prefix where Dagu serves every route, A2A included. |
| `a2a.max_wait` | `DAGU_A2A_MAX_WAIT` | `30s` | Longest time `SendMessage` waits after the run is queued. It returns sooner when the run ends or waits for a person. Must be greater than 0. |
| `paths.a2a_dir` | `DAGU_A2A_DIR` | `{dags_dir}/a2a` | Folder of the default namespace's publishing files. Must differ from `dags_dir` and `alt_dags_dir`. Other namespaces use `a2a` in their DAG folder. |

Behind a reverse proxy that serves Dagu under a path, set both:

```yaml
base_path: /dagu                        # where Dagu serves its routes
public_url: https://example.com/dagu    # the address callers use, with the path
```

### Publishing File

| Field | Required | Meaning |
| --- | --- | --- |
| file name | Yes | Agent ID. Letters, digits, `_`, and `-`, up to 64 characters. Extension `.yaml`. |
| `dag` | Yes | Name of a workflow of the file's namespace. A library DAG makes the file invalid. |
| `name` | No | Name shown to callers. Defaults to the workflow's name. |
| `description` | No | Description shown to callers. Defaults to the workflow's description. |
| `tags` | No | List of words that help callers find the agent. |
| `text_param` | No | A declared param that a plain-text message fills. Without it, callers must send a data part. |
| `retired` | No | `true` stops new messages. Existing tasks stay readable. |

- Unknown fields make the file invalid.
- Each workflow can be published by one file only. Two files for the same workflow are both invalid.
- An invalid file answers `404` on its agent URLs and is left out of the catalog.

### Endpoints

All paths are under `public_url`. Each needs an API key that accepts A2A.

| Method and path | Purpose |
| --- | --- |
| `GET /a2a/agents/{namespace}/{id}/.well-known/agent-card.json` | Agent Card |
| `POST /a2a/agents/{namespace}/{id}` | A2A 1.0 JSON-RPC |
| `GET /a2a/agents/{id}/.well-known/agent-card.json` | Agent Card of the default namespace's agent, as before v3.0 |
| `POST /a2a/agents/{id}` | A2A 1.0 JSON-RPC of the default namespace's agent, as before v3.0 |
| `GET /.well-known/ai-catalog.json` | AI Catalog of the agents the key may run |

While `a2a.enabled` is `false`, these paths answer `404`.

### Methods

| Method | Supported |
| --- | --- |
| `SendMessage` | Yes |
| `GetTask` | Yes |
| `CancelTask` | Yes |
| `ListTasks`, `SendStreamingMessage`, `SubscribeToTask`, `GetExtendedAgentCard`, push notifications | No. They answer `UnsupportedOperationError`. |

### Message Rules

| Field | Rule |
| --- | --- |
| `messageId` | Required. Up to 256 characters. Identifies the message for [retries](#retry-a-message). |
| `role` | Required. `ROLE_USER`. |
| `parts` | Exactly one part: data or text. In a data part, send integers beyond 2^53 as strings, or they are rounded. |
| `contextId` | Optional. Up to 256 characters. Returned on the task. |
| `taskId` | Not accepted. A message cannot continue an existing task. |

### Task States

| Run status | Task state |
| --- | --- |
| Queued, not started | `TASK_STATE_SUBMITTED` |
| Running | `TASK_STATE_WORKING` |
| Waiting for a person | `TASK_STATE_WORKING`, with the status message "The run waits for a person in Dagu." |
| Succeeded, partially succeeded | `TASK_STATE_COMPLETED` |
| Failed | `TASK_STATE_FAILED` |
| Aborted | `TASK_STATE_CANCELED` |
| Rejected | `TASK_STATE_REJECTED` |

The `outputs` artifact:

- A completed task carries it when the workflow has root `outputs`.
- Outputs that are missing, skipped, or masked are left out. When none is left, there is no artifact.
- When the outputs are larger than the workflow's `max_output_size`, the artifact is left out and the status message says so.
- Failed, canceled, and rejected tasks have a short status message and no artifact. Read the run's logs in Dagu for details.

### Errors

| Case | Answer |
| --- | --- |
| No key, an unknown or expired key, or a key without the A2A surface | HTTP `401` |
| Unknown, deleted, or invalid agent, on any request | HTTP `404` |
| A namespace the caller cannot see, one that does not exist, or one being deleted | HTTP `404` |
| A namespace the server has not opened yet | HTTP `503` |
| Agent Card or `SendMessage` without permission to run the workflow | HTTP `404` |
| Agent Card of a retired agent | HTTP `404` |
| Request body over 1 MiB, to an agent the caller may run | HTTP `413` |
| Catalog request while the server shuts down | HTTP `503` |
| Invalid message or params, or a `messageId` reused with other params | `InvalidParamsError` |
| `taskId` in a message, a new message to a retired agent, or an unsupported A2A method | `UnsupportedOperationError` |
| A new message while the workflow is a service that already runs, queues are off, or the server is shutting down | `UnsupportedOperationError` |
| A method name that A2A does not define | JSON-RPC `-32601` (method not found) |
| `GetTask` or `CancelTask` on an unknown task, a task of another caller, or a task the caller may not read or cancel | `TaskNotFoundError` |
| Cancel of a task that has ended, or of a run that is still starting | `TaskNotCancelableError` |
| Internal failure | `InternalError` |

## Related

- [A2A steps](/step-types/a2a): call A2A agents from a workflow
- [Service Accounts](/server-admin/authentication/service-accounts)
- [API Keys](/server-admin/authentication/api-keys#accepted-surfaces)
- [A2A 1.0 specification](https://a2a-protocol.org/v1.0.0/specification/)
