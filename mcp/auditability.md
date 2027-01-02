---
description: See every tool call MCP clients make on your server, under whose API key, and the runs and DAG changes each call caused. Filter it in the UI or export it through the API.
---

# MCP Audit Log

Your server records every MCP tool call in its audit log: the tool, the client, the API key's owner, and the result. A call that changes something, such as starting a run or editing a DAG, also records the change with the call's correlation ID, so you can trace each change back to the call that made it.

Before you start:

- **License:** Team or Pro, or a [trial](/overview/self-host-license#trial).
- **Role:** the server-wide role `manager` or `admin` to read the log.
- **Retention:** 7 days by default. See [Keep Entries Longer](#retention).

::: warning Calls are recorded only under a license
The server writes audit entries only while its license includes audit logs. If the **Audit Logs** tab shows a license prompt, calls made now are not recorded and cannot be recovered later.
:::

## See What Agents Did {#find-mcp-activity}

1. Open **Monitor** › **Events**, and select the **Audit Logs** tab.
2. Select **MCP**.

![The Audit Logs tab with the MCP filter selected. Six rows show two tool calls: report-bot's dagu_execute call on etl-daily, denied, and alice's dagu_execute call that started etl-daily, succeeded. Each call has a received, a started, and a result row.](/mcp-auditability-calls.png)

Each tool call writes three rows: `received`, then `started`, then `succeeded`, `failed`, or `denied`.

- **Actor** is the owner of the client's API key, or the service account's name.
- **Summary** shows the tool, the result, and what the call touched, such as a DAG or a run.
- **Select a row** to see every field. In **Details**, `client_name` is the name the client gave itself, such as `claude-code`, and `credential_name` is the key's name.

To see one client's calls, copy **Credential ID** from one of its rows, open **Filters**, and paste it into **Credential ID**. Give each client [its own key](/mcp/authentication#create-a-key), so its calls stay apart from other clients' calls.

## Trace a Call to What It Changed {#trace-a-call}

A call's rows and the changes it caused share one correlation ID.

1. Select the call's row, and copy its **Correlation ID**.
2. Select **All**, open **Filters**, and paste the ID into **Correlation ID**.

![The Audit Logs tab filtered by one correlation ID. Four rows from alice, newest first: mcp.tool_call.succeeded, dag_execute with source mcp and client_name claude-code, mcp.tool_call.started, and mcp.tool_call.received.](/mcp-auditability-trace.png)

Each change appears between the call's `started` and `succeeded` rows, here `dag_execute` for the run the call started. Other calls write `dag_create`, `dag_update`, `dag_retry`, or `doc_update` for a Wiki page.

To list every run and DAG change made through MCP, select **All**, open **Filters**, and set **Source** to **MCP** and **Category** to **DAG**.

## Find Refused Requests {#find-refused-requests}

Select **Denied**. An MCP refusal is one of two actions:

| Action | Cause |
| --- | --- |
| `mcp.tool_call.denied` | The key's role in the namespace does not cover the call. `error` in **Details** names what was refused. |
| `mcp.request.denied` | The server refused the request before any tool ran. `denial_reason` is `auth_failed` for a missing, wrong, or revoked key, and `api_key_surface_denied` for a key that does not accept MCP. |

To fix either, see [Troubleshooting](/mcp/authentication#troubleshooting).

## Export Entries Through the API {#export}

`GET /api/v1/audit` returns the same entries, newest first. Call it with a key that accepts **REST API** and has the server-wide role `manager` or `admin`. An MCP-only key is refused.

```bash
curl -H "Authorization: Bearer $DAGU_API_KEY" \
  "https://dagu.example.com/api/v1/audit?source=mcp&limit=1000"
```

```json
{
  "entries": [
    {
      "timestamp": "2026-12-21T09:51:59.37536Z",
      "action": "mcp.tool_call.succeeded",
      "result": "succeeded",
      "username": "alice",
      "mcpTool": "dagu_execute",
      "resourceId": "etl-daily",
      "correlationId": "5661a2a7-3ac1-4b9c-b487-5214e22ba964",
      "details": "{\"client_name\":\"claude-code\", ...}"
    }
  ],
  "total": 1
}
```

`details` is a JSON string. Parse it to read the client and key names. `total` counts every match, so raise `offset` until you have them all.

| Parameter | Returns |
| --- | --- |
| `source` | `mcp`: tool calls and the changes they caused |
| `category` | `mcp`: tool calls, resource reads, and refused requests only |
| `mcpTool` | Calls to one tool, such as `dagu_change` |
| `result` | `received`, `started`, `succeeded`, `failed`, or `denied` |
| `correlationId` | One call and its changes |
| `credentialId` | Calls made with one key |
| `startTime`, `endTime` | Entries in a time range, in ISO 8601, such as `2026-12-01T00:00:00Z` |
| `limit`, `offset` | A page of entries: 100 by default, at most 1000 |

`action`, `userId`, `resourceType`, `resourceId`, `credentialType`, and `ipAddress` filter too. Every filter matches the exact value.

An entry for an action in a [namespace](/web-ui/namespaces) has its name at that time in `namespace`, and its ID in `namespaceId`. No parameter filters by namespace.

## Keep Entries Longer {#retention}

The server deletes entries older than `audit.retention_days`, 7 by default. Raise it in the [configuration file](/server-admin/reference#configuration-file), or set `DAGU_AUDIT_RETENTION_DAYS`, and restart the server:

```yaml
audit:
  retention_days: 90
```

To store entries off the server, see [Audit Logging](/server-admin/server#audit-logging).

## What an Entry Contains {#entry-reference}

An entry records what a call touched, not the content it wrote. A DAG change records the DAG's name and the size of its YAML, and a Wiki change records the page's path. A `dag_execute` row records the run's parameters. Values stored as secrets on the server are masked in every entry, and a workbook password is never recorded.

| Action | Written when |
| --- | --- |
| `mcp.tool_call.received` | The server accepted a tool call |
| `mcp.tool_call.started` | The tool began to run |
| `mcp.tool_call.succeeded` | The tool finished. A started run adds `dag_run_id` and `run_uri`. |
| `mcp.tool_call.failed` | The tool returned an error, in `error` |
| `mcp.tool_call.denied` | The key's role in the namespace refused the call |
| `mcp.request.denied` | Authentication refused the request, with `denial_reason` |
| `mcp.resource.read.*` | A client read a `dagu://` [resource](/mcp/resources) |
| `mcp.resource.subscribe.*`, `mcp.resource.unsubscribe.*` | A client subscribed to a run, or unsubscribed |

::: details Fields in Details
| Field | Value |
| --- | --- |
| `client_name`, `client_version` | The client, as it named itself |
| `credential_name` | The API key's name |
| `subject_name` | The key's owner, or the service account |
| `session_id` | The client's MCP session |
| `duration_ms` | How long the tool ran, in milliseconds |
| `error` | Why the call failed or was refused |
| `dag_run_id`, `run_uri` | The run the call started |
| `applied`, `valid` | Whether a `dagu_change` call was valid and saved |

**Credential type** is `api_key` for a key, and `basic` or `none` on a server that does not use [built-in authentication](/mcp/authentication#auth-modes).
:::

## Related

- [Authentication](/mcp/authentication): give each client its own key
- [Events and Audit Logs](/web-ui/events#audit-logs): the rest of the audit log
- [Remote MCP](/overview/cloud-remote-access#audit-log): calls that arrive through Dagu Cloud
