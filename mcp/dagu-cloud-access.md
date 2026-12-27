---
description: What limits a call through Dagu Cloud, how calls are secured, which data reaches Dagu Cloud and the model provider, and how to revoke access.
---

# Access and Security

This page covers what an MCP client can do through [Remote MCP](/mcp/dagu-cloud), and which data leaves your server.

## Control What a Client Can Do {#what-a-call-may-do}

Each call gets the lowest of four limits:

<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-access-portrait.svg" width="480" height="586">
  <img src="/mcp/mcp-access.svg" width="720" height="470" alt="A call gets the lowest of four limits: the connection, the MCP policy, the member's server role, and the server's Remote MCP role. With edit, operate, developer, and viewer, the call may only read." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

| Limit | Set by | Where | Default |
| --- | --- | --- | --- |
| Connection | The member | The sign-in page | Chosen at sign-in |
| MCP policy | Workspace owners | **MCP** in Dagu Console | **Read and operate**, no approvals |
| Server role | Workspace owners | **Server roles** on **MCP** | `developer` for owners, `viewer` for others |
| Remote MCP role | The server's administrator | **Administration** › **Plan & features** in Dagu | Off |

A member who is not an owner reads only, until an owner raises their server role. Deciding a waiting step also needs approvals allowed by the connection, the MCP policy, and the server.

::: warning Edit runs commands
Edit lets a client change DAGs, and DAG steps run commands on the host. Allow edit, and the server's `developer` level, only where you would allow shell access.
:::

## Security

| Property | Detail |
| --- | --- |
| **No inbound connections** | Servers connect out to `console.dagu.sh` and `relay.dagu.sh`. Clients never connect to your servers. |
| **Off by default** | Only the server's administrator can turn Remote MCP on or raise its role. |
| **The server sets the ceiling** | Calls run at or below the server's level, reach only the MCP tools, and never get `manager` or `admin`. |
| **Signed per call** | Each call is signed for one request and one server, valid for at most one minute, and accepted once. The relay cannot create or alter a call. |
| **Runs as a person** | Each call runs as the member who signed in. Access tokens expire after one hour. A connection unused for 90 days ends. |
| **Nothing kept per call** | Dagu Cloud stores no answers and no record of calls. For each connection it keeps who connected, the client's name, what it may reach, and when it was last used, until the connection ends. |
| **In your audit log** | Each call that reaches a server is in its [audit log](/mcp/auditability) with the person's email and the client's name. Entries are kept for 7 days by default, and reach Dagu Cloud only if the server [sends its audit log](/overview/console-audit-logs). |

For how each call is signed and checked, and what you trust Dagu Cloud with, see [Security and Data Flow](/overview/security#how-a-remote-call-is-checked).

## Data

What a client reads passes through Dagu Cloud without being stored, and goes to the client's model provider, such as Anthropic or OpenAI, under that provider's terms. What Dagu Cloud stores depends on the server's [monitoring level](/overview/console-monitoring#turn-it-on), which sets how much the server reports. If the server also [sends its audit log](/overview/console-audit-logs), which is off by default, Dagu Cloud stores those entries too, with DAG names and run parameters.

| Data | Stored in Dagu Cloud | Reaches the model provider |
| --- | --- | --- |
| Logs, outputs, and DAG YAML | No | When a client reads them, with Remote MCP on |
| Run parameters | Only in audit entries that the server sends | When a client reads them, with Remote MCP on |
| Run status, and DAG, queue, and step names | At monitoring level `runs` or `errors` | When a client reads them |
| Error messages of failed steps | At monitoring level `errors` | When a client reads them |
| Values of declared secrets | No | No. They are masked in logs and error messages. |

Finished runs are kept for 30 days. See [Retention and Limits](/overview/console-monitoring#retention-and-limits).

::: warning Only declared secrets are masked
Load credentials through [`secrets:`](/writing-workflows/secrets). Values loaded through `env:` or `dotenv:` are not masked, and reach the model provider when a client reads a log that prints them.
:::

To keep a server's logs from the model provider, leave its Remote MCP off and its monitoring level below `errors`. To keep DAG, queue, and step names out too, set the monitoring level to `health`. To stop the provider keeping what it reads, use a client covered by a zero data retention (ZDR) agreement with that provider; ZDR limits storage, not processing.

## Revoke Access

A change applies to the next request.

| To stop | Who | How |
| --- | --- | --- |
| One connection | Its member, or a workspace owner | **End** on **MCP** in Dagu Console |
| Every MCP client in a workspace | A workspace owner | Set the MCP policy to **Nothing: MCP is off** |
| One member | A workspace owner | Remove the member from the workspace |
| Calls to one server | The server's administrator | Turn Remote MCP off. Calls in flight end at once. |

## Related

- [Turn On Remote MCP](/overview/cloud-remote-access): the role that a server allows
- [Audit Log](/mcp/auditability): the calls that reached a server
- [Security and Data Flow](/overview/security): every connection a server makes
