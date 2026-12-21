---
description: Show and control several Dagu servers, such as development, staging, and production, from one web UI. How remote nodes work, how to add one, and what stays on each server.
---

# Remote Nodes

A remote node is another Dagu server that this server's web UI can show and control. Pick the node in the sidebar, and the pages show that server's workflows, runs, and logs. Each server keeps its own scheduler, workers, storage, and configuration.

```mermaid
flowchart LR
    B[Browser] --> L["Local server<br/>web UI"]
    L -- "REST API,<br/>stored credential" --> S[staging]
    L -- "REST API,<br/>stored credential" --> P[production]
```

The local server checks the signed-in user's role, then forwards the request to the node's REST API with the credential stored for that node. The remote server applies the credential's role. [Remote Nodes Authentication](/server-admin/authentication/remote-nodes) lists which requests each role may forward.

## Add a Node

1. On the remote server, [create an API key](/server-admin/authentication/api-keys#create-a-key) with the lowest role the work needs, such as `operator` to run and stop workflows.
2. On the local server, open **Administration** > **Remote Nodes** and select **Add node**.
3. Enter a name, the API base URL, such as `https://prod.example.com/api/v1`, and the key as a **Bearer Token**.
4. Select **Test connection** in the row's menu.

The sidebar then shows a node selector. Choose `local` to return to this server. Managing nodes requires the admin role.

## Configure Nodes in a File

The same nodes can be set in `config.yaml`:

```yaml
remote_nodes:
  - name: staging
    api_base_url: https://staging.example.com/api/v1
    auth_type: token
    auth_token_file: /run/secrets/staging-api-key

  - name: production
    description: Production server
    api_base_url: https://prod.example.com/api/v1
    auth_type: token
    auth_token_file: /run/secrets/prod-api-key
```

- `config.yaml` does not expand `${VAR}`. Put the token or password in a file and use `auth_token_file` or `basic_auth_password_file`. See [Secrets From Files](/server-admin/configuration#secrets-from-files).
- Nodes from the file show **config** as their source, and the web UI cannot edit them.
- Nodes added in the web UI are kept in `data/remote-nodes/`, with the token or password encrypted by the server's [encryption key](/server-admin/backup-restore). A node added there replaces a file node of the same name.

See [Configuration Reference](/server-admin/authentication/remote-nodes#configuration-reference) for every field, including `basic` and `none` authentication and `skip_tls_verify`.

## How It Behaves

- Requests to a remote node time out after 30 seconds. Log downloads and namespace deletions wait longer.
- A user with only namespace roles, and no server-wide role, cannot use remote nodes.
- Some requests are never forwarded and return `This operation is not available on remote nodes`: sign-in, setup, password changes, metrics, webhook triggers, worker invites and removal, node inventories, OAuth apps, and connections.
- Each server runs its own schedules. Switching nodes in the web UI changes what you see, not where workflows run.

For separate development, staging, and production servers that share one Git repository, see [Multi-Environment Deployments](/server-admin/deployment/multi-environment).

## Related

- [Remote Nodes Authentication](/server-admin/authentication/remote-nodes)
- [API Keys](/server-admin/authentication/api-keys)
- [Multi-Environment Deployments](/server-admin/deployment/multi-environment)
