---
description: Connect any remote MCP server by its URL, with a sign-in under the MCP authorization spec, or with a static token or headers. Dagu discovers the authorization server and picks or registers the client.
---

# Connect Any MCP Server

The `mcp` provider connects a remote MCP server that follows the [MCP authorization spec](https://modelcontextprotocol.io/specification/latest/basic/authorization). You give its URL. Dagu discovers its authorization server, picks or registers an OAuth client, and signs in. `mcp.call` then calls the server with `connection` alone:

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

For a server that takes a fixed API key or token instead of OAuth, add a [static connection](#static-token-or-headers), which `mcp_servers` of a [`chat.completion`](/features/chat/tool-calling#call-mcp-tools) or [`harness.run`](/step-types/harness/claude#mcp-servers) step uses. `mcp.call` refuses a static connection, so keep using [`mcp.call` with `headers`](/step-types/mcp#credentials) there.

## Requirements

- The MCP server's URL is HTTPS, without a user name, password, fragment, or credential in its query. Dagu stores it in canonical form, with a lowercase host and without the default port.
- The server publishes protected resource metadata (RFC 9728), named in its `WWW-Authenticate` challenge or at the well-known path.
- Its authorization server publishes metadata (RFC 8414) and supports PKCE with `S256`.
- The authorization server takes one of the clients in [How Dagu Picks the Client](#how-dagu-picks-the-client).

A server or authorization server that lacks either metadata, or PKCE `S256`, is refused when the connection is created.

## How Dagu Connects

When the connection is created, before it is stored, Dagu runs discovery once:

```mermaid
sequenceDiagram
    participant D as Server
    participant M as MCP server
    participant A as Auth server
    D->>M: call without a token
    M-->>D: 401 and resource metadata URL
    D->>M: fetch resource metadata
    D->>A: fetch auth server metadata
    Note over D: check issuer, pick a client
    D->>A: sign-in with PKCE and resource
```

1. It calls the MCP server without a token, and reads the protected resource metadata.
2. It fetches the authorization server's metadata, and accepts it only when its `issuer` matches the URL it came from.
3. It picks a client, as below.
4. You sign in, as [Sign In](/features/connections/#sign-in) describes. The request carries PKCE and the server's URL as `resource` (RFC 8707), and so does every refresh.

The connection's resource is the server's canonical URL. It never changes. To point at another URL, add another connection.

An `mcp` connection has no bound hosts to set: its token goes only to its MCP server's host, over HTTPS.

When the authorization server's metadata says it sends `iss` in its redirect (RFC 9207), a redirect whose `iss` is missing or names another issuer fails the sign-in before the code is exchanged.

### How Dagu Picks the Client

```mermaid
flowchart LR
    N{"App named?"} -->|yes| APP["Admin's MCP app"]
    N -->|no| Q1{"CIMD offered?"}
    Q1 -->|yes| Q2{"Public HTTPS URL?"}
    Q2 -->|yes| C1["CIMD client"]
    Q1 -->|no| Q3{"Registration endpoint?"}
    Q2 -->|no| Q3
    Q3 -->|yes| C2["DCR client"]
    Q3 -->|no| F["Create fails"]

    style C1 stroke:#22c55e,stroke-width:1.6px
    style C2 stroke:#22c55e,stroke-width:1.6px
    style APP stroke:#3b82f6,stroke-width:1.6px
    style F stroke:#f59e0b,stroke-width:1.6px
```

| Client | Picked when | Who can use it |
| --- | --- | --- |
| Client ID Metadata Document (CIMD) | The authorization server's metadata advertises CIMD, and this server has a public HTTPS URL | A manager |
| Dynamic client registration (DCR) | Otherwise, when the metadata names a registration endpoint (RFC 7591) | A manager |
| An MCP app an admin added | Only when you name it | A manager names it. An admin adds it |

Unless you choose, Dagu takes the first the authorization server advertises: CIMD, then DCR. It picks by the metadata, not by what works, and does not fall back: when the authorization server later fails to fetch the CIMD document at consent, the sign-in fails, and you add the connection again with DCR. When the metadata advertises neither, the create fails and asks for an admin's app.

**CIMD.** The client ID is the URL of this server's client metadata document, `<public URL>/oauth/client-metadata.json`, a public route that describes Dagu as a public client whose redirect URI is the server callback. The authorization server fetches it, so:

- `public_url` in `config.yaml`, or the [tunnel](/server-admin/tunnel) URL, must be HTTPS.
- The authorization server must reach that URL from the internet. A server on a private network, or behind a VPN, does not work. Choose DCR there.

One CIMD client serves every `mcp` connection to the same authorization server, and holds no secret.

**DCR.** Dagu registers a client for this connection alone. It is a public client with PKCE and no secret, unless the authorization server takes no public client. Its redirect URI is the server callback when the server has a usable public URL, and the paste redirect otherwise. Removing the connection deletes its client in Dagu, as a best effort. The client stays registered at the authorization server.

**An MCP app an admin added.** For an authorization server that takes neither, an admin registers a client there and adds it to Dagu as an `mcp` app. A connection on that app skips discovery, so give the scopes the server needs. When discovery finds no client it can use, the error names the redirect URI and endpoints to register. A `web` app signs in only on a server with a usable public URL. Without one, the error names the paste URI, `http://127.0.0.1:1/oauth/callback`, which needs a `desktop` app.

An admin adds an `mcp` app through the REST API:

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

### Scopes

Without an app, the scopes default to those the server's challenge names, else those its protected resource metadata lists, with `offline_access` when the authorization server offers it. Name your own scopes to replace them. With an app, name the scopes yourself.

### Network Limits

Discovery and registration fetch only HTTPS URLs:

- The first call to the MCP server, without a token, follows no redirect, and reads at most 64 KiB of the answer.
- The metadata fetches follow at most five redirects, each to HTTPS. Registration and token requests follow none.
- Each request takes at most 10 seconds, and a whole discovery at most 30. The metadata and the registration response are read up to 1 MiB.
- Unless every address of the MCP server's host is internal, no discovery or registration request reaches an internal address, and the token and revocation endpoints may not resolve to one when discovery checks them. Later token requests are not checked again. Internal means loopback, private, shared (`100.64.0.0/10`), link-local, multicast, or unspecified, or an IPv6 transition address that carries one of these.
- With a proxy configured, only the dial to the proxy skips that check, and the proxy resolves and reaches the target on its own, so the check does not cover requests through it. An internal MCP server is reached directly, never through the proxy.

## From the UI {#from-the-web-ui}

1. Open **Connections** in the workspace that will own the connection, and click **New connection**.
2. Pick **Any MCP server**.
3. Enter the name and the **MCP server URL**.
4. Optionally, open **Advanced settings** and choose the **OAuth client**: **Automatic**, **Client ID Metadata Document (CIMD)**, **Dynamic client registration (DCR)**, or **An MCP app an admin added**. Add scopes if the server needs others than it names.
5. Create the connection, consent in the popup, and confirm the account.

When you chose CIMD and the create is refused, because the authorization server does not take CIMD or this server has no public HTTPS URL, the dialog offers **Try again with DCR**. A failed discovery offers no retry. When the authorization server refuses the CIMD client at sign-in, under any choice, the dialog offers **Add again with DCR**, which removes the connection that never signed in and adds it again with a DCR client.

The connection page shows the server URL, the client kind, the scopes, and the granted scopes.

## From the CLI

```bash
dagu connection add mcp tracker --workspace ops --url https://mcp.example.com/mcp
```

| Flag | Meaning |
| --- | --- |
| `--url` | The MCP server's HTTPS URL. Required |
| `--client` | `cimd` or `dcr`, in place of the automatic choice |
| `--app` | An `mcp` app an admin added, by ID or name. Skips discovery |
| `--scopes` | Scopes, separated by commas or spaces. Repeat it for more |
| `--no-browser` | Print the sign-in URL instead of opening a browser |

For a public URL the authorization server cannot reach:

```bash
dagu connection add mcp tracker --workspace ops --url https://mcp.example.com/mcp --client dcr
```

For an authorization server that takes neither CIMD nor DCR:

```bash
dagu connection add mcp tracker --workspace ops --url https://mcp.example.com/mcp \
  --app tracker-client --scopes read,offline_access
```

Then list the server's tools, and call one to check the connection:

```bash
dagu connection tools tracker --workspace ops
dagu connection call tracker --workspace ops --tool list_issues --args '{"state": "open"}'
```

## Static Token or Headers

A static connection holds a fixed token, fixed headers, or no credential, for a server that takes no OAuth sign-in. Only `mcp_servers` uses it. `mcp.call`, `http.request`, and every other consumer fail admission when they name one.

### Add a Static Connection

1. Open **Connections** in the workspace that will own the connection, and click **New connection**.
2. Pick **Any MCP server**, and enter the name and the **MCP server URL**.
3. Under **Credential**, pick **Token**, **Headers**, or **None**. **Sign in** is the OAuth flow above.
4. Enter the token, or a name and a value per header, then click **Create**.

No CLI command adds a static connection. The REST API does:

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

- The URL is HTTPS, and may hold a query. It has no user name, password, fragment, or IPv6 zone. Dagu stores it encrypted, since its path or query can hold a secret, and every response, error, and audit entry shows only its host.
- `token` is sent as `Authorization: Bearer <token>`. A connection has `token` or an `authorization` header, never both.
- At most 16 headers. A name matches `^[A-Za-z][A-Za-z0-9-]{0,63}$` and is kept in lower case, and two names may not differ only by case. A name is not `host`, `content-length`, `content-type`, `accept`, `accept-encoding`, `content-encoding`, `mcp-session-id`, `mcp-protocol-version`, or a hop-by-hop header.
- A value is not empty, has no control character, and has at most 8,192 bytes. Dagu stores it encrypted and never returns it. Pages show whether a token is set, and each header name.
- The values go only to the URL itself, directly, never through a proxy, and Dagu follows no redirect. Dagu removes them, and the URL past its host, from everything the server returns: tool lists, results, and errors.
- A loopback URL names the Dagu host, so a run on a worker fails admission with such a connection.

### Status {#static-status}

A create, a rotation, and **Test** each list the server's tools once, with the stored values:

| From | To | When |
|---|---|---|
| none | `connected` | The create lists the tools |
| none | `pending` | The create's listing fails. The status reason holds a fixed text of the failure, such as the HTTP status |
| `pending` | `connected` | A rotation or a Test lists the tools |
| `connected` | `needs_reconnect` | The server answers 401 to a request with the stored values |
| `needs_reconnect` | `connected` | A rotation lists the tools |
| `connected`, `needs_reconnect` | `pending` | A rotation's listing fails |

- The UI shows `needs_reconnect` as **Credential rejected**, and **Connection needs attention** is sent once. A 401 causes no retry.
- A Test of a **Credential rejected** connection sends nothing and fails. Only a rotation clears that status. A Test that fails otherwise leaves a `connected` connection `connected`.
- A step that uses a connection that is not `connected` fails with `reconnect_required`.

### Rotate Credentials

**Rotate credentials** on the connection page asks for every value again, with the names of the current headers. The new set replaces the whole stored set, so a header the new set lacks is deleted. The dialog also takes a new URL, which needs the values in the same request, so no one can send a stored value to a URL of their choosing.

The connection page's **Tools** panel, Try it, `dagu connection tools`, and `dagu connection call` work as for a connection that signs in; see [Try It and Copy as Step](/features/connections/authoring#try-it-and-copy-as-step). **Copy as step** makes an `mcp.call` step, which fails admission on a static connection; offer the tool through [`mcp_servers`](/features/chat/tool-calling#call-mcp-tools) instead.

## Related

- [Tool Calling](/features/chat/tool-calling#call-mcp-tools): `mcp_servers` on `chat.completion`.
- [Use Connections in Steps](/features/connections/steps): `mcp.call` with `connection` and its errors.
- [Author DAGs With Connections](/features/connections/authoring): the Tools panel and the [starter DAG](/features/connections/authoring#starter-dag), which calls one tool of the connection.
- [MCP Call](/step-types/mcp): every `mcp.call` field, including static `headers` credentials.
