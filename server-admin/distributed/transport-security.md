---
description: What Dagu encrypts between the server and its workers by default, and the steps that close every plaintext path before production.
---

# Transport Security

Dagu encrypts the connection to a worker that joined with an invite, and both sides prove who they are. You need no certificate of your own for this.

Tasks, logs, artifacts, and resolved secrets travel over this connection, and it decides what runs on which machine. Protect it like the server itself.

This page is about the gRPC connection to the coordinator. For the UI and the API, see [TLS/HTTPS](/server-admin/authentication/tls).

## What Is Protected {#secure-setup}

```mermaid
flowchart LR
  W["Worker with an invite"] -->|mutual TLS| C["Coordinator"]
  S["start-all, scheduler, UI"] -->|TLS| C
  O["Worker without an invite, CLI on another host"] -.->|plaintext until you set it up| C
```

| Who connects to the coordinator | By default | What to do |
| --- | --- | --- |
| `start-all`, or a scheduler or UI that shares its data directory | TLS | Nothing |
| A worker that joined with an invite | Mutual TLS, with a certificate of its own | Nothing |
| A worker without an invite | Plaintext | [Add it again with an invite](./workers/add-and-remove) |
| Worker pods of the Helm chart | Plaintext | [Give the chart an invite](/server-admin/deployment/kubernetes#worker-tls) |
| A scheduler, UI, or CLI on another host | Plaintext | [Give it the coordinator's CA](./certificates#processes-on-another-host) |

## Before Production {#before-production}

1. **Find what still uses plaintext.** On **System Status**, no worker may have the badge `Plaintext`, and **Coordinator Service** may list no **Plaintext calls in the last 10 minutes**. [Plaintext Connections](./troubleshooting#plaintext-connections-on-system-status) names the change for each.
2. **Refuse plaintext and unknown callers.** Set both on the coordinator, and restart it:

   ```yaml
   # config.yaml on the server
   coordinator:
     require_tls: true
     require_token: true
   ```

3. **Check the result.** The coordinator logs `Coordinator transport: built-in TLS only (from coordinator.require_tls)`, and **System Status** still lists every worker.

Also open port `50055` only to the networks of your workers, and leave `peer.insecure` unset.

### Require TLS {#require-tls}

`coordinator.require_tls: true` refuses every plaintext call except health checks. Move every client to TLS first: the list on **System Status** covers only the last 10 minutes, so also check a CLI or a scheduler that calls less often.

- `DAGU_COORDINATOR_REQUIRE_TLS=true` does the same. There is no flag.
- On a coordinator with [your own certificates](./certificates#your-own-certificates), it changes nothing: that one never serves plaintext.
- A coordinator that cannot create or read its CA then exits at start, instead of serving plaintext.
- A refused client logs [the change to make](./troubleshooting#requires-tls).

### Require a Token {#peer-token}

`coordinator.require_token: true` refuses every regular call that carries neither the peer token nor a worker certificate. Without it, such a call may omit the token.

- **Workers with an invite** need no token. Their certificate counts.
- **Processes that share the coordinator's data directory** find the generated token there.
- **Processes on another host** need the token of the coordinator as [`peer.token`](./certificates#processes-on-another-host).

To choose the token yourself, set the same `peer.token` on the coordinator and on every process that calls it. The coordinator then refuses a wrong token, also without `require_token`.

Calls that only a token authorizes, such as creating an invite, always need it, and a worker certificate does not replace it. The token works with and without TLS.

## How Built-in TLS Works {#built-in-tls}

At its first start, the coordinator makes a certificate authority (CA) of its own and keeps it in its data directory. It issues its own server certificate from this CA at each start, and a certificate to each worker that joins.

- **Any address works.** Clients check a fixed name, `coordinator.dagu.invalid`, and not the address that they dial. An IP address, a DNS name, an SSH forward, and a TCP load balancer all verify.
- **One port** serves TLS and plaintext until you set `require_tls`. TLS is always version 1.3.
- **Keep the data directory.** A coordinator that starts with an empty one makes a new CA, and every worker has to join again. The CA has no expiry date.
- **TLS never becomes plaintext.** When TLS fails, the call fails. See [When TLS Fails](./troubleshooting#when-tls-fails).
- **Proxies must pass TCP through.** The TLS server name (SNI) is the host name that the client dials, so a passthrough proxy can route several coordinators by name. A client that dials an IP address sends none.

A process on the same host finds the CA in the shared data directory, together with the registry entry that says that the coordinator serves TLS.

To use a CA or certificates of your own, see [Certificates](./certificates).

## Related Pages

<a id="add-workers-with-invites"></a><a id="from-system-status"></a><a id="from-the-cli"></a><a id="the-address-rule"></a><a id="invites"></a><a id="the-worker"></a><a id="remove-a-worker"></a>

- [Add and Remove Workers](./workers/add-and-remove): invites, joining, removal, and the address format

<a id="processes-on-another-host"></a><a id="your-own-certificates"></a><a id="certificate-requirements"></a><a id="server-tls"></a><a id="mutual-tls"></a>

- [Certificates](./certificates): processes on another host, and certificates from your own PKI

<a id="plaintext-connections-on-system-status"></a><a id="fallback-to-h2c"></a><a id="check-worker-connections"></a><a id="start-lines-and-warnings"></a><a id="ignored-settings"></a><a id="troubleshooting"></a>

- [Troubleshooting](./troubleshooting): `dagu worker --check`, plaintext connections, and messages

<a id="kubernetes"></a><a id="worker-pods-on-tls"></a><a id="workers-outside-the-cluster"></a><a id="your-own-certificates-in-kubernetes"></a>

- [Worker TLS on Kubernetes](/server-admin/deployment/kubernetes#worker-tls): the Helm chart, and workers outside the cluster

<a id="environment-variables"></a><a id="rest-api"></a>

- [Configuration Reference](/server-admin/reference#peer-connections) and [Worker endpoints](/web-ui/api#worker-endpoints) of the REST API
