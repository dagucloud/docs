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
               "properties": {"namespace": "default", "name": "etl", "run_id": "r1"}}
}
```

The PDP answers `200` with a JSON object whose `decision` is `true` or `false`. Dagu runs the operation only when every check it needs is allowed. Dagu does not follow redirects from the PDP, and reads at most 1 MiB of its answer.

| Resource `type` | `id` |
| --- | --- |
| `workflow` | `<namespace>/<name>`, the workflow's [namespace](/web-ui/namespaces) and its name without `.yaml`. `properties` holds `namespace`, `name`, and, for a run, `run_id`. A request with `library=true` adds `library: true` |
| `namespace` | The namespace's name, such as `default` |
| `library_workflow` | The name of a workflow in the [library](/web-ui/namespaces#library), `paths.alt_dags_dir`, without `.yaml` |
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

#### The Namespace

| Action | Resource | Operations |
| --- | --- | --- |
| `workflows.list` | namespace | List workflows, labels, tags, activity, service workflows, and webhooks |
| `workflows.write` | namespace | Validate a definition without the name of a workflow |
| `runs.list` | namespace | List runs, run activity, artifacts, and backfills |
| `runs.start_spec` | namespace | Run a spec that is sent with the request |
| `runs.start` | namespace | Resume a backfill, or dismiss the notice of a failed one |
| `runs.stop` | namespace | Cancel a backfill |
| `queues.read` | namespace | Read queues and the runs of the namespace that they hold. A queue in `config.yaml` also counts the runs of other namespaces, without naming them |
| `connections.use` | namespace | Call the tools of a connection |
| `<area>.read`, `<area>.write` | namespace | Read or change one area: `base_config`, `secrets`, `profiles`, `sync`, `wiki`, `views`, `skills`, or `inventories` |

#### Areas of the Namespace and the Server

In these areas, Dagu asks about some operations on the namespace and about the others on the server. To allow a whole area, allow its actions on both resources.

| Action | Asked on the namespace | Asked on the server |
| --- | --- | --- |
| `workflows.search` | Search the text of all definitions of one namespace | Search every namespace, when the request names none |
| `stream.read` | Open the live-update stream of the UI | Read the notices of run changes in every namespace |
| `wiki.read` | Read pages, or search those of one namespace | Search the pages of every namespace, when the request names none |
| `connections.read` | Read connections, their models, and their tools | Read OAuth apps, connection providers, and connection templates |
| `connections.write` | Create, change, delete, test, or authorize a connection | Create, change, or delete an OAuth app |
| `notifications.read` | Read channels, settings, and routes | Read the connection that the email settings use |
| `notifications.write` | Change routes | Create, change, delete, or test a channel. Change the settings, or the connection that the email settings use |
| `incidents.read` | Read providers and policies | |
| `incidents.write` | Change policies | Create, change, delete, or test a provider |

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
| `<area>.read`, `<area>.write` | server | Read or change one area: `users`, `api_keys`, `remote_nodes`, `namespaces`, `calendars`, `license`, or `workers` |

#### Operations With More Than One Check

Some operations need several checks, and the PDP must allow all of them:

| Operation | Checks |
| --- | --- |
| Rename a workflow | `workflows.write` on the workflow, once with the old name and once with the new one |
| Edit and retry a run | `runs.retry` and `workflows.write` on the workflow. If the edited spec or `dagName` names another workflow, both on that workflow too |
| Start or enqueue a run with another workflow's name in `dagName` | `runs.start` on both workflows |
| Reschedule a run with another workflow's name in `dagName` | `runs.retry` on both workflows |
| Change, rename, or delete a library workflow, or test its identity | The usual checks, and `workflows.write` on the resource `library_workflow`. The MCP tools ask it too |
| Copy a profile | `profiles.read` and `profiles.write` on the namespace |
| List the model choices of a step | `connections.read` on the namespace and `workflows.write` on the workflow |
| Create an [identity connection](/features/identity/), or change its target | `connections.write` and `workflows.write` on the namespace |
| Read the setup of an identity | `connections.read` on the namespace. If the request names a workflow, also `workflows.read` on it |
| Test an identity | `connections.write` on the namespace, and `workflows.write` and `runs.start` on the workflow that the request names. If it names none, all three on the namespace |

#### Operations That Are Not Listed

When the tables do not list an operation, Dagu builds the action from the first segment of the API path, with `-` written as `_`. A `GET` needs `.read`, and every other method needs `.write`. The resource is the namespace if the operation has the parameter `namespace`, in the query or the path, in the [API reference](/web-ui/api#interactive-reference), and the server if it does not.

| Request | Action | Resource |
| --- | --- | --- |
| `GET /api/v1/service-accounts` | `service_accounts.read` | server |
| `POST /api/v1/service-accounts` | `service_accounts.write` | server |

Paths of one workflow or run use the actions from the first table: `workflows.read` or `workflows.write` under `/dags/{fileName}`, and `runs.read` or `runs.update` under `/dag-runs/{name}`.

A later release can add operations. A policy that allows only listed actions denies them until you add their names.

### What an Allowed Request Sees

- **Allowed on a namespace**, or on a workflow or run of it: the request sees that namespace alone. When the namespace has no workflow of the requested name, the `404` does not say which other namespaces have one.
- **Allowed on the server**: the request sees every namespace. This includes every MCP request, through `mcp.use`.

### Grants That Cover More Than They Name

- **`workflows.write`, `runs.start_spec`, and edit and retry** set the commands that a run executes. These commands have Dagu's access to every workflow and run on their host. Grant them only to people you trust with that access.
- **`mcp.use`** grants everything that the MCP tools do in every namespace: read, edit, and run workflows, read runs and logs, and add workers. With `allow_web_upgrade: true`, it also grants upgrades of the server. The Git Sync tools also need `sync.read` on the namespace, and for changes and pulls also `sync.write`.
- **`remote_nodes.use`** grants every operation on that node, because the node does not ask the PDP.
- **`stream.read`** grants the live data of every workflow and run of the namespace. Asked on the server instead of a namespace, it grants the notices of run changes in every namespace.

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
- **Live updates**: the stream asks `stream.read` when it opens and again at each heartbeat, every `sse.heartbeat_interval` (`10s` by default). It closes once the PDP denies it or gives no decision. An open stream outlives the token it opened with, so this check is what ends it after a grant is revoked. The topic `dagrunnotices:allnamespaces` also asks `stream.read` on the server, when a stream subscribes to it and at each heartbeat. A denial ends that topic alone, with the code `unauthorized`.
- **MCP**: each request needs a valid token and `mcp.use`.
- **Remote nodes**: a request with `?remoteNode=` needs `remote_nodes.use` on that node before it is forwarded.
- **No token needed**: `/api/v1/health`, `/api/v1/auth/login`, `/api/v1/auth/setup`, webhook triggers under `/api/v1/webhooks/`, and `/api/v1/metrics` when `metrics: public`. The PDP is not asked about them.

Dagu's own switches still apply after the PDP allows a request: `permissions.write_dags` and `permissions.run_dags` refuse what they turn off. With `cache_ttl`, a changed decision takes effect once the cached one expires; the cache holds at most 10,000 decisions.

::: warning Remote MCP
[Remote MCP](/overview/cloud-remote-access) calls reach the MCP tools over Dagu's own connection to Dagu Cloud, not through the gateway, and the hook does not check them. `cloud.remote_access` alone limits them. Set it to `off` unless those callers may act on the server.
:::

## Related

- [Authentication](/server-admin/authentication/)
- [Update External Authorization Policies](/server-admin/upgrade-to-v3#update-external-authorization-policies) for an upgrade from v2
- [Proxy Authentication](/server-admin/authentication/proxy)
- [Remote Nodes Authentication](/server-admin/authentication/remote-nodes)
- [Server Configuration](/server-admin/server)
