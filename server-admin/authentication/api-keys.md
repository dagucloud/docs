---
description: Create API keys for scripts, CI jobs, AI clients, and other Dagu servers. Each key belongs to a user or a service account, works only on the surfaces you choose, and can expire.
---

# API Keys

An API key lets a program call this server without a password. Typical callers are:

- scripts and CI (continuous integration) jobs
- [MCP](/mcp/) clients, the AI tools that operate Dagu
- [A2A](/ai/a2a-agents) callers, other AI agents that run published workflows
- other Dagu servers

Service accounts, key expiry, and Rotate require Dagu v2.29.0 or later.

## Who a Key Acts As

Every key has an owner. A request with the key acts as that owner.

| Owner | Access of the key | Use for |
| --- | --- | --- |
| **Service account** | The [service account](./service-accounts)'s server-wide role and namespace roles | Shared automation: a CI job, a bot, an agent |
| **User owned** | Its own server-wide role and namespace roles, capped by its owner's access | One person's script |

A key never changes its kind of owner. A service account key stays with its account.

## Where Keys Are Managed

API keys need [builtin authentication](./builtin).

- **Admins** see every key on **Administration** > **API Keys**.
- **Namespace managers**, users with the `manager` role in a namespace, find **API Keys** under **Configure** in the sidebar. They manage keys whose access is only on namespaces they manage. For a user owned key, they must also own it.

The page lists each key with its owner, surfaces, last use, and expiry.

![API Keys page listing a service account key that accepts A2A and a user owned key that accepts REST](/auth-api-keys.png)

**Last Used** shows the last recorded use. It updates at most once a minute.

## Use a Key

Send the key as a bearer token. Keys start with `dagu_`:

```bash
curl -H "Authorization: Bearer $DAGU_API_KEY" \
  https://dagu.example.com/api/v1/dags
```

For the `dagu` CLI, store the key in a [remote context](/getting-started/cli#remote-contexts):

```bash
dagu context add prod \
  --server https://dagu.example.com/api/v1 \
  --api-key "$DAGU_API_KEY"
dagu --context prod status etl-daily
```

## Create a Key

1. Open **API Keys** and click **Create API Key**.
2. Under **Owner**, choose **User owned** or **Service account**.
3. For a service account, pick it under **Service account**. Or click **New service account** to create one there.
4. Enter a **Name** and an optional description.
5. For a user owned key, choose its access. See [User owned keys](#user-owned-keys).
6. Under **Accepted Surfaces**, keep only the interfaces the key needs.
7. Click **Create key**, then copy the key. It is shown only once.

![Create API Key dialog with Owner set to Service account, the account agent-gateway picked, and only A2A accepted](/auth-api-key-create.png)

A service account key has no access fields. It uses the account's access, which the dialog shows under the account.

When the key accepts MCP, the dialog that shows the key also offers **Copy MCP setup prompt**.

- It copies setup instructions for a coding agent.
- They contain this server's MCP address and the new key.
- The address comes from the browser's URL. Edit it if your MCP client reaches the server at another address.

To set up a client later, see [MCP Clients](/mcp/clients/).

### Accepted Surfaces

A surface is one interface of the server. A key works only on the surfaces it accepts.

| Surface | Value | Accepts the key on |
| --- | --- | --- |
| **REST API** | `rest_api` | The REST API, CLI remote contexts, and remote nodes |
| **MCP** | `mcp` | The [MCP server](/mcp/) |
| **A2A** | `a2a` | [DAGs published as A2A agents](/ai/a2a-agents) |

- On REST and MCP, a key used on a surface it does not accept gets `403 Forbidden`.
- On A2A, it gets `401 Unauthorized`.
- Give an AI client an MCP-only key when it should not call the REST API directly.
- Keys created before surfaces existed accept REST and MCP.

## User Owned Keys

A user owned key has its own access: a **Server-wide role**, **Namespace roles**, or both. They work as for users; see [User Management](./user-management#namespace-access). The **Role** column shows **Namespace roles only** for a key with no server-wide role.

An admin sets the owner in **Owner User ID**, and can later move the key to another user. A namespace manager owns the keys they create, gives them roles only in namespaces they manage, and cannot give a server-wide role.

### The Owner Caps the Key

A user owned key never has more access than its owner has now. Server-wide and in each namespace, the key gets the lower of its own role and its owner's role there. Where either has no role, the key has none. The owner's role in a namespace is the higher of the owner's server-wide role and the owner's grants on it.

For example, alice is a `viewer` and her key is a `developer` key. The key can read workflows but cannot run them. When alice becomes a `developer`, the key can run them too.

- The owner's access is checked on every request. A change applies at once.
- The key keeps its own role. Raising the owner restores the key up to that role.
- The API Keys page marks a capped key as **Limited by the owner's access**. It shows both roles.
- A key of a disabled or deleted user stops working.

## Key Expiry

A key can have an expiry time. From that time on, it gets `401 Unauthorized`.

- The **Expires** column shows the time, **No expiry**, or **Expired**.
- An expired key stays listed until you delete it.
- [Rotate](./service-accounts#rotate-a-key) sets an expiry on the old key of a service account.

Over the API, `expiresAt` sets the expiry:

| Request | `expiresAt` |
| --- | --- |
| Create a key | Optional. Must be in the future. |
| Change a key (`PATCH`) | A future time sets the expiry. A past time expires the key at once. `null` removes the expiry. |

## Key Limit

Without an active Team or Pro license, creating a key is refused once the server holds 2 API keys.

- The limit counts users' and service accounts' keys together.
- Expired keys count until you delete them.
- A refused create returns `403 Forbidden`. Existing keys keep working.
- A server can hold more than 2 keys after a license ends. Creating keys stays refused until fewer than 2 remain.

See [Plans and Licenses](/overview/self-host-license). A service account holds at most 10 keys on any plan.

## Change or Revoke a Key

Open a key's menu on the API Keys page:

- **Edit** changes the name, description, and surfaces. For a user owned key, it also changes the access.
- **Rotate**, on a service account key, creates a new key and sets the old one to expire. See [Rotate a Key](./service-accounts#rotate-a-key).
- **Revoke** deletes the key. It fails at its next request.

To change a service account key's access, [edit its account](./service-accounts#edit-disable-or-delete). Click the account's name in the **Identity** column to open it.

## Examples

### GitHub Actions

Store the key as a repository secret and start a workflow on push:

```yaml
name: Deploy
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Start deploy-app
        env:
          DAGU_API_KEY: ${{ secrets.DAGU_API_KEY }}
        run: |
          jq -n --arg v "$GITHUB_SHA" '{params: ({version: $v} | tojson)}' |
            curl -fsS -X POST "https://dagu.example.com/api/v1/dags/deploy-app/start" \
              -H "Authorization: Bearer $DAGU_API_KEY" \
              -H "Content-Type: application/json" \
              --data-binary @-
```

`params` is a JSON string, so `jq` builds it. Give the key to a service account with the `operator` role. That role can start, stop, and retry runs.

### Another Dagu Server

A server lists this one as a [remote node](./remote-nodes), with a key in a mounted file:

```yaml
remote_nodes:
  - name: production
    api_base_url: https://prod.example.com/api/v1
    auth_type: token
    auth_token_file: /run/secrets/prod_dagu_api_key
```

## Manage Keys by API

These endpoints cover every key the caller manages, of both kinds. They need an admin, or a namespace manager for the keys they manage. See [Where Keys Are Managed](#where-keys-are-managed).

| Action | Endpoint |
| --- | --- |
| List keys | `GET /api/v1/api-keys` |
| Create a key | `POST /api/v1/api-keys` |
| Get a key | `GET /api/v1/api-keys/{keyId}` |
| Change a key | `PATCH /api/v1/api-keys/{keyId}` |
| Revoke a key | `DELETE /api/v1/api-keys/{keyId}` |

The examples below use two variables:

- `ADMIN_TOKEN`: an admin's API key, or a session token from [`POST /api/v1/auth/login`](/web-ui/api#sign-in-for-a-token).
- `OWNER_USER_ID`: the `id` of the key's owner, from `GET /api/v1/users`.

Create a user owned key with the `operator` role in namespace `billing`, expiring at the end of 2027. Namespace `billing` must exist, and the key gets `operator` only where its [owner](#the-owner-caps-the-key) has that role or higher:

```bash
curl -X POST http://localhost:8080/api/v1/api-keys \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "release-script",
    "description": "Nightly release job",
    "namespaceGrants": [{ "namespace": "billing", "role": "operator" }],
    "allowedSurfaces": ["rest_api"],
    "attributionClass": "user_owned",
    "ownerUserId": "'"$OWNER_USER_ID"'",
    "expiresAt": "2027-12-31T23:59:59Z"
  }'
```

- `name`, `allowedSurfaces`, and `attributionClass` are required, with `role`, the server-wide role, or `namespaceGrants`, or both. Without `role`, the key has only its namespace roles.
- `attributionClass` is `user_owned` or `service_account`. A user owned key also needs `ownerUserId`.
- The response holds the key's details in `apiKey` and the secret in `key`. The secret is returned only this once.
- A key's `role` is in responses only when it has a server-wide role. To remove it, send `"clearRole": true` to `PATCH /api/v1/api-keys/{keyId}`. It cannot be sent with `role`.
- A body with the v2 field `workspaceAccess` gets `400`.

With `"attributionClass": "service_account"`, this endpoint creates a new service account along with the key. To add a key to an existing account, use [`POST /api/v1/service-accounts/{id}/keys`](./service-accounts#manage-by-api).

## Good Practice

- One key per pipeline or integration, so you can revoke one without breaking others.
- A service account for shared automation, so its runs do not depend on one person's account.
- The lowest role that works, in only the namespaces it touches.
- Only the surfaces the key uses.
- An expiry on keys that are meant to be temporary.
- Keys live in a secret store, never in Git.

## Related

- [Service Accounts](./service-accounts)
- [User Management](./user-management)
- [Remote Nodes](./remote-nodes)
- [MCP Authentication](/mcp/authentication)
- [CLI Remote Contexts](/getting-started/cli#remote-contexts)
