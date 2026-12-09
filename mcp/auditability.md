---
description: How Dagu records MCP requests, tool calls, resource reads, and the DAG changes they cause in its audit log, and how to find them by tool, client, or correlation ID.
---

# MCP Auditability

Dagu writes every MCP tool call, resource read, and subscription to the server's audit log, along with the DAG and run changes the call causes. A shared correlation ID ties an agent's call to everything it changed, so you can answer "what did this agent do, and as whom".

```mermaid
flowchart TB
  agent["Agent: dagu_execute start"]
  subgraph cid ["Same correlation_id"]
    toolev["MCP events<br/>mcp.tool_call.*"]
    runev["DAG event<br/>dag_execute"]
  end
  agent --> toolev
  agent --> runev
```

Audit logging is on by default and keeps 7 days of entries (`audit.retention_days`). Viewing them on the **Audit Logs** page or through the API needs a Dagu Pro license and the `manager` or `admin` role. See [Configuration](/server-admin/reference) for the settings.

## Find MCP Activity

On the **Audit Logs** page, open **Filters**:

| To see | Filter |
| --- | --- |
| MCP tool calls, resource reads, and subscriptions | **Category**: **MCP** |
| Everything an MCP call caused, including DAG and run events | **Source**: **MCP** |
| Activity accepted through an MCP-only credential | **Surface**: **MCP** |
| One tool | **MCP tool**: `dagu_execute` |
| One agent call and its effects | **Correlation ID** |
| Calls from Dagu Cloud | Credential type `cloud` (API only) |

The REST endpoint `GET /api/v1/audit` takes the same filters as query parameters: `category`, `source`, `surface`, `result`, `action`, `mcpTool`, `correlationId`, `credentialId`, `credentialType`, `resourceType`, `resourceId`, `userId`, and `ipAddress`.

```bash
curl -H "Authorization: Bearer $DAGU_API_KEY" \
  "https://dagu.example.com/api/v1/audit?category=mcp&mcpTool=dagu_change"
```

## Tool Call Events

Each tool call writes a lifecycle of events:

| Action | Written when |
| --- | --- |
| `mcp.tool_call.received` | Dagu accepted the call |
| `mcp.tool_call.started` | The tool began to run |
| `mcp.tool_call.succeeded` | The tool finished. Details can include `dag_run_id`, `run_uri`, `applied`, and `valid`. |
| `mcp.tool_call.failed` | The tool failed |
| `mcp.tool_call.denied` | The caller's role in the project refused the operation |

When `dagu_change` applies a change or `dagu_execute` acts on a run, the domain event it causes, such as `dag_update`, `dag_execute`, or `dag_retry`, keeps `source=mcp` and the call's correlation ID. Wiki changes write `doc_create`, `doc_update`, `doc_rename`, or `doc_delete` without the Markdown content.

## Request and Resource Events

| Action | Written when |
| --- | --- |
| `mcp.request.denied` | A request reached `/mcp` but authentication or the API key's surface refused it |
| `mcp.resource.read.received`, `.succeeded`, `.failed`, `.denied` | A client read a resource. Success records `duration_ms` and `mime_type`. |
| `mcp.resource.subscribe.succeeded` | A client subscribed to a run |
| `mcp.resource.unsubscribe.succeeded` | A client unsubscribed, or the subscription was already gone |

## Entry Fields

| Field | Meaning |
| --- | --- |
| `source` | Where the activity came from: `mcp` for MCP requests and what they cause |
| `surface` | The credential surface that accepted the request: `mcp` |
| `result` | `received`, `started`, `succeeded`, `failed`, or `denied` |
| `correlation_id` | Ties an MCP call to the events it caused |
| `mcp_tool` | `dagu_read`, `dagu_change`, or `dagu_execute` |
| `resource_type` | What was touched, such as `dag`, `run`, `run_logs`, `dag_run_step_log`, or `mcp_request`. Resource reads use `dag_spec`, `dag_run`, `dag_run_logs`, `reference`, `mcp_app`, or `document` and `documents` for Wiki pages. |
| `resource_id` | Its identifier, such as a DAG name, a Wiki page path, or `dagName/dagRunId` |
| `project_id`, `project` | The project the action was in: its ID, and its name at the time. They are in the audit log files; `GET /api/v1/audit` does not return them. |
| `credential_id`, `credential_type` | The credential that was accepted, and its kind: `api_key`, `session`, `basic`, `none`, or `cloud` |

A `workbook` read records the file as `workbook_path`. A workbook password is never recorded.

## Calls From Dagu Cloud {#calls-from-dagu-cloud}

Calls that Dagu Cloud carries under [remote access](/overview/cloud-remote-access) have credential type `cloud` and transport `cloud_relay`:

| Field | Meaning |
| --- | --- |
| `credential_id` | The connection the user made from an MCP client |
| `credential_name` | The MCP client's name |
| `subject_id` | `cloud:` followed by the Dagu Cloud user ID |
| `subject_name` | The user's email |
| `cloud_workspace` | The Dagu Cloud workspace the call came from |

On a server with audit logs, the **Remote access** section of **Plan & features** lists the latest of these calls under **Agent activity**. To keep entries in Dagu Console as well, see [Audit Logs in Dagu Console](/overview/console-audit-logs).
