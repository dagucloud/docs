---
description: Secure coordinator gRPC with built-in TLS and worker invites, require TLS and a peer token, or use certificates from your own PKI.
---

# Distributed Transport Security

Workers, the scheduler, and the Web UI call the coordinator over gRPC for tasks, status, logs, artifacts, and DAG state. The secure setup is built-in TLS with worker invites: the coordinator proves itself with a certificate from its own CA, and each worker proves itself with a certificate of its own.

This page covers that gRPC traffic, set by the `peer` and `coordinator` settings. For the Web UI and API, see [TLS/HTTPS](/server-admin/authentication/tls). `dagu server --tunnel` and the HTTP health ports are not covered here either.

::: info Version
Built-in TLS, invites, `peer.token`, `coordinator.require_tls`, and `coordinator.require_token` need Dagu 2.28.0 or later on the coordinator and its clients.
:::

## Secure Setup

```mermaid
flowchart LR
  W["Worker on another host"] -->|mutual TLS| C["Coordinator with peer CA"]
  S["start-all, scheduler, Web UI"] -->|TLS| C
```

| Process | How it gets TLS | Settings |
| --- | --- | --- |
| `start-all`, or a scheduler or Web UI that shares the coordinator's data directory | Reads the coordinator's CA from the data directory | None |
| Worker on another host | Joins with an [invite](#add-workers-with-invites) and receives its own worker certificate | `worker.coordinators`, `worker.invite` |
| Worker pods from the Helm chart | A reusable invite in a Secret | `worker.inviteSecret`. See [Worker Pods on TLS](#worker-pods-on-tls) |
| Any other process on another host, such as a CLI or a separate scheduler | The coordinator's CA certificate | `peer.ca_cert_file` and `peer.token`. See [Processes on Another Host](#processes-on-another-host) |

Once every client uses TLS, close the plaintext paths:

1. On **System Status**, check that every worker's connection reads `Certificate` or `TLS`, and that no coordinator lists [plaintext calls](#plaintext-connections-on-system-status).
2. Set [`coordinator.require_tls: true`](#require-tls) on the coordinator, so it refuses plaintext calls.
3. Set [`coordinator.require_token: true`](#peer-token), so every call must carry a worker certificate or the peer token.

Leave `peer.insecure` unset. It exists for the plaintext and fallback cases below.

## Built-in TLS

A coordinator without `peer.cert_file` and `peer.key_file` runs a peer CA. It generates the CA on its first start and reuses it after that, unless you supply one with `peer.ca_cert_file` and `peer.ca_key_file`. At each start, it issues itself a server certificate from that CA.

- **Any address works.** Clients check the name `coordinator.dagu.invalid`, not the address they dial, so an IP address, a DNS name, an SSH forward, or a TCP load balancer all verify.
- **One port.** The coordinator serves built-in TLS and plaintext HTTP/2 (h2c) on `coordinator.port`, until you set `coordinator.require_tls`.
- **TLS 1.3** is required. The generated CA has no expiry date.
- **Same data directory, no setting.** A process that shares the coordinator's data directory uses built-in TLS while it can read the CA certificate and the service registry lists the address as built-in TLS.
- **SNI** carries the dialed host name, so a TLS passthrough proxy can route several coordinators by name. A client that dials an IP address sends none.

Each process logs its transport at start. With the defaults, `start-all` logs:

```text
Coordinator transport: built-in TLS and h2c (from the generated CA)
Peer transport: built-in TLS (from the coordinator's data directory)
```

[Start Lines and Warnings](#start-lines-and-warnings) lists every line.

## Add Workers With Invites

An invite is one string that lets a worker on another host join. The worker checks the coordinator against the CA the invite names, receives its own worker certificate, and from then on connects over mutual TLS. It needs no CA file and no peer token.

```mermaid
sequenceDiagram
  participant A as Admin
  participant C as Coordinator
  participant W as Worker host
  A->>C: Add worker
  C-->>A: Invite and start command
  A->>W: Run the command
  W->>C: Enroll with the invite
  C-->>W: Worker certificate, valid 90 days
  W->>C: Poll and report over mutual TLS
```

The coordinator must serve built-in TLS and listen on an address other hosts reach. `coordinator.host` defaults to `127.0.0.1`: set it to `0.0.0.0` or another reachable address, publish `coordinator.port` when the coordinator runs in a container, and open the port on the path. **Add worker** and `dagu worker invite` check both, and print the change to make for each coordinator that is not ready.

### From System Status

1. As an admin, open **System Status** on the local server and click **Add worker** in the **Workers** section.
2. The dialog checks each coordinator and lists the change each one needs. After you restart the coordinator, click **Check again**.
3. Enter the address workers dial, as `host:port`. In Kubernetes, the dialog first asks whether the workers run inside or outside the cluster.
4. Pick a tab, click **Create invite**, and run the command on the worker host:

   | Tab | Invite | Command |
   | --- | --- | --- |
   | Linux | Single use, or reusable on request | `dagu worker` with `--worker.coordinators`, `--worker.labels`, and `--worker.invite` |
   | Docker | Single use, or reusable on request | `docker run` with a named volume and `DAGU_WORKER_INVITE`. Each further worker on one host needs its own volume. |
   | Kubernetes | Reusable | A Secret `dagu-worker-invite-<id>` and a Deployment `dagu-worker-<id>` with an `emptyDir` data directory |

5. The dialog waits for the worker and shows its ID and labels. After 60 seconds without it, the dialog lists the usual causes and suggests [`dagu worker --check`](#check-worker-connections).

The invite appears only in this dialog. Closing the dialog keeps the invite valid.

### From the CLI

Run `dagu worker invite` on the coordinator's host, as the coordinator's user with its `DAGU_HOME`, so it finds the coordinator in the service registry. On another host, set `worker.coordinators` and the coordinator's `peer.token`:

```text
$ dagu worker invite --address 192.168.1.20:50055
Invite (single use, expires 2026-11-29T07:48:19Z):
  dagu1.<pin>.<secret>
Run on the worker host:
  dagu worker --worker.coordinators=192.168.1.20:50055 --worker.invite=dagu1.<pin>.<secret>
```

- `--address` is required. It is the `host:port` workers dial, and it goes into the printed command.
- `--reusable` creates an invite for any number of workers. `--expires` sets a lifetime such as `72h`.
- While a coordinator is not ready, the command prints the change to make, creates no invite, and exits with code 1.

An agent on the server's MCP endpoint can do the same with `dagu_execute` `action: add_worker`. See [MCP Tools](/mcp/tools#adding-a-worker).

### The Address Rule

The address is `host:port`:

- A host name, a dotted IPv4 address, or a bracketed IPv6 address without a zone. Host name labels have 1 to 63 letters, digits, underscores, or hyphens, and the name is at most 253 characters with no trailing dot.
- A decimal port from 1 to 65535.
- Not `localhost`, a container ID, an invite string, or an unspecified, loopback, link-local, multicast, or broadcast IP address.

The REST API's optional `address` field also accepts loopback addresses, for workers that connect through a tunnel.

### Invites

| Kind | Joins | Default expiry | Ends |
| --- | --- | --- | --- |
| Single use | One worker | 24 hours | At first use, at expiry, or when deleted |
| Reusable | Any number of workers | None | At expiry, if set, or when deleted |

- An invite names no address, label, or worker ID. Those go into the command.
- **Invites**, below the workers list on **System Status**, shows each invite's kind, address, creator, times, use count, and state: `Active`, `Used`, or `Expired`. Ended invites stay listed for 7 days.
- **Delete** stops new workers from joining. Workers that already joined keep their certificates.

### The Worker

The worker reads the invite from `worker.invite`, `--worker.invite`, or `DAGU_WORKER_INVITE`. `dagu config --values` masks it.

- **First start:** it logs `Peer transport: built-in TLS (from worker.invite)`, checks that the coordinator's CA matches the invite, and enrolls.
- **Restarts** reuse its certificate and leave the invite unused. A single-use invite therefore needs a writable data directory; a worker without one can use a reusable invite and enroll at each start.
- **Renewal:** the certificate is valid for 90 days, and the running worker renews it well before then. A worker stopped for longer than 90 days enrolls again with `worker.invite`, which a used single-use invite cannot do.
- **One data directory per worker.** A second worker on the same directory waits up to 30 seconds, then exits with code 1.
- **No fallback.** It never falls back to h2c and sends no peer token once it holds its certificate.
- **Status:** **System Status** shows its connection as `Certificate`.
- **Readiness:** besides `GET /health`, it serves `GET /ready` on `worker.health_port`, which answers `503` until the first successful heartbeat and `200` after. The Helm chart's readiness probe uses `/ready`.

A setting that stops the worker at start, such as an invalid label or a health port in use, stops it before it enrolls, so the invite stays unused.

::: details Messages when a worker cannot join
| Case | Message |
| --- | --- |
| The address does not answer | `Cannot reach coordinator at <host>:<port>` |
| The invite is not accepted | `The invite is invalid, expired, or already used` |
| The coordinator uses its own certificates | `Coordinator at <host>:<port> serves TLS with its own certificates, so this worker cannot join it with an invite` |
| The coordinator does not serve built-in TLS | `Coordinator at <host>:<port> does not serve built-in TLS, so this worker cannot join it` |
| The coordinator's CA does not match the invite | `<host>:<port> belongs to a different Dagu (its CA does not match the invite)` |
| A worker with a certificate meets a coordinator whose CA did not sign it | `<host>:<port> belongs to a different Dagu than the one this worker joined` |
| The worker was removed | `This worker was removed from the coordinator` |
| The certificate expired and there is no `worker.invite` | `This worker's certificate expired` |
| Another worker uses the data directory | `Another worker uses this data directory` |

Each message is followed by the next step, such as `Get a new command from "Add worker" to add it again.`
:::

::: details Settings that conflict with an invite or the peer CA
A process with these settings exits with code 1 at start:

| Settings | Message |
| --- | --- |
| `worker.invite` with `peer.insecure: true` | `worker.invite needs TLS: remove peer.insecure: true` |
| `worker.invite` with `peer.cert_file`, `peer.key_file`, `peer.client_ca_file`, or `peer.skip_tls_verify: true` | `worker.invite needs the built-in CA: remove <setting> or the invite` |
| `worker.invite` with a `peer.ca_cert_file` of another CA | `peer.ca_cert_file is not the CA that worker.invite names: remove peer.ca_cert_file or use an invite from this CA` |
| `peer.ca_cert_file` or `peer.ca_key_file` with `peer.cert_file`, `peer.key_file`, or `peer.client_ca_file` | `use the built-in CA (peer.ca_cert_file, peer.ca_key_file) or your own certificates (peer.cert_file, peer.key_file, peer.client_ca_file), not both` |
| `peer.ca_cert_file` with `peer.skip_tls_verify: true` | `peer.skip_tls_verify turns off the check that peer.ca_cert_file makes: remove one` |
| `peer.ca_key_file` without `peer.ca_cert_file` on a coordinator | `peer.ca_key_file needs peer.ca_cert_file` |
| `peer.ca_cert_file` without `peer.ca_key_file` on a coordinator | `peer.ca_cert_file needs peer.ca_key_file on a coordinator` |
| A single-use invite with a data directory the worker cannot write | `a single-use invite needs a writable data directory: use a reusable invite, or make <path> writable` |
:::

### Remove a Worker

**Remove** in the workers list revokes a worker's certificate. It is available to admins for workers whose connection is `Certificate`, on the local server only. The coordinator keeps the worker out across restarts, and other coordinators apply the removal within 30 seconds.

- A worker with no fresh heartbeats is revoked at once. A connected worker gets no new tasks.
- For a worker with running runs, choose **Remove after its runs finish**, the default, or **Stop its runs and remove**. Revocation waits at least 30 seconds; with **Stop its runs and remove**, it happens at the latest after two minutes.
- While removal is pending, the worker shows `Removing (<n> runs left)`, and **Stop runs now** cancels the rest.
- A reusable invite stays valid, so a replacement can join with it. The confirmation offers **Also delete the invite**. In Kubernetes, scale down the Deployment too, or the pod keeps restarting.
- A new dispatch bound to a node being removed fails with `worker node "<node>" is being removed`.

A removed worker stops the runs it still holds and exits with code 1:

```text
Error: This worker was removed from the coordinator
  Get a new command from "Add worker" to add it again.
```

Workers on `TLS` or `Plaintext` connections have no **Remove**, since they would connect again at once. Stop them on their host, or change what the coordinator accepts, such as the peer token.

### REST API

Invites, removal, and join readiness need the admin role, API keys included. Developers, managers, and admins can list workers.

| Endpoint | Effect |
| --- | --- |
| `GET /api/v1/workers/join-readiness` | Readiness of each coordinator, and the last address used for an invite |
| `POST /api/v1/workers/invites` | Creates an invite. Optional body: `{"reusable": false, "expiresIn": "24h", "address": "192.168.1.20:50055"}`. Returns `201` with `id`, `invite`, and `expiresAt`. Only this response contains the invite. |
| `GET /api/v1/workers/invites` | Lists invites |
| `DELETE /api/v1/workers/invites/{inviteId}` | Deletes an invite: `204`, or `404` when no invite has the ID |
| `POST /api/v1/workers/removals` | Removes a worker. Body: `{"workerId": "<worker ID>", "certificateId": "<certificate ID>", "runs": "finish"}`, with `runs` set to `finish` or `stop`. Returns `{"state": "removing"}` or `{"state": "removed"}`. |
| `GET /api/v1/workers` | Lists workers with `connection`, and `certificateId` and `inviteId` for certificate workers. Revoked workers are left out. |

- Creating an invite through the API does not check whether the coordinator listens on loopback only, since automation may reach it through a tunnel.
- `409` reports a conflict or an older coordinator, and `503` an unavailable coordinator or a refused credential. Both carry `details.reason`, such as `own_certificates`, `peer_token_mismatch`, `require_tls`, or `no_coordinator`.
- The server does not forward these calls to a remote node.
- Creates, deletes, and removals write the audit entries `worker_invite_create`, `worker_invite_delete`, and `worker_remove`. No entry holds an invite.

## Processes on Another Host

Invites are for workers. Any other process that does not share the coordinator's data directory, such as a separate scheduler or a CLI on another host, needs the coordinator's CA certificate and the peer token. A worker that joins without an invite needs the same.

1. On each process you move, remove `peer.cert_file`, `peer.key_file`, `peer.client_ca_file`, and `peer.skip_tls_verify: true`, which conflict with the peer CA. Remove `peer.insecure: true` from every process that calls a coordinator.
2. Get a CA. Reuse the coordinator's peer CA certificate if you have it. Otherwise create one, which also keeps one CA across several coordinators:

   ```bash
   dagu peer init --out /etc/dagu/peer
   ```

   It writes the CA certificate, the CA key, and a peer token, and prints their paths. If any file exists, it writes nothing and exits with code 1.

3. On each coordinator, or `start-all`, use absolute paths:

   ```yaml
   peer:
     ca_cert_file: /etc/dagu/peer/ca.crt
     ca_key_file: /etc/dagu/peer/ca.key
     token: "<the generated token>"
   ```

4. On each process on another host, copy the CA certificate and set the same token:

   ```yaml
   peer:
     ca_cert_file: /etc/dagu/peer/ca.crt
     token: "<the generated token>"
   ```

The process logs `Peer transport: built-in TLS (from peer.ca_cert_file)` and verifies every coordinator against that certificate. It never uses h2c, also [when TLS fails](#when-tls-fails).

- The certificate must be a CA certificate that may sign certificates, and the key must match it. Only the coordinator reads `peer.ca_key_file`.
- Processes that share the coordinator's data directory keep working with no setting.
- `peer.ca_cert_file` also takes `DAGU_PEER_CA_CERT_FILE`, or `--peer.ca-cert-file` on `dagu worker`.

::: warning
Use this CA only for Dagu peers. For regular calls, built-in TLS accepts a client certificate the CA signed in place of the peer token.
:::

## Require TLS

To refuse every plaintext call except health checks, set this on the coordinator:

```yaml
coordinator:
  require_tls: true
```

It has no command-line flag; `DAGU_COORDINATOR_REQUIRE_TLS=true` also works. The coordinator logs `Coordinator transport: built-in TLS only (from coordinator.require_tls)`. Move every client to TLS first.

A refused client logs one line that names the change to make:

| Why the client uses h2c | Line |
| --- | --- |
| `peer.insecure: true` | `The coordinator requires TLS. Remove peer.insecure: true.` |
| No TLS source | `The coordinator requires TLS. Set peer.ca_cert_file to the coordinator's CA certificate.` |

- With this setting, a coordinator that cannot create or read its generated CA exits at start instead of serving h2c.
- A coordinator on its own certificates serves no h2c, so the setting changes nothing there.
- The plaintext caller list on **System Status** covers only the last 10 minutes and leaves out health checks and workers' own calls. Also check each process's start line.

## Peer Token

The scheduler, the Web UI, workers without a certificate, and CLI commands send a peer token with each call:

- With the generated token, processes that share the coordinator's data directory need no setup.
- To choose the token yourself, give the coordinator and every process that calls it the same value:

  ```yaml
  peer:
    token: "<a long random string>"
  ```

- To require the token, or a worker certificate from the peer CA, on every regular call, set this on the coordinator:

  ```yaml
  coordinator:
    require_token: true
  ```

`coordinator.require_token` defaults to `false`. Then regular calls may omit the token, but a token that is sent must match when the coordinator sets `peer.token` explicitly. Calls that only a token authorizes, such as creating an invite, always need a valid token, on a connection without a worker certificate. The token works with or without TLS.

## Plaintext Connections on System Status

**System Status** shows which processes call the coordinator over h2c, and why:

- **Workers:** the `Connection` column shows `Certificate` for a worker with a certificate from the peer CA, `TLS` for other TLS connections, or `Plaintext · <reason>` with the change to make. `Connection not reported` means a coordinator from before 2.28.0 wrote the worker's heartbeat.
- **Coordinator Service:** **Plaintext calls in the last 10 minutes** lists other hosts that called over h2c, such as a scheduler, a Web UI, a CLI command, or `dagu worker --check`.

| Shown | Cause | Change |
| --- | --- | --- |
| `Plaintext · peer.insecure: true in its config` | The process sets `peer.insecure: true` | Remove it |
| `Plaintext · no TLS source` | The client has no usable CA for this address | For a worker, restart it with an [invite](#add-workers-with-invites). For another process, set [`peer.ca_cert_file`](#processes-on-another-host). |
| `Plaintext · TLS failed on the network path` | A v2 client fell back to h2c because the handshake failed on the way | Let the path pass TLS, such as a proxy that passes TCP through, before you upgrade the client |
| `Plaintext · older version` | The call reported no h2c reason | Upgrade the client |

## When TLS Fails

TLS that a setting or the data directory selects never becomes plaintext. A call fails when the coordinator's certificate does not verify, when a certificate file does not load, or when the network path does not pass TLS. A proxy or service mesh sidecar that expects plaintext gRPC causes the last one, and the process logs:

```text
The coordinator's address did not answer with TLS. If a proxy on the way passes only plaintext, let it pass TLS, or set peer.insecure: true to use plaintext.
```

With `peer.insecure: false` and your own certificates, only [`dagu worker --check`](#check-worker-connections) prints this line.

::: info Changed in v3.0
A v2 client uses h2c for 10 minutes when the network path breaks the TLS handshake, unless `peer.insecure: false` is set. See [Upgrade to v3.0](/server-admin/upgrade-to-v3#settle-what-you-can).
:::

::: details A coordinator of another Dagu
A process that shares one coordinator's data directory can call another coordinator that is not registered there, such as a laptop that runs its own `dagu start-all` and calls a team's coordinator. With `peer.insecure` unset and no other TLS setting, it cannot verify that coordinator. When the address answers without TLS, or with a certificate of another CA, the client uses h2c for 10 minutes with the reason `no TLS source`, then tries TLS again. No call fails. Processes on one host with the same data directory share the window. Set `peer.ca_cert_file` to use TLS there, or `peer.insecure: false` to refuse h2c.
:::

## Check Worker Connections

Run `dagu worker --check` on the worker host, with the worker's configuration:

```bash
dagu worker --check --worker.coordinators=coordinator.example.com:50055
```

For each coordinator address, it reports:

- **Transport:** what the worker picks and why, including an open [h2c window](#when-tls-fails)
- **Reachable:** whether the address answers, directly or through the environment's HTTPS proxy
- **Handshake:** the names the server certificate covers and the CA it chains to, or what failed
- **Credential:** the client certificate and the source of the peer token, never the token itself
- **Coordinator answered:** the gRPC health result and whether the coordinator accepted the worker's credentials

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

It never registers a worker, takes a task, or changes an h2c window, so it is safe beside a running worker. It exits with code 0 when every coordinator passes and 1 otherwise. A coordinator older than v3.0 fails the check, because the worker takes no task from it:

```text
  Coordinator answered: serving, but the worker takes no task from it: it answers without namespaces, as it runs a Dagu version older than this worker's; upgrade it to the worker's version
Error: 1 of 1 coordinators did not pass the check
```

::: details More examples
Behind a proxy that expects plaintext gRPC:

```text
Coordinator 127.0.0.1:50055
  Transport: built-in TLS (from peer.ca_cert_file)
  Reachable: yes
  Handshake: failed, read tcp 127.0.0.1:56262->127.0.0.1:50055: read: connection reset by peer
    Address dialed: 127.0.0.1:50055
  The coordinator's address did not answer with TLS. If a proxy on the way passes only plaintext, let it pass TLS, or set peer.insecure: true to use plaintext.
Error: 1 of 1 coordinators did not pass the check
```

Your own CA, with a certificate that does not name the dialed address:

```text
$ dagu worker --check --worker.coordinators=127.0.0.1:50055 --peer.client-ca-file=ca.crt
Peer transport: TLS (from peer TLS files)
Coordinator 127.0.0.1:50055
  Transport: TLS (from peer TLS files)
  Reachable: yes
  Handshake: failed, the certificate does not cover 127.0.0.1
    Address dialed: 127.0.0.1:50055
    Certificate covers: DNS:coordinator.example.com
    Certificate chains to: Example CA
Error: 1 of 1 coordinators did not pass the check
```

A worker whose certificate was revoked:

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

Before a worker enrolls, the check reads only the coordinator's health and answers `serving; the worker enrolls with its invite when it starts`. Without `worker.coordinators`, it checks the coordinators in the service registry of its data directory, then exits with code 1, since a worker does not start without that setting.
:::

## Start Lines and Warnings

The scheduler, the Web UI, workers, and `start-all` log their transport at start, at level info. CLI commands log it at level debug. A process with `coordinator.enabled: false` calls no coordinator and logs nothing. The first matching row applies:

| Configuration | Start line |
| --- | --- |
| `peer.insecure: true` | `Peer transport: h2c (from peer.insecure: true)` |
| `peer.insecure: false` with `peer.cert_file`, `peer.key_file`, `peer.client_ca_file`, or `peer.skip_tls_verify: true` | `Peer transport: TLS (from peer.insecure: false)` |
| `peer.ca_cert_file` | `Peer transport: built-in TLS (from peer.ca_cert_file)` |
| Can read the CA of a coordinator in the same data directory | `Peer transport: built-in TLS (from the coordinator's data directory)` |
| `peer.cert_file`, `peer.key_file`, or `peer.client_ca_file` | `Peer transport: TLS (from peer TLS files)` |
| `peer.insecure` unset and no TLS source | `Peer transport: h2c (from no TLS source)` |

`peer.insecure: false` with no TLS setting and no TLS source exits at start with `TLS enabled but no certificates provided`. When the transport to one address changes, the process logs `Peer transport to <host>:<port>: <transport> (from <source>)`.

The coordinator logs what it serves:

| Coordinator | Line |
| --- | --- |
| Generated CA | `Coordinator transport: built-in TLS and h2c (from the generated CA)` |
| `peer.ca_cert_file` and `peer.ca_key_file` | `Coordinator transport: built-in TLS and h2c (from peer.ca_cert_file)` |
| A peer CA with `coordinator.require_tls: true` | `Coordinator transport: built-in TLS only (from coordinator.require_tls)` |
| `peer.cert_file` and `peer.key_file` | `Coordinator transport: TLS (from peer.cert_file)` |
| A generated CA it cannot create or read | `Coordinator transport: h2c (from no peer CA)` |

A supplied CA that is not valid, or whose key does not match, stops the coordinator at start and names the files.

### Ignored Settings

A TLS setting the chosen transport does not use has no effect, and the process logs a warning with the change that would use it:

```text
Peer TLS setting ignored: peer.client_ca_file (ca.crt) has no effect while peer.insecure is true; remove peer.insecure: true to use it
Peer TLS setting ignored: peer.ca_cert_file (ca.crt) has no effect while peer.insecure is true; remove peer.insecure: true to use it
```

On a client, `peer.cert_file`, `peer.key_file`, and `peer.client_ca_file` select TLS unless `peer.insecure` is `true`. `peer.cert_file` and `peer.key_file` work only together. A client that shares the data directory of a coordinator with built-in TLS uses built-in TLS for the address that coordinator registered and the files for every other address, unless `peer.insecure` is `false`. A coordinator serves from `peer.cert_file` and `peer.key_file` when both are set. `peer.insecure` affects outgoing calls only.

## Your Own Certificates

Use certificates from your own PKI when policy requires them. A coordinator with `peer.cert_file` and `peer.key_file` serves TLS only: no h2c, no built-in TLS, and no invites. Before you switch, clear `peer.ca_cert_file` and `peer.ca_key_file` on each process.

### Certificate Requirements

The coordinator certificate must cover the address clients dial, as a DNS or IP subject alternative name. If workers use `dagu-coordinator.default.svc.cluster.local:50055`, the certificate must include `dagu-coordinator.default.svc.cluster.local`.

At start, the coordinator checks its certificate:

- A key that does not match the certificate stops it.
- It warns `Coordinator certificate does not name the advertised address` when the certificate does not cover `coordinator.advertise`, or the detected host name when that is unset.
- It warns `Coordinator certificate expires within 14 days`, or `Coordinator certificate has expired`.
- It warns `Peer certificate does not allow client authentication` when a process such as `start-all` serves and calls with the same certificate under mutual TLS. Dispatch to workers then fails until the certificate allows client authentication.

### Server TLS

The coordinator presents a certificate, and clients verify it. On the coordinator:

```yaml
peer:
  cert_file: /etc/dagu/tls/coordinator.crt
  key_file: /etc/dagu/tls/coordinator.key
```

On each worker or other client:

```yaml
peer:
  client_ca_file: /etc/dagu/tls/ca.crt
```

On a client, `client_ca_file` adds the CA to the system roots. The flags are `--peer.cert-file`, `--peer.key-file`, and `--peer.client-ca-file`.

`start-all` also calls its own coordinator. For server TLS there, use a certificate the system roots trust, and leave `peer.client_ca_file` unset.

### Mutual TLS

The coordinator also verifies a certificate from each client. On the coordinator, add the CA that signs client certificates:

```yaml
peer:
  cert_file: /etc/dagu/tls/coordinator.crt
  key_file: /etc/dagu/tls/coordinator.key
  client_ca_file: /etc/dagu/tls/client-ca.crt
```

On each worker:

```yaml
peer:
  cert_file: /etc/dagu/tls/worker.crt
  key_file: /etc/dagu/tls/worker.key
  client_ca_file: /etc/dagu/tls/server-ca.crt
```

- On the coordinator, `client_ca_file` verifies client certificates and turns on mutual TLS. On a client, it verifies the coordinator.
- One CA can issue both the coordinator and client certificates.
- With `start-all`, set `peer.client_ca_file`. It presents `peer.cert_file` to its own coordinator, so that certificate must verify against `peer.client_ca_file` and allow client authentication.

## Kubernetes

In the Helm chart's distributed mode, the coordinator, scheduler, and Web UI pods share the data volume, so they use built-in TLS with no setting. Worker pods use h2c until they get an invite or the peer CA. The [chart README](https://github.com/dagucloud/dagu/blob/main/charts/dagu/README.md#peer-tls) has the full reference.

### Worker Pods on TLS

Give worker pods a reusable invite (chart 2.0.12 or later). Each pod receives its own worker certificate. Create the invite in the Web UI pod, which shares the coordinator's volume; these commands assume the release name `dagu`:

```bash
kubectl --namespace dagu exec deploy/dagu-ui -- \
  dagu worker invite --config /etc/dagu/dagu.yaml --reusable \
  --address dagu-coordinator:50055
```

Store the invite, the line after `Invite (reusable, ...)`, in a Secret under the key `invite`, and name the Secret in the values:

```bash
kubectl --namespace dagu create secret generic dagu-worker-invite \
  --from-literal=invite='<the invite>'
```

```yaml
worker:
  inviteSecret: dagu-worker-invite
```

- Every worker pool uses the invite. A new pod starts with an empty data volume and enrolls at each start, so a single-use invite works for one pod only.
- Pods on an invite never fall back to h2c, so a sidecar proxy in their path must pass TLS through.
- **Delete** under [Invites](#invites) stops new pods from joining.
- The chart refuses `worker.inviteSecret` when `extraEnv` sets your own certificate files or `DAGU_WORKER_INVITE`, or sets `DAGU_PEER_INSECURE` or `DAGU_PEER_SKIP_TLS_VERIFY` to true.

To use a CA you provide instead, put it in a Secret with the keys `ca.crt` and `ca.key`:

```bash
dagu peer init --out ./peer
kubectl --namespace dagu create secret generic dagu-peer-ca \
  --from-file=ca.crt=./peer/ca.crt \
  --from-file=ca.key=./peer/ca.key
```

```yaml
peer:
  existingCASecret: dagu-peer-ca
```

The coordinator pods use it as their peer CA, and the other pods use its certificate as `peer.ca_cert_file`. Until the coordinator restarts with it, pods already on it fail their coordinator calls.

### Workers Outside the Cluster

1. Set `DAGU_COORDINATOR_REQUIRE_TOKEN` to `"true"` through `extraEnv`, and give the chart's pods the same `DAGU_PEER_TOKEN` from a Secret.
2. Expose the coordinator Service with TCP passthrough:

   ```yaml
   coordinator:
     service:
       type: LoadBalancer
   ```

3. Add each worker from **Add worker**: choose **Outside the cluster** and enter the load balancer's address, or a node's address and the assigned node port.

A worker that uses the peer token instead of an invite needs the same `peer.token`, and `peer.ca_cert_file` set to the peer CA certificate.

### Your Own Certificates in Kubernetes

Clear `peer.existingCASecret` first; the chart refuses certificate settings in `extraEnv` while it is set. Mount the files from Secrets and set the `peer` settings or `DAGU_PEER_*` variables per component:

- Coordinator pods: the coordinator certificate, its key, and the client CA
- Worker pods: a client certificate, its key, and the server CA
- Scheduler and Web UI pods: the client-side settings, since they dispatch through the coordinator

## Environment Variables

| Config key | Environment variable |
| --- | --- |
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

| Symptom | Check |
| --- | --- |
| A client cannot connect | Run [`dagu worker --check`](#check-worker-connections) on its host, and read the coordinator's `Coordinator transport:` line |
| A worker does not join | Run `dagu worker --check` with the same invite. A used single-use invite cannot join another worker. |
| `The coordinator's address did not answer with TLS` | The path does not carry TLS. See [When TLS Fails](#when-tls-fails). |
| Calls fail with `The coordinator requires TLS` | The rest of the line names the change. See [Require TLS](#require-tls). |
| Certificate name mismatch | Only your own certificates can cause it. The certificate must cover the address in `worker.coordinators`. |
| Mutual TLS clients are rejected | Each client needs a certificate signed by the coordinator's `peer.client_ca_file` |

`peer.skip_tls_verify` turns off verification of the coordinator's certificate. Without a certificate file, it selects TLS only with `peer.insecure: false`. Keep it out of production; set `peer.client_ca_file` to the CA that signed the coordinator certificate instead.
