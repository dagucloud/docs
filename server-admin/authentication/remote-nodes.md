---
description: Store the credential one Dagu server uses to reach another, and see which requests a signed-in user may forward to a remote node.
---

# Remote Nodes Authentication

A [remote node](/server-admin/remote-nodes) lets one Dagu server show and control another from its own Web UI. The local server calls the remote server's REST API with a stored credential, after it checks the signed-in user's own role.

```mermaid
sequenceDiagram
  participant U as Signed-in user
  participant L as Local server
  participant R as Remote server
  U->>L: Request for node "production"
  Note over L: Check the user's local role
  L->>R: Same request with the stored credential
  Note over R: Check the credential's role
  R-->>L: Result
  L-->>U: Result
```

A request needs both checks to pass, so nobody does more on the remote server than their local role and the credential's role allow.

## Credential for a Builtin-Mode Server

When the remote server uses [builtin authentication](./builtin), give the local server an API key:

1. On the remote server, [create an API key](./api-keys#create-a-key) that accepts **REST API**, with the lowest role the work needs. An `operator` key can run and stop workflows; an `admin` key can do everything.
2. On the local server, add the node with **Bearer Token** authentication and paste the key into **Token**. See [Add a Node](/server-admin/remote-nodes#add-a-node).

![Remote Nodes settings listing two nodes with their API URL, auth type, and source](/auth-remote-nodes.png)

The local server stores a token or password entered in the Web UI encrypted in its data directory. Managing nodes is admin-only.

## Authentication Types

| `auth_type` | Web UI choice | The local server sends | Use for |
| --- | --- | --- | --- |
| `token` | **Bearer Token** | `Authorization: Bearer <auth_token>` | An API key on a builtin-mode server |
| `basic` | **Basic Auth** | `Authorization: Basic` with the username and password | A [basic-mode](./basic) server |
| `none` or omitted | **None** | No credential | A server with `auth.mode: none` |

```yaml
remote_nodes:
  - name: staging
    api_base_url: https://staging.example.com/api/v1
    auth_type: token
    auth_token_file: /run/secrets/staging_dagu_api_key

  - name: dev
    api_base_url: http://dev.internal:8080/api/v1
    auth_type: basic
    basic_auth_username: dev
    basic_auth_password_file: /run/secrets/dev_dagu_password
```

The configuration file does not expand `${VAR}` references, so keep secrets in the `_file` fields; see [Secrets From Files](/server-admin/configuration#secrets-from-files).

## Local Permissions

Dagu checks the signed-in user's local role before it forwards a request to a remote node. The remote node then applies the role of the stored credential.

| Local role | Requests forwarded |
| --- | --- |
| Any signed-in user | Reads of workflows, runs, logs, queues, calendars, Wiki pages, and Git Sync status |
| `operator` and above | Run control: start, enqueue, stop, retry, reschedule, dequeue, suspend, approvals, human tasks, and agent session actions |
| `developer` and above | Changes to workflows, calendars, Wiki pages, and Git Sync; runs from an edited or inline spec; system status, workers, and workspace changes |
| `manager` and above | Audit and event logs |
| `admin` | Every other request, including webhook management |

- A request the local role does not allow returns `403` and is not forwarded.
- A user with access to selected workspaces only cannot use remote nodes, because local workspace grants do not map to the remote node's workspaces.
- Never forwarded: login, setup, and password changes; metrics; webhook triggers; worker invites and worker removal; node inventories; OAuth apps; and connections, including notification connections.
- With `auth.mode: none` or `basic`, no roles apply, but `permissions.run_dags` and `permissions.write_dags` still apply to forwarded requests.
- A remote DAG's `env` values, including those its base config adds, are masked in the parsed DAG for a local role below `developer`, as they are on the local server. This covers the DAG's details, spec, and validation responses, and its live updates. The raw YAML in the spec response is not masked, there or on the local server, so a value written literally in the file stays visible to anyone who can read the DAG; keep credentials in [secrets](/writing-workflows/secrets). A remote answer that cannot be masked returns `502`, or ends the event stream, instead of reaching the caller.

## TLS

Use an `https://` URL for every node outside a trusted network. The local server verifies the remote certificate against the system trust store.

`skip_tls_verify: true` (**Skip TLS verification** in the Web UI) turns that check off. Keep it off in production; for a remote server with a private CA, add the CA to the local system's trust store instead.

## Configuration Reference

| Field | Description |
| --- | --- |
| `name` | Name shown in the node selector. Required. |
| `description` | Short description |
| `api_base_url` | Remote REST API base URL, `http` or `https`, without credentials, query, or fragment. Required. |
| `auth_type` | `token`, `basic`, or `none` |
| `auth_token`, `auth_token_file` | Token, or a file holding it. Required for `token`. |
| `basic_auth_username` | Username. Required for `basic`. |
| `basic_auth_password`, `basic_auth_password_file` | Password, or a file holding it. Required for `basic`. |
| `skip_tls_verify` | Skip certificate verification |

## Related

- [Remote Nodes](/server-admin/remote-nodes)
- [API Keys](./api-keys)
- [Multi-Environment Deployments](/server-admin/deployment/multi-environment)
