---
description: Find out why a worker does not connect, joins with an error, or uses plaintext, with dagu worker --check, a table of symptoms, and every message.
---

# Troubleshoot Worker Connections

## Start With the Check {#check-worker-connections}

Run this on the worker machine, with the settings of the worker:

```bash
dagu worker --check --worker.coordinators=dagu.internal:50055
```

```text
Peer transport: built-in TLS (from worker certificate)
Coordinator dagu.internal:50055
  Transport: built-in TLS (from worker certificate)
  Reachable: yes
  Handshake: TLS
    Certificate covers: DNS:coordinator.dagu.invalid
    Certificate chains to: Dagu peer CA
  Credential: worker certificate 6c1f..., from invite 3f0c...; no peer token
  Coordinator answered: serving, and it accepted the call
Every coordinator passed the check
```

The first line that is wrong tells where to look:

| Line | If it is wrong |
| --- | --- |
| **Reachable** | The address, a firewall, or `coordinator.host`. See [Network Setup](./networking). |
| **Transport** says `h2c` | The worker has no certificate or CA, so it uses [plaintext](#plaintext-connections-on-system-status) |
| **Handshake** | A proxy on the path breaks TLS, or the certificate does not match |
| **Credential**, **Coordinator answered** | The coordinator refuses the worker. The line says why. |

The check is safe beside a running worker: it takes no task and uses up no invite. It exits with `0` when every coordinator passes, and with `1` otherwise.

## Find Your Symptom {#troubleshooting}

### The Worker Does Not Join

| Message | What to do |
| --- | --- |
| `Cannot reach coordinator at <address>` | Check that `coordinator.host` is not `127.0.0.1`, that the name resolves on the worker machine, and that the port is open |
| `The invite is invalid, expired, or already used` | [Create a new invite](./workers/add-and-remove). A single-use invite works for one worker. |
| `<address> belongs to a different Dagu` | The address leads to another server, or the coordinator lost its data directory and made a new CA. Correct the address, or create a new invite. |
| `... serves TLS with its own certificates` | Invites need Dagu's CA. Connect the worker with [your certificates](./certificates#your-own-certificates). |
| `... does not serve built-in TLS` | The coordinator could not create or read its CA. Its log at start says why. |
| `This worker was removed from the coordinator` | [Add it again](./workers/add-and-remove) |
| `This worker's certificate expired` | It was stopped for more than 90 days. Add it again. |
| `Another worker uses this data directory` | Give each worker a data directory or volume of its own |

### The Worker Joined, but Something Fails

| Symptom | What to do |
| --- | --- |
| Status, logs, or acknowledgments fail | The worker cannot reach `coordinator.advertise`. Advertise an address that [every worker reaches](./networking#two-settings-decide-the-route). |
| Runs stay queued, and the scheduler logs `name resolver error: produced zero addresses` | The scheduler's host cannot resolve `coordinator.advertise`. Make the name resolve there, as with `hostAliases` in a pod. |
| `error reading server preface: EOF` through Tailscale | `tailscale serve` runs in HTTP or HTTPS mode. Use `--tcp`. |
| `The coordinator's address did not answer with TLS` | A proxy on the path breaks TLS. See [When TLS Fails](#when-tls-fails). |
| `... it answers without namespaces ...` | The coordinator runs an older Dagu version than the worker, which takes no task from it. Upgrade the coordinator to the worker's version. |
| The badge `Plaintext` on **System Status** | See [Plaintext Connections](#plaintext-connections-on-system-status) |
| `The coordinator requires TLS` | See [The Coordinator Requires TLS](#requires-tls) |
| `the coordinator requires a peer token`, or `the peer token does not match` | Set the coordinator's token as [`peer.token`](./transport-security#peer-token) |
| The certificate does not cover the address | Only [your own certificates](./certificates#certificate-requirements) can cause this. The certificate must name the address in `worker.coordinators`. |
| Mutual TLS clients are refused | Each client needs a certificate that the coordinator's `peer.client_ca_file` signed |

## Plaintext Connections {#plaintext-connections-on-system-status}

**System Status** shows who calls the coordinator without TLS:

- **Workers:** a badge `Plaintext`. Click the worker to see the reason. The connection of the others reads `Certificate` when they joined with an invite, or `TLS`.
- **Other processes:** **Plaintext calls in the last 10 minutes**, under **Coordinator Service**.

| Reason | What to do |
| --- | --- |
| `peer.insecure: true in its config` | Remove the setting |
| `no TLS source` | For a worker, restart it with an [invite](./workers/add-and-remove). For another process, [give it the CA](./certificates#processes-on-another-host). |
| `TLS failed on the network path` | A v2 client changed to plaintext because a proxy breaks TLS. Let the proxy pass TCP through before you upgrade the client. |
| `older version` | Upgrade the client |

`Connection not reported` on a worker means that an older coordinator wrote its heartbeat. Upgrade the coordinator.

### When TLS Fails {#when-tls-fails}

<a id="fallback-to-h2c"></a>

TLS that a setting, an invite, or the data directory selects never becomes plaintext. A call fails when the coordinator's certificate does not verify, when a certificate file does not load, or when the path does not pass TLS. Some proxies and service mesh sidecars expect plaintext gRPC and cause the last one. The process then logs:

```text
The coordinator's address did not answer with TLS. If a proxy on the way passes only plaintext, let it pass TLS, or set peer.insecure: true to use plaintext.
```

With `peer.insecure: false` and [your own certificates](./certificates#your-own-certificates), only `dagu worker --check` prints this line.

::: details A coordinator of another Dagu
A process that shares one coordinator's data directory can call another coordinator that is not registered there, such as a laptop that runs its own `dagu start-all` and calls a team's coordinator. With `peer.insecure` unset and no other TLS setting, it cannot verify that coordinator.

- When the address answers without TLS, or with a certificate of another CA, the client uses plaintext HTTP/2 (h2c) for 10 minutes with the reason `no TLS source`, and then tries TLS again. No call fails.
- Processes on one host with the same data directory share the 10 minutes.
- To use TLS there, [give the process the CA](./certificates#processes-on-another-host). To refuse plaintext, set `peer.insecure: false`.
:::

### The Coordinator Requires TLS {#requires-tls}

With `coordinator.require_tls: true`, a plaintext client is refused. Its log names the change:

| Log line | Why the client used plaintext |
| --- | --- |
| `... Remove peer.insecure: true.` | The setting turns TLS off |
| `... Set peer.ca_cert_file to the coordinator's CA certificate.` | It has no CA to verify the coordinator with |

## Log Lines and Messages {#start-lines-and-warnings}

Each process logs at start how it connects. Look here for the exact line.

::: details What a client logs
The scheduler, the UI, workers, and `start-all` log this at level info, and CLI commands at level debug. The first row that applies wins:

| Configuration | Line |
| --- | --- |
| `peer.insecure: true` | `Peer transport: h2c (from peer.insecure: true)` |
| A worker with an invite | `Peer transport: built-in TLS (from worker.invite)`, and `(from worker certificate)` once it joined |
| `peer.insecure: false` with your own certificate settings | `Peer transport: TLS (from peer.insecure: false)` |
| `peer.ca_cert_file` | `Peer transport: built-in TLS (from peer.ca_cert_file)` |
| Shares the coordinator's data directory | `Peer transport: built-in TLS (from the coordinator's data directory)` |
| `peer.cert_file`, `peer.key_file`, or `peer.client_ca_file` | `Peer transport: TLS (from peer TLS files)` |
| None of these | `Peer transport: h2c (from no TLS source)` |

- When the transport to one address changes, the process logs `Peer transport to <address>: <transport> (from <source>)`.
- `peer.insecure: false` without any TLS source stops the process with `TLS enabled but no certificates provided`.
- With `coordinator.enabled: false`, a process calls no coordinator and logs nothing.
:::

::: details What the coordinator logs
| Coordinator | Line |
| --- | --- |
| Dagu's CA | `Coordinator transport: built-in TLS and h2c (from the generated CA)` |
| `peer.ca_cert_file` and `peer.ca_key_file` | `Coordinator transport: built-in TLS and h2c (from peer.ca_cert_file)` |
| `coordinator.require_tls: true` | `Coordinator transport: built-in TLS only (from coordinator.require_tls)` |
| Your own certificates | `Coordinator transport: TLS (from peer.cert_file)` |
| A CA that it cannot create or read | `Coordinator transport: h2c (from no peer CA)` |

A supplied CA that is not valid, or whose key does not match, stops the coordinator at start. The error names the files.
:::

::: details Settings that conflict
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
| A single-use invite with a data directory that the worker cannot write | `a single-use invite needs a writable data directory: use a reusable invite, or make <path> writable` |

A worker that stops for a setting stops before it joins, so its invite stays unused.
:::

::: details Settings that have no effect
A process logs a warning for a TLS setting that it does not use, with the change that would use it:

```text
Peer TLS setting ignored: peer.client_ca_file (ca.crt) has no effect while peer.insecure is true; remove peer.insecure: true to use it
```

- On a client, `peer.insecure: true` turns off every other TLS setting. `peer.skip_tls_verify` alone counts only with `peer.insecure: false`. [Which Calls Use the Files](./certificates#which-calls-use-the-files) covers certificate files.
- `peer.insecure` is for outgoing calls only. A coordinator serves with `peer.cert_file` and `peer.key_file` whenever both are set.
:::

::: details More results of the check
A proxy that expects plaintext gRPC:

```text
  Handshake: failed, read tcp 127.0.0.1:56262->127.0.0.1:50055: read: connection reset by peer
    Address dialed: 127.0.0.1:50055
  The coordinator's address did not answer with TLS. If a proxy on the way passes only plaintext, let it pass TLS, or set peer.insecure: true to use plaintext.
Error: 1 of 1 coordinators did not pass the check
```

Your own certificate, which does not name the dialed address:

```text
  Handshake: failed, the certificate does not cover 127.0.0.1
    Address dialed: 127.0.0.1:50055
    Certificate covers: DNS:coordinator.example.com
    Certificate chains to: Example CA
Error: 1 of 1 coordinators did not pass the check
```

A worker that was removed:

```text
  Coordinator answered: This worker was removed from the coordinator
  Get a new command from "Add worker" to add it again.
Error: 1 of 1 coordinators did not pass the check
```

A worker that has not joined yet reads `serving; the worker enrolls with its invite when it starts`. Without `worker.coordinators`, the check takes the coordinators that share its data directory, and exits with `1`, since a worker does not start without this setting.
:::

## Related Pages

- [Network Setup](./networking): routes and addresses
- [Transport Security](./transport-security): what is encrypted, and how to refuse plaintext
- [Worker Health and Settings](./workers/): badges, heartbeats, and outages
