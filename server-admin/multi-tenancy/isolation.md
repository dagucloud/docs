---
description: Look up what a namespace, a sandbox, a worker, and a separate Dagu server keep apart, and what they do not.
---

# What Isolates What

The table shows what each part of Dagu protects, and from whom.

| What is protected, and from whom | Namespace | Sandbox | Worker | Server on its own machine |
| --- | --- | --- | --- | --- |
| DAGs, runs, and secrets, from people who use the UI, the API, or MCP | **Yes** | No | No | **Yes** |
| The same, from people who write DAGs | No | No | No | **Yes** |
| Files and processes of the Dagu server, from an agent or program that a step runs | No | **Yes**, except the working directory | **Yes**, on a host of its own | No |
| Files and processes of other tenants, from an agent or program that a step runs | No | **Yes**, with a working directory for each tenant | No | **Yes** |
| Keys of model connections, from an agent | No | **Yes** | **Yes**, on a host of its own | Only those of other tenants |
| CPU and memory, from a step that takes too much | No | **Yes**, with its limits | Protects the server, not other runs on the worker | **Yes** |
| Service of one tenant, from a restart or failure for another | No | No | No | **Yes** |
| Prompt cache and rate limit at a model provider, from other tenants | No | No | No | No. Use [separate accounts](./model-accounts) |

## Limits of a Namespace {#namespace}

A namespace controls what people can do in the UI, the API, and MCP. The steps of all namespaces run as the user that runs Dagu, who can read the data of every namespace and the encryption key.

## Limits of a Sandbox {#sandbox}

The author of a DAG decides whether a step has a sandbox, what it can reach, and which folder it can change. Only steps with `run`, `harness.run`, and `agent.run` can have one. Other actions run outside it.

[Sandbox Security Model](/writing-workflows/sandbox/security) lists what a sandbox guarantees, and why it is not enough between customers.

## Limits of a Worker {#worker}

A worker on a host of its own keeps steps away from the files of the server. It does not separate tenants:

- One worker runs steps of every namespace, all as the same user.
- [Labels](/server-admin/distributed/worker-labels) decide where a run goes. They do not stop a worker from taking a run, because each worker reports its own labels.
- A DAG can [run its steps on the server](/server-admin/distributed/worker-labels#worker-selector-local), even when the server sends runs to workers by default.

[Connection Security and Workers](/features/connections/security) says what a worker receives for a run.
