---
description: Let an access gateway sign people in and an OpenID AuthZEN policy decision point decide API, live-update, and MCP requests, with Dagu verifying a signed identity token on each request.
---

# External Authorization

External authorization lets an access gateway sign people in and a policy engine decide what each person may do. Use it when you already run both. Dagu then stores no users, roles, or grants.

1. The gateway authenticates the person and adds a short signed identity token to each request.
2. Dagu verifies the token.
3. Dagu asks the policy engine, called the policy decision point (PDP), whether the person may do what the request asks. The PDP implements the [OpenID AuthZEN Authorization API 1.0](https://openid.net/specs/authorization-api-1_0.html).

```mermaid
sequenceDiagram
  participant C as Browser or client
  participant G as Access gateway
  participant D as Dagu
  participant P as PDP
  C->>G: Request
  Note over G: Authenticate, then set<br/>X-Identity-Token
  G->>D: Request with the identity token
  Note over D: Verify the token,<br/>take its sub as the subject
  D->>P: POST /access/v1/evaluation
  P-->>D: {"decision": true}
  D-->>C: Result, or 401, 403, or 503
```

This hook between Dagu and the PDP is off by default. When it is on, Dagu refuses a request that has no valid token, that the PDP denies, or that gets no decision. A few requests, such as health checks, need no token. See [What the Hook Covers](#what-the-hook-covers).

## Requirements

- `auth.mode: none`. With `basic` or `builtin`, the server stops at start: `auth.external.enabled requires auth.mode to be none`.
- A Team or Pro license; see [Plans and Licenses](/overview/self-host-license). Without one, the server logs a warning at start and refuses every request with `403 External authorization requires an active Dagu license or trial`. It does not turn the hook off, which would leave the server open.
- A gateway that sets a JWT signed with EdDSA (Ed25519) or ES256 (P-256) in one request header on every request it forwards.
- A PDP that answers `POST <base_url>/access/v1/evaluation`.

## Configure Dagu

```yaml
auth:
  mode: none
  external:
    enabled: true
    token:
      header: X-Identity-Token
      issuer: https://gateway.example.org
      audience: dagu
      max_age: 60s
      public_keys_file: /etc/dagu/gateway-keys.pem
    authzen:
      base_url: https://pdp.example.org
      timeout: 2s
      cache_ttl: 5s
      token_file: /run/secrets/pdp-token
```

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `false` | Turns the hook on |
| `token.header` | none | Request header that carries the token. Required. |
| `token.issuer` | none | Required value of the `iss` claim. Required. |
| `token.audience` | none | Value the `aud` claim must hold. Required. |
| `token.max_age` | `60s` | Oldest token accepted, measured from its `iat` claim |
| `token.public_keys_file` | none | PEM file of `PUBLIC KEY` blocks, or a JWKS document, with Ed25519 or P-256 keys. Required. |
| `authzen.base_url` | none | PDP base URL, `http` or `https`, without credentials, query, or fragment. Required. |
| `authzen.timeout` | `2s` | Time limit of each PDP request |
| `authzen.cache_ttl` | `0` | Keep each decision in memory this long. `0` asks the PDP every time. |
| `authzen.token_file` | none | File holding a token that Dagu sends to the PDP as `Authorization: Bearer <token>` |

The block has no environment variables. An unknown key, a malformed duration, or a missing required field stops the server at start, so a typo cannot weaken the hook. Dagu reads the keys file and the PDP token file once at start; restart it after you rotate them.

## Identity Token

Dagu reads the token from `token.header` and accepts it when:

- the header appears once and holds a compact JWT of at most 8 KiB;
- it is signed with EdDSA or ES256 by a key in `public_keys_file`. When both the token and a key carry a `kid`, they must match;
- `iss` equals `token.issuer`, and `aud` holds `token.audience`;
- `exp` and `iat` are present, and `exp` is after `iat` and after `nbf` when set;
- it is no older than `token.max_age`, counted from `iat`;
- `sub` is present, at most 512 bytes, and has no control characters.

`exp`, `nbf`, and `iat` are checked with 30 seconds of leeway for clock skew; `max_age` is checked without it. `sub` becomes the subject that every PDP request names.

## What the PDP Is Asked

Each check is one evaluation request. For `POST /api/v1/dag-runs/etl/r1/stop`, Dagu sends:

```json
{
  "subject":  {"type": "user", "id": "alice"},
  "action":   {"name": "runs.stop"},
  "resource": {"type": "workflow", "id": "default/etl",
               "properties": {"project": "default", "name": "etl", "run_id": "r1"}}
}
```

The PDP answers `200` with a JSON object whose `decision` is `true` or `false`. Dagu runs the operation only when every check it needs is allowed. Dagu does not follow redirects from the PDP, and reads at most 1 MiB of its answer.

| Resource `type` | `id` |
| --- | --- |
| `workflow` | `default/<name>`, the workflow's name without `.yaml`, with `project`, `name`, and, for a run, `run_id` in `properties` |
| `project` | `default` |
| `server` | `dagu` |
| `remote_node` | The remote node's name |

### Actions

The tables list the action and the resource that Dagu sends for each operation. *Workflow and run* means the resource `workflow`, with a `run_id` when the request names one run. A request to stop all runs of a workflow, or to read its run history, has no `run_id`.

#### Workflows and Runs

| Action | Resource | Operations |
| --- | --- | --- |
| `workflows.read` | workflow | Read the definition, settings, webhook, notifications, incident policy, and schedule slots |
| `workflows.write` | workflow | Create, edit, validate, rename, delete, or pin the workflow. Change its settings, webhook, notifications, or incident policy |
| `runs.read` | workflow and run | Read the history, details, specs, outputs, artifacts, step events, and sub-runs |
| `runs.start` | workflow | Start, enqueue, preview, or backfill runs. Suspend or resume the schedule, dismiss missed slots, or clear the browser replay cache |
| `runs.stop` | workflow and run | Stop one run or all runs, or dequeue a run |
| `runs.retry` | workflow and run | Retry, reschedule, or resume a run |
| `runs.update` | workflow and run | Approve, reject, push back, hold, or release a step, or change its status. Complete a human task, answer an agent's question, or send a chat message |
| `runs.delete` | workflow and run | Delete a run |
| `logs.read` | workflow and run | Read or download logs |

#### The Project

| Action | Resource | Operations |
| --- | --- | --- |
| `workflows.list` | project | List workflows, labels, tags, activity, service workflows, and webhooks |
| `workflows.search` | project | Search the text of all definitions |
| `workflows.write` | project | Validate a definition without the name of a workflow |
| `runs.list` | project | List runs, run activity, artifacts, and backfills |
| `runs.start_spec` | project | Run a spec that is sent with the request |
| `runs.start` | project | Resume a backfill, or dismiss the notice of a failed one |
| `runs.stop` | project | Cancel a backfill |
| `queues.read` | project | Read queues and the runs they hold |
| `stream.read` | project | Open the live-update stream of the UI |
| `connections.use` | project | Call the tools of a connection |
| `<area>.read`, `<area>.write` | project | Read or change one area: `secrets`, `sync`, `wiki`, `views`, `skills`, or `inventories` |

#### Areas of the Project and the Server

In these areas, Dagu asks about some operations on the project and about the others on the server. To allow a whole area, allow its actions on both resources.

| Action | Asked on the project | Asked on the server |
| --- | --- | --- |
| `connections.read` | Read connections, their models, and their tools | Read OAuth apps, connection providers, and connection templates |
| `connections.write` | Create, change, delete, test, or authorize a connection | Create, change, or delete an OAuth app |
| `profiles.read` | Read profiles and the global defaults | Read the defaults of a workspace |
| `profiles.write` | Change profiles and the global defaults | Change the defaults of a workspace |
| `notifications.read` | Read channels, settings, the global routes, and the list of all routes | Read the routes of a workspace, or the connection that the email settings use |
| `notifications.write` | Change the global routes | Create, change, delete, or test a channel. Change the settings, the routes of a workspace, or the connection that the email settings use |
| `incidents.read` | Read providers, the global policies, and the list of all policies | Read the policies of a workspace |
| `incidents.write` | Change the global policies | Create, change, delete, or test a provider. Change the policies of a workspace |
| `base_config.read` | Read the global base configuration | Read the base configuration of a workspace |
| `base_config.write` | Change the global base configuration | Change the base configuration of a workspace |

#### The Server and Remote Nodes

| Action | Resource | Operations |
| --- | --- | --- |
| `mcp.use` | server | Use the MCP endpoint, with all its tools |
| `remote_nodes.use` | remote_node | Send any request to the node with `?remoteNode=` |
| `workers.watch` | server | Watch the live screens of workers |
| `audit.read` | server | Read the audit log |
| `events.read` | server | Read the event log |
| `metrics.read` | server | Read metrics |
| `server.read` | server | Read the OpenAPI document and the status of services |
| `server.upgrade` | server | Upgrade the server |
| `scheduler.write` | server | Pause or resume the scheduler |
| `<area>.read`, `<area>.write` | server | Read or change one area: `users`, `api_keys`, `remote_nodes`, `workspaces`, `calendars`, `license`, or `workers` |

#### Operations With More Than One Check

Some operations need several checks, and the PDP must allow all of them:

| Operation | Checks |
| --- | --- |
| Rename a workflow | `workflows.write` on the workflow, once with the old name and once with the new one |
| Edit and retry a run | `runs.retry` and `workflows.write` on the workflow. If the edited spec or `dagName` names another workflow, both on that workflow too |
| Start or enqueue a run with another workflow's name in `dagName` | `runs.start` on both workflows |
| Reschedule a run with another workflow's name in `dagName` | `runs.retry` on both workflows |
| Copy a profile | `profiles.read` and `profiles.write` on the project |
| List the model choices of a step | `connections.read` on the project and `workflows.write` on the workflow |
| Create an [identity connection](/features/identity/), or change its target | `connections.write` and `workflows.write` on the project |
| Read the setup of an identity | `connections.read` on the project. If the request names a workflow, also `workflows.read` on it |
| Test an identity | `connections.write` on the project, and `workflows.write` and `runs.start` on the workflow that the request names. If it names none, all three on the project |

#### Operations That Are Not Listed

When the tables do not list an operation, Dagu builds the action from the first segment of the API path, with `-` written as `_`. A `GET` needs `.read`, and every other method needs `.write`. The resource is the project if the operation has the query parameter `namespace` in the [API reference](/web-ui/api#interactive-reference), and the server if it does not.

| Request | Action | Resource |
| --- | --- | --- |
| `GET /api/v1/service-accounts` | `service_accounts.read` | server |
| `POST /api/v1/service-accounts` | `service_accounts.write` | server |

Paths of one workflow or run use the actions from the first table: `workflows.read` or `workflows.write` under `/dags/{fileName}`, and `runs.read` or `runs.update` under `/dag-runs/{name}`.

A later release can add operations. A policy that allows only listed actions denies them until you add their names.

### Grants That Cover More Than They Name

- **`workflows.write`, `runs.start_spec`, and edit and retry** set the commands that a run executes. These commands have Dagu's access to every workflow and run on their host. Grant them only to people you trust with that access.
- **`mcp.use`** grants everything that the MCP tools do: read, edit, and run workflows, read runs and logs, and add workers. With `allow_web_upgrade: true`, it also grants upgrades of the server. The Git Sync tools also need `sync.read`, and for changes and pulls also `sync.write`. The [identity actions](/mcp/tools#identities) also need what the table above lists for reading the setup of an identity and for testing one.
- **`remote_nodes.use`** grants every operation on that node, because the node does not ask the PDP.
- **`stream.read`** grants the live data of every workflow and run.

## Responses

| Answer | Cause |
| --- | --- |
| `401 Authentication required` | The token is missing, invalid, expired, or too old, or the header is repeated |
| `403 Denied by the external authorization policy` | The PDP answered `"decision": false` |
| `403 External authorization requires an active Dagu license or trial` | The license does not enable single sign-on and RBAC |
| `503 The external authorization policy gave no decision; see the server log` | The PDP failed, timed out, answered with a status other than `200`, or sent no boolean `decision` |

A PDP outage gets `503` rather than `403`, so it is not mistaken for a denial. The server log names the subject, action, and resource of each check that got no decision, as `External authorization failed; denying the request`.

## What the Hook Covers

- **REST API**: every operation, checked after the token.
- **Live updates**: the stream asks `stream.read` when it opens and again at each heartbeat, every `sse.heartbeat_interval` (`10s` by default). It closes once the PDP denies it or gives no decision. An open stream outlives the token it opened with, so this check is what ends it after a grant is revoked.
- **MCP**: each request needs a valid token and `mcp.use`.
- **Remote nodes**: a request with `?remoteNode=` needs `remote_nodes.use` on that node before it is forwarded.
- **No token needed**: `/api/v1/health`, `/api/v1/auth/login`, `/api/v1/auth/setup`, webhook triggers under `/api/v1/webhooks/`, and `/api/v1/metrics` when `metrics: public`. The PDP is not asked about them.

Dagu's own switches still apply after the PDP allows a request: `permissions.write_dags` and `permissions.run_dags` refuse what they turn off. With `cache_ttl`, a changed decision takes effect once the cached one expires; the cache holds at most 10,000 decisions.

::: warning Remote MCP
[Remote MCP](/overview/cloud-remote-access) calls reach the MCP tools over Dagu's own connection to Dagu Cloud, not through the gateway, and the hook does not check them. `cloud.remote_access` alone limits them. Set it to `off` unless those callers may act on the server.
:::

## Names With Namespaces On

[Namespaces](/web-ui/workspaces#namespaces-in-v3-0) are a preview of v3.0 and off by default. When you turn them on, the PDP gets other names:

| Namespaces off | Namespaces on |
| --- | --- |
| Resource type `project` | Resource type `namespace` |
| Property `project` | Property `namespace` |

Let your policies match both names before you turn namespaces on.

Dagu then also asks about:

- **Namespaces:** `namespaces.read` and `namespaces.write` on the server, to read or change namespaces.
- **Library DAGs:** `workflows.write` on a resource of the type `library_workflow`, whose `id` is the name of the workflow. Dagu asks this, in addition to the usual checks, before someone changes, renames, or deletes a DAG in `paths.alt_dags_dir`, or tests its identity. It also applies to the MCP tools.

## Related

- [Authentication](/server-admin/authentication/)
- [Proxy Authentication](/server-admin/authentication/proxy)
- [Remote Nodes Authentication](/server-admin/authentication/remote-nodes)
- [Server Configuration](/server-admin/server)
