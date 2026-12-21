---
description: How MCP clients authenticate to a Dagu server's /mcp endpoint with API keys, which role each client needs, and how to keep keys scoped to MCP.
---

# MCP Authentication

A Dagu server's `/mcp` endpoint uses the server's own authentication mode. With built-in authentication, give each MCP client its own API key that accepts only the `mcp` surface and carries the narrowest role that fits its work.

Clients connected through [Dagu Cloud](/mcp/) do not use API keys: each person signs in with OAuth, and the server's [remote access level](/overview/cloud-remote-access#levels) caps what calls may do.

| Server auth mode | What the client sends |
| --- | --- |
| `builtin` | `Authorization: Bearer dagu_...` with an [API key](/server-admin/authentication/api-keys). A login token also works, but expires. |
| `basic` | `Authorization: Basic <base64(user:password)>`, if the client can send it |
| `none` | Nothing. Use this only on a machine no one else can reach. |

## Create a Key for a Client

1. Open **API Keys** under **Administration**, or under **Configure** as a namespace manager, and select **Create API Key**.
2. Choose a **Server-wide role**, or **Namespace roles** for only the namespaces the client may reach (see [Roles](#roles)).
3. Under **Accepted Surfaces**, select only **MCP**, so the key cannot call the REST API.
4. Under **Attribution**, choose **User owned**, so the audit log names the person.
5. Select **Create key**, then **Copy MCP setup prompt**. It copies instructions for a coding agent with this server's MCP URL and the new key, so the agent writes the setting in its own format.

The secret is shown once. See [API Keys](/server-admin/authentication/api-keys) for every option.

## Send the Key

Put the key in a header. Every [client page](/mcp/clients/) shows how its configuration does this:

```text
Authorization: Bearer dagu_...
```

A client that cannot send headers can put the key in the URL instead. Dagu turns `?token=` into a bearer token when the request has no `Authorization` header:

```text
https://dagu.example.com/mcp?token=dagu_...
```

::: warning A token in a URL leaks
Web server logs, proxy logs, and client history record query strings. Use this form only with an MCP-only key with the narrowest role, and rotate it.
:::

## API Key Surfaces

| Surface | Accepted by |
| --- | --- |
| `rest_api` | The REST API and CLI remote contexts |
| `mcp` | The `/mcp` endpoint |

A key without `mcp` gets `403 Forbidden` at `/mcp`, and the audit log records `mcp.request.denied`. Keys created before surfaces existed accept both.

## Roles

MCP uses the same roles and [namespace access](/web-ui/namespaces#access) as the Web UI. A change or action beyond the key's role in the namespace fails with `unauthorized`, a read with `resource_unavailable`, and a namespace in which the key has no role is not found.

| Role | What an MCP client can do |
| --- | --- |
| `viewer` | Read DAGs, runs, logs, Wiki pages, and references with `dagu_read` |
| `operator` | Also start, enqueue, retry, and stop runs, and decide steps that wait for a person, with `dagu_execute` |
| `developer` | Also create, rename, and delete DAGs, set default profiles, and edit Wiki pages, with `dagu_change` |
| `manager` | The same as `developer` through MCP |
| `admin` | Also add workers with `dagu_execute` `add_worker` |

::: warning Edit means shell access
A `developer` key can write DAG steps that run commands on the server's host. Give it only to clients you would give shell access.
:::

## Attribution

| Attribution | The audit log records |
| --- | --- |
| `user_owned` | The owning user as the actor |
| `service_account` | The service account as the actor and credential |

Use one user-owned key per person, so each call in the [audit log](/mcp/auditability) names who made it and you can revoke one person without affecting others. Use a service account for a shared bot or CI runner.

## Single Sign-On {#enterprise-oidc-sso-for-mcp}

For per-person sign-in without API keys, connect clients through [Dagu Cloud](/mcp/#connect). Each member signs in with OAuth, and each call reaches the server's audit log with their email. To use your own identity provider for MCP on the server itself, [contact the Dagu team](https://dagu.sh/contact).
