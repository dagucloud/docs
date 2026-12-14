---
description: How Dagu serves MCP from its own HTTP server and from Dagu Cloud calls, which checks each call passes, and what the protocol requires of proxies.
---

# MCP Architecture

Dagu serves MCP from the same process as the Web UI and REST API. There is no separate daemon or sidecar. The MCP tools call the same API service the Web UI uses, so every call passes the same permission checks, validation, Git Sync write policy, and audit log.

```mermaid
flowchart TB
  client["MCP client"] -->|"/mcp + API key"| auth["Auth middleware"]
  relay["relay.dagu.sh"] -->|"signed call"| cloud["Cloud MCP handler"]
  auth --> mcp["MCP server"]
  mcp --> api["API service<br/>(same as Web UI)"]
  cloud --> api
  api --> stores["DAGs, runs, logs, Wiki"]
  api --> runtime["Scheduler and runtime"]
  api --> audit["Audit log"]
```

## Two Entry Points

| | `/mcp` route | Calls from Dagu Cloud |
| --- | --- | --- |
| **Who connects** | An MCP client, directly to the server's URL | Dagu Cloud, through the connection the server opens to `relay.dagu.sh` |
| **Credential** | API key, login token, or basic auth, as the server's [auth mode](/mcp/authentication) sets | A call Dagu Cloud signs for one request and one server |
| **Acts as** | The key's or user's role | The Dagu Cloud user, at the lower of the server's [remote access level](/overview/cloud-remote-access#levels) and the role Dagu Cloud grants |
| **Tools** | `dagu_read`, `dagu_change`, `dagu_execute` | The subset Dagu Cloud forwards, listed in [Call a Server](/mcp/tools#call-a-server) |
| **Subscriptions** | Yes | No. Pass `wait` or read again. |
| **Audit transport** | `streamable_http` | `cloud_relay`, credential type `cloud` |

The `/mcp` route follows the server's base path: with `base_path: /dagu`, it is `/dagu/mcp`. Each `dagu server` or `dagu start-all` process with [remote access](/overview/cloud-remote-access) on holds its own relay connection. See [Security and Data Flow](/overview/security) for how Dagu Cloud signs and checks each call.

## Request Path

A request to `/mcp` passes these steps in order:

1. **Audit seed.** Dagu records the request and a correlation ID, plus the `workspace` query parameter when the client sends one.
2. **Token from query.** A `?token=` value becomes a bearer token when the request has no `Authorization` header.
3. **Authentication.** The server's auth mode checks the credential. An API key must allow the `mcp` [surface](/mcp/authentication#api-key-surfaces); a denial is written to the audit log.
4. **MCP handling.** The MCP server runs the tool, resource read, prompt, or subscription.
5. **API service.** Tools call the internal API service, which applies the caller's role and workspace access.

## Protocol

Dagu speaks Streamable HTTP. It does not serve the older SSE transport.

- **Revision `2026-07-28` and later** are served without a session.
- **Earlier revisions** initialize a session and send its `Mcp-Session-Id` on later requests. A session ends after one hour with no request in flight; an open event stream counts as one. A request with an ended session's ID gets `404 Not Found`, and the client starts a new session.
- **Event streams** carry an SSE comment as soon as they open, then every 10 seconds, so proxies with idle timeouts keep them open. Clients ignore the comments.

Every revision gets the same tools, resources, prompts, and run notifications.

## Audit Context

Each MCP request carries `source=mcp`, `surface=mcp`, the transport, and a correlation ID. Authentication adds the credential and the acting user. Tool calls and the DAG or run events they cause share that correlation ID, so one search finds an agent's call and everything it changed. See [Auditability](/mcp/auditability).

## Related

- [Tools](/mcp/tools) and [Resources](/mcp/resources): what the server exposes
- [Authentication](/mcp/authentication): credentials, roles, and surfaces
- [Remote Access from Dagu Cloud](/overview/cloud-remote-access): the relay path
