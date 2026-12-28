---
title: Publish a Workflow as an A2A Agent
description: Publish a Dagu workflow as an A2A agent in four steps. Turn on A2A, add a publishing file, create a key, and call the agent with curl.
---

# Publish a Workflow

The steps below publish a workflow named `summarize` and call it with `curl`. For the terms, such as Agent Card and task, see [How It Works](/ai/a2a/#how-it-works).

## Before You Start

- The server uses [builtin authentication](/server-admin/authentication/builtin), the default. Callers need an API key.
- Queues are on, the default. A2A starts runs through the queue.
- The scheduler runs, so queued runs start. `dagu start-all` runs it. With `dagu server`, also run `dagu scheduler`.
- The workflow is in the default namespace and passes `dagu validate`. Another namespace publishes from [its own folder](/ai/a2a/reference#namespaces).
- Callers outside your machine reach Dagu over HTTPS, through your HTTPS endpoint or [TLS settings](/server-admin/authentication/tls).

## 1. Turn On A2A

Add these settings to the server's `config.yaml` and restart the server:

```yaml
public_url: https://dagu.example.com
a2a:
  enabled: true
```

`public_url` is the address callers use. Dagu builds every agent URL from it. Without it, the server does not start. For a server behind a path prefix, see [Configuration](/ai/a2a/reference#configuration).

## 2. Publish a Workflow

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

Create the publishing file in the folder that `paths.a2a_dir` names. By default it is `a2a` inside the default namespace's DAGs folder:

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

Every field is in the [publishing file reference](/ai/a2a/reference#publishing-file).

Check that folder on the server host, with the server's config file and environment:

```bash
dagu validate --config /etc/dagu/config.yaml /var/lib/dagu/dags/a2a   # your paths.a2a_dir
```

The server reads publishing files as they change. Adding, editing, or deleting one needs no restart.

## 3. Create a Key for the Caller

Use a [service account](/server-admin/authentication/service-accounts), so the caller has its own identity.

1. Open **Service Accounts** and click **Create account**.
2. Name it `agent-gateway`.
3. Give it **Operator**, the role that runs workflows. Set it under **Namespace roles** for `default`, the namespace of the agent, or as the **Server-wide role**, which counts in every namespace.
4. Click **Create account**. The account's page opens.
5. Click **Create key** and name the key `a2a-caller`.
6. Under **Accepted Surfaces**, check only **A2A**.
7. Click **Create key** and copy the key. It is shown only once.

![Service account page with the key a2a-caller, which accepts only A2A](/auth-service-account.png)

The A2A surface opens only the A2A endpoints. The same key cannot call the REST API or MCP.

To create the account at deploy time instead, [declare it in the configuration](/server-admin/authentication/service-accounts#declare-accounts-in-the-configuration) with `allowed_surfaces: [a2a]` and the key in a mounted file.

## 4. Call the Agent

Save the key in a new private file that `curl` reads. The prompt hides the key, so it stays out of your shell history:

```bash
DAGU_URL=https://dagu.example.com   # your public_url

printf 'A2A key: '; stty -echo; read -r A2A_KEY; stty echo; echo
A2A_CURL=$(mktemp)                  # a new file only you can read
printf 'header = "Authorization: Bearer %s"\n' "$A2A_KEY" > "$A2A_CURL"
unset A2A_KEY
```

**Find the agent.** Read its Agent Card. The URL names the namespace, `default`, and the agent ID:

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

The answer is the task. Here the run already finished. See [Answer at Once or Wait](/ai/a2a/tasks#answer-at-once-or-wait) for how long Dagu waits.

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

Read the `outputs` artifact only when the state is `TASK_STATE_COMPLETED`. Even then, it can be absent. See [Task States](/ai/a2a/reference#task-states).

## Next Steps

- [Messages and Tasks](/ai/a2a/tasks): send params, reply with plain text, and cancel work.
- [Call From Another Server](/ai/a2a/call): call this agent from a workflow.
- [Manage Agents](/ai/a2a/manage): see the runs, and retire an agent.
