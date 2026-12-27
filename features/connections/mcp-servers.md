---
description: Connect a remote MCP server by its URL, with a sign-in, a token, or headers. Covers the UI and the CLI, rejected credentials, and which OAuth client Dagu uses.
---

# Connect Any MCP Server

Connect a remote MCP server to call its tools from a workflow. You give the URL of the server and sign in, or you enter a token. After a sign-in, an `mcp.call` step needs only the name of the connection:

```yaml
labels:
  - workspace=ops

steps:
  - id: open_issues
    action: mcp.call
    with:
      connection: tracker
      tool: list_issues
      arguments: { state: open }
```

What a step can use depends on the credential:

| Credential | Use it when | Steps that can use it |
| --- | --- | --- |
| **Sign in** | The server supports the [MCP authorization spec](https://modelcontextprotocol.io/specification/latest/basic/authorization) | `mcp.call`, and `mcp_servers` of a [`chat.completion`](/features/chat/tool-calling#call-mcp-tools) or [`harness.run`](/step-types/harness/claude#mcp-servers) step |
| **Token**, **Headers**, or **None** | The server takes a fixed key, or no credential. See [Static Token or Headers](#static-token-or-headers) | `mcp_servers` only. For `mcp.call`, set [`headers` in the step](/step-types/mcp#credentials) instead |

## From the UI {#from-the-web-ui}

1. Open **Connections** in the workspace that will own the connection, and click **New connection**.
2. Pick **Any MCP server**.
3. Enter the name and the **MCP server URL**. Leave **Credential** at **Sign in**.
4. Click **Create and sign in**, allow the access in the popup, and [confirm the account](/features/connections/#sign-in).

Dagu finds the sign-in page of the server and an OAuth client by itself. To choose them yourself, open **Advanced settings**:

- **OAuth client:** **Automatic**, **Client ID Metadata Document (CIMD)**, **Dynamic client registration (DCR)**, or **An MCP app an admin added**. See [How Dagu Picks the Client](#how-dagu-picks-the-client).
- **Scopes:** Set them if the server needs other scopes than it names. See [Scopes](#scopes).

The URL of a connection that signs in never changes. For another URL, add another connection.

To check the connection, open a tool on its page and click [**Try it**](/features/connections/authoring#try-it-and-copy-as-step).

## From the CLI

```bash
dagu connection add mcp tracker --workspace ops --url https://mcp.example.com/mcp
```

| Flag | Meaning |
| --- | --- |
| `--url` | The HTTPS URL of the MCP server. Required |
| `--client` | `cimd` or `dcr`, instead of the automatic choice. See [How Dagu Picks the Client](#how-dagu-picks-the-client) |
| `--app` | The ID or name of an [MCP app](#add-an-mcp-app) that an admin added. Set `--scopes` too |
| `--scopes` | Scopes, separated by commas or spaces. Repeat it for more |
| `--no-browser` | Print the sign-in URL instead of opening a browser |

Then list the tools of the server, and call one to check the connection:

```bash
dagu connection tools tracker --workspace ops
dagu connection call tracker --workspace ops --tool list_issues --args '{"state": "open"}'
```

## Static Token or Headers

A static connection holds a fixed token, fixed headers, or no credential. Only `mcp_servers` can use it. A run fails before its first step when `mcp.call`, `http.request`, or another field names one.

### Add a Static Connection

1. Open **Connections** in the workspace that will own the connection, and click **New connection**.
2. Pick **Any MCP server**, and enter the name and the **MCP server URL**.
3. Under **Credential**, pick **Token**, **Headers**, or **None**.
4. Enter the token, or a name and a value for each header, then click **Create**.

The CLI cannot add a static connection. The REST API can:

```bash
curl -X POST "https://dagu.example.com/api/v1/connections?workspace=ops" \
  -H "Authorization: Bearer $DAGU_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "docs",
    "provider": "mcp",
    "grant": "static",
    "resource": "https://docs.example.com/mcp",
    "headers": { "x-api-key": "<the value>" }
  }'
```

- **URL:** It must be HTTPS, without a user name, password, or fragment. It can have a query. Dagu treats the path and query as a secret: it stores them encrypted, and shows only the host.
- **Token:** Dagu sends it as `Authorization: Bearer <token>`. You cannot set a token and an `authorization` header together.
- **Headers:** You can set up to 16. A name has up to 64 letters, digits, and hyphens, and starts with a letter. Case does not matter, so two names cannot differ only by case. A value has 1 to 8,192 bytes, and no control characters. You cannot set `host`, `content-length`, `content-type`, `accept`, `accept-encoding`, `content-encoding`, `mcp-session-id`, `mcp-protocol-version`, or hop-by-hop headers such as `connection`.
- **Requests:** Dagu sends the values only to this URL. It follows no redirect and uses no proxy. It removes the values, and the URL after the host, from everything that the server returns. It does not find a value that the server returns in another form, such as base64.
- **Display:** The page shows the names of the headers and whether a token is set, but no value.
- **Workers:** A `localhost` URL means the Dagu host. A run on a worker cannot use such a connection.

### Status {#static-status}

Dagu checks the credential when you create the connection, when you replace the credential, and when you click **Test**. Each check lists the tools of the server.

| Status in the UI | Cause | What to do |
| --- | --- | --- |
| **Connected** | The server listed its tools | Nothing |
| **Not connected** | The tools could not be listed after you created the connection or replaced its credential, for example because the server answered 401. The page shows the reason | Fix the cause and click **Test**, or replace the credential |
| **Credential rejected** | The server answered 401 to a credential that worked before | [Replace the credential](#rotate-credentials). **Test** fails without a request to the server |

If a **Test** of a **Connected** connection fails for another reason than a 401, the connection stays **Connected**.

A step fails with `reconnect_required` unless the connection is **Connected**. When the server rejects a credential that worked before, Dagu does not repeat the request, and sends the notification [**Connection needs attention**](/features/connections/#badge-and-notifications) once.

### Rotate Credentials

Click **Rotate credentials** on the page of the connection. Enter all values again, because the new set replaces the old one. A header that you leave out is deleted.

You can change the URL in the same dialog. It also needs all values again, so that nobody can send a stored value to another server.

### Use the Tools

The page of a static connection also lists tools and has [**Try it**](/features/connections/authoring#try-it-and-copy-as-step). `dagu connection tools` and `dagu connection call` work too. Do not use **Copy as step**: it makes an `mcp.call` step, which cannot use a static connection. Name the tool in [`mcp_servers`](/features/chat/tool-calling#call-mcp-tools) instead.

## Requirements for a Sign-In {#requirements}

The URL of the MCP server must be HTTPS. It has no user name, password, or fragment, and no credential in its query.

Before Dagu creates the connection, it also checks the server. It refuses a server that does not meet these requirements:

- The MCP server publishes protected resource metadata (RFC 9728).
- Its authorization server publishes metadata (RFC 8414) under its own issuer URL, and supports PKCE with `S256`.
- One of the [clients](#how-dagu-picks-the-client) works with the authorization server.

Dagu does not make these checks for a connection on an [MCP app](#add-an-mcp-app).

If the authorization server announces the `iss` parameter (RFC 9207), its redirect must contain it with the right issuer. Otherwise, the sign-in fails.

Dagu sends the token of the connection only to the host of the MCP server, and you cannot add other hosts. [What Connections Protect](/features/connections/security#what-connections-protect) lists the exceptions.

## How Dagu Picks the Client

An OAuth client identifies Dagu to the authorization server. With **Automatic**, Dagu uses the first of these that works:

| Client | Dagu uses it when |
| --- | --- |
| Client ID Metadata Document (CIMD) | The authorization server accepts CIMD, and the Dagu server has an HTTPS `public_url` or [tunnel](/server-admin/tunnel) URL. The authorization server reads a description of Dagu from this URL |
| Dynamic client registration (DCR) | CIMD is not possible, and the authorization server offers registration |

If neither is possible, Dagu does not create the connection. An admin must then [add an MCP app](#add-an-mcp-app), and a manager picks it.

- **Shared client:** With CIMD, all connections to the same authorization server use one client. With DCR, each connection has its own.
- **Sign-in with DCR:** If the Dagu server has no [public URL](/features/connections/oauth2#redirect-uris), you sign in as with a `desktop` client.
- **After a remove:** A DCR client stays registered at the authorization server.

### When CIMD Fails

Dagu checks only whether the authorization server accepts CIMD, not whether it can reach your public URL. It cannot if the Dagu server is on a private network or behind a VPN. The sign-in then fails, and Dagu does not switch to DCR by itself.

- **In the UI, after a failed sign-in:** Click **Add again with DCR**. This removes the connection that never signed in, and creates it again.
- **In the UI, if you picked CIMD and Dagu did not create the connection:** Click **Try again with DCR**. The dialog offers it when the authorization server does not accept CIMD, or when the Dagu server has no HTTPS public URL.
- **In the CLI:** Remove the connection if it exists, and add it with `--client dcr`:

```bash
dagu connection add mcp tracker --workspace ops --url https://mcp.example.com/mcp --client dcr
```

### Add an MCP App

An admin registers a client at the authorization server, then adds it to Dagu through the REST API. If Dagu found no client, its error names the redirect URI to register and the endpoints. Use the client type `web` if the Dagu server has a [public URL](/features/connections/oauth2#redirect-uris). Otherwise, use `desktop` with the redirect URI `http://127.0.0.1:1/oauth/callback`.

```bash
curl -X POST "https://dagu.example.com/api/v1/oauth-apps" \
  -H "Authorization: Bearer $DAGU_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "tracker-client",
    "provider": "mcp",
    "clientId": "dagu",
    "clientType": "web",
    "endpoints": {
      "authorizeUrl": "https://auth.example.com/authorize",
      "tokenUrl": "https://auth.example.com/token"
    }
  }'
```

Name the scopes when you use the app:

```bash
dagu connection add mcp tracker --workspace ops --url https://mcp.example.com/mcp \
  --app tracker-client --scopes read,offline_access
```

### Scopes

Without an MCP app, Dagu requests the scopes that the MCP server names, and `offline_access` if the authorization server offers it. Scopes that you set replace all of them. With an MCP app, Dagu does not look up scopes, so set them yourself.

### Network Limits

These limits apply while Dagu looks up the server and registers a client. All URLs must be HTTPS.

- **Redirects:** Dagu follows up to five redirects for metadata. It follows none for the first request to the MCP server, for registration, and for tokens.
- **Time:** One request can take 10 seconds. The lookup and the registration can take 30 seconds each.
- **Size:** A metadata document or the answer to a registration can have up to 1 MiB.
- **Internal addresses:** If the MCP server is public, Dagu refuses an authorization server on an internal address. Internal means a loopback, private, shared (`100.64.0.0/10`), link-local, multicast, or unspecified address. An MCP server is internal only if all its addresses are. Dagu checks the addresses only at this time, and does not check them again for later token requests.
- **Internal MCP server:** Its authorization server can be internal too. Dagu connects to the MCP server directly, even if you configured a proxy.
- **Proxy:** Dagu cannot check the addresses of requests that go through a proxy, because the proxy resolves them. Block internal addresses on the proxy if you need this check.

## Related Pages

- [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools): `mcp_servers` on `chat.completion`
- [Use Connections in Steps](/features/connections/steps): `mcp.call` with a connection, and its errors
- [Author DAGs With Connections](/features/connections/authoring): **Try it**, **Copy as step**, and the starter DAG
- [MCP Call](/step-types/mcp): every field of `mcp.call`
