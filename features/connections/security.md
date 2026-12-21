---
description: What connections protect against and what they do not, how runs on workers get tokens, refresh token limits, shared storage, and the upgrade order.
---

# Connection Security and Workers

## What Connections Guarantee

- A refresh token or client secret is stored only encrypted, with the server's key: `DAGU_ENCRYPTION_KEY`, or `auth/encryption_key` in the data directory. The connection directories are readable only by Dagu's user. No API response, CLI command, or MCP tool returns a token or secret, and the coordinator never sends a worker the key, a refresh token, or a client secret.
- Over HTTP, Dagu sends an access token only to the connection's bound hosts, over HTTPS, and never follows a redirect to another host or to plain HTTP. Two paths fall outside this: an [exported token](#exported-tokens) goes wherever the script sends it, and a worker receives its tokens from the coordinator over gRPC, which is plaintext unless [transport security](/server-admin/distributed/transport-security) is set up.
- A run gets a token only for a connection its DAG names, and only from its own workspace.
- Dagu never copies a sign-in between connections. Each connection signs in on its own.
- A token that a step uses is masked in its logs, run status, and outputs, also on a worker.
- A refresh never overwrites a newer reconnect, and a rotated refresh token is never lost.
- Dagu never accepts an MCP server's confirmation request on its own. `mcp.call` declines every one.
- On one host, many runs that reach an expired token together cause one refresh request to the provider.

## What Connections Do Not Protect Against

### Local Mode

Steps that run on the Dagu server run as Dagu's OS user. A DAG author can read the encryption key and every connection's tokens there, as they can read secrets. Workspaces, roles, and the export switch prevent mistakes and govern the API and the UI. They do not stop a malicious DAG author on the server's host.

A worker isolates tokens from DAG authors only when all of these hold:

- The worker has its own data directory, as a [shared-nothing worker](/server-admin/distributed/workers/shared-nothing) does, not the server's data directory on a [shared filesystem](/server-admin/distributed/workers/shared-filesystem).
- It has its own encryption key, not the server's `DAGU_ENCRYPTION_KEY`. Every worker loads or creates a key at startup, so give it none of the server's.
- It authenticates with a [per-worker certificate](/server-admin/distributed/transport-security#add-workers-with-invites), added with an invite, rather than the shared [peer token](/server-admin/distributed/transport-security#peer-token), which any process that reads it can use to call the coordinator. See [Runs on Workers](#runs-on-workers).

Such a worker never reads the server's connection records, and receives from the coordinator only the access tokens of the connections named by the DAGs it runs. If DAG authors must not reach every connection, run their DAGs on such workers.

This holds per worker, not per run. Runs on one worker share its OS user, so a step can read the credential of a worker added with an invite, `<data_dir>/worker/credential.json`, and act as that worker for any attempt dispatched to it, and can read the exported tokens in other runs' environments. Keep DAG authors who must not reach each other's connections on separate workers, routed with [worker labels](/server-admin/distributed/worker-labels).

Every connection wizard shows this warning, whatever the server's mode. The warning itself names the condition: DAGs that run on the server, rather than on a worker.

### Exported Tokens

A script that receives an [exported token](/features/connections/oauth2#token-export) can print it or send it to any host. Masking hides the exact value in Dagu's logs, nothing more. Export is off until an admin allows it per connection.

### Refresh Across Hosts

Hosts that share the data directory, such as over NFS, can read a token record older than another host's write, and refresh again. One refresh per token lifetime across hosts is not guaranteed. See [Shared Storage](#shared-storage).

## Runs on Workers

Worker code never opens the connection records and never refreshes. A run on a worker asks its coordinator for each token:

```mermaid
sequenceDiagram
    participant W as Worker run
    participant C as Coordinator
    participant P as Provider
    W->>C: token for "tracker"? (claim token or certificate)
    Note over C: dispatched to this worker?<br/>DAG names the connection?<br/>name in the run's workspace?
    opt token runs low
        C->>P: refresh
    end
    C-->>W: token, lifetime, binding
    Note over W: enforce the bound hosts
```

- The coordinator answers only for a running attempt it dispatched to the caller, for a connection the run's DAG names, in the run's workspace. Any other request is refused, and the step fails.
- The worker proves the dispatch with the attempt's claim token, which only the worker the attempt was dispatched to receives, or with the per-worker certificate that accepted the attempt. A call with neither is refused: `a worker on the peer token must send the attempt's claim token; upgrade the worker`.
- The answer holds the token, its lifetime in seconds, so the worker's clock does not matter, and the binding: bound hosts, resource, and whether export is allowed. The worker enforces the binding as a local run does.
- Before the first step, a worker checks each connection with a request that returns no token.
- A run asks again only when its token runs low, and reports a refused token through the coordinator, which applies the same one-refresh rule as a local run.
- Step output that a worker streams to the coordinator is masked as local output is.
- Runs on workers use connections only in the default namespace. A run of another namespace, or of a library DAG, fails its connection checks, saying so.

A coordinator with connections [turned off](/features/connections/#turn-connections-off) refuses token requests, saying connections are not enabled on it.

A child DAG whose file name holds a reference, such as `dag: sync-${params.team}`, and that runs on the same worker as its parent, cannot use connections: its check fails, saying so. A child named as written, or one dispatched to its own worker, such as one with `worker_selector`, can.

## Upgrade Order

Workers and coordinators of different versions handle connections like this:

| Mix | What happens |
| --- | --- |
| A worker that does not report a connection use the DAG has | The coordinator dispatches a DAG only to workers that report every use it has: `mcp.call`, `http.request`, a `provider: connection` secret, mail, a model connection, and `mcp_servers`. Only v2.29.0 and later workers report the last two. A run that only older workers match waits or fails, saying the matching workers must be upgraded |
| v2.28.0 or v2.28.1 worker, current coordinator | It reports only that it makes token requests and sends no claim token. With a per-worker certificate it gets DAGs that use connections only in `mcp.call` and secrets. On the peer token it gets none, and a run in flight on it gets no token |
| Current worker, coordinator without connection support | Each step that uses a connection fails, saying the coordinator must be upgraded. Steps that do not depend on those steps still run |
| Current worker, coordinator before v2.29.0 | A run with a model connection fails before its first step with `relay_unavailable`. A step whose `mcp_servers` names a connection fails when it starts with `gateway_unavailable`, and the run's other steps run. A step whose `mcp_servers` entries are all inline runs |

So upgrade in this order:

1. Upgrade every worker.
2. Upgrade the server, the scheduler, and the coordinator.
3. If `config.yaml` sets `experimental_connections: false`, remove it. Then name connections in DAGs.
4. Only then name a connection in a [base config](/server-admin/base-config).

A base config applies to every DAG, so a connection named there makes every DAG name it. Every run would then wait for an upgraded worker, and fail in each workspace that lacks the connection.

Binaries before v2.28.0 reject the `connection` fields as unknown, so a DAG that uses one fails validation there. v2.28.x accepts `connection` in `mcp.call` and `provider: connection` secrets, but not in `http.request`, mail accounts, or `smtp`. Before a downgrade, remove connections from the base config.

## Refresh Token Limits

Each sign-in asks the provider for a refresh token: each connection, each reconnect, and each server that connects the same account. Most providers issue a new one each time. Some return the same refresh token to every consent of one account and client, so two connections can hold one token. Some providers keep only a fixed number of refresh tokens per account and client, and silently revoke the oldest past it. A connection whose token was revoked that way becomes `needs_reconnect` at its next refresh.

For the `oauth2` and `mcp` providers, Dagu cannot tell whether revoking one refresh token ends the account's whole grant to the client. So it does not revoke the refresh token that a reconnect replaces, or that a sign-in left unconfirmed. Those tokens stay unused at the provider until they expire. Only [Remove](/features/connections/#remove) revokes, when no other connection on the server holds the same account and client.

To stay under such a limit:

- Keep one connection per account and client in a workspace. Dagu warns when a sign-in duplicates one.
- Reconnect only when the connection needs it.
- Connect the account on as few servers as you need. Each server holds its own refresh token.

## Shared Storage

Hosts that share the data directory, such as the server, scheduler, and coordinator of a Kubernetes deployment on one ReadWriteMany volume, refresh through the same per-connection lock. A host may still read a token record older than another host's write:

- When the provider does not rotate refresh tokens, a stale read costs one extra refresh.
- When it rotates them and keeps the replaced token valid for a while, a refused refresh reads the record again and retries once with the newer token. A stale read costs one extra refresh.

Some providers detect refresh token reuse: when a replaced refresh token is used again, they revoke the whole token family, and every connection on it needs a reconnect. With such a provider, keep every process that has the data directory on one host, or keep the data directory on local disk.
