---
description: Connect Dagu with other AI agents over A2A 1.0. Publish workflows that other agents run, or hand work to a remote agent from a step.
---

# A2A

A2A (Agent2Agent) is an open protocol for AI agents to call each other. Dagu works in both directions:

| You want to | Start with |
| --- | --- |
| Let other agents run your workflow | [Publish a Workflow](/ai/a2a/publish) |
| Hand work to another agent from a workflow step | [`a2a.send`](/step-types/a2a) |

A support agent can start your diagnostics workflow, or another Dagu server can hand work to yours. A published workflow keeps its step retries, approvals, logs, and history, and the caller gets its outputs back.

Publishing requires Dagu v2.29.0 or later. Dagu serves [A2A 1.0](https://a2a-protocol.org/v1.0.0/specification/) over JSON-RPC, a simple request and response format sent over HTTP.

## How It Works

Four terms come up on these pages:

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

## In This Section

- [Publish a Workflow](/ai/a2a/publish): turn on A2A, publish a workflow, create a key, and call the agent.
- [Messages and Tasks](/ai/a2a/tasks): send params, reply with text, wait or stream, retry, and cancel.
- [Call From Another Server](/ai/a2a/call): run a published workflow from a workflow on another Dagu server.
- [Manage Agents](/ai/a2a/manage): list agents, see their runs, and retire them.
- [Reference](/ai/a2a/reference): settings, publishing file, endpoints, task states, and errors.
