---
title: Manage A2A Agents
description: List the A2A agents a key may run, see the runs they started, and retire or remove an agent.
---

# Manage Agents

List published agents, see the runs that callers started, and take an agent out of service. `A2A_CURL` and `DAGU_URL` in the commands come from [Call the Agent](/ai/a2a/publish#_4-call-the-agent).

## Find Published Agents

The AI Catalog lists every agent the key may run, in every [namespace](/ai/a2a/reference#namespaces), with a link to each Agent Card:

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

Invalid publishing files and retired agents are left out. Run `dagu validate` on the folder to see why a file is not listed. The server log also names each invalid file, and each namespace whose publishing folder it cannot read.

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
