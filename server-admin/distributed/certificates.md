---
description: Connect a scheduler, UI, or CLI on another host with the coordinator's CA, or replace Dagu's certificates with those of your own PKI.
---

# Certificates

Most installations need no certificate files. `start-all` and workers with an [invite](./workers/add-and-remove) get theirs from Dagu. You need this page to:

| Task | Use |
| --- | --- |
| Run a scheduler, UI, or CLI on another host than the coordinator | [Dagu's CA](#processes-on-another-host) |
| Use the same CA for several coordinators | [A shared CA](#shared-ca) |
| Follow a policy that requires certificates from your own PKI | [Your own certificates](#your-own-certificates) |

Dagu's CA and your own certificates exclude each other. A process with settings of both does not start.

## Connect Another Host With Dagu's CA {#processes-on-another-host}

A process that does not share the coordinator's data directory needs two things from it: the CA certificate, to verify the coordinator, and the peer token, to identify itself.

1. Copy the CA certificate from the coordinator's data directory to the other host, for example to `/etc/dagu/peer-ca.crt`. The file is `coordinator/peer-ca.crt` in [`paths.data_dir`](/server-admin/reference#paths).
2. On the other host, name the file, and set the token that `coordinator/peer-token` in the same directory holds:

   ```yaml
   # config.yaml on the other host
   peer:
     ca_cert_file: /etc/dagu/peer-ca.crt
     token: "<content of peer-token>"
   ```

3. Start the process. It logs `Peer transport: built-in TLS (from peer.ca_cert_file)`.

The coordinator needs no change. If it sets `peer.token` itself, use that value instead of the file.

The process then calls every coordinator over TLS. It never changes to plaintext, not even [when TLS fails](./troubleshooting#when-tls-fails).

A worker can connect this way too, also with the flag `--peer.ca-cert-file`, but an [invite](./workers/add-and-remove) is easier and gives it a certificate that you can revoke.

## Share One CA Between Coordinators {#shared-ca}

Coordinators with separate data directories each make their own CA. To give them the same one:

1. Create a CA and a token:

   ```bash
   dagu peer init --out /etc/dagu/peer
   ```

   It writes `ca.crt`, `ca.key`, and `token`, and never overwrites a file.

2. Set all three on each coordinator, or `start-all`, and restart it:

   ```yaml
   peer:
     ca_cert_file: /etc/dagu/peer/ca.crt
     ca_key_file: /etc/dagu/peer/ca.key
     token: "<content of token>"
   ```

::: warning
- Workers that joined under the former CA have to [join again](./workers/add-and-remove). Set this up before you add workers.
- Use this CA only for Dagu. The coordinator accepts a client certificate that it signed in place of the peer token.
:::

To bring a CA of your own instead, it must be allowed to sign certificates, and the key must match it.

## Use Your Own Certificates {#your-own-certificates}

A coordinator with `peer.cert_file` and `peer.key_file` serves TLS with your certificate only. It then has no invites and no plaintext port, and you issue and renew every certificate yourself.

First remove `peer.ca_cert_file` and `peer.ca_key_file` from each process. Then choose:

| | The coordinator proves itself | Each client proves itself |
| --- | --- | --- |
| [Server TLS](#server-tls) | Yes | No. Use the [peer token](./transport-security#peer-token) |
| [Mutual TLS](#mutual-tls) | Yes | Yes, with a client certificate |

### Server TLS

On the coordinator:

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

`client_ca_file` adds your CA to the system roots. The flags are `--peer.cert-file`, `--peer.key-file`, and `--peer.client-ca-file`.

### Mutual TLS

On the coordinator, add the CA that signs the client certificates:

```yaml
peer:
  cert_file: /etc/dagu/tls/coordinator.crt
  key_file: /etc/dagu/tls/coordinator.key
  client_ca_file: /etc/dagu/tls/client-ca.crt
```

On each client, add a client certificate:

```yaml
peer:
  cert_file: /etc/dagu/tls/worker.crt
  key_file: /etc/dagu/tls/worker.key
  client_ca_file: /etc/dagu/tls/server-ca.crt
```

`client_ca_file` always verifies the other side: client certificates on the coordinator, and the coordinator on a client. One CA can sign both. `cert_file` and `key_file` work only together.

### Which Calls Use the Files

On a client, each of these files selects TLS, unless `peer.insecure` is `true`. A client that shares the data directory of a coordinator on Dagu's CA uses that CA for the address that this coordinator registered, and the files for every other address. With `peer.insecure: false`, it uses the files everywhere.

### With `start-all` {#start-all}

`start-all` serves and also calls its own coordinator, so its settings must work for both:

| | Also needed |
| --- | --- |
| Server TLS | A certificate that the system roots trust. Leave `peer.client_ca_file` unset |
| Mutual TLS | A `peer.cert_file` that verifies against `peer.client_ca_file` and allows client authentication |

### What the Certificate Must Contain {#certificate-requirements}

The coordinator's certificate must name the address that clients dial, as a DNS or IP subject alternative name. For workers that use `dagu.internal:50055`, it must name `dagu.internal`.

The coordinator checks its certificate at start. It stops when the key does not match, and otherwise logs a warning:

| Warning | Meaning |
| --- | --- |
| `Coordinator certificate does not name the advertised address` | It does not cover `coordinator.advertise`, or the host name when that is unset |
| `Coordinator certificate expires within 14 days`, or `has expired` | Renew it |
| `Peer certificate does not allow client authentication` | `start-all` uses it under mutual TLS, and dispatch to workers fails |

Do not use `peer.skip_tls_verify` in production. It turns off the check of the coordinator's certificate. Without a certificate file, it selects TLS only with `peer.insecure: false`.

## Related Pages

- [Transport Security](./transport-security): what is encrypted by default
- [Configuration Reference](/server-admin/reference#peer-connections): every `peer` setting with its environment variable
- [Certificates on Kubernetes](/server-admin/deployment/kubernetes#worker-tls)
