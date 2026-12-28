---
description: Settings, publishing file fields, endpoints, methods, message rules, task states, and errors of the A2A server.
---

# A2A Reference

## Configuration

| Key | Environment variable | Default | Meaning |
| --- | --- | --- | --- |
| `a2a.enabled` | `DAGU_A2A_ENABLED` | `false` | Serve published workflows as A2A agents. |
| `public_url` | `DAGU_PUBLIC_URL` | none | Address callers use, including any `base_path`. Required when `a2a.enabled` is `true`. |
| `base_path` | `DAGU_BASE_PATH` | none | Path prefix where Dagu serves every route, A2A included. |
| `a2a.max_wait` | `DAGU_A2A_MAX_WAIT` | `30s` | Longest time `SendMessage` waits after the run is queued. It returns sooner when the run ends or waits for a person. Must be greater than 0. |
| `paths.a2a_dir` | `DAGU_A2A_DIR` | `{dags_dir}/a2a` | Folder of the default namespace's publishing files. Must differ from `dags_dir` and `alt_dags_dir`. Other [namespaces](#namespaces) have their own. |

Behind a reverse proxy that serves Dagu under a path, set both:

```yaml
base_path: /dagu                        # where Dagu serves its routes
public_url: https://example.com/dagu    # the address callers use, with the path
```

## Publishing File

| Field | Required | Meaning |
| --- | --- | --- |
| file name | Yes | Agent ID. Letters, digits, `_`, and `-`, up to 64 characters. Extension `.yaml`. |
| `dag` | Yes | Name of a workflow in the file's [namespace](#namespaces). |
| `name` | No | Name shown to callers. Defaults to the workflow's name. |
| `description` | No | Description shown to callers. Defaults to the workflow's description. |
| `tags` | No | List of words that help callers find the agent. |
| `text_param` | No | A declared param that a plain-text message fills. Without it, callers must send a data part. |
| `text_output` | No | The workflow's only output, declared as a string. The `outputs` artifact returns it as one text part instead of a data part. See [Reply With Plain Text](/ai/a2a/tasks#reply-with-plain-text). |
| `stream_progress` | No | `true` sends the tool progress of [ACP agent](/step-types/harness/acp) steps to streaming callers. See [Stream a Task](/ai/a2a/tasks#stream-a-task). |
| `retired` | No | `true` stops new messages. Existing tasks stay readable. |

- Unknown fields make the file invalid. Before a downgrade, remove fields that the older release does not know.
- Each workflow can be published by one file only. Two files for the same workflow are both invalid.
- An invalid file answers `404` on its agent URLs and is left out of the catalog.

## Endpoints

All paths are under `public_url`. Each needs an API key that accepts A2A.

| Method and path | Purpose |
| --- | --- |
| `GET /a2a/agents/{namespace}/{id}/.well-known/agent-card.json` | Agent Card |
| `POST /a2a/agents/{namespace}/{id}` | A2A 1.0 JSON-RPC |
| `GET /.well-known/ai-catalog.json` | AI Catalog of the agents the key may run |

Without `{namespace}/`, a path means the default namespace. While `a2a.enabled` is `false`, these paths answer `404`.

## Namespaces {#namespaces}

Each [namespace](/web-ui/namespaces) publishes its own agents, which run the workflows of that namespace.

| Namespace | Publishing folder | Agent URL |
| --- | --- | --- |
| Default | `paths.a2a_dir` | `/a2a/agents/default/{id}`, and `/a2a/agents/{id}` |
| Any other, such as `billing` | `<namespaces_dir>/billing/a2a`, in the namespace's DAGs folder | `/a2a/agents/billing/{id}` |

- The Agent Card is at the agent URL plus `/.well-known/agent-card.json`. Its JSON-RPC URL always names the namespace. Upper and lower case in the name make no difference.
- Two namespaces can use the same agent ID. They are two agents with their own tasks.
- A run belongs to the agent's namespace, and waits in that namespace's queue.
- The namespace's [Git Sync](/server-admin/git-sync) syncs its `a2a` folder together with its DAGs.
- To read a card or send a message, the caller needs a role that can run workflows in the agent's namespace. `GetTask` and `SubscribeToTask` need any role there.
- The AI Catalog lists the agents of every namespace where the caller can run workflows, ordered by namespace and then by agent ID.
- A namespace that does not exist, is being deleted, or that the caller cannot see, answers `404`. One that is still starting answers `503`.
- A workflow of the [library](/web-ui/namespaces#library) cannot be published, because its runs cannot be queued. A publishing file that names one is invalid.

`dagu validate` checks a publishing file against the workflows of the namespace whose folder holds it:

```bash
dagu validate --config /etc/dagu/config.yaml /var/lib/dagu/namespaces/billing/a2a
```

## Methods

| Method | Supported |
| --- | --- |
| `SendMessage` | Yes |
| `SendStreamingMessage` | Yes. See [Stream a Task](/ai/a2a/tasks#stream-a-task). |
| `GetTask` | Yes |
| `SubscribeToTask` | Yes |
| `CancelTask` | Yes |
| `ListTasks`, `GetExtendedAgentCard`, push notifications | No. They answer `UnsupportedOperationError`. |

## Message Rules

| Field | Rule |
| --- | --- |
| `messageId` | Required. Up to 256 characters. Identifies the message for [retries](/ai/a2a/tasks#retry-a-message). |
| `role` | Required. `ROLE_USER`. |
| `parts` | Exactly one part: data or text. In a data part, send integers beyond 2^53 as strings, or they are rounded. |
| `contextId` | Optional. Up to 256 characters. Returned on the task, and [readable in the workflow](/ai/a2a/tasks#group-messages-in-a-context). |
| `taskId` | Not accepted. A message cannot continue an existing task. |

## Task States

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
- It holds one data part, or one text part when the publishing file sets `text_output`.
- Outputs that are missing, skipped, or masked are left out. When none is left, there is no artifact.
- When the outputs are larger than the workflow's `max_output_size`, the artifact is left out and the status message says so.
- Failed, canceled, and rejected tasks have a short status message and no artifact. Read the run's logs in Dagu for details.

## Errors

| Case | Answer |
| --- | --- |
| No key, an unknown or expired key, or a key without the A2A surface | HTTP `401` |
| Unknown, deleted, or invalid agent, on any request | HTTP `404` |
| Agent Card or `SendMessage` without permission to run the workflow | HTTP `404` |
| Agent Card of a retired agent | HTTP `404` |
| Request body over 1 MiB, to an agent the caller may run | HTTP `413` |
| Request to an agent whose publishing folder cannot be read | HTTP `500` |
| Request to a namespace that is still starting | HTTP `503` |
| Catalog request while the server shuts down | HTTP `503` |
| Invalid message or params, or a `messageId` reused with other params | `InvalidParamsError` |
| `taskId` in a message, a new message to a retired agent, or an unsupported A2A method | `UnsupportedOperationError` |
| A new message while the workflow sets `disabled: true` or is a service that already runs, queues are off, or the server is shutting down | `UnsupportedOperationError` |
| `SubscribeToTask` on a task that has ended | `UnsupportedOperationError` |
| A method name that A2A does not define | JSON-RPC `-32601` (method not found) |
| `GetTask`, `SubscribeToTask`, or `CancelTask` on an unknown task, a task of another caller, or a task the caller may not read or cancel | `TaskNotFoundError` |
| Cancel of a task that has ended, or of a run that is still starting | `TaskNotCancelableError` |
| Internal failure | `InternalError` |

## Related

- [A2A steps](/step-types/a2a): call A2A agents from a workflow
- [Service Accounts](/server-admin/authentication/service-accounts)
- [API Keys](/server-admin/authentication/api-keys#accepted-surfaces)
- [A2A 1.0 specification](https://a2a-protocol.org/v1.0.0/specification/)
