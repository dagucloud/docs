# Distributed Transport Security

Dagu supports built-in TLS, TLS with your own certificates, and plaintext HTTP/2 (h2c) for coordinator gRPC traffic.

This page covers the `peer` configuration used by distributed execution. It is separate from Web UI/API HTTPS configuration, which is documented in [TLS/HTTPS Configuration](/server-admin/authentication/tls).

::: tip
`peer` TLS secures coordinator gRPC traffic. It does not secure the Web UI/API HTTP server, `dagu server --tunnel`, or the separate HTTP health endpoints.
:::

::: info Version
Built-in TLS, `peer.ca_cert_file`, `peer.ca_key_file`, `dagu peer init`, `coordinator.require_tls`, the start lines, the ignored-setting warnings, startup warnings for your own certificates, plaintext connections on **System Status**, worker invites with **Add worker** and `dagu worker invite`, **Remove**, and `dagu worker --check` are in Dagu releases after 2.27.0. `peer.token` and `coordinator.require_token` require a Dagu release after 2.27.0. In 2.27.0, a client uses TLS only with `peer.insecure: false` and `peer.cert_file`, `peer.key_file`, `peer.client_ca_file`, or `peer.skip_tls_verify: true`. Unset `peer.insecure` and `peer.insecure: true` select h2c. Explicit `false` without a TLS setting fails.
:::

## Traffic Covered

Distributed execution uses coordinator gRPC for:

- task polling and dispatch
- worker heartbeats
- status updates
- log streaming
- artifact uploads
- distributed state RPCs

The processes that call the coordinator are workers, the scheduler, the Web UI/API process, `start-all`, CLI commands, and run processes.

## What to Set

| Setup | Transport | Setting |
|-------|-----------|---------|
| `start-all`, or processes that share the coordinator's data directory | Built-in TLS, under the [conditions below](#built-in-tls) | None |
| Docker Compose services that share the coordinator's data volume and use the default peer settings | Built-in TLS, under the same conditions | None |
| A worker on another host | Built-in TLS with its own worker certificate | `worker.invite`, from **Add worker** or `dagu worker invite`. See [Add Workers With Invites](#add-workers-with-invites) |
| The Helm chart in distributed mode, chart 2.0.10 or later | Built-in TLS for the coordinator, scheduler, and UI pods; h2c for worker pods until they get an invite or the CA | For worker pods, set `worker.inviteSecret` (chart 2.0.12 or later) or `peer.existingCASecret`. Chart 2.0.10 also needs `image.tag` set to a Dagu release after 2.27.0. See [Kubernetes](#kubernetes) |
| Another process with a separate data directory, on another host or the same one | Built-in TLS with the coordinator's peer CA. With `peer.insecure` unset and no TLS source, the client starts on h2c | Set `peer.ca_cert_file` to select built-in TLS, with the coordinator's existing peer CA or a CA you provide. Set `peer.token` by the [peer token rule](#peer-token). Remove any `peer.insecure: true`. See [Processes on Another Host](#processes-on-another-host) |
| A path where the connection closes or resets before the server's first TLS handshake message, or the server's first bytes are not a TLS record, as a plaintext proxy can cause | h2c, after a [fallback](#fallback-to-h2c) | None, while the client has a built-in TLS source, `peer.insecure` is unset, and the coordinator accepts h2c |
| Server TLS with your own certificates | TLS | `peer.cert_file` and `peer.key_file` on the coordinator, and `peer.insecure: false` with `peer.client_ca_file` on clients, as in [Server TLS](#server-tls). `start-all` takes different settings, which that section gives. |
| Mutual TLS with your own certificates | mTLS | Server TLS, plus `peer.client_ca_file` on the coordinator and `peer.cert_file` and `peer.key_file` on each client, as in [Mutual TLS](#mutual-tls) |
| Plaintext on purpose | h2c | Set `peer.insecure: true` on the client and use a coordinator that accepts h2c. |
| TLS only, with no fallback | Built-in TLS or TLS | Configure built-in TLS or your own certificate settings first. Set `peer.insecure: false` on clients. On a built-in TLS coordinator, set [`coordinator.require_tls: true`](#require-tls) to refuse h2c. A coordinator on its own certificates already refuses h2c. |

Leave `peer.insecure` unset unless one of the last four rows applies. Setting `peer.insecure: true` makes the process use h2c for outgoing coordinator calls.

## Built-in TLS

A coordinator without `peer.cert_file` and `peer.key_file` runs a peer CA. That is the CA that `peer.ca_cert_file` and `peer.ca_key_file` supply, or, when neither a server certificate pair nor a peer CA is supplied, one it generates on its first start and reuses on later starts. The generated CA has no expiry date. At each start, the coordinator issues itself a server certificate from the peer CA for the name `coordinator.dagu.invalid`.

- The coordinator serves built-in TLS and h2c on one port, `coordinator.port`. Older clients can keep using h2c with the default coordinator settings. Upgrade clients past 2.27.0 before requiring a peer token, and move every client to TLS before enabling [`coordinator.require_tls`](#require-tls).
- Processes that share the coordinator's data directory use built-in TLS with no setting: `start-all`, a scheduler or Web UI/API process beside the coordinator, and workers on a shared filesystem. This holds for a connection while the process can read the coordinator's CA certificate, and the service registry allows it. For an address listed in the live registry, its own entry must advertise built-in TLS. For an unlisted address, any live entry advertising built-in TLS lets the client try it. Otherwise the connection uses h2c with `peer.insecure` unset, and fails with `peer.insecure: false`.
- Clients check the name `coordinator.dagu.invalid`, not the dialed address. Any address works: an IP address, a DNS name, or a load balancer that passes TCP through.
- Clients send the host they dial as the TLS server name (SNI), so a proxy that passes TLS through can route connections for several coordinators by host name. A client that dials an IP address sends no server name.
- Built-in TLS needs TLS 1.3.
- A coordinator with `coordinator.require_tls: false` that cannot create or read its generated CA logs a warning and serves h2c only.

With the default peer and coordinator settings, `start-all` logs:

```text
Coordinator transport: built-in TLS and h2c (from the generated CA)
Peer transport: built-in TLS (from the coordinator's data directory)
```

### Processes on Another Host

For a worker, an invite is simpler: see [Add Workers With Invites](#add-workers-with-invites). This section covers other processes, and workers that join without an invite.

A process that does not share the coordinator's data directory needs a TLS source or TLS settings of its own. A client with no TLS source at startup uses h2c when `peer.insecure` is unset, and logs `Peer transport: h2c (from no TLS source)`. With `peer.insecure: false`, startup exits with code 1 when the client has neither an explicit TLS setting nor a built-in TLS source, with `TLS enabled but no certificates provided`. Set `peer.ca_cert_file` to select built-in TLS. Set `peer.token` by the [peer token rule](#peer-token).

On each coordinator and client you migrate, clear `peer.cert_file`, `peer.key_file`, `peer.client_ca_file`, and `peer.skip_tls_verify: true` before you add `peer.ca_cert_file`. They conflict with it, and the process exits at start. Remove `peer.insecure: true` from every process that calls a coordinator, including `start-all`.

If you already have the coordinator's peer CA certificate, reuse it. Copy the certificate to each client, set `peer.ca_cert_file`, and remove any `peer.insecure: true` setting. Set `peer.token` by the rule above.

Otherwise, provide a CA. A CA you provide also keeps one CA across data directories, such as for several coordinators or a Kubernetes Secret. To make one, run `dagu peer init`:

```bash
dagu peer init --out /path/to/peer
```

The command prints the paths to the CA certificate, CA key, and peer token, in that order. Use the generated token as [`peer.token`](#peer-token). If any output file already exists, the command names it, writes nothing, and exits with code 1.

With those settings cleared, set this on each coordinator, or on `start-all`. Use absolute paths to the files, since a relative path resolves against the directory the process starts in:

```yaml
peer:
  ca_cert_file: "/path/to/peer/<CA certificate file>"
  ca_key_file: "/path/to/peer/<CA key file>"
  token: "<the generated token>"
```

The certificate must be a CA certificate whose key usage, when present, allows certificate signing, and the key must match it. Only the coordinator reads `peer.ca_key_file`. The coordinator then uses this CA instead of the one it generated, and processes that share its data directory keep using built-in TLS with no setting. This coordinator sets `peer.token` explicitly, so by the [peer token rule](#peer-token) any token a client sends must match it. Give every process that calls the coordinator the same `peer.token`, as [Peer Token](#peer-token) describes.

On each process on another host, with the conflicting settings cleared, copy the CA certificate to it and set its absolute path and the same token, and remove any `peer.insecure: true` setting. `peer.ca_cert_file` also takes `DAGU_PEER_CA_CERT_FILE`, or `--peer.ca-cert-file` on `dagu worker`:

```yaml
peer:
  ca_cert_file: "<absolute path to the copied CA certificate>"
  token: "<the generated token>"
```

The process logs `Peer transport: built-in TLS (from peer.ca_cert_file)`. It verifies every coordinator against that certificate, and a certificate that does not verify fails the call. Add `peer.insecure: false` to keep it on TLS with no [fallback](#fallback-to-h2c) to h2c.

::: warning
Use a CA only for Dagu peers. For regular coordinator calls, built-in TLS accepts an eligible client certificate in place of the peer token.
:::

## Add Workers With Invites

A worker on another host can join with an invite, one string that **Add worker** or `dagu worker invite` creates. The worker checks the coordinator against the CA the invite names, receives a worker certificate of its own, and from then on connects over built-in TLS with that certificate. It needs no `peer.ca_cert_file` and no `peer.token`.

### Before You Start

An invite works only with a coordinator that:

- serves built-in TLS. A coordinator with `peer.cert_file` and `peer.key_file` cannot create invites.
- listens on an address that other hosts reach. `coordinator.host` defaults to `127.0.0.1`. Set it to `0.0.0.0` or another reachable address, publish `coordinator.port` when the coordinator runs in a container, and open the port on the network path.

**Add worker** and `dagu worker invite` check both first, and show the change to make for each coordinator that is not ready. Each change needs a restart of the coordinator. With the Helm chart, see [Kubernetes](#kubernetes) for workers outside the cluster.

### From System Status

1. As an admin, open **System Status** on the local server. **Add worker** is in the **Workers** section. It is unavailable while System Status shows a remote node.
2. Step 1 checks whether each coordinator can accept workers, and lists the change to make for each one that cannot, naming the setting that wins: a flag over an environment variable, and a variable over the config file. After the restart, **Check again** reads it again. The dialog also checks again each time you return to its window.
3. Step 2 asks for the address that workers dial, as `host:port`. It suggests addresses reported by coordinators running directly on a host. In Kubernetes, it first asks whether the workers run inside or outside the cluster: inside, enter a reachable coordinator Service address, using its namespace-qualified name for workers in another namespace; outside, the address is the load balancer's, or a node's address and the assigned node port.
4. Step 3 has a tab for each platform. **Create invite** makes the invite and shows the command to run:

   | Tab | Invite | Command |
   |-----|--------|---------|
   | Linux | Single use, or reusable on request | `dagu worker` with `--worker.coordinators`, `--worker.labels` when given, and `--worker.invite` |
   | Docker | Single use, or reusable on request | `docker run` with a named volume for the worker and `DAGU_WORKER_INVITE` |
   | Kubernetes | Reusable | A Secret `dagu-worker-invite-<id>` with the invite, and a Deployment `dagu-worker-<id>`, whose data directory is an `emptyDir`. The `<id>` is the full lowercase invite ID. The Deployment reads the invite from the Secret through `DAGU_WORKER_INVITE`. |

   Each further Docker worker on one host needs its own volume name. Step 3 lists each invite created in the dialog, newest first, with its command, until the dialog closes.
5. Run the command on the worker host. The dialog waits for the worker, then shows its ID and labels. After 60 seconds, if a fresh workers-list check succeeds and finds no matching worker, it lists the usual causes: a firewall or security group that closes the port, a container that does not publish it, or an address the worker cannot reach. It suggests `dagu worker --check` on the worker host, or `kubectl logs` for the Deployment on the Kubernetes tab.

The invite appears only in this dialog. Closing the dialog keeps the invite.

### From the CLI

`dagu worker invite` creates an invite and prints the command to run on the worker host:

```text
$ dagu worker invite --address 192.168.1.20:50055
Invite (single use, expires 2026-11-29T07:48:19Z):
  dagu1.<pin>.<secret>
Run on the worker host:
  dagu worker --worker.coordinators=192.168.1.20:50055 --worker.invite=dagu1.<pin>.<secret>
```

- `--address` is required. It is the `host:port` that workers dial, and it is printed in the start command.
- `--reusable` creates a reusable invite. `--expires` sets the expiry, as a duration such as `72h`.
- It calls the coordinators in `worker.coordinators`, or the live coordinators in the service registry of its data directory. Each call carries the peer token, so run it on a host whose processes have the coordinator's peer token, such as the coordinator's host.
- While a coordinator is not ready, it prints the change to make to standard error, creates no invite, and exits with code 1:

  ```text
  $ dagu worker invite --address 192.168.1.20:50055
  Coordinator 127.0.0.1:50055 cannot accept workers from other hosts:
    It listens on 127.0.0.1, so only its own machine can connect. Start it with --coordinator.host=0.0.0.0.
    Each change needs a restart of the coordinator.
  Error: no invite created: 1 of 1 coordinators cannot accept workers from other hosts
  ```

### From an MCP Client

An agent on the server's MCP endpoint, signed in as an admin or with an admin API key, adds a worker with `dagu_execute` `action: add_worker`. It reads the same readiness first and creates the invite only once every coordinator is ready. See [MCP Tools](/mcp/tools#adding-a-worker).

### The Address Rule

**Add worker**, `dagu worker invite`, and `add_worker` take an address as `host:port`:

- Use a hostname, dotted IPv4 address, or bracketed IPv6 address without a zone. Hostname labels contain 1 to 63 ASCII letters, digits, underscores, or hyphens, with hyphens only inside a label. The hostname is at most 253 characters with no trailing dot.
- Use a decimal port from 1 to 65535 without a sign or leading zero.
- They trim surrounding whitespace and reject `localhost`, container IDs, invite strings, and unspecified, loopback, link-local, multicast, or broadcast IP addresses.

The optional REST `address` field uses the same host and port syntax. The API also accepts loopback addresses for tunneled connections.

### Invites

| Kind | Joins | Expiry when not given | Ends |
|------|-------|-----------------------|------|
| Single use | One worker | 24 hours after creation | At its first use, at expiry, or when deleted |
| Reusable | Any number of workers | None | At expiry, if any, or when deleted |

- An invite names no address, no label, and no worker ID. The address and labels go into the command.
- **Invites**, below the workers list on **System Status**, lists each invite with its kind, short ID, address, creator, creation and expiry times, use count, last use, and state: `Active`, `Used`, or `Expired`. An invite that ended stays listed for 7 days.
- **Delete** stops new workers from joining with the invite. Workers that joined with it keep their certificates. On a remote node, the list offers no **Delete**; open the Dagu UI of that node to use it.

### The Worker

The worker takes the invite as `worker.invite`, `--worker.invite`, or `DAGU_WORKER_INVITE`. `dagu config --values` masks it as it masks `peer.token`.

- On its first start, it logs `Peer transport: built-in TLS (from worker.invite)`, accepts the coordinator only when the coordinator's CA matches the invite, and enrolls.
- A restart that reuses its worker certificate logs `Peer transport: built-in TLS (from worker certificate)` and leaves the invite unused.
- A single-use invite needs a writable data directory. A new worker without one can join with a reusable invite and enrolls again at each start.
- Its worker certificate is valid for 90 days. While the worker runs, it renews the certificate well before it expires, with no invite and no action from you, and a restart uses the renewed certificate.
- A worker that was stopped for longer than 90 days starts with an expired certificate. With `worker.invite`, it enrolls again with that invite. A single-use invite is used up by the first enrollment, so give such a worker a new invite, or use a reusable one. Without `worker.invite`, it exits with the message below.
- Give each worker that reuses its certificate a separate data directory or volume. If another worker is using it, startup waits up to 30 seconds and exits with code 1 if it is still in use.
- It never falls back to h2c, and sends no peer token once it holds its certificate. `peer.token` beside `worker.invite` is not a conflict.
- **System Status** shows its connection as `Certificate`.
- Beside `GET /health`, the worker serves `GET /ready` on `worker.health_port`. It answers `503` until the worker receives its first successful heartbeat response from a coordinator, then `200`. The Helm chart still probes `/health`.

When it cannot join, the worker prints the cause and the next step:

| Case | Message |
|------|---------|
| The address does not answer | `Cannot reach coordinator at <host>:<port>`<br>`Check that the coordinator accepts workers from other hosts, that port <port> is open on the way, and that the address is right.` |
| The invite is not accepted | `The invite is invalid, expired, or already used`<br>`Get a new command from "Add worker". For several hosts, use a reusable invite.` |
| The coordinator uses its own certificates | `Coordinator at <host>:<port> serves TLS with its own certificates, so this worker cannot join it with an invite`<br>`Remove peer.cert_file and peer.key_file from the coordinator's config, so it serves built-in TLS.` |
| The coordinator does not serve built-in TLS | `Coordinator at <host>:<port> does not serve built-in TLS, so this worker cannot join it`<br>`Upgrade the coordinator, and check that its start line reads "Coordinator transport: built-in TLS".` |
| The coordinator's CA does not match the invite | `<host>:<port> belongs to a different Dagu (its CA does not match the invite)`<br>`Check the coordinator address.` |
| A worker with a certificate meets a coordinator whose CA did not sign it | `<host>:<port> belongs to a different Dagu than the one this worker joined`<br>`Get a new command from "Add worker" to join it.` |
| The worker was removed | `This worker was removed from the coordinator`<br>`Get a new command from "Add worker" to add it again.` |
| The worker's certificate expired, and the worker has no `worker.invite` | `This worker's certificate expired`<br>`Get a new command from "Add worker" to add it again.` |
| Another worker uses the data directory | `Another worker uses this data directory`<br>`Give each worker its own data directory or volume.` |

A worker setting that stops the worker at start, such as an invalid label or a health check port in use, stops it before it enrolls, so it uses up no invite.

### Settings Each Process Needs

| Process | Settings |
|---------|----------|
| Coordinator | Built-in TLS, with no `peer.cert_file` and `peer.key_file`, and a `coordinator.host` that other hosts reach |
| Scheduler, Web UI/API process, or `start-all` that shares the coordinator's data directory | None with the default peer settings |
| Worker that joins with an invite | `worker.coordinators` and `worker.invite` |
| Worker that shares the coordinator's data directory | `worker.coordinators` |
| `dagu worker invite` | Run it on the coordinator host with its Dagu configuration, or configure another host as described in [Processes on Another Host](#processes-on-another-host) |
| Any other process on another host | `peer.ca_cert_file`, and `peer.token` by the [peer token rule](#peer-token), as in [Processes on Another Host](#processes-on-another-host) |

### Configuration Conflicts

A process whose settings contradict each other exits with code 1 at start and prints:

| Settings | Message |
|----------|---------|
| `worker.invite` with `peer.insecure: true` | `worker.invite needs TLS: remove peer.insecure: true` |
| `worker.invite` with `peer.cert_file`, `peer.key_file`, `peer.client_ca_file`, or `peer.skip_tls_verify: true` | `worker.invite needs the built-in CA: remove <setting> or the invite` |
| `worker.invite` with a `peer.ca_cert_file` of another CA | `peer.ca_cert_file is not the CA that worker.invite names: remove peer.ca_cert_file or use an invite from this CA` |
| `peer.ca_cert_file` or `peer.ca_key_file` with `peer.cert_file`, `peer.key_file`, or `peer.client_ca_file` | `use the built-in CA (peer.ca_cert_file, peer.ca_key_file) or your own certificates (peer.cert_file, peer.key_file, peer.client_ca_file), not both` |
| `peer.ca_cert_file` with `peer.skip_tls_verify: true` | `peer.skip_tls_verify turns off the check that peer.ca_cert_file makes: remove one` |
| `peer.ca_key_file` without `peer.ca_cert_file` on a coordinator | `peer.ca_key_file needs peer.ca_cert_file` |
| `peer.ca_cert_file` without `peer.ca_key_file` on a coordinator | `peer.ca_cert_file needs peer.ca_key_file on a coordinator` |
| A single-use invite with a data directory the worker cannot write | `a single-use invite needs a writable data directory: use a reusable invite, or make <path> writable` |

Each conflict involves a setting that is new in releases after 2.27.0, so no configuration that starts on 2.27.0 fails.

### Remove a Worker

Admins can select **Remove** for a worker with a `Certificate` connection and a certificate ID before removal begins. It revokes the certificate the workers list shows, and the coordinator keeps that worker out across restarts. A reusable invite stays valid. On a remote node, the list offers no **Remove**; open the Dagu UI of that node to use it.

- A certificate with no worker sending fresh heartbeats is revoked immediately. A connected worker gets no new tasks. With `finish`, Dagu revokes the certificate once its runs finish and at least 30 seconds have passed in `removing`. If all heartbeats for that certificate become stale, Dagu can revoke it sooner. The removal survives a coordinator restart.
- A new dispatch bound to a node being removed fails with `worker node "<node>" is being removed`. Runs the coordinator already accepted and queued stay queued.
- Once its certificate is revoked, the worker leaves the workers list.
- For a worker with running runs, the confirmation lists them and offers two choices:
  - **Remove after its runs finish**, the default: the runs end as usual before the certificate is revoked.
  - **Stop its runs and remove**: requests cancellation for runs on that worker certificate. Dagu revokes the certificate when the runs finish after the 30-second minimum, when the worker goes offline, or at the two-minute deadline, whichever comes first.
- While removal is pending, the worker shows `Removing (<n> runs left)`. On the local server, admins can select **Stop runs now** while runs remain.
- For a worker on a reusable invite that is still active, the confirmation says the invite still lets new workers join, a replacement for this one included, and offers **Also delete the invite**.
- For a worker in Kubernetes, the confirmation says that if a Deployment manages the pod, the pod keeps restarting until the Deployment is scaled down, and offers to delete a reusable invite, which a replacement pod could join with.
- Other coordinators apply a removal within 30 seconds.

A removed worker stops the runs it still holds and exits with code 1:

```text
Error: This worker was removed from the coordinator
  Get a new command from "Add worker" to add it again.
```

In Kubernetes, the next step reads `Scale its Deployment down to stop it, or get a new command from "Add worker" to add it again.`, and `kubectl describe pod` shows the message. A restart that reuses the revoked certificate exits with the same message. Use a new invite to enroll that worker again. A replacement worker can still join with an active reusable invite. Delete that invite to prevent further joins.

**Remove** applies only to workers that joined with an invite. A worker whose connection is `TLS` or `Plaintext`, such as a worker on the peer token or on its own certificates, has no **Remove**, since it would connect again at once. Stop it on its host, or change what the coordinator accepts from it, such as the peer token.

### REST API

Invite creation, listing, deletion, removal, and join readiness require the admin role, including for API keys. Developers, managers, and admins can list workers.

| Endpoint | Effect |
|----------|--------|
| `GET /api/v1/workers/join-readiness` | Returns `200` with `coordinators` and optional `lastInviteAddress`. Each entry includes `instanceId`, `host`, and `port`, plus `report` on success or `error` and, when available, `errorReason` on failure |
| `POST /api/v1/workers/invites` | Creates an invite. Body `{"reusable": false, "expiresIn": "24h", "address": "192.168.1.20:50055"}`, the body and every field are optional. Returns `201` with `id`, `invite`, and `expiresAt` when the invite expires. Invalid `address` or `expiresIn` returns `400`. Only this response contains the invite |
| `GET /api/v1/workers/invites` | Returns `200` with an `invites` array. Each item can contain `id`, `kind`, `createdBy`, `createdAt`, `expiresAt`, `useCount`, `lastUsedAt`, and `address` |
| `DELETE /api/v1/workers/invites/{inviteId}` | Deletes an invite. `204`, `400` for an invite ID that is not a UUID, or `404` when no invite has the ID |
| `POST /api/v1/workers/removals` | Removes a worker. Body `{"workerId": "<worker ID>", "certificateId": "<certificate ID>", "runs": "finish"}`. `workerId` and `certificateId` are required, and `certificateId` is the one `GET /api/v1/workers` shows. `runs` is `finish`, the default, or `stop`. Returns `200` with `{"state": "removing"}` or `{"state": "removed"}`. Invalid input returns `400`. An unknown worker ID returns `404` |
| `GET /api/v1/workers` | Returns `200` with `workers` and `errors`. `connection` and `environment` are present when reported. A certificate worker has `certificateId` and `inviteId`. `removing: true` appears during removal. The list omits revoked workers |

- `POST /api/v1/workers/invites` does not check whether the coordinator listens on loopback only, since automation may reach it through a tunnel. Invite creation requires built-in TLS.
- For invites, removals, and join readiness, `409` reports a conflict or an older coordinator. `503` reports coordinator unavailability, refusal of the server's credentials or transport, or a request to retry. These responses carry a stable `details.reason` value: `own_certificates`, `ca_unavailable`, `peer_token_missing`, `peer_token_mismatch`, `require_tls`, `coordinator_refused`, `coordinator_conflict`, `retry_later`, `older_coordinator`, `no_coordinator`, `peer_token_worker`, or `certificate_changed`.
- The server does not forward a create, delete, or removal to a remote node.
- Each create, delete, and removal writes an audit entry: `worker_invite_create`, `worker_invite_delete`, or `worker_remove`. No audit entry holds an invite.

## Fallback to h2c

A client on built-in TLS with `peer.insecure` unset falls back to h2c for a coordinator address when its TLS handshake fails on the network path: the connection closes or resets before the server's first TLS handshake message, or the server's first bytes are not a TLS record. A proxy or service mesh sidecar that expects plaintext gRPC can cause these failures. A path that drops the handshake until it times out causes no fallback.

- The client uses h2c for that address for 10 minutes. Its next call after that tries built-in TLS again.
- The processes on one host that use the same data directory share the window. Only the process that opens it logs the warning.
- A call that failed before it got a connection is retried once over h2c, so the fallback itself fails no call. A coordinator with [`coordinator.require_tls: true`](#require-tls) refuses that retry.
- A certificate that does not verify fails the call and causes no fallback.
- One case differs. The client uses h2c for an address for 10 minutes, with the reason `no TLS source`, when all three hold: no live service registry entry lists the address, such as a coordinator of another Dagu; `peer.insecure` is unset; and the CA certificate of the coordinator that shares the data directory is the client's only TLS source. That happens when the address's certificate does not chain to that CA.

A worker behind a proxy that expects plaintext gRPC logs these lines. The warning also names the address and the handshake error.

```text
Peer transport: built-in TLS (from the coordinator's data directory)
Built-in TLS failed on the network path; using h2c for 10 minutes
Peer transport to 127.0.0.1:50055: h2c (from tls failed on the network path)
```

To turn the fallback off, set `peer.insecure: false` on the client. A handshake that fails on the network path then fails the call.

## Require TLS

To refuse every h2c call except health checks, set this on the coordinator:

```yaml
coordinator:
  require_tls: true
```

It has no command-line flag. Set it in the config file or as `DAGU_COORDINATOR_REQUIRE_TLS`. The default is `false`. Before enabling this setting, move every client to TLS. Upgrade older clients that rely on h2c to use built-in TLS.

- The coordinator refuses each h2c call except the gRPC health check. With a working peer CA, it logs `Coordinator transport: built-in TLS only (from coordinator.require_tls)` at start.
- A refused client logs one line for the reason it uses h2c, once, until a call to that coordinator other than a health check succeeds. The same line is the error of the refused call.
- A Dagu release from before built-in TLS prints the coordinator's own message instead: `the coordinator requires TLS: upgrade this process, or remove peer.insecure: true`.
- A refusal ends a fallback window, so the client's next call tries built-in TLS again.
- A coordinator that cannot create or read its generated CA exits with code 1 at start instead of serving h2c.
- It has no effect on a coordinator with `peer.cert_file` and `peer.key_file`, which serves no h2c.

| Why the client uses h2c | Line |
|-------------------------|------|
| `peer.insecure: true` | `The coordinator requires TLS. Remove peer.insecure: true.` |
| No TLS source | `The coordinator requires TLS. Set peer.ca_cert_file to the coordinator's CA certificate.` |
| A [fallback](#fallback-to-h2c) after TLS failed on the network path | `The coordinator requires TLS. Let the network path to it pass TLS.` |

Before you set it, check **System Status** and each process's start line. An empty caller list on **System Status** does not show that every client uses TLS, since it covers only the last 10 minutes and leaves out health checks and workers' own calls.

## Plaintext Connections on System Status

**System Status** shows which processes call the coordinator over h2c, and why:

- **Workers**: each worker's `Connection` column shows `Certificate` for a worker that presents a client certificate the peer CA signed, such as one that joined with an [invite](#add-workers-with-invites), `TLS` for other TLS connections, or `Plaintext · <reason>` with the change to make below it. `Plaintext` links to this page. A worker whose heartbeat record a coordinator from before built-in TLS wrote shows `Connection not reported`. A list too narrow for the column shows the same line under the worker ID.
- **Coordinator Service**: under each coordinator, **Plaintext calls in the last 10 minutes** lists the hosts that called it over h2c in that time, other than health checks and a worker's own calls, with the reason and the time of the last call. The calls come from a scheduler, a Web UI/API process, a CLI command, or `dagu worker --check`.

| Shown | Cause | Change |
|-------|-------|--------|
| `Plaintext · peer.insecure: true in its config` | The process sets `peer.insecure: true`. | Remove `peer.insecure: true`. |
| `Plaintext · no TLS source` | The client has no usable CA for this coordinator address. | For a worker, restart it with an [invite](#add-workers-with-invites). For another process, set [`peer.ca_cert_file`](#processes-on-another-host). |
| `Plaintext · TLS failed on the network path` | Its handshake failed on the network path, and it [fell back](#fallback-to-h2c). | Let the path pass TLS, such as a proxy that passes TCP through. |
| `Plaintext · older version` | The call reported no recognized h2c reason. | Upgrade the client if it predates built-in TLS. |

## Check Worker Connections

Run `dagu worker --check` on the worker host, with the worker's configuration:

```bash
dagu worker --check --worker.coordinators=coordinator.example.com:50055
```

It prints any [ignored-setting](#ignored-settings) warnings and the start line, then for each address in `worker.coordinators`:

- `Transport`: what the worker picks for the address and why, and an open h2c window with its end and the handshake error that opened it
- `Reachable`: whether the address answers, directly or through the HTTPS proxy that the environment names
- `Handshake`: none over h2c, or the names the server certificate covers and the CA it chains to. A failure names each problem in plain words.
- `Credential`: the client certificate the worker would send, and where its peer token comes from. It never prints the token.
- `Coordinator answered`: the gRPC health result and, if it reports `SERVING`, the result of a `GetWorkers` call with the worker's configured credentials

It never registers a worker or takes a task. It reads h2c fallback windows but never opens or ends one; a line about a fallback describes what the worker would do. It exits with code 0 when every coordinator passes, and with code 1 otherwise. Without `worker.coordinators`, it checks the live coordinators in the service registry of its data directory, then exits with code 1, since a worker does not start without `worker.coordinators`.

An excerpt of the output for a worker that shares the coordinator's data directory:

```text
$ dagu worker --check --worker.coordinators=127.0.0.1:50055
Peer transport: built-in TLS (from the coordinator's data directory)
Coordinator 127.0.0.1:50055
  Transport: built-in TLS (from the coordinator's data directory)
  Reachable: yes
  Handshake: TLS
    Certificate covers: DNS:coordinator.dagu.invalid, DNS:dagu-host
    Certificate chains to: Dagu peer CA
  Coordinator answered: serving, and it accepted the call
Every coordinator passed the check
```

An excerpt for the same worker behind a proxy that expects plaintext gRPC:

```text
Coordinator 127.0.0.1:50055
  Transport: built-in TLS (from the coordinator's data directory)
  Reachable: yes
  Handshake: failed, read tcp 127.0.0.1:56262->127.0.0.1:50055: read: connection reset by peer
    Address dialed: 127.0.0.1:50055
    The worker falls back to h2c (from tls failed on the network path) for 10 minutes
  Coordinator answered: serving, and it accepted the call
```

A worker with your own CA, against a certificate that does not name the dialed address:

```text
$ dagu worker --check --worker.coordinators=127.0.0.1:50055 --peer.insecure=false --peer.client-ca-file=ca.crt
Peer transport: TLS (from peer.insecure: false)
Coordinator 127.0.0.1:50055
  Transport: TLS (from peer.insecure: false)
  Reachable: yes
  Handshake: failed, the certificate does not cover 127.0.0.1
    Address dialed: 127.0.0.1:50055
    Certificate covers: DNS:coordinator.example.com
    Certificate chains to: Example CA
Error: 1 of 1 coordinators did not pass the check
```

With `worker.invite` set, a successful TLS handshake shows `Invite pin: matches the coordinator's CA`. When the check uses a worker certificate, `Credential` shows its certificate ID and invite ID. The check uses the credential the worker would start with, and runs beside a running worker. Before the worker enrolls, its credential reads `the invite of worker.invite, which only enrollment uses; no peer token`, and the check reads the health of the coordinator only, answering `serving; the worker enrolls with its invite when it starts`. A check that finds a revoked certificate before the worker learns of its removal:

```text
$ dagu worker --check --worker.coordinators=coord.example.com:50055 --worker.invite=dagu1.<pin>.<secret>
Peer transport: built-in TLS (from worker certificate)
Coordinator coord.example.com:50055
  Transport: built-in TLS (from worker certificate)
  Reachable: yes
  Handshake: TLS
    Certificate covers: DNS:coordinator.dagu.invalid
    Certificate chains to: Dagu peer CA
  Invite pin: matches the coordinator's CA
  Credential: worker certificate 6c1f..., from invite 3f0c...; no peer token
  Coordinator answered: This worker was removed from the coordinator
  Get a new command from "Add worker" to add it again.
Error: 1 of 1 coordinators did not pass the check
```

A worker the coordinator accepts gets `serving, and it accepted the worker certificate`. If the coordinator refuses the old certificate and the worker can enroll with a different invite, the check can pass with `this worker was removed from the coordinator; it enrolls again with worker.invite when it starts`. A coordinator of another Dagu fails the handshake, as in `Handshake: failed, coord.example.com:50055 belongs to a different Dagu (its CA does not match the invite)`. For a worker whose certificate expired, the check uses `worker.invite`, as for a worker that has not enrolled yet. Without `worker.invite`, it exits with code 1 and `This worker's certificate expired` before it calls a coordinator.

If the worker cannot open a connection, it prints `Cannot reach coordinator at <host>:<port>` and what to check. If the connection opens but the gRPC health check times out, `Coordinator answered` reports the timeout. A call that `coordinator.require_tls` refuses gets the line for its reason from [Require TLS](#require-tls).

## Start Lines and Warnings

### Start Line

The scheduler, the Web UI/API process, a worker, and `start-all` log one line at start, at level info, for the transport they use to call the coordinator. CLI commands and run processes log it at level debug. A scheduler, a Web UI/API process, or `start-all` with `coordinator.enabled: false` calls no coordinator, so it logs no start line and no [ignored-setting](#ignored-settings) warning. A process uses the first row that matches.

| Configuration | Start line |
|---------------|------------|
| `peer.insecure: true` | `Peer transport: h2c (from peer.insecure: true)` |
| `peer.insecure: false` with `peer.cert_file`, `peer.key_file`, `peer.client_ca_file`, or `peer.skip_tls_verify: true` | `Peer transport: TLS (from peer.insecure: false)` |
| `peer.ca_cert_file` | `Peer transport: built-in TLS (from peer.ca_cert_file)` |
| The process can read the CA certificate of a coordinator that shares its data directory | `Peer transport: built-in TLS (from the coordinator's data directory)` |
| `peer.insecure` unset and no TLS source | `Peer transport: h2c (from no TLS source)` |

`peer.insecure: false` with none of these settings and no TLS source exits with code 1 at start with `TLS enabled but no certificates provided`.

When the transport to one coordinator address differs from the start line, the process logs `Peer transport to <host>:<port>: <transport> (from <source>)` each time it changes.

The coordinator logs what it serves:

| Coordinator | Line |
|-------------|------|
| Generated CA, with `coordinator.require_tls: false` | `Coordinator transport: built-in TLS and h2c (from the generated CA)` |
| `peer.ca_cert_file` and `peer.ca_key_file`, with `coordinator.require_tls: false` | `Coordinator transport: built-in TLS and h2c (from peer.ca_cert_file)` |
| A working peer CA, with `coordinator.require_tls: true` | `Coordinator transport: built-in TLS only (from coordinator.require_tls)` |
| `peer.cert_file` and `peer.key_file` | `Coordinator transport: TLS (from peer.cert_file)` |
| A generated CA it cannot create or read, with `coordinator.require_tls: false` | `Coordinator transport: h2c (from no peer CA)` |

A supplied CA that is not a valid CA certificate, or whose key does not match it, exits with code 1 at start, naming the files. So does a generated CA that cannot be created or read under `coordinator.require_tls: true`.

### Ignored Settings

A TLS setting that the chosen transport does not use has no effect. The process logs one warning per such setting, with its value and the change that would use it:

```text
Peer TLS setting ignored: peer.client_ca_file (ca.crt) has no effect while peer.insecure is not false; set peer.insecure: false to use it
Peer TLS setting ignored: peer.ca_cert_file (ca.crt) has no effect while peer.insecure is true; remove peer.insecure: true to use it
```

On a client, `peer.cert_file`, `peer.key_file`, and `peer.client_ca_file` select TLS only with `peer.insecure: false`. A coordinator uses these settings for serving when both `peer.cert_file` and `peer.key_file` are set. `peer.insecure` controls outgoing calls only. A standalone coordinator skips client-side warnings.

### Start Checks of Your Own Certificates

A coordinator with `peer.cert_file` and `peer.key_file` checks them at start:

- A key that does not match the certificate exits with code 1, naming both files.
- `Coordinator certificate does not name the advertised address`: the certificate does not cover `coordinator.advertise`. When that is unset, the check uses the detected host name, or `coordinator.host` when no host name is detected. Add the address to the certificate, or set `coordinator.advertise` to a name it covers.
- `Coordinator certificate expires within 14 days`, or `Coordinator certificate has expired`.
- `Peer certificate does not allow client authentication`: a process that serves and calls with the same certificate while `peer.insecure: false` and `peer.client_ca_file` are set, such as `start-all`. Local runs work, and dispatching runs to workers fails until the certificate allows client authentication.

The three warnings do not stop the process.

## Certificate Requirements

This section and the next two apply to your own certificates, set with `peer.cert_file` and `peer.key_file`. A coordinator with its own certificates serves TLS only, with no h2c and no built-in TLS.

Before switching to your own certificates, clear `peer.ca_cert_file` and `peer.ca_key_file` on each process you migrate.

The coordinator certificate must be valid for the address clients dial. Built-in TLS needs no name for that address.

For example, if workers use:

```bash
dagu worker --worker.coordinators=dagu-coordinator.default.svc.cluster.local:50055
```

then the coordinator server certificate should include `dagu-coordinator.default.svc.cluster.local` in its subject alternative names.

If workers dial an IP address, include that IP address as an IP subject alternative name. If workers dial a DNS name, include that DNS name as a DNS subject alternative name.

Use certificates from your organization PKI, a Kubernetes operator that issues certificates, a private CA, or another certificate workflow that fits your environment. For production, avoid `peer.skip_tls_verify`; it disables coordinator certificate verification on the client side.

## Server TLS

Server TLS encrypts coordinator gRPC traffic and lets clients verify the coordinator identity.

On the coordinator:

```yaml
peer:
  cert_file: /etc/dagu/tls/coordinator.crt
  key_file: /etc/dagu/tls/coordinator.key
```

Equivalent flags:

```bash
dagu coordinator \
  --coordinator.host=0.0.0.0 \
  --coordinator.advertise=coordinator.example.com \
  --peer.cert-file=/etc/dagu/tls/coordinator.crt \
  --peer.key-file=/etc/dagu/tls/coordinator.key
```

The coordinator serves TLS from these files whatever `peer.insecure` says, since `peer.insecure` sets only how a process calls a coordinator. `start-all` also calls its own coordinator. For server-only TLS with `start-all`, set `peer.insecure: false`, use a coordinator certificate trusted by the system roots, and leave `peer.client_ca_file` unset. For mutual TLS with `start-all`, set `peer.insecure: false` and `peer.client_ca_file`: it presents `peer.cert_file` to its own coordinator and verifies the coordinator against `peer.client_ca_file`, so the certificate must verify against `peer.client_ca_file` and allow client authentication.

On each worker or other coordinator client:

```yaml
peer:
  insecure: false
  client_ca_file: /etc/dagu/tls/ca.crt
```

Equivalent flags:

```bash
dagu worker \
  --worker.coordinators=coordinator.example.com:50055 \
  --peer.insecure=false \
  --peer.client-ca-file=/etc/dagu/tls/ca.crt
```

`client_ca_file` has different roles depending on the process:

- On the coordinator, it is the CA used to verify client certificates. Setting it enables mTLS.
- On clients, `peer.client_ca_file` adds trusted CA certificates to the system roots.

## Mutual TLS

Mutual TLS requires the coordinator to verify client certificates and requires clients to verify the coordinator certificate.

On the coordinator:

```yaml
peer:
  cert_file: /etc/dagu/tls/coordinator.crt
  key_file: /etc/dagu/tls/coordinator.key
  client_ca_file: /etc/dagu/tls/client-ca.crt
```

Equivalent flags:

```bash
dagu coordinator \
  --coordinator.host=0.0.0.0 \
  --coordinator.advertise=coordinator.example.com \
  --peer.cert-file=/etc/dagu/tls/coordinator.crt \
  --peer.key-file=/etc/dagu/tls/coordinator.key \
  --peer.client-ca-file=/etc/dagu/tls/client-ca.crt
```

On each worker:

```yaml
peer:
  insecure: false
  cert_file: /etc/dagu/tls/worker.crt
  key_file: /etc/dagu/tls/worker.key
  client_ca_file: /etc/dagu/tls/server-ca.crt
```

Equivalent flags:

```bash
dagu worker \
  --worker.coordinators=coordinator.example.com:50055 \
  --peer.insecure=false \
  --peer.cert-file=/etc/dagu/tls/worker.crt \
  --peer.key-file=/etc/dagu/tls/worker.key \
  --peer.client-ca-file=/etc/dagu/tls/server-ca.crt
```

The server CA and client CA can be the same CA if one CA issues both coordinator and client certificates.

## Peer Token

`peer.token` and `coordinator.require_token` require a Dagu release after 2.27.0. The processes that call the coordinator, such as workers, the scheduler, and the Web UI/API process, send a peer token, and the coordinator checks it:

- For regular calls, an eligible built-in TLS client certificate is accepted before any token check.
- Regular calls may omit the token when `coordinator.require_token` is `false`.
- When the coordinator checks a token, it must match if `peer.token` is explicitly set or the call requires a token.
- Token-only calls always require a valid token.

With the token the coordinator generates, processes that share the coordinator's data directory need no setup.

To choose the token yourself, give the coordinator and every process that calls it the same `peer.token`:

```yaml
peer:
  token: "<a long random string>"
```

To require the peer token or an eligible built-in TLS client certificate for regular coordinator calls, set this on the coordinator:

```yaml
coordinator:
  require_token: true
```

`coordinator.require_token` defaults to `false`. The peer token works with or without TLS. On built-in TLS, an eligible client certificate chains to the peer CA. Token-only calls require a valid peer token. On built-in TLS, make these calls on a connection without a worker certificate.

## Kubernetes

Chart 2.0.10 removes `peer.insecure: true` from its distributed defaults, and chart 2.0.11 defaults to Dagu 2.28.1. With chart 2.0.10, set `image.tag` to a Dagu release after 2.27.0 to use built-in TLS. The coordinator, scheduler, and Web UI/API pods share the data volume, so they use built-in TLS with no setting. Worker pods do not share it, so they use h2c until they get an invite through `worker.inviteSecret` or a peer CA through `peer.existingCASecret`. The [chart README](https://github.com/dagucloud/dagu/blob/main/charts/dagu/README.md#peer-tls) covers this, the peer token, and workers outside the cluster. Chart 2.0.9 still sets `peer.insecure: true` in distributed mode, even with a newer Dagu image.

### Worker Pods on TLS

With chart 2.0.12 or later, give the worker pods a reusable invite. The coordinator keeps its CA, and each worker pod gets its own worker certificate. Create the invite in the Web UI/API pod, which shares the coordinator's data volume. These commands assume the release name `dagu`:

```bash
kubectl --namespace dagu exec deploy/dagu-ui -- \
  dagu worker invite --config /etc/dagu/dagu.yaml --reusable \
  --address dagu-coordinator:50055
```

The invite is the line after `Invite (reusable, ...)`. Store it in a Secret under the key `invite`, then name the Secret in the chart values:

```bash
kubectl --namespace dagu create secret generic dagu-worker-invite \
  --from-literal=invite='<the invite>'
```

```yaml
worker:
  inviteSecret: dagu-worker-invite
```

Every worker pool uses the invite. A new worker pod starts with an empty data volume, so it enrolls with the invite at each start; a single-use invite works for one pod only. Workers on an invite never fall back to h2c, so a sidecar proxy in their path must pass TLS through. **Delete** under [Invites](#invites) stops new pods from joining, and pods that joined keep their certificates. The chart refuses `worker.inviteSecret` when `extraEnv` sets your own certificate files or `DAGU_WORKER_INVITE`, or sets `DAGU_PEER_INSECURE` or `DAGU_PEER_SKIP_TLS_VERIFY` to true.

To use a CA you provide instead, create a Secret with the keys `ca.crt` and `ca.key`, then name it in the chart values. Replace the example file paths with the CA certificate and key paths printed by `dagu peer init`.

```bash
dagu peer init --out /path/to/peer
kubectl --namespace dagu create secret generic dagu-peer-ca \
  --from-file=ca.crt='/path/to/ca-certificate.pem' \
  --from-file=ca.key='/path/to/ca-private-key.pem'
```

```yaml
peer:
  existingCASecret: dagu-peer-ca
```

The coordinator pods then use this CA as their peer CA, and the scheduler, UI, and worker pods use its certificate as `peer.ca_cert_file`. Until the coordinator restarts with the Secret's CA, pods that already use it fail their coordinator calls.

### Workers Outside the Cluster

Before exposing the coordinator port, set `DAGU_COORDINATOR_REQUIRE_TOKEN` to `"true"` through `extraEnv` and give the chart pods the same `DAGU_PEER_TOKEN` from your Kubernetes Secret. Then set the coordinator Service to `LoadBalancer` or `NodePort`:

```yaml
coordinator:
  service:
    type: LoadBalancer
    annotations: {}
```

Route worker traffic through the coordinator Service. Configure the load balancer for TCP passthrough.

Then add each outside worker from **Add worker**: answer that the workers run outside the cluster, and enter the load balancer's address, or a node's address and the assigned node port. The worker joins with an invite and needs no CA file or peer token.

To connect an outside worker using a peer token, set `peer.token` to the same value, point `peer.ca_cert_file` to the peer CA certificate, and set `peer.insecure: false`.

### Your Own Certificates in Kubernetes

To switch to your own certificates, clear `peer.existingCASecret`. The chart refuses to render certificate settings in `extraEnv` while it is set. Then provide the files through Kubernetes Secrets and set the corresponding `peer` config or `DAGU_PEER_*` environment variables for each component.

For mTLS:

- coordinator pods need the coordinator certificate, coordinator key, and client CA
- worker pods need a client certificate, client key, and server CA
- scheduler and Web UI/API pods need client-side peer settings if they dispatch through the coordinator

## Environment Variables

The peer TLS and token settings can also be configured with environment variables:

| Config key | Environment variable |
|------------|----------------------|
| `peer.insecure` | `DAGU_PEER_INSECURE` |
| `peer.cert_file` | `DAGU_PEER_CERT_FILE` |
| `peer.key_file` | `DAGU_PEER_KEY_FILE` |
| `peer.client_ca_file` | `DAGU_PEER_CLIENT_CA_FILE` |
| `peer.ca_cert_file` | `DAGU_PEER_CA_CERT_FILE` |
| `peer.ca_key_file` | `DAGU_PEER_CA_KEY_FILE` |
| `peer.skip_tls_verify` | `DAGU_PEER_SKIP_TLS_VERIFY` |
| `peer.token` | `DAGU_PEER_TOKEN` |
| `worker.invite` | `DAGU_WORKER_INVITE` |
| `coordinator.require_token` | `DAGU_COORDINATOR_REQUIRE_TOKEN` |
| `coordinator.require_tls` | `DAGU_COORDINATOR_REQUIRE_TLS` |

## Troubleshooting

### TLS Client Cannot Connect

Run [`dagu worker --check`](#check-worker-connections) on the client host. It names the transport, the handshake result, and what the coordinator answered.

Check the coordinator's `Coordinator transport:` line at start. The coordinator serves TLS from your certificates only when both `peer.cert_file` and `peer.key_file` are set, and then serves no h2c. Without them it serves built-in TLS, and h2c unless `coordinator.require_tls: true`. On clients, `peer.client_ca_file` adds trusted CA certificates to the system roots. For built-in TLS, configure the coordinator's peer CA first. Remove the client's own-certificate settings and `peer.skip_tls_verify: true`, then set [`peer.ca_cert_file`](#processes-on-another-host), and `peer.token` by the [peer token rule](#peer-token). Remove any `peer.insecure: true` setting. If you already have the coordinator's peer CA certificate, reuse it.

A coordinator with `coordinator.require_tls: false` that cannot create or read its generated CA logs a warning and serves h2c only.

### A Worker Does Not Join

Run [`dagu worker --check`](#check-worker-connections) on the worker host with the same invite. The worker's own message names the cause and the next step, as the table in [The Worker](#the-worker) lists. A single-use invite that a worker used is used up; get a new command from **Add worker**, or use a reusable invite for several hosts.

### Clients Fall Back to Plaintext

A warning that names a coordinator address and a handshake error means the network path did not carry TLS, and the client uses h2c for 10 minutes. Let the path carry TLS, such as a proxy that passes TCP through, or, if the coordinator accepts h2c, set `peer.insecure: true` to stay on h2c. See [Fallback to h2c](#fallback-to-h2c).

### Calls Refused With "The coordinator requires TLS"

The coordinator has `coordinator.require_tls: true`, and the client uses h2c. The rest of the line names the change for the client's reason, as the table in [Require TLS](#require-tls) shows: remove `peer.insecure: true`, set `peer.ca_cert_file`, or let the network path pass TLS. A client on Dagu 2.27.0 or earlier prints the coordinator's message instead; upgrade it.

### Certificate Name Mismatch

With built-in TLS, the client verifies the certificate against the peer CA and checks `coordinator.dagu.invalid`, whatever address it dials, so the dialed address never causes a name mismatch.

With your own certificates, the certificate must cover the dialed address. Check the address in `worker.coordinators` and `coordinator.advertise`, then use a certificate with the correct DNS or IP subject alternative name, or change workers to dial an address already covered by the certificate.

### mTLS Clients Are Rejected

This applies to a coordinator on its own certificates. If it sets `peer.client_ca_file`, it requires and verifies client certificates. Each client must provide a certificate and key signed by a CA trusted by the coordinator.

### Self-Signed Certificates

For self-signed or private CA certificates, prefer setting `peer.client_ca_file` on clients to the CA that signed the coordinator certificate.

`peer.skip_tls_verify` is only for temporary testing. It disables server certificate verification on the client side and should not be used for production coordinator traffic.

`peer.skip_tls_verify: true` selects TLS only with `peer.insecure: false`. With both, the client uses TLS with no other TLS file, as Dagu 2.27.0 already did.

## See Also

- [Distributed Networking](/server-admin/distributed/networking) - Coordinator and worker reachability
- [Worker Deployment](/server-admin/distributed/workers/shared-nothing) - Distributed worker setup
- [TLS/HTTPS Configuration](/server-admin/authentication/tls) - Web UI/API HTTPS
- [Configuration Reference](/server-admin/reference) - Full `peer` configuration reference
