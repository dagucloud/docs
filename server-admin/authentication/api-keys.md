---
description: Create API keys for CI jobs, scripts, MCP clients, and other Dagu servers, each with its own roles and accepted surfaces.
---

# API Keys

An API key lets a script, CI job, MCP client, or another Dagu server call this server without a password. Each key has its own roles, server-wide or per project, so you give automation only the access it needs and can revoke it on its own.

API keys need [builtin authentication](./builtin). Admins manage them on **Administration** > **API Keys**, and [project managers](#project-managers) manage their own projects' keys. Without a Team or Pro license, a server holds up to two keys; see [Plans and Licenses](/overview/self-host-license).

![API Keys page listing two keys with their role, surfaces, identity, and prefix: ci-deploy with project roles only, and support-mcp with the server-wide viewer role](/auth-api-keys.png)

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

A key acts with its own roles on every request. The **Last Used** column shows when it was last accepted.

## Create a Key

1. Open **Administration** > **API Keys** and click **Create API Key**.
2. Enter a **Name** and an optional description.
3. Choose a **Server-wide role**, **Project roles**, or both. They work as for users; see [User Management](./user-management#project-access).
4. Under **Accepted Surfaces**, keep only the interfaces the key needs.
5. Choose the **Attribution**: **Service account** or **User owned**.
6. Click **Create key**, then copy the key. Dagu stores only a hash, so the full key is shown once.

The **Role** column shows **Project roles only** for a key with no server-wide role.

When the key accepts MCP, the dialog that shows it also offers **Copy MCP setup prompt**: instructions for a coding agent that already contain this server's MCP address and the new key. The address comes from the browser's URL; edit it if your MCP client reaches the server at another address. To set up a client later, see [MCP Clients](/mcp/clients/).

### Accepted Surfaces

| Surface | Value | Accepts the key on |
| --- | --- | --- |
| **REST API** | `rest_api` | The REST API, CLI remote contexts, and remote nodes |
| **MCP** | `mcp` | The [MCP server](/mcp/) |

A key used on a surface it does not accept gets `403 Forbidden`. Give an AI agent an MCP-only key when it should not call the REST API directly. Keys created before surfaces existed accept both.

### Attribution

| Attribution | Value | Use for |
| --- | --- | --- |
| **Service account** | `service_account` | Shared automation: a CI runner, a bot, a team MCP client. The service account name defaults to the key name. |
| **User owned** | `user_owned` | One person's agent or script. Audit entries name that user. |

### Project Managers {#project-managers}

A user who is `manager` in a project, and not an admin, finds **API Keys** under **Configure**. The page lists the keys they manage: keys with no server-wide role whose project roles all name projects they manage. When they create a key, the dialog offers only those projects, the server-wide role stays **None, project roles only**, and a user-owned key is their own.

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

`params` is a JSON string, so `jq` builds it. An `operator` key is enough to start, stop, and retry runs.

### Another Dagu Server

A server lists this one as a [remote node](./remote-nodes) with a key in a mounted file:

```yaml
remote_nodes:
  - name: production
    api_base_url: https://prod.example.com/api/v1
    auth_type: token
    auth_token_file: /run/secrets/prod_dagu_api_key
```

## Manage Keys by API

An admin manages every key. A caller with the `manager` role in a project sees and manages only keys with no server-wide role whose project roles all name projects in which it is `manager`; a user-owned key must also be its own.

| Action | Endpoint |
| --- | --- |
| List keys | `GET /api/v1/api-keys` |
| Create a key | `POST /api/v1/api-keys` |
| Get a key | `GET /api/v1/api-keys/{keyId}` |
| Change a key | `PATCH /api/v1/api-keys/{keyId}` |
| Revoke a key | `DELETE /api/v1/api-keys/{keyId}` |

Create an operator key for one project:

```bash
curl -X POST http://localhost:8080/api/v1/api-keys \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "ci-deploy",
    "description": "GitHub Actions deploy job",
    "projectGrants": [{ "project": "ops", "role": "operator" }],
    "allowedSurfaces": ["rest_api"],
    "attributionClass": "service_account"
  }'
```

`name`, `allowedSurfaces`, and `attributionClass` are required, with `role`, the server-wide role, or `projectGrants`, or both. Without `role`, the key has only its project roles. A user-owned key also needs `ownerUserId`. To remove a key's server-wide role, send `"clearRole": true` to `PATCH /api/v1/api-keys/{keyId}`; it cannot be sent with `role`. A key's `role` is present in responses only when it has a server-wide role. A body that carries the v2 field `workspaceAccess` gets `400`. The response holds the key metadata in `apiKey` and the secret in `key`, returned only this once. When the two-key limit is reached, creation returns `403 Forbidden`; existing keys keep working.

## Good Practice

- One key per pipeline or integration, so you can revoke one without breaking others.
- The lowest role that works, in only the projects it touches.
- Only the surfaces it uses.
- Keys live in a secret store, never in Git.
- Revoke keys you no longer use. A revoked key fails at its next request.

## Related

- [User Management](./user-management)
- [Remote Nodes](./remote-nodes)
- [MCP Authentication](/mcp/authentication)
- [CLI Remote Contexts](/getting-started/cli#remote-contexts)
