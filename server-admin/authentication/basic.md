---
description: Protect a small private Dagu server with one shared username and password that every Web UI and API request must carry.
---

# Basic Authentication

Basic authentication protects the server with one shared username and password. Everyone who has them acts as an admin. It suits a small private server used by one person or a few people who trust each other.

Separate accounts, roles, API keys, and webhooks come with [builtin authentication](./builtin), the default mode.

## Configure

::: code-group

```yaml [config.yaml]
auth:
  mode: basic
  basic:
    username: admin
    password_file: /etc/dagu/basic-password  # or password: <value>
```

```bash [Environment]
export DAGU_AUTH_MODE=basic
export DAGU_AUTH_BASIC_USERNAME=admin
export DAGU_AUTH_BASIC_PASSWORD_FILE=/run/secrets/dagu_basic_password
dagu start-all
```

:::

Use a long random password. Dagu refuses to start when basic mode lacks the username or password, or when `auth.basic` is set while `auth.mode` is another mode.

Basic credentials travel with every request, so serve the server over [HTTPS](./tls) or behind a reverse proxy that terminates TLS.

## Sign In

The Web UI loads, and the browser asks for the username and password with its own sign-in dialog, then sends them with every request.

Scripts send the same credentials:

```bash
curl -u "admin:$DAGU_BASIC_PASSWORD" http://localhost:8080/api/v1/dags
```

A request without valid credentials gets `401 Unauthorized` with a `WWW-Authenticate: Basic` header. `/api/v1/health` needs no credentials.

Another Dagu server reaches this one as a [remote node](./remote-nodes) with `auth_type: basic`.

## Configuration Reference

| Key | Environment variable | Description |
| --- | --- | --- |
| `auth.mode` | `DAGU_AUTH_MODE` | `basic` |
| `auth.basic.username` | `DAGU_AUTH_BASIC_USERNAME` | Shared username |
| `auth.basic.password` | `DAGU_AUTH_BASIC_PASSWORD` | Shared password |
| `auth.basic.password_file` | `DAGU_AUTH_BASIC_PASSWORD_FILE` | File holding the password, such as a mounted Docker or Kubernetes secret. See [Secrets From Files](/server-admin/configuration#secrets-from-files). |

## Related

- [Authentication](./index)
- [Builtin Auth (RBAC)](./builtin)
- [TLS/HTTPS](./tls)
