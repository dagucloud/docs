---
description: Why DAG authors must be trusted with every connection of a server, what connections protect, how workers get tokens, and how to set up and upgrade workers.
---

# Connection Security and Workers

Connections keep credentials out of DAG files, logs, and the UI. They do not hide them from the people who write DAGs on the same server. Read this page to decide who can share a server, and before you run DAGs with connections on workers.

## DAG Authors Can Read Tokens {#local-mode}

A step that runs on the Dagu server has the rights of the user that runs Dagu. It can read the encryption key, and with it the tokens and keys of every connection. Let people edit DAGs only if you trust them with every connection of that server.

None of these prevents it:

- **[Namespaces](/server-admin/namespaces), roles, and the permission to export tokens** control the UI and the API. They prevent mistakes, but they do not stop a malicious DAG author.
- **Workers** do not separate authors. A DAG can run its steps on the server with [`worker_selector: local`](/server-admin/distributed/worker-labels#worker-selector-local), even when the server sends runs to workers by default.
- **Worker labels** decide where a run goes, but each worker reports its own labels. A step on a worker can read the credential of that worker. With it, the step can take any waiting run and get the tokens of that run.

To keep groups of authors away from each other's connections, give each group [its own Dagu server](/server-admin/multi-tenancy/customers), with its own machine, data directory, encryption key, and workers.

## What Connections Protect

| Protection | Exceptions |
| --- | --- |
| **Storage:** Dagu encrypts the tokens, client secrets, and keys that it stores. Only the user that runs Dagu can open their folders. | Unless you set `DAGU_ENCRYPTION_KEY`, the key is in the same data directory, in `auth/encryption_key`. A copy of the directory, such as a backup, then contains the key and the secrets. An administrator of the host can open the folders too. On Windows, the permissions of the data directory apply. |
| **Display:** No page, API response, CLI command, or MCP tool returns a stored token or secret. | A step can print a token or write it to a file. See **Logs** in this table. |
| **Destination:** Dagu sends a token or key only to the [bound hosts](/features/connections/oauth2#bound-hosts) of its connection, over HTTPS, or over TLS for mail. It follows a redirect only on the same host and port. | A script can send an [exported token](#exported-tokens) anywhere. A [worker](#protect-workers) receives its tokens from the coordinator, in plaintext unless TLS is set up. A model connection sends its key unencrypted if you give it an `http` base URL. Refresh tokens and client secrets go to the sign-in server of the OAuth app. |
| **Access:** A run gets tokens only for the connections that its DAG or the base config names, in the namespace of the run. | A step on the server can [read the other tokens](#local-mode) from the data directory. |
| **Logs:** Dagu masks a token in the logs, status, and outputs of the step that uses it. | Dagu does not mask a file that the step writes, such as an artifact. It does not find a token in another form, such as base64. |

### Exported Tokens

[Token export](/features/connections/oauth2#token-export) gives a script the token itself. The script can print it or send it to any host. Dagu still masks the exact value in logs, status, and outputs, but has no other control over it.

Export is off until an admin allows it for a connection. Then every DAG in the namespace of the connection can read the token.

## Runs on Workers

Connections stay on the server. When a step on a worker needs a token, the worker asks the coordinator for it:

```mermaid
sequenceDiagram
    participant W as Worker
    participant C as Coordinator
    participant P as Provider
    participant H as Bound host
    W->>C: token for "tracker"
    Note over C: check the run and its DAG
    opt token expires soon
        C->>P: refresh
        P-->>C: new token
    end
    C-->>W: access token
    W->>H: request with the token
```

- **Which runs:** The coordinator answers only for a run that it sent to this worker, and only for connections that the DAG of the run names. It refuses every other request, and the step fails. However, by default, any process that reaches the port of the coordinator can act as a worker without a credential, take runs, and get their tokens. Step 2 of [Protect Workers](#protect-workers) prevents this.
- **What the worker gets:** The coordinator sends the access token. It never sends the encryption key, a refresh token, or a client secret.
- **What stays on the coordinator:** The coordinator makes the requests of model connections and of `mcp_servers` itself. For these, the worker gets no key and no token. If another step names the same MCP connection in `mcp.call`, the worker gets its token for that step.
- **What the worker does with a token:** It follows the rules for destination and logs in [What Connections Protect](#what-connections-protect).

### Protect Workers

1. **Add each worker with an [invite](/server-admin/distributed/workers/add-and-remove).** It then has its own certificate, and receives tokens over TLS unless you set `peer.insecure: true` on it. A worker without an invite uses plaintext until you [set up TLS](/server-admin/distributed/transport-security). If it has the shared [peer token](/server-admin/distributed/transport-security#peer-token), its steps can also call the administration functions of the coordinator.
2. **[Refuse plaintext and unknown callers](/server-admin/distributed/transport-security#before-production).** Only workers with a certificate or the peer token can then take runs.
3. **Do not mount the data directory of the server on a worker.** Its steps could read the connections there. See [Worker Deployment](/server-admin/distributed/workers/shared-nothing).
4. **Do not give a worker the server's `DAGU_ENCRYPTION_KEY`.** Each worker creates a key of its own.

## Upgrade Order

A run fails or waits when the workers do not support a connection that its DAG uses. Upgrade in this order. For the upgrade from v2, follow [Upgrade to v3.0](/server-admin/upgrade-to-v3#distributed-workers) instead.

1. Upgrade all workers.
2. Upgrade the server, the scheduler, and the coordinator.
3. If connections are [turned off](/features/connections/#turn-connections-off), turn them on. Then name connections in DAGs.
4. Name a connection in a [base config](/server-admin/base-config) last. It applies to every DAG of its namespace, so every run there then needs an upgraded worker, and the namespace needs a connection of that name.

Before a downgrade, remove connections from the base config. An older version can reject a `connection` field that it does not know.

## Refresh Token Limits

Some providers keep only a fixed number of refresh tokens for each account and client. When you exceed it, they revoke the oldest one without notice. The connection that holds it becomes `needs_reconnect` at its next refresh.

Each sign-in asks for a refresh token: a new connection, a reconnect, and the same account on another server. Most providers issue a new one each time. Some return the same one again, so two connections can hold one token.

To stay under the limit:

- Keep one connection for each account and client in a namespace. Dagu warns when a sign-in duplicates one, if the provider names the account.
- Reconnect only when the connection needs it.
- Connect the account on as few servers as you need.

A reconnect does not revoke the old refresh token, because some providers would then end every sign-in of the account to that client. The same is true for a sign-in that you do not confirm. The unused token stays valid at the provider until it expires.

Only [Remove](/features/connections/#remove) revokes a token. It does not revoke it if the provider offers no revocation, or if another connection on this server holds the same account through the same client. If a token may be in the wrong hands, end the access of the OAuth app in the account settings of the provider. Then sign in again.

## Hosts That Share a Data Directory {#shared-storage}

The server, the scheduler, and the coordinator can run on different hosts with one data directory, such as on NFS or on a ReadWriteMany volume in Kubernetes. A host can then read a token before it sees the latest change from another host, and refresh it a second time.

Usually, this costs one extra request to the provider. Some providers revoke all tokens of a sign-in when someone uses a replaced refresh token again. Every connection that uses this sign-in then needs a reconnect. With such a provider, run all processes that use the data directory on one host.

## Errors on Workers

| Error | Cause | Fix |
| --- | --- | --- |
| `the DAG declares connections, which no matching worker supports` | All workers that match the run are too old for a connection that the DAG uses. The run fails or waits. | Upgrade the workers. |
| `a worker on the peer token must send the attempt's claim token` | The worker is older than the coordinator. | Upgrade the worker. |
| `the coordinator must be upgraded to hand out connection tokens to workers` | The coordinator does not support connections. Only the steps that use one fail. | Upgrade the coordinator. |
| `relay_unavailable` | The coordinator does not support model connections on workers. The run fails before its first step. The error also appears when a worker loses its connection to the coordinator during a step. | Upgrade the coordinator, or check the network. The error says which. |
| `gateway_unavailable` | The coordinator does not support `mcp_servers` with connections on workers, or connections are turned off on the worker. The step fails when it starts. | Upgrade the coordinator, or turn connections on. |
| `connections are not enabled on the coordinator` | Connections are [turned off](/features/connections/#turn-connections-off) there. | Turn them on. |
| `DAG "..." is not a child the run names as written` | A step calls a child DAG by a reference, such as `dag: sync-${params.team}`, and the child runs on the worker of its parent. | Write the name of the child DAG in full, or give the child a `worker_selector`. |
