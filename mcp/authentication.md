---
description: Give each MCP client its own API key for your server's /mcp endpoint, choose the role it acts with, and replace or revoke the key.
---

# MCP Authentication

Your server authenticates every request to `/mcp` with the same accounts and roles as the UI and REST API. With built-in authentication, the default, give each MCP client an API key of its own. The key's role limits what the client can do. With a Team or Pro license, or in a trial, the [audit log](/mcp/auditability) also records each call under the key's owner.

Clients that connect through [Dagu Cloud](/mcp/dagu-cloud) sign in with OAuth instead, and need no key.

## Create a Key for a Client {#create-a-key}

The **AI agents** dialog in the [Quickstart](/mcp/quickstart#connect-from-the-ui) creates a key for you, owned by you and valid in every namespace. Create the key yourself to limit it to some namespaces, to give it to a teammate, or to run a shared agent under a service account.

1. Open **Administration** › **API Keys**, and select **Create API Key**. A namespace manager who is not an admin finds **API Keys** under **Configure**.
2. Under **Owner**, keep **User owned** for one person's client. Choose **Service account** for a shared bot or CI runner.
3. Enter a **Name** that says which client holds the key, such as `claude-code`.
4. Choose a **Server-wide role**, which counts in every namespace, or **Namespace roles** for only the [namespaces](/web-ui/namespaces) that the client needs. Pick the lowest [role](#roles) that covers the job. A service account key takes the account's roles instead.
5. <span id="api-key-surfaces"></span>Under **Accepted Surfaces**, clear **REST API** so only **MCP** stays checked. The key then works on `/mcp` and nowhere else.
6. Select **Create key**, and copy the key. It is shown only once.

![Create API Key dialog for a user owned key named claude-code, with the server-wide role Operator, no namespace roles, and only MCP checked under Accepted Surfaces](/mcp-authentication-create-key.png)

**Owner User ID** defaults to you. To create a key for a teammate, enter their user ID, which `GET /api/v1/users` lists. The audit log then names them on every call the key makes.

The dialog that shows the key also offers **Copy MCP setup prompt**. It copies instructions with this server's MCP URL and the key; paste them into a coding agent, and it adds the server to its client.

## Send the Key

Send the key as a bearer token on every request:

```text
Authorization: Bearer dagu_...
```

Have the client read the key from an environment variable, so it stays out of files you commit. [Clients](/mcp/clients/) shows the setting for each client.

If a client cannot set headers, put the key in the URL. Dagu reads `?token=` as the bearer token when the request has no `Authorization` header:

```text
https://dagu.example.com/mcp?token=dagu_...
```

::: warning A key in a URL leaks
Proxies, web servers, and client history log full URLs. Use an MCP-only key with the lowest role that works, and replace it often.
:::

## Choose a Role {#roles}

The key's role limits what a client can do through MCP, as a user's role does in the UI. Each role can also do everything the roles above it can.

| Role | What it adds |
| --- | --- |
| `viewer` | Read DAGs, runs, logs, and Wiki pages with `dagu_read`, and wait for a change with `dagu_watch` |
| `operator` | Start, retry, and stop runs, backfill, approve or reject waiting steps, and stop [sandboxes](/mcp/tools#sandboxes) with `dagu_execute` |
| `developer` | Create, edit, and delete DAGs, Wiki pages, skills, and files such as scripts with `dagu_change`, run YAML that is not saved as a DAG, and publish Git Sync changes with `dagu_sync` |
| `manager` | Set a DAG's default [runtime profile](/writing-workflows/runtime-profiles) with `dagu_change`, unless the profile is protected |
| `admin` | Change DAGs of the [library](/web-ui/namespaces#library), set a protected profile as a DAG's default, and add workers, delete sandboxes, and upgrade the server with `dagu_execute` |

A role counts in every namespace, or only in the [namespaces](/web-ui/namespaces#access) that the key names. A call beyond the key's role in the namespace fails with `Insufficient permissions`, and the client reports it. A namespace in which the key has no role is not found.

A user owned key never has more access than its owner has now. Disable or delete the owner, and the key stops working.

::: warning Developer means shell access
DAG steps run commands on the server's host, so a `developer` key can run any command there. Give it only to clients you would trust with a shell.
:::

## Replace or Revoke a Key {#revoke}

On **Administration** › **API Keys**, open the key's menu:

- **Edit** changes the surfaces, and a user owned key's roles.
- **Revoke** deletes the key. The client's next call fails with `401 Unauthorized`.
- **Rotate**, on a service account key, creates a new key and sets the old one to expire, so you can update the client before the old key stops.

To replace a user owned key, create a new one, update the client, then revoke the old key. In the **AI agents** dialog, **Replace key** creates a new key for that client and stops the old one at once.

To give a key a fixed lifetime, set `expiresAt` through the API. See [Key Expiry](/server-admin/authentication/api-keys#key-expiry).

## Connect With Basic or No Authentication {#auth-modes}

API keys exist only with built-in authentication. On a server with another `auth.mode`:

- **`basic`:** the client sends `Authorization: Basic` with the base64 of `username:password`. Every call acts as `admin`.
- **`none`:** the client sends nothing. Every call acts as `admin`.

Either way, every client can run commands on the host. Use `none` only on a machine no one else can reach, or behind [external authorization](#enterprise-oidc-sso-for-mcp).

## Use Single Sign-On {#enterprise-oidc-sso-for-mcp}

With [OIDC](/server-admin/authentication/oidc) or proxy sign-in, people sign in to the UI through your identity provider, and their MCP clients still use API keys. Give each person a user owned key, so the key never exceeds the access the person has now.

To check every MCP call against your identity provider instead, run the server with `auth.mode: none` behind your access gateway, and turn on [external authorization](/server-admin/authentication/external-authorization). The gateway signs clients in and adds a signed identity token, and your policy engine allows or denies `mcp.use` for the whole endpoint.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `401 Unauthorized`, or the client asks you to sign in to your server | The request has no valid key: the header is missing, the key is mistyped, revoked, or expired, or its environment variable was unset when the client started. Fix the header, or create a new key. |
| `403 Forbidden`: `API key is not allowed for this surface` | The key does not accept MCP. Select **Edit** in the key's menu, and check **MCP** under **Accepted Surfaces**. |
| A tool call fails with `Insufficient permissions` | The key's role in the namespace does not cover the call. Raise the key's [role](#roles). For a user owned key, the owner needs that access too. |
| A namespace, or a DAG in it, is not found | The key has no role in the namespace, or the call names no `namespace` and so reads `default`. See [Choose a Namespace](/mcp/tools#namespaces). |

## Next Steps

- [Clients](/mcp/clients/): put the key in each client's settings
- [Team Setup](/mcp/clients/team-setup): one shared client entry, with a key per person
- [Auditability](/mcp/auditability): find every call a key made
- [API Keys](/server-admin/authentication/api-keys): service accounts, expiry, and the key API
