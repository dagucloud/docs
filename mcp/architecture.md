---
description: Where your server serves MCP, the checks every call passes, and how to run /mcp behind a reverse proxy or on several server processes.
---

# MCP Architecture

Your server serves MCP at `/mcp`, from the same process and port as the UI and REST API. MCP tools call the same API as the UI, so a call from an agent gets the same authentication, role checks, validation, and audit logging as a click in the UI.

```mermaid
flowchart LR
  client["MCP client"] -->|"/mcp with an API key"| mcp
  browser["Browser"] --> ui
  subgraph server ["One server process"]
    mcp["MCP endpoint"] --> api["Shared API<br/>roles, validation"]
    ui["UI and REST API"] --> api
  end
  api --> data["DAGs, runs,<br/>logs, Wiki"]
  api --> audit["Audit log"]

  style mcp stroke:#3b82f6,stroke-width:1.6px
```

Clients that connect through [Dagu Cloud](/mcp/dagu-cloud) reach the server over a connection it opens, not through `/mcp`.

## Find the Endpoint {#endpoint}

The MCP URL is the server's URL followed by `/mcp`. Every `dagu server` and `dagu start-all` process serves it.

| Server | MCP URL |
| --- | --- |
| On your machine, default port | `http://localhost:8080/mcp` |
| Behind a reverse proxy | `https://dagu.example.com/mcp` |
| With [`base_path: /dagu`](/server-admin/server#serve-under-a-base-path) | `https://example.com/dagu/mcp` |
| [Dagu Desktop](/getting-started/installation/desktop#mcp-clients) | Clients run `dagu mcp`, which setup writes for you |

Set the client's transport to Streamable HTTP, which most clients call `http`.

## Trace a Call Through the Server {#request-path}

Each request passes these checks in order, and stops at the first one that refuses it. Requests to the UI and REST API pass the same checks.

| Check | Decided by | A refusal looks like |
| --- | --- | --- |
| Network | [`ip_access`](/server-admin/server#restrict-network-access), and `allowed_hosts` with `auth.mode: none` | `403 access denied`, or `400 host "<name>" is not allowed` |
| Authentication | The server's [auth mode](/mcp/authentication). An API key must accept the **MCP** surface. | `401 Unauthorized`, or `403 API key is not allowed for this surface` |
| External authorization | Your policy engine, for `mcp.use`, when [external authorization](/server-admin/authentication/external-authorization) is on | `403 Denied by the external authorization policy` |
| Role | The key's [role](/mcp/authentication#roles) in the [namespace](/mcp/tools#namespaces), for each tool action | The tool fails with `unauthorized`: `Insufficient permissions`. A namespace in which the key has no role is not found. |
| Validation | The same DAG checks as the UI | `dagu_change` returns `valid: false` with the errors, and saves nothing |

With a Team or Pro license, or in a trial, the [audit log](/mcp/auditability) records every tool call, the DAG and run changes it causes under the same correlation ID, and every request that authentication refuses.

## Run Behind a Reverse Proxy {#reverse-proxy}

Proxy `/mcp` like the rest of the server, with three settings that MCP needs:

- **A read timeout above 300 seconds.** A call that waits, `dagu_watch` or `dagu_execute` with `wait`, holds its request open with no traffic for up to 60 seconds by default, and 300 at most.
- **No response buffering.** Run notifications arrive on an event stream, which a buffering proxy holds back. The server writes to the stream every 10 seconds, so the stream stays open under any idle timeout above that.
- **`localhost` as the `Host` header, when the proxy runs on the same machine.** A request that reaches Dagu at `127.0.0.1` with another host name fails with `403 Forbidden: invalid Host header`. This stops a web page from reaching your server through a domain that points to your machine.

To set up nginx:

1. Add a location for `/mcp` to the server block that proxies Dagu:

   ```nginx
   location /mcp {
       proxy_pass http://127.0.0.1:8080;
       proxy_http_version 1.1;
       proxy_set_header Host localhost;
       proxy_set_header X-Forwarded-For $remote_addr;
       proxy_buffering off;
       proxy_read_timeout 330s;
   }
   ```

   Under a base path, use `location /dagu/mcp`.

   With `auth.mode: none`, Dagu can then not check the host name of `/mcp` requests against `allowed_hosts`. Let nginx refuse requests for other host names than yours.

2. Reload nginx:

   ```bash
   sudo nginx -s reload
   ```

3. Start a session through the proxy:

   ```bash
   curl -i https://dagu.example.com/mcp \
     -H "Authorization: Bearer $DAGU_API_KEY" \
     -H "Content-Type: application/json" \
     -H "Accept: application/json, text/event-stream" \
     -d '{"jsonrpc": "2.0", "id": 1, "method": "initialize",
          "params": {"protocolVersion": "2025-06-18",
                     "capabilities": {},
                     "clientInfo": {"name": "curl", "version": "1"}}}'
   ```

   The response is `200 OK` with an `Mcp-Session-Id` header, and its body names the server `dagu` under `serverInfo`. A `401` means the key is missing or wrong; see [Authentication](/mcp/authentication#troubleshooting).

Load balancers and CDNs in front of the server have idle timeouts of their own, often 60 or 100 seconds. Raise them above 300 seconds where they allow it.

::: warning A cut call leaves its run running
When a proxy ends a waiting call, the client reports an error such as `504 Gateway Timeout`, but the run keeps running. Check for the run before you start the DAG again.
:::

## Run Several Server Processes {#several-processes}

Each server process keeps its own MCP sessions. A client on an MCP protocol revision before `2026-07-28` sends every request with the `Mcp-Session-Id` that one process issued, and any other process answers `404 session not found`. Clients on `2026-07-28` or later keep no session, and any process can answer them.

Behind a load balancer, as in [Scheduler High Availability](/server-admin/deployment/high-availability), send each client to one process. In nginx, use `ip_hash`:

```nginx
upstream dagu {
    ip_hash;
    server 10.0.0.11:8080;
    server 10.0.0.12:8080;
}
```

Then point the `/mcp` location at it with `proxy_pass http://dagu;`.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Every request fails with `403 Forbidden: invalid Host header` | The proxy forwards the public host name to a server on the same machine. Send `Host: localhost` for `/mcp`, as [above](#reverse-proxy). `allowed_hosts` does not change this check. |
| Calls that wait fail with `504 Gateway Timeout` | The proxy's read timeout is shorter than the wait. Set it above 300 seconds. |
| Run notifications arrive late, or several at once | The proxy buffers the event stream. Turn buffering off, as `proxy_buffering off` does in nginx. |
| The client fails to connect with `400 Bad Request: GET requires an Mcp-Session-Id header` | The client uses the older SSE transport. Set it to Streamable HTTP. |
| Many calls fail with `404 session not found` | Requests from one client reach different server processes. [Send each client to one process](#several-processes). |

## Next Steps

- [Authentication](/mcp/authentication): give each client a key and a role
- [Auditability](/mcp/auditability): find every call a client made
- [Server Configuration](/server-admin/server): base path, public URL, and network checks
