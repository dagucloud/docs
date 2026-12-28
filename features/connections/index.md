---
description: Use accounts and API keys in workflows without a secret in the DAG. Add a connection once, name it in steps and mail settings, and reconnect it when its sign-in ends.
---

# Connections

A connection lets a workflow use an account or an API key without a secret in the DAG. You sign in or enter the key once, in the UI or the CLI, and Dagu keeps it encrypted. Steps then use the connection by its name:

```yaml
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

![The Connections page with the New connection button and two connections: reports, Connected, and work-api, Not connected](/connections-list.png)

## Add a Connection

1. Select the [namespace](/web-ui/namespaces#select-a-namespace) of the DAGs that will use the connection. On **Connections**, click **New connection**.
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

**Custom OAuth2** and **Google Workspace** also need an [OAuth app](#oauth-apps-and-connections), which an admin adds once.

::: warning Trust your DAG authors
Everyone who can edit a DAG on a server can read the tokens and keys of all its connections. See [Connection Security](/features/connections/security#local-mode).
:::

## Sign In

1. Click **Create and sign in**. The page of the provider opens in a popup.
2. Sign in there, and allow the access.
3. Dagu shows the account that signed in. Confirm it.

Steps use the new sign-in only after you confirm. You have 10 minutes. If the sign-in fails, expires, or is cancelled, nothing changes: a new connection stays **Not connected**, and an existing one keeps its previous sign-in.

- **For the account of someone else:** Click **Copy sign-in link** and send them the link. They sign in with their own browser and need no Dagu login. You then confirm the account. This works only with a `web` client, on a server with a `public_url` or a [tunnel](/server-admin/tunnel).
- **When no browser can return to Dagu:** With a [device code](/features/connections/oauth2#device-code), you enter a code on any device instead.
- **No account shown:** An OAuth 2.0 server names the account only for the scope `openid`. Without it, the connection works, but Dagu cannot warn you about a duplicate.
- **The same account twice:** You can connect it twice in a namespace, and Dagu warns you about it. Some providers limit how often you can do this. See [Refresh Token Limits](/features/connections/security#refresh-token-limits).

## Which Connection a DAG Uses {#names-and-workspaces}

A DAG finds a connection by its name, in its own [namespace](/web-ui/namespaces):

- Dagu looks in no other namespace. A DAG in `ops` does not find a connection of the default namespace.
- A connection cannot be shared or copied. Connect the account again in each namespace that needs it.
- A name has 1 to 63 lowercase letters, digits, and hyphens, and starts with a letter or digit, such as `work-api`. You cannot change it later. Two namespaces can each have a connection of the same name.
- You can delete a namespace only after you remove its connections.

[Git Sync](/server-admin/git-sync#github-account) can add a connection by itself. When you sync through a GitHub account linked in Dagu Cloud, Dagu saves the account in the namespace that syncs, with a name such as `github-acme`. Only Git Sync can use it.

## When a Connection Stops Working {#status}

The status of a connection says what to do:

| Status | Meaning | Steps that use it | What to do |
|---|---|---|---|
| **Connected** (`connected`) | The connection works | Run | Nothing |
| **Not connected** (`pending`) | Nobody has finished the first sign-in | Fail with `reconnect_required` | Click **Connect** and [sign in](#sign-in) |
| **Needs reconnect** (`needs_reconnect`) | The provider refused to renew the sign-in, for example because it expired or someone revoked it | Fail with `reconnect_required`. Dagu does not call the provider | [Reconnect](#reconnect) |
| **Broken** (`broken`) | The stored tokens are missing, or Dagu cannot decrypt them | Fail | [Remove](#remove) the connection and add it again |

A model connection or an MCP connection with a fixed token has no sign-in. Its status follows its key or credential; see [Key Rejected](/features/connections/models#key-rejected) and [Static Status](/features/connections/mcp-servers#static-status).

**When the provider refuses the OAuth app:** This happens, for example, after someone changed the client secret at the provider. The app becomes `invalid`, and every connection on it fails without calling the provider. An admin repairs the app with a new client ID, client secret, token URL, or token auth, through `PATCH /api/v1/oauth-apps/{appId}`. `dagu connection apps list` shows the ID.

## Reconnect, Test, and Remove

The page of a connection has the buttons for these actions:

![The page of the connection reports: Connected status, Reconnect, Test, and Remove buttons, the provider, namespace Billing, and last refresh, and the OAuth 2.0 panel with the app, grant, scopes, bound hosts, and granted scopes](/connections-page.png)

### Reconnect

Click **Reconnect** on the page of the connection, or run:

```bash
dagu connection reconnect tracker --namespace ops
```

A reconnect is a new sign-in of the same connection. The previous tokens stay in use until you confirm the account, and no DAG needs a change. Also reconnect after you add scopes, because they take effect only at the next sign-in. A connection with [client credentials](/features/connections/oauth2#client-credentials) has no sign-in, and fetches a new token instead.

The CLI asks you to confirm the account. It skips the question only when the provider's ID token names the same account as before and says that its email address is verified.

### Test

Click **Test**, or run `dagu connection test`. What it checks depends on the connection:

- **OAuth 2.0, or an MCP server with a sign-in:** Dagu can get a live token, and refreshes it if needed. It does not call the API or the MCP server. To check the server, list its tools or call one; see [Try It](/features/connections/authoring#try-it-and-copy-as-step).
- **An MCP server with a fixed token, headers, or no credential:** The server lists its tools.
- **A model:** The provider returns its model list.

### Remove

Click **Remove** and confirm, or run `dagu connection remove tracker --namespace ops`. The CLI asks first, and needs `--yes` without a terminal.

Remove deletes the connection, its tokens, and its tool lists. A DAG that still names it fails when it starts, or when it sends or reads mail through it.

If the OAuth app has a revocation URL, Dagu then revokes the refresh token at the provider. This can end other sign-ins of the same account through the same client:

- **On this server:** Dagu does not revoke the token while another connection holds the same account through the same client. That connection keeps working. Two connections that show no account count as the same account.
- **On other servers:** Connections that use the same client can lose access. The dialog warns you before you confirm.

If the revocation fails, the connection is still removed, and Dagu logs the failure. Dagu removes a **Broken** connection without a revocation, because it cannot read the token.

## Get Notified {#badge-and-notifications}

The **Integrations** item in the navigation has a badge while a connection of the selected namespace needs a reconnect, or its sign-in has expired or expires within two days. The item then opens the **Connections** page.

Dagu can also send a message through the [notification rules](/web-ui/notifications#rules) of the connection's namespace:

| Event | Sent when |
|---|---|
| **Connection needs attention** (`connection.needs_attention`) | A connection becomes **Needs reconnect**, or its OAuth app becomes `invalid` |
| **Connection restored** (`connection.restored`) | The connection or the app works again |

- A new rule has both events selected. An existing rule keeps its own selection, so select them there yourself.
- A channel that receives **Connection needs attention** gets one message for each change, even when many runs fail on the connection. It gets no **Failed** message for a run that failed only because of this connection. Other channels get the **Failed** message of every run.
- An OAuth app has no namespace. Its events follow the rules of each namespace that has a connection on the app.
- The message links to the connection when `public_url` or a [tunnel](/server-admin/tunnel) is set. Otherwise, it says where to fix the problem, such as with `dagu connection reconnect tracker --namespace ops`.
- A connection that was never signed in sends no event. A run that fails on it sends the usual **Failed** message.

### Sign-Ins That Expire {#expiry}

Some providers report when a sign-in expires. The Connections page then shows the time left, and a warning in the last two days. Dagu sends no notification before that date, so reconnect in time. After it, the next refresh fails and Dagu sends **Connection needs attention**.

## Who Can Do What {#roles}

Each role can also do what the rows above it list. A role counts in the namespace of the connection, and `admin` on the whole server:

| Role | Can |
|---|---|
| `viewer` | See the name, provider, account, and status of a connection |
| `developer` | Test a connection, reload a model list, list the tools of a connection, and call one with **Try it** |
| `manager` | Create, sign in, reconnect, rotate, change, or remove a connection, and import a refresh token |
| `admin` | Register, change, or delete an OAuth app. Create, rotate, share, or delete a [shared model key](/features/connections/models#shared-keys). Add a [client credentials](/features/connections/oauth2#client-credentials) connection, or change its scopes or bound hosts. Allow [token export](/features/connections/oauth2#token-export). Manage the [notification connection](/features/connections/mail#notification-smtp-settings) |

- Whoever can edit a DAG can name a connection in it.
- The UI and the API show no token, key, or client secret to any role. They say only whether one is configured.

## OAuth Apps {#oauth-apps-and-connections}

Google and most OAuth 2.0 servers accept a sign-in only from a client that is registered with them. An admin registers Dagu there once, and adds the client to Dagu as an OAuth app, with its client ID and, if it has one, its client secret. The app belongs to the server, and connections in every namespace can use it. Each connection then signs in its own account, or acts as the client itself with [client credentials](/features/connections/oauth2#client-credentials).

- **Client secret and tokens:** Dagu stores both encrypted, the secret with the app and the tokens with the connection.
- **No app that fits:** The dialog tells a manager what to ask an admin for: the client type and the redirect URI to register.
- **MCP servers:** A connection can do without an app from an admin when Dagu finds or registers a client itself. See [How Dagu Picks the Client](/features/connections/mcp-servers#how-dagu-picks-the-client).

### Redirect URI {#redirect-modes}

After the sign-in, the provider sends the browser to a redirect URI, which must be registered at the provider. The dialog and the CLI show it before you sign in. [Redirect URIs](/features/connections/oauth2#redirect-uris) explains which one your server uses.

## Audit

With the [audit log](/server-admin/server#audit-logging) on, Dagu records app and connection changes, sign-ins, reconnects, removals, status changes, tool calls from Try it, client credentials tokens fetched through the API, and revocations. The tokens handed to steps are not audited, and no entry holds a secret.

## Turn Connections Off

Connections are on by default. To turn them off, set this in `config.yaml`, or set `DAGU_EXPERIMENTAL_CONNECTIONS=false`:

```yaml
experimental_connections: false
```

Use the same value for the server, the scheduler, the coordinator, and every worker. For connections of a run on a worker, the value of the coordinator counts.

While connections are off:

- The Connections page, the connection API, the starter DAG, and the connections that AI clients [read over MCP](/features/connections/authoring#find-connections-from-an-ai-client) do not exist, and `dagu connection` fails.
- A run of a DAG that names a connection fails before its first step: `connections are not enabled; set experimental_connections: true to use them`. A mail account or `smtp` that names one fails only the step or email that uses it.
- A step with `mcp_servers` fails with `gateway_unavailable` when it starts, even if its entries name no connection. This also happens on a worker that has connections off.
- Dagu keeps the stored connections. They work again when you turn connections on.

## CLI Reference

`dagu connection` has the alias `connections`.

| Command | Does |
|---|---|
| `dagu connection providers` | Lists the providers, their services, and the redirect modes this server offers |
| `dagu connection add oauth2 [NAME]` | Adds an `oauth2` connection and signs it in. See [Add the Connection From the CLI](/features/connections/oauth2#from-the-cli) |
| `dagu connection add mcp [NAME] --url URL` | Adds an `mcp` connection and signs it in. See [Add the Connection From the CLI](/features/connections/mcp-servers#from-the-cli) |
| `dagu connection add model [NAME] --preset PRESET` | Adds a model connection. See [Add the Connection From the CLI](/features/connections/models#from-the-cli) |
| `dagu connection add google [NAME]` | Adds a Google Workspace connection |
| `dagu connection add aws [NAME]`, or `gcp`, `azure`, `vault`, `oidc` | Adds an [identity connection](/features/identity/reference#identity-connections) for a cloud or another service that trusts this server |
| `dagu connection import NAME` | Creates a connection from an existing refresh token. See [Import a Refresh Token](/features/connections/import#import-a-refresh-token) |
| `dagu connection list` | Lists the namespace's connections with account and status, and model connections in a table of their own |
| `dagu connection show NAME` | Shows the namespace, status, account, scopes, bound hosts, and whether token export is on |
| `dagu connection test NAME` | Checks that the connection gets a live token, or reads a model connection's model list |
| `dagu connection reconnect NAME` | Signs in again |
| `dagu connection rotate NAME [--key-stdin]` | Replaces the API key of a model connection |
| `dagu connection remove NAME [--yes]` | Removes the connection and revokes its refresh token |
| `dagu connection tools NAME [--json]` | Lists the MCP tools, with input schemas under `--json` |
| `dagu connection call NAME --tool TOOL [--args JSON] [--yes]` | Calls one MCP tool, as Try it does |
| `dagu connection apps list` | Lists the OAuth apps, without secrets |
| `dagu connection apps remove APP` | Removes an OAuth app that no connection uses |

- Every command except `providers` and `apps` acts in the namespace that `--namespace`, `DAGU_NAMESPACE`, or the current directory addresses, as [Choose a Namespace](/web-ui/namespaces#choose-a-namespace) describes. A remote context acts in its server's default namespace and refuses `--namespace`.
- `add` and `reconnect` take `--no-browser`, which prints the sign-in URL instead of opening a browser, such as over SSH.
- `tools` and `call` take `--server` to pick a service of a provider with presets, such as `gmail`. An `mcp` connection takes none.
- `add` asks on a terminal for what its flags leave out, and reads secrets without echo. Without a terminal it fails, naming what is missing.
- Every command calls the REST API of a running server. With a [remote context](/getting-started/cli#remote-contexts), it is the server of that context. With the `local` context, it is the server that the configuration of this host describes. With builtin or OIDC authentication, the `local` context has no credential, so add a context with an API key. Such a context reaches only the default namespace. Manage the connections of another namespace in the UI, or through the REST API with `?namespace=`.
- No command prints a client secret, API key, refresh token, or access token.

## Related Pages

- [Use Connections in Steps](/features/connections/steps): fields, checks before a run, and errors
- [Author DAGs With Connections](/features/connections/authoring): try a tool, pick a connection in the editor, and the starter DAG
- [Use Connections for Mail](/features/connections/mail): mail accounts, `smtp`, and email notifications
- [Move From `oauth` Blocks](/features/connections/import): turn the refresh token of a mail `oauth` block into a connection
- [Security and Workers](/features/connections/security): what connections protect, workers, and the upgrade order
