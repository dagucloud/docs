---
description: Let an access gateway sign people in and an OpenID AuthZEN policy decision point decide API, live-update, and MCP requests, with Dagu verifying a signed identity token on each request.
---

# External Authorization

External authorization is for a deployment where an access gateway already authenticates people and a policy engine already decides who may do what. The gateway sets a short signed identity token on each request. Dagu verifies the token and, before each API operation, live update, and MCP request, asks a policy decision point (PDP) that implements the [OpenID AuthZEN Authorization API 1.0](https://openid.net/specs/authorization-api-1_0.html). Dagu stores no users, roles, or grants for it. Some requests skip the check, and some grants cover more than one operation; see [What the Hook Covers](#what-the-hook-covers).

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

The hook is off by default and fails closed: a request that has no valid token, that the PDP denies, or that gets no decision is refused.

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
| `token.header` | | Request header that carries the token. Required. |
| `token.issuer` | | Required value of the `iss` claim. Required. |
| `token.audience` | | Value the `aud` claim must hold. Required. |
| `token.max_age` | `60s` | Oldest token accepted, measured from its `iat` claim |
| `token.public_keys_file` | | PEM file of `PUBLIC KEY` blocks, or a JWKS document, with Ed25519 or P-256 keys. Required. |
| `authzen.base_url` | | PDP base URL, `http` or `https`, without credentials, query, or fragment. Required. |
| `authzen.timeout` | `2s` | Time limit of each PDP request |
| `authzen.cache_ttl` | `0` | Keep each decision in memory this long. `0` asks the PDP every time. |
| `authzen.token_file` | | File holding a token that Dagu sends to the PDP as `Authorization: Bearer <token>` |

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

With [namespaces](/web-ui/workspaces#namespaces-in-v3-0) on, a preview of v3.0, the resource type and the property `project` are named `namespace`, and the actions `projects.read` and `projects.write` are `namespaces.read` and `namespaces.write`. The names above stay while namespaces are off, which is the default. Let your policies match both names before you turn namespaces on.

### Actions

| Action | Resource | Operations |
| --- | --- | --- |
| `workflows.list` | project | The workflow list, labels, tags, list activity, service workflows, and the webhook list |
| `workflows.search` | project | Full-text search of definitions |
| `workflows.read` | workflow | Definition, settings, webhook, notifications, incident policy, and schedule slots |
| `workflows.write` | workflow | Create, edit, validate, rename, delete, and pin; changes to settings, webhook, notifications, and incident policy; setting the workflow as the target of an identity connection |
| `runs.list` | project | Run lists, run activity, artifacts, and backfills |
| `runs.read` | workflow and run | History, details, specs, outputs, artifacts, step events, and sub-runs |
| `runs.start` | workflow | Start, enqueue, preview, backfill, suspend or resume the schedule, and dismiss missed slots. On the project: resume a backfill |
| `runs.start_spec` | project | Run a spec sent with the request |
| `runs.stop` | workflow and run | Stop, stop all, and dequeue. On the project: cancel a backfill |
| `runs.retry` | workflow and run | Retry, reschedule, and resume. Edit and retry also needs `workflows.write` |
| `runs.update` | workflow and run | Approve, reject, push back, change a step's status, complete human tasks, and answer a step's questions |
| `runs.delete` | workflow and run | Delete a run |
| `logs.read` | workflow and run | Read and download logs |
| `queues.read` | project | Queues and the runs they hold |
| `stream.read` | project | The live-update stream of the UI |
| `mcp.use` | server | The MCP endpoint, as a whole |
| `remote_nodes.use` | remote_node | Every request forwarded with `?remoteNode=`, as a whole |
| `<area>.read`, `<area>.write` | project | `secrets`, `profiles`, `connections`, `notifications`, `incidents`, `base_config`, `sync`, `wiki`, `views`, `skills`, `inventories`, `calendars`. Calling a connection's tools is `connections.use`. |
| `<area>.read`, `<area>.write` | server | `users`, `api_keys`, `remote_nodes`, `workspaces`, `license`, `workers` |
| `workers.watch` | server | The live screens of workers |
| `audit.read`, `events.read`, `server.read`, `server.upgrade`, `metrics.read`, `scheduler.write` | server | Audit log, event log, OpenAPI document and service status, self-upgrade, metrics, and pausing the scheduler |

- A start, enqueue, or reschedule that records its run under another workflow's name, given by `dagName`, is also asked `runs.start` or `runs.retry` on that workflow. An edit and retry whose spec names another workflow is asked `runs.retry` and `workflows.write` on it too.
- An operation that takes no project is asked on the server.
- An operation without an action of its own above is asked as `<area>.read` for a `GET` and `<area>.write` for any other method, where `<area>` is the first segment of its API path with `-` as `_`, such as `service_accounts.write`. A path under `/dags/{fileName}` is asked as `workflows.read` or `workflows.write`, and one under `/dag-runs/{name}` as `runs.read` or `runs.update`. A policy that allows only listed actions therefore denies an operation a later release adds until it grants that name.

::: warning Grants that cover more than they name
- `workflows.write`, `runs.start_spec`, and edit and retry set the commands a run executes, with Dagu's access to every workflow and run on its host. Grant them only to subjects you trust with that access.
- `mcp.use` grants whatever the MCP tools do: read, edit, and run workflows, read their runs and logs, add workers, and, with `allow_web_upgrade: true`, upgrade the server.
- `remote_nodes.use` grants every operation on that node, which does not ask the PDP.
- `stream.read` reads live data of every workflow and run.
:::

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

## Related

- [Authentication](/server-admin/authentication/)
- [Proxy Authentication](/server-admin/authentication/proxy)
- [Remote Nodes Authentication](/server-admin/authentication/remote-nodes)
- [Server Configuration](/server-admin/server)
