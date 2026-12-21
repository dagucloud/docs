---
description: Sign in to an OAuth 2.0 or MCP server once, then name the connection in steps, mail accounts, and smtp. Dagu stores, refreshes, and binds the tokens. Experimental.
---

# Connections

::: warning Experimental
Connections are experimental and off by default. Names, fields, and behavior may change in any release. [Turn them on](#turn-connections-on) with `experimental_connections: true`.
:::

A connection is one signed-in account at an OAuth 2.0 server or a remote MCP server. You sign in once, in the Web UI or the CLI. Steps, mail accounts, and `smtp` then name the connection, and the DAG holds no secret:

```yaml
steps:
  - id: open_issues
    action: mcp.call
    with:
      connection: tracker
      tool: list_issues
      arguments: { state: open }
```

```mermaid
flowchart LR
    U["You sign in once"] --> C["Connection"]
    S["Step names the connection"] --> C
    C -->|"token over HTTPS"| A["Bound host: API or MCP server"]

    style C stroke:#f59e0b,stroke-width:1.6px
    style A stroke:#22c55e,stroke-width:1.6px
```

Dagu stores the tokens encrypted, refreshes the access token when a step needs one, and saves a rotated refresh token. It sends a token only over HTTPS, and only to the hosts the connection is bound to. When a sign-in expires or is revoked, Dagu reports it once and offers **Reconnect**.

The **Connections** page lists the connections of the [selected namespace](/web-ui/namespaces#select-a-namespace):

![The Connections page with the New connection button and two connections: reports, Connected, and work-api, Not connected](/connections-list.png)

| Page | Covers |
|---|---|
| [Connect an OAuth 2.0 Server](/features/connections/oauth2) | The `oauth2` provider: authorization code, device code, and client credentials grants, bound hosts, token export |
| [Connect Any MCP Server](/features/connections/mcp-servers) | The `mcp` provider: discovery and client registration for a remote MCP server |
| [Use Connections in Steps](/features/connections/steps) | `mcp.call` and `http.request` with `connection`, checks, and errors |
| [Use Connections for Mail](/features/connections/mail) | Mail accounts, a DAG's `smtp`, and the notification SMTP settings |
| [Move From `oauth` Blocks](/features/connections/import) | Moving a mail `oauth` block's refresh token into a connection |
| [Author DAGs With Connections](/features/connections/authoring) | Editor completion and warnings, Try it, and the starter DAG |
| [Security and Workers](/features/connections/security) | What connections protect, runs on workers, and the upgrade order |

## Turn Connections On

Set the switch in `config.yaml`:

```yaml
experimental_connections: true
```

Or set `DAGU_EXPERIMENTAL_CONNECTIONS=true`. Set it on every process that reads the configuration: the server, the scheduler, and, in distributed mode, the coordinator, which hands tokens to workers.

While the switch is off:

- The Connections page, the connection API, the `dagu_read` connection targets, and the starter DAG do not exist, and `dagu connection` fails.
- A run of a DAG that names a connection fails before its first step: `connections are not enabled; set experimental_connections: true to use them`. A mail account or `smtp` that names one fails only the step or email that uses it.
- Stored connections are kept. Turning the switch on again restores them.

## Add a Connection

On **Connections** in the selected namespace, click **New connection**, and pick a tile:

![The New connection dialog for namespace Billing with four tiles: Google Workspace, Any MCP server, Custom OAuth2, and Model API](/connections-new-dialog.png)

| Tile | CLI | Guide |
|---|---|---|
| **Custom OAuth2** | `dagu connection add oauth2` | [Connect an OAuth 2.0 Server](/features/connections/oauth2) |
| **Any MCP server** | `dagu connection add mcp` | [Connect Any MCP Server](/features/connections/mcp-servers) |
| **Google Workspace** | `dagu connection add google` | A preset for Google services such as Gmail, Calendar, and Drive. These pages cover the generic providers |

The CLI runs the same flow as the UI, through the server's REST API, and `--namespace` picks the namespace. Each wizard warns that DAGs running on the server, rather than on a worker, run as Dagu's OS user, so their authors can read the connection's tokens; see [Security and Workers](/features/connections/security#local-mode).

### OAuth Apps and Connections

A connection signs in through an OAuth app:

| | OAuth app | Connection |
|---|---|---|
| What it is | A client registered at a provider: endpoints, client ID, optional secret | One signed-in account on that app, or the client itself for client credentials |
| Scope | Server-wide. Many connections share one app | One namespace. Steps use it by name |
| Managed by | Admins | Managers of the namespace |
| Holds | The client secret, encrypted | The refresh and access tokens, encrypted |

An admin registers the client at the provider once. Each connection then signs in its own account on that app. An `mcp` connection can skip the admin step, because Dagu finds or registers a client itself; see [How Dagu Picks the Client](/features/connections/mcp-servers#how-dagu-picks-the-client).

### Names and Namespaces

- A name has 1 to 63 lowercase letters, digits, and hyphens, and starts with a letter or digit, such as `work-api`. It never changes. A name is unique in its namespace, and two namespaces may each have a connection of the same name.
- `connection: tracker` resolves to the connection `tracker` in the run's namespace, and to nothing else. A DAG's `workspace` label chooses no connection.
- Each namespace has its own connections. No namespace falls back to another's, the default namespace's included, and a connection is never shared or copied. A namespace that needs the same account connects it again.
- OAuth apps are server-wide: a connection in any namespace may use any app of its provider, except a `dcr` app that Dagu registered for another connection.
- A namespace that owns connections cannot be deleted until its connections are removed. The error names them.
- The upgrade to v3.0 moves each v2 workspace's connections into the namespace made from it, and the connections of DAGs without a `workspace` label into the default namespace. It copies none. See [Upgrade to v3.0](/server-admin/upgrade-to-v3).

## Roles

| Action | Role |
|---|---|
| See connections: name, provider, account, status | `viewer` or above in the namespace |
| Test a connection, list its tools, call a tool with Try it | `developer` or above in the namespace |
| Create, sign in, reconnect, change, or remove a connection; import a refresh token | `manager` or above in the namespace |
| Register, change, or delete an OAuth app | `admin` |
| Add a client credentials connection, or change its scopes or bound hosts | `admin` |
| Allow token export on a connection | `admin` |
| Manage the [notification connection](/features/connections/mail#notification-smtp-settings) | `admin`, who changes the notification settings |
| Name a connection in a DAG | Whoever may edit the DAG. The name resolves only in the DAG's namespace |

No role sees a token or client secret. Responses say only whether one is configured. A manager who finds no fitting app sees what to ask an admin for: the client type and the redirect URI to register.

## Sign In

```mermaid
sequenceDiagram
    participant Y as You
    participant D as Server
    participant P as Provider
    Y->>D: Create and sign in
    D->>Y: consent page (PKCE, encrypted state)
    Y->>P: consent
    P->>D: redirect with a code
    D->>P: exchange the code for tokens
    D->>Y: show the signed-in account
    Y->>D: confirm
    Note over D: tokens go live only now
```

A session lasts 10 minutes. A session that fails, is cancelled, or expires changes nothing: a new connection stays `pending`, and a reconnected one keeps its previous tokens. Before consent, the UI and the CLI show the client ID and, for an app you registered, the exact redirect URI to register.

A connection with the device code grant has no redirect: you enter a code on any device instead; see [Device Code](/features/connections/oauth2#device-code).

### Redirect Modes

| Mode | Used when | Redirect URI | Client type |
|---|---|---|---|
| Server callback | The server has a usable public URL | `<public URL>/oauth/callback` | `web` |
| Loopback | A `desktop` client, with the CLI running where a browser opens | `http://127.0.0.1:<port>/oauth/callback`, on a random port the CLI listens on | `desktop` |
| Paste | A `desktop` client, without the CLI's listener | `http://127.0.0.1:1/oauth/callback`. The page fails to load, and you paste its address into the UI or the CLI | `desktop` |

The UI and the CLI pick the first mode that works. The UI uses server callback or paste, and only the CLI uses loopback. Loopback needs a provider that accepts any port on a loopback redirect (RFC 8252, section 7.3). A `web` client on a server without a usable public URL cannot sign in.

The usable public URL is `public_url` from `config.yaml`, else the [tunnel](/server-admin/tunnel) URL, else the request's origin when it reaches Dagu at `localhost` or a loopback address without a proxy. So the UI at `http://localhost:8080` gets `http://localhost:8080/oauth/callback`. A server behind a reverse proxy needs `public_url`.

In server callback mode, **Copy sign-in link** gives the authorization URL to the account's owner, who consents in their own browser without a Dagu login. You then confirm the account.

### The Account

An OAuth 2.0 server names the account only in an OpenID Connect ID token, which it returns for the `openid` scope. Without one, the connection shows no account.

A second connection in the same namespace for the same account and client is allowed, with a warning. Some providers limit how many refresh tokens one account holds per client; see [Refresh Token Limits](/features/connections/security#refresh-token-limits).

## Status

```mermaid
stateDiagram-v2
    [*] --> pending: created
    pending --> connected: sign-in confirmed
    connected --> needs_reconnect: provider refuses the refresh token
    needs_reconnect --> connected: reconnect confirmed
```

| Status | UI label | Meaning | Steps that use it |
|---|---|---|---|
| `pending` | **Not connected** | Created, never signed in | Fail with `reconnect_required` |
| `connected` | **Connected** | Holds live tokens | Run |
| `needs_reconnect` | **Needs reconnect** | The provider refused the refresh token, as after a revocation or expiry | Fail with `reconnect_required`, without calling the provider |
| `broken` | **Broken** | The token record is missing or cannot be decrypted | Fail. Remove the connection and add it again |

An OAuth app becomes `invalid` when the provider refuses its client, such as after its secret was rotated. Every connection on the app then fails without calling the provider, until an admin changes the app's client ID, client secret, token URL, or token auth.

## Reconnect, Test, and Remove

The connection page holds the actions:

![The page of the connection reports: Connected status, Reconnect, Test, and Remove buttons, the provider, namespace Billing, and last refresh, and the OAuth 2.0 panel with the app, grant, scopes, bound hosts, and granted scopes](/connections-page.png)

### Reconnect

Click **Reconnect**, or run:

```bash
dagu connection reconnect tracker --namespace ops
```

A reconnect runs the same sign-in on the existing connection, and the previous tokens stay live until you confirm. Reconnect when the status says so, and after adding scopes, which take effect only at the next sign-in. A client credentials connection fetches a new token instead.

The CLI confirms without asking only when the provider vouches for the same account: an ID token with `email_verified` and a matching account ID. Otherwise it asks, and a different account always asks.

### Test

**Test**, or `dagu connection test`, checks that an `oauth2` or `mcp` connection can get a live token, refreshing it if needed. It does not call the API or the MCP server. To check the server, list its tools or call one; see [Try It](/features/connections/authoring#try-it-and-copy-as-step).

### Remove

Click **Remove** and confirm, or run `dagu connection remove tracker --namespace ops`. The CLI asks first, and needs `--yes` without a terminal.

Remove deletes the connection, its tokens, and its tool lists, then revokes the refresh token at the app's revocation endpoint, when the app has one:

- Dagu does not revoke while another connection on this server holds the same account on the same client, since a provider may end the account's whole grant. That connection keeps working.
- Connections on other servers that use the same client may lose access. The confirmation says so.
- Revocation is best effort. A failure is logged and audited, and never fails the remove.
- A DAG that still names the connection fails when it starts.

## Badge and Notifications

The **Integrations** navigation item shows a badge, and opens Connections, while a connection of the selected namespace needs reconnecting, or holds a refresh token that expires within two days or has expired. Only an expiry shows a warning dot.

Two notification events report status changes:

| Event | Sent when |
|---|---|
| **Connection needs attention** (`connection.needs_attention`) | A connection becomes `needs_reconnect`, or its app becomes `invalid` |
| **Connection restored** (`connection.restored`) | A connection goes from `needs_reconnect` to `connected`, or an app from `invalid` to `ok` |

- Each change sends one plain-text message per channel, however many runs fail on it.
- A connection's events follow its namespace's [notification rules](/web-ui/notifications#rules). An app's events follow the rules of each namespace with a connection on the app. New rules select both events; existing rules keep their event lists.
- A connection's message links to the connection page, `/connections/<name>?namespace=<namespace>`, when the server has a `public_url` or tunnel URL. Otherwise it names the Connections page and `dagu connection reconnect <name> --namespace <namespace>`. An app's message links to, or names, the Connections page.
- A channel that receives **Connection needs attention** skips the **Failed** message of a run whose only failures were steps on that connection.

A first sign-in from `pending` sends no event, and a step that fails on a `pending` connection still sends the run's failure message.

### Expiry

When a provider reports when a refresh token expires, the Connections page and the connection page show the time left, as a warning within two days. Nothing checks on a timer, so no notification comes before the date. After it, the next refresh fails, the connection becomes `needs_reconnect`, and **Connection needs attention** is sent. Reconnect before the date to avoid the failure.

## Audit

With the [audit log](/server-admin/server#audit-logging) on, Dagu records app and connection changes, sign-ins, reconnects, removals, status changes, tool calls from Try it, client credentials tokens fetched through the API, and revocations. The tokens handed to steps are not audited, and no entry holds a secret.

## CLI Reference

`dagu connection` (alias `connections`) is hidden from `dagu --help` while connections are experimental. `dagu connection --help` works.

| Command | Does |
|---|---|
| `dagu connection providers` | Lists the providers, their services, and the redirect modes this server offers |
| `dagu connection add oauth2 [NAME]` | Adds an `oauth2` connection and signs it in. See [From the CLI](/features/connections/oauth2#from-the-cli) |
| `dagu connection add mcp [NAME] --url URL` | Adds an `mcp` connection and signs it in. See [From the CLI](/features/connections/mcp-servers#from-the-cli) |
| `dagu connection add google [NAME]` | Adds a Google Workspace connection |
| `dagu connection import NAME` | Creates a connection from an existing refresh token. See [Import a Refresh Token](/features/connections/import#import-a-refresh-token) |
| `dagu connection list` | Lists the namespace's connections with account and status |
| `dagu connection show NAME` | Shows the namespace, status, account, scopes, bound hosts, and whether token export is on |
| `dagu connection test NAME` | Checks that the connection gets a live token |
| `dagu connection reconnect NAME` | Signs in again |
| `dagu connection remove NAME [--yes]` | Removes the connection and revokes its refresh token |
| `dagu connection tools NAME [--json]` | Lists the MCP tools, with input schemas under `--json` |
| `dagu connection call NAME --tool TOOL [--args JSON] [--yes]` | Calls one MCP tool, as Try it does |
| `dagu connection apps list` | Lists the OAuth apps, without secrets |
| `dagu connection apps remove APP` | Removes an OAuth app that no connection uses |

- Every command except `providers` and `apps` acts in the namespace that `--namespace`, `DAGU_NAMESPACE`, or the current directory addresses, as [Choose a Namespace](/web-ui/namespaces#choose-a-namespace) describes. A remote context acts in its server's default namespace and refuses `--namespace`.
- `add` and `reconnect` take `--no-browser`, which prints the sign-in URL instead of opening a browser, such as over SSH.
- `tools` and `call` take `--server` to pick a service of a provider with presets, such as `gmail`. An `mcp` connection takes none.
- `add` asks on a terminal for what its flags leave out, and reads secrets without echo. Without a terminal it fails, naming what is missing.
- Every command calls the server's REST API: the server of a [remote context](/getting-started/cli#remote-contexts), or, on the `local` context, the server this host's configuration describes, which must be running. With builtin or OIDC authentication the `local` context has no credential, so add a context with an API key. Such a context reaches only the default namespace: manage another namespace's connections in the Web UI, or through the REST API with `?namespace=`.
- No command prints a client secret, refresh token, or access token.
