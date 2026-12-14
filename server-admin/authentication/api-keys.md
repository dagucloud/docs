---
description: Create API keys for CI jobs, scripts, MCP clients, A2A callers, and other Dagu servers. Each key belongs to a user or a service account, accepts only the surfaces you choose, and can expire.
---

# API Keys

An API key lets a script, CI job, MCP client, A2A caller, or another Dagu server call this server without a password.

Every key has an owner, and a request with the key acts as that owner:

| Owner | Access of the key | Use for |
| --- | --- | --- |
| **Service account** | The [service account](./service-accounts)'s role and workspace access | Shared automation: a CI runner, a bot, an agent |
| **User owned** | Its own role and workspace access, never more than its owner has now | One person's script or coding agent |

API keys need [builtin authentication](./builtin). Admins manage them on **Administration** > **API Keys**. The page lists every key, users' and service accounts', with its owner, surfaces, last use, and expiry.

![API Keys page listing a service account key that accepts A2A and a user owned key that accepts MCP](/auth-api-keys.png)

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

The **Last Used** column shows when a key was last accepted.

## Create a Key

1. Open **Administration** > **API Keys** and click **Create API Key**.
2. Under **Owner**, choose **User owned** or **Service account**.
3. For a service account, pick it under **Service account**. Or click **New service account** to create one there.
4. Enter a **Name** and an optional description.
5. For a user owned key, choose a **Role** and **Workspace Access**. They work as for users; see [User Management](./user-management#workspace-access).
6. Under **Accepted Surfaces**, keep only the interfaces the key needs.
7. Click **Create key**, then copy the key. It is shown only once.

![Create API Key dialog with Owner set to Service account, the account agent-gateway picked, and only A2A accepted](/auth-api-key-create.png)

A service account key has no access fields. It takes the account's access, which the dialog shows under the account.

When the key accepts MCP, the dialog that shows the key also offers **Copy MCP setup prompt**. It copies instructions for a coding agent, with this server's MCP address and the new key. The address comes from the browser's URL. Edit it if your MCP client reaches the server at another address. To set up a client later, see [MCP Clients](/mcp/clients/).

### Accepted Surfaces

A surface is an interface of the server. A key works only on the surfaces it accepts.

| Surface | Value | Accepts the key on |
| --- | --- | --- |
| **REST API** | `rest_api` | The REST API, CLI remote contexts, and remote nodes |
| **MCP** | `mcp` | The [MCP server](/mcp/) |
| **A2A** | `a2a` | [DAGs published as A2A agents](/ai/a2a-agents) |

- On REST and MCP, a key used on a surface it does not accept gets `403 Forbidden`.
- On A2A, it gets `401 Unauthorized`.
- Give an AI agent an MCP-only key when it should not call the REST API directly.
- Keys created before surfaces existed accept REST and MCP.

## A User Owned Key Follows Its Owner

A user owned key never has more access than its owner has now. In each workspace, the key gets the lower of its own role and its owner's role.

For example, alice is a `viewer` and her key is a `developer` key. The key can read workflows but cannot run them. When alice becomes a `developer`, the key can run them too.

- The owner's access is checked on every request, so a change applies at once.
- The key keeps its own role. Raising the owner restores the key up to that role.
- The API Keys page marks a key the owner limits as **Limited by the owner's access**. It shows both roles.
- A key of a disabled or deleted user stops working.

## Key Expiry

A key can have an expiry time. From that time on, it gets `401 Unauthorized`.

- The **Expires** column shows the time, **No expiry**, or **Expired**.
- An expired key stays listed until you delete it.
- [Rotate](./service-accounts#rotate-a-key) sets an expiry on the old key of a service account.
- Over the API, set `expiresAt` when you create or change a key. Send `null` to remove it.

## Key Limit

Without an active Team or Pro license, a server holds at most 2 API keys. The limit counts users' and service accounts' keys together. Creating a third key returns `403 Forbidden`, and existing keys keep working. See [Plans and Licenses](/overview/self-host-license).

A service account holds at most 10 keys on any plan.

## Change or Revoke a Key

Open a key's menu on the API Keys page:

- **Edit** changes the name, description, and surfaces. For a user owned key, it also changes the role and workspace access.
- **Rotate**, on a service account key, creates a new key and sets the old one to expire. See [Rotate a Key](./service-accounts#rotate-a-key).
- **Revoke** deletes the key. It fails at its next request.

A key never moves to another owner. To change a service account key's access, [edit the account](./service-accounts#edit-disable-or-delete). Click the account's name in the **Identity** column to open it.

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

`params` is a JSON string, so `jq` builds it. Use a service account with the `operator` role. That is enough to start, stop, and retry runs.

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

These endpoints list and change every key the caller manages, of both kinds. They need an admin, or a project manager for the keys they manage. To manage a service account and its keys together, use the [service account endpoints](./service-accounts#manage-by-api).

| Action | Endpoint |
| --- | --- |
| List keys | `GET /api/v1/api-keys` |
| Create a key | `POST /api/v1/api-keys` |
| Get a key | `GET /api/v1/api-keys/{keyId}` |
| Change a key | `PATCH /api/v1/api-keys/{keyId}` |
| Revoke a key | `DELETE /api/v1/api-keys/{keyId}` |

Create a user owned key that expires at the end of the year:

```bash
curl -X POST http://localhost:8080/api/v1/api-keys \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "alice-laptop",
    "description": "Coding agent on Alice'\''s laptop",
    "role": "developer",
    "allowedSurfaces": ["mcp"],
    "attributionClass": "user_owned",
    "ownerUserId": "'"$ALICE_USER_ID"'",
    "expiresAt": "2026-12-31T23:59:59Z"
  }'
```

- `name`, `role`, `allowedSurfaces`, and `attributionClass` are required.
- `attributionClass` is `user_owned` or `service_account`. A user owned key also needs `ownerUserId`.
- The response holds the key's details in `apiKey` and the secret in `key`. The secret is returned only this once.
- `expiresAt` must be in the future when you create a key.

## Good Practice

- One key per pipeline or integration, so you can revoke one without breaking others.
- A service account for shared automation, so its runs do not depend on one person's account.
- The lowest role that works, scoped to the workspaces it touches.
- Only the surfaces the key uses.
- An expiry on keys that are meant to be temporary.
- Keys live in a secret store, never in Git.

## Related

- [Service Accounts](./service-accounts)
- [User Management](./user-management)
- [Remote Nodes](./remote-nodes)
- [MCP Authentication](/mcp/authentication)
- [CLI Remote Contexts](/getting-started/cli#remote-contexts)
