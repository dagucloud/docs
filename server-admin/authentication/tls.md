---
description: Serve the Dagu Web UI and REST API over HTTPS with your own certificate and key, and trust a private CA for local CLI calls.
---

# TLS/HTTPS

Give the server a certificate and key, and it serves the Web UI and REST API over HTTPS on its usual port. When a reverse proxy or load balancer in front of the server terminates TLS, configure the certificate there instead.

::: tip
This page covers the Web UI and API. For coordinator and worker gRPC certificates, see [Distributed Transport Security](/server-admin/distributed/transport-security).
:::

## Configure

::: code-group

```yaml [config.yaml]
tls:
  cert_file: /etc/dagu/tls/server.crt
  key_file: /etc/dagu/tls/server.key
```

```bash [Environment]
export DAGU_CERT_FILE=/etc/dagu/tls/server.crt
export DAGU_KEY_FILE=/etc/dagu/tls/server.key
dagu start-all
```

:::

Dagu loads both files at startup and serves HTTPS on `host:port` (`8080` by default). Plain HTTP on that port stops working. Check it:

```bash
curl https://dagu.example.com:8080/api/v1/health
```

With TLS on:

- Clients must use TLS 1.2 or later.
- Every response carries `Strict-Transport-Security: max-age=31536000; includeSubDomains`. Browsers then use only HTTPS for that host name and its subdomains for a year.
- Setting only one of the two files stops startup with `TLS configuration incomplete`.
- Dagu reads the certificate only at startup. Restart the server after you renew it.

## Certificates

The certificate must list the host name that clients use, such as `dagu.example.com`, in its subject alternative names. Use one from a public CA or your company's CA. When the file holds intermediate certificates, put the server certificate first.

For a local test, create a self-signed certificate and tell `curl` to trust it:

```bash
openssl req -x509 -newkey rsa:4096 -sha256 -days 365 -nodes \
  -keyout server.key -out server.crt -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

curl --cacert server.crt https://localhost:8080/api/v1/health
```

Browsers and other clients trust a private or self-signed certificate once its CA is in their trust store.

### Private CA for Local CLI Calls

`dagu connection` commands on the server's own host call the local server's API. When the certificate comes from a private CA, set `tls.ca_file` so those calls trust it:

```yaml
tls:
  cert_file: /etc/dagu/tls/server.crt
  key_file: /etc/dagu/tls/server.key
  ca_file: /etc/dagu/tls/company-ca.crt
```

## Configuration Reference

| Key | Environment variable | Description |
| --- | --- | --- |
| `tls.cert_file` | `DAGU_CERT_FILE` | Server certificate in PEM format, with any intermediates after it |
| `tls.key_file` | `DAGU_KEY_FILE` | Private key in PEM format |
| `tls.ca_file` | | CA certificate that local `dagu connection` calls trust |

## Related

- [Basic Authentication](./basic)
- [Builtin Auth (RBAC)](./builtin)
- [Distributed Transport Security](/server-admin/distributed/transport-security)
- [Server Configuration](/server-admin/server)
