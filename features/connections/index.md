---
description: Use accounts and API keys in workflows without a secret in the DAG. Add a connection once, name it in steps and mail settings, and reconnect it when its sign-in ends.
---

# Connections

A connection lets a workflow use an account or an API key without a secret in the DAG. You sign in or enter the key once, in the UI or the CLI, and Dagu keeps it encrypted. Steps then use the connection by its name:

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

Use a connection to:

- call the API of a service that uses OAuth 2.0
- call the tools of a remote MCP server
- give `chat.completion` and coding agents the API key of a model provider
- send and read mail without a password in the DAG

Dagu refreshes OAuth tokens when a step needs one. When a sign-in expires or is revoked, Dagu shows it on the **Connections** page and can send a notification. You then reconnect once, and all DAGs that use the connection work again.

![The Connections page with the workspace selector, the New connection button, and two connections: reports, Connected, and work-api, Not connected](/connections-list.png)

## Add a Connection

1. On **Connections**, pick the workspace of the DAGs that will use the connection, and click **New connection**.
2. Pick the kind of connection:

   ![The New connection dialog with nine tiles: Google Workspace, Any MCP server, Custom OAuth2, Model API, AWS, Google Cloud, Microsoft Entra ID, HashiCorp Vault, and OpenID Connect](/connections-new-dialog.png)

3. Enter a name and the details of the service. For an account, [sign in](#sign-in) and confirm it.
4. Name the connection in a step, as [Use Connections in Steps](/features/connections/steps) shows.

| Tile | Use it for | CLI |
|---|---|---|
| **Custom OAuth2** | [Any OAuth 2.0 server](/features/connections/oauth2), by its endpoints | `dagu connection add oauth2` |
| **Any MCP server** | [A remote MCP server](/features/connections/mcp-servers), with a sign-in, a token, or headers | `dagu connection add mcp`, for a sign-in only |
| **Model API** | [The API key of a model provider](/features/connections/models), or a local model | `dagu connection add model` |
| **Google Workspace** | Google services such as Gmail, Calendar, and Drive | `dagu connection add google` |
| **AWS**, **Google Cloud**, **Microsoft Entra ID**, **HashiCorp Vault**, **OpenID Connect** | [Short-lived cloud credentials](/features/identity/web-ui#connection), without a sign-in or a stored secret | `dagu connection add aws`, `gcp`, `azure`, `vault`, or `oidc` |

::: warning Trust your DAG authors
Everyone who can edit a DAG on a server can read the tokens and keys of all its connections. See [Connection Security](/features/connections/security#local-mode).
:::

[Git Sync](/server-admin/git-sync#github-account) can add a connection by itself. When you sync through a GitHub account linked in Dagu Cloud, Dagu saves the account in the `global` workspace, with a name such as `github-acme`.

### OAuth Apps and Connections

A connection signs in through an OAuth app:

| | OAuth app | Connection |
|---|---|---|
| What it is | A client registered at a provider: endpoints, client ID, optional secret | One signed-in account on that app, or the client itself for client credentials |
| Scope | Server-wide. Many connections share one app | One workspace. Steps use it by name |
| Managed by | Admins | Managers of the workspace |
| Holds | The client secret, encrypted | The refresh and access tokens, encrypted |

An admin registers the client at the provider once. Each connection then signs in its own account on that app. An `mcp` connection can skip the admin step, because Dagu finds or registers a client itself; see [How Dagu Picks the Client](/features/connections/mcp-servers#how-dagu-picks-the-client).

### Names and Workspaces

- A name has 1 to 63 lowercase letters, digits, and hyphens, and starts with a letter or digit, such as `work-api`. It never changes.
- `connection: tracker` resolves to the connection `tracker` in the run's workspace, which the DAG's `workspace` label names. DAGs without the label use the `global` connections.
- Each workspace has its own connections. `global` is not a fallback for other workspaces, and a connection is never shared or copied. A workspace that needs the same account connects it again.
- A workspace that owns connections cannot be deleted or renamed until its connections are removed.

## Roles

| Action | Role |
|---|---|
| See connections: name, provider, account, status | `viewer` or above in the workspace |
| Test a connection, reload a model list, list its tools, call a tool with Try it | `developer` or above in the workspace |
| Create, sign in, reconnect, rotate, change, or remove a connection; import a refresh token | `manager` or above in the workspace |
| Register, change, or delete an OAuth app | `admin` |
| Create, rotate, share, or delete a [shared model key](/features/connections/models#shared-keys) | `admin` |
| Add a client credentials connection, or change its scopes or bound hosts | `admin` |
| Allow token export on a connection | `admin` |
| Manage the [notification connection](/features/connections/mail#notification-smtp-settings) | Whoever may change the notification settings: `developer` or above, or `admin` when namespaces are on |
| Name a connection in a DAG | Whoever may edit the DAG |

The UI and the API show no token, key, or client secret to any role. They say only whether one is configured. A manager who finds no fitting app sees what to ask an admin for: the client type and the redirect URI to register.

## Sign In

1. Click **Create and sign in**. The page of the provider opens in a popup.
2. Sign in there, and allow the access.
3. Dagu shows the account that signed in. Confirm it.

Steps use the new sign-in only after you confirm. You have 10 minutes. If the sign-in fails, expires, or is cancelled, nothing changes: a new connection stays **Not connected**, and an existing one keeps its previous sign-in.

- **For the account of someone else:** Click **Copy sign-in link** and send them the link. They sign in with their own browser and need no Dagu login. You then confirm the account. This works only with a `web` client, on a server with a `public_url` or a [tunnel](/server-admin/tunnel).
- **Without a redirect:** With the [device code](/features/connections/oauth2#device-code) grant, you enter a code on any device instead.

An OAuth 2.0 server names the account only for the scope `openid`. Without it, the connection works, but it shows no account, and Dagu cannot warn you about a duplicate.

You can connect the same account twice in a workspace, and Dagu warns you about it. Some providers limit how often you can do this. See [Refresh Token Limits](/features/connections/security#refresh-token-limits).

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

A model connection or a static MCP connection has no sign-in. Its status follows its key or credential; see [Key Rejected](/features/connections/models#key-rejected) and [Static Status](/features/connections/mcp-servers#static-status).

An OAuth app becomes `invalid` when the provider refuses its client, such as after its secret was rotated. Every connection on the app then fails without calling the provider, until an admin changes the app's client ID, client secret, token URL, or token auth.

## Reconnect, Test, and Remove

The connection page holds the actions:

![The page of the connection reports: Connected status, Reconnect, Test, and Remove buttons, the provider, workspace, and last refresh, and the OAuth 2.0 panel with the app, grant, scopes, bound hosts, and granted scopes](/connections-page.png)

### Reconnect

Click **Reconnect**, or run:

```bash
dagu connection reconnect tracker --workspace ops
```

A reconnect runs the same sign-in on the existing connection, and the previous tokens stay live until you confirm. Reconnect when the status says so, and after adding scopes, which take effect only at the next sign-in. A client credentials connection fetches a new token instead.

The CLI confirms without asking only when the provider vouches for the same account: an ID token with `email_verified` and a matching account ID. Otherwise it asks, and a different account always asks.

### Test

**Test**, or `dagu connection test`, checks that an `oauth2` or `mcp` connection can get a live token, refreshing it if needed. It does not call the API or the MCP server. To check the server, list its tools or call one; see [Try It](/features/connections/authoring#try-it-and-copy-as-step). A static `mcp` connection lists the server's tools instead, and a model connection reads its model list.

### Remove

Click **Remove** and confirm, or run `dagu connection remove tracker --workspace ops`. The CLI asks first, and needs `--yes` without a terminal.

Remove deletes the connection, its tokens, and its tool lists. A DAG that still names it fails when it starts, or when it sends or reads mail through it.

If the OAuth app has a revocation URL, Dagu then revokes the refresh token at the provider. This can end other sign-ins of the same account through the same client:

- **On this server:** Dagu does not revoke the token while another connection holds the same account through the same client. That connection keeps working. Two connections that show no account count as the same account.
- **On other servers:** Connections that use the same client can lose access. The dialog warns you before you confirm.

If the revocation fails, the connection is still removed, and Dagu logs the failure. Dagu removes a **Broken** connection without a revocation, because it cannot read the token.

## Badge and Notifications

The **Connections** item in the navigation has a badge while a connection that you can see needs a reconnect, or its sign-in has expired or expires within two days.

Dagu can also notify you through the [notification rules](/web-ui/notifications#rules) of the connection's workspace:

| Event | Sent when |
|---|---|
| **Connection needs attention** (`connection.needs_attention`) | A connection becomes `needs_reconnect`, or its OAuth app becomes `invalid` |
| **Connection restored** (`connection.restored`) | The connection or the app works again |

- A new rule has both events selected. An existing rule keeps its own selection, so select them there yourself.
- A channel that receives **Connection needs attention** gets one message for each change, even when many runs fail on the connection. It gets no **Failed** message for a run that failed only because of this connection. Other channels get the **Failed** message of every run.
- An OAuth app has no workspace. Its events follow the rules of each workspace that has a connection on the app.
- The message links to the connection when `public_url` or a [tunnel](/server-admin/tunnel) is set. Otherwise, it says where to fix the problem, such as with `dagu connection reconnect`.
- A connection that was never signed in sends no event. A run that fails on it sends the usual **Failed** message.

### Expiry

Some providers report when a sign-in expires. The Connections page then shows the time left, and a warning in the last two days. Dagu sends no notification before that date, so reconnect in time. After it, the next refresh fails and Dagu sends **Connection needs attention**.

## Redirect Modes

After the consent, the provider sends the browser to a redirect URI. Register this URI at the provider when you create the OAuth client. The dialog and the CLI show it before you sign in. It depends on the type of the client:

| Mode | Used for | Redirect URI |
|---|---|---|
| Server callback | A `web` client. The server needs a public URL | `<public URL>/oauth/callback` |
| Loopback | A `desktop` client, when you sign in with the CLI on a machine that has a browser | `http://127.0.0.1:<port>/oauth/callback`, on a random port. The provider must accept any port |
| Paste | A `desktop` client, when you sign in from the UI or with `--no-browser` | `http://127.0.0.1:1/oauth/callback`. This page does not load. Copy its address from the browser into the UI or the CLI |

The public URL of the server is the first of these that exists:

1. `public_url` in `config.yaml`. A server behind a reverse proxy needs it.
2. The URL of the [tunnel](/server-admin/tunnel).
3. The address in your browser, if you open Dagu at `localhost` without a proxy. For `http://localhost:8080`, the redirect URI is `http://localhost:8080/oauth/callback`.

Without a public URL, use a `desktop` client.

## Audit

With the [audit log](/server-admin/server#audit-logging) on, Dagu records app and connection changes, sign-ins, reconnects, removals, status changes, tool calls from Try it, client credentials tokens fetched through the API, and revocations. The tokens handed to steps are not audited, and no entry holds a secret.

## Turn Connections Off

Connections are on by default. To turn them off, set this in `config.yaml`, or set `DAGU_EXPERIMENTAL_CONNECTIONS=false`:

```yaml
experimental_connections: false
```

Use the same value for the server, the scheduler, the coordinator, and every worker. For connections of a run on a worker, the value of the coordinator counts. A worker with connections off also fails each step with `mcp_servers`.

While connections are off:

- The Connections page, the connection API, the `dagu_read` connection targets, and the starter DAG do not exist, and `dagu connection` fails.
- A run of a DAG that names a connection fails before its first step: `connections are not enabled; set experimental_connections: true to use them`. A mail account or `smtp` that names one fails only the step or email that uses it.
- A step with `mcp_servers` fails with `gateway_unavailable` when it starts, even if its entries name no connection.
- Dagu keeps the stored connections. They work again when you turn connections on.

## CLI Reference

`dagu connection` has the alias `connections`.

| Command | Does |
|---|---|
| `dagu connection providers` | Lists the providers, their services, and the redirect modes this server offers |
| `dagu connection add oauth2 [NAME]` | Adds an `oauth2` connection and signs it in. See [From the CLI](/features/connections/oauth2#from-the-cli) |
| `dagu connection add mcp [NAME] --url URL` | Adds an `mcp` connection and signs it in. See [From the CLI](/features/connections/mcp-servers#from-the-cli) |
| `dagu connection add model [NAME] --preset PRESET` | Adds a model connection. See [From the CLI](/features/connections/models#from-the-cli) |
| `dagu connection add google [NAME]` | Adds a Google Workspace connection |
| `dagu connection import NAME` | Creates a connection from an existing refresh token. See [Import a Refresh Token](/features/connections/import#import-a-refresh-token) |
| `dagu connection list` | Lists the workspace's connections with account and status, and model connections in a table of their own |
| `dagu connection show NAME` | Shows status, account, scopes, bound hosts, and whether token export is on |
| `dagu connection test NAME` | Checks that the connection gets a live token, or reads a model connection's model list |
| `dagu connection reconnect NAME` | Signs in again |
| `dagu connection rotate NAME [--key-stdin]` | Replaces the API key of a model connection |
| `dagu connection remove NAME [--yes]` | Removes the connection and revokes its refresh token |
| `dagu connection tools NAME [--json]` | Lists the MCP tools, with input schemas under `--json` |
| `dagu connection call NAME --tool TOOL [--args JSON] [--yes]` | Calls one MCP tool, as Try it does |
| `dagu connection apps list` | Lists the OAuth apps, without secrets |
| `dagu connection apps remove APP` | Removes an OAuth app that no connection uses |

- Every command except `providers` and `apps` takes `--workspace`. The default is `global`.
- `add` and `reconnect` take `--no-browser`, which prints the sign-in URL instead of opening a browser, such as over SSH.
- `tools` and `call` take `--server` to pick a service of a provider with presets, such as `gmail`. An `mcp` connection takes none.
- `add` asks on a terminal for what its flags leave out, and reads secrets without echo. Without a terminal it fails, naming what is missing.
- Every command calls the server's REST API: the server of a [remote context](/getting-started/cli#remote-contexts), or, on the `local` context, the server this host's configuration describes, which must be running. With builtin or OIDC authentication the `local` context has no credential, so add a context with an API key.
- No command prints a client secret, API key, refresh token, or access token.

## Related Pages

- [Use Connections in Steps](/features/connections/steps): fields, checks before a run, and errors
- [Author DAGs With Connections](/features/connections/authoring): try a tool, pick a connection in the editor, and the starter DAG
- [Use Connections for Mail](/features/connections/mail): mail accounts, `smtp`, and email notifications
- [Move From `oauth` Blocks](/features/connections/import): turn the refresh token of a mail `oauth` block into a connection
- [Security and Workers](/features/connections/security): what connections protect, workers, and the upgrade order
