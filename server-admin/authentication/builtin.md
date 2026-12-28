---
description: Set up builtin authentication, the default mode, with user accounts, roles, session tokens, and the first administrator.
---

# Builtin Auth (RBAC)

Builtin authentication is the default mode. Each person signs in with their own account, gets a [role](./index#roles), and receives a session token. [API keys](./api-keys), [webhooks](./webhooks), [OIDC](./oidc), and [proxy authentication](./proxy) all build on it.

Builtin authentication and user management need no license, and a server can have any number of users. Without a Team or Pro license, every user you add is an admin. Other roles (RBAC) need the license; see [Plans and Licenses](/overview/self-host-license).

## Quick Start

`auth.mode` defaults to `builtin`, so a fresh server already requires sign-in. Set the first administrator in the configuration, or leave it out and create the account on the setup page.

::: code-group

```yaml [config.yaml]
auth:
  mode: builtin
  builtin:
    initial_admin:
      username: admin
      password_file: /etc/dagu/admin-password  # or password: <value>
```

```bash [Environment]
export DAGU_AUTH_MODE=builtin
export DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME=admin
export DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD='use-a-long-random-password'
dagu start-all
```

:::

Open `http://localhost:8080` and sign in. Without a token secret in the configuration, Dagu generates one on first start and keeps it in `<data_dir>/auth/token_secret`, so sessions survive restarts.

## Create the First Administrator

Dagu needs one administrator before anyone can sign in. There are two ways to create it.

**At startup.** Set `initial_admin.username` and `initial_admin.password` together. Dagu creates the account only while the user store is empty, and ignores the settings once any user exists. It refuses to start if only one of the two is set, the password is shorter than 8 characters, or the user store cannot be written.

**On the setup page.** Without `initial_admin`, the UI opens `/setup`. Enter a username (at least 3 characters) and a password (at least 8), then click **Create account**. Dagu signs the new administrator in.

![Setup page asking for the first administrator's username and password](/auth-setup.png)

Scripts can call the same endpoint. It returns `403` once any user exists:

```bash
curl -X POST http://localhost:8080/api/v1/auth/setup \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"use-a-long-random-password"}'
```

::: tip Recovery account
Keep this local administrator when you add OIDC or proxy sign-in. It still works when the identity provider is down.
:::

## Sign In

People sign in on the login page. Scripts exchange a username and password for a session token, then send it as a bearer token:

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"use-a-long-random-password"}' | jq -r .token)

curl -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/v1/dags
```

The login response also holds `expiresAt` and the signed-in `user`. For long-running automation, use an [API key](./api-keys) instead of a password.

### Failed Login Limit

After 5 failed logins from one client address within 15 minutes, `POST /api/v1/auth/login` answers `429 Too Many Requests` with a `Retry-After` header. Requests from loopback are not counted.

Behind a reverse proxy, Dagu needs the address of the client from it:

- The proxy must set `X-Forwarded-For` to the client address and drop the value that the client sent, as Caddy and Traefik do by default. For nginx, use `proxy_set_header X-Forwarded-For $remote_addr;`.
- A proxy on another host must be in [`ip_access.trusted_proxies`](/server-admin/server#ip-access-allowlist). Without that, all its clients count as one. A proxy on the same host need not be.
- A proxy on the same host that forwards no client address leaves sign-ins unlimited.

## Sessions

A session token is a JWT signed with `token.secret`. Dagu reads the user's role and status from the user store on every request, so a role change applies at once.

A session ends when:

- it reaches `token.ttl` (default `24h`, maximum `8760h`)
- the user changes their password, or an administrator resets it
- the user is disabled or deleted
- the token secret changes, which ends every session

`token.ttl` uses Go durations such as `8h` or `1h30m`. Days are not a unit, so write `168h` for a week.

To set the secret yourself, use a random value of 32 characters or more. Dagu warns at startup when the secret or the initial password is a well-known value such as `secret` or `changeme`. A secret in the configuration takes priority over the generated file.

## Passwords

- Passwords need at least 8 characters.
- Users change their own password with **Change Password** in the user menu, or with `POST /api/v1/auth/change-password`.
- Administrators reset other users' passwords from **Administration** > **Users**. See [User Management](./user-management).
- OIDC and proxy users sign in through their identity provider and have no Dagu password.

## Docker Compose

Read the secrets from files mounted by Docker or Kubernetes instead of putting them in environment variables:

```yaml
services:
  dagu:
    image: ghcr.io/dagucloud/dagu:latest
    command: dagu start-all
    ports:
      - "8080:8080"
    environment:
      DAGU_AUTH_TOKEN_SECRET_FILE: /run/secrets/dagu_token_secret
      DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME: admin
      DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD_FILE: /run/secrets/dagu_admin_password
    secrets:
      - dagu_token_secret
      - dagu_admin_password
    volumes:
      - dagu-data:/var/lib/dagu

secrets:
  dagu_token_secret:
    file: ./secrets/token_secret
  dagu_admin_password:
    file: ./secrets/admin_password

volumes:
  dagu-data:
```

See [Secrets From Files](/server-admin/configuration#secrets-from-files) for how `_file` settings are read.

## Configuration Reference

| Key | Environment variable | Default | Description |
| --- | --- | --- | --- |
| `auth.mode` | `DAGU_AUTH_MODE` | `builtin` | `builtin`, `basic`, or `none` |
| `auth.builtin.token.secret` | `DAGU_AUTH_TOKEN_SECRET` | Generated | Key that signs session tokens |
| `auth.builtin.token.secret_file` | `DAGU_AUTH_TOKEN_SECRET_FILE` | | File holding the secret. Do not set it with `secret`. |
| `auth.builtin.token.ttl` | `DAGU_AUTH_TOKEN_TTL` | `24h` | Session lifetime, up to `8760h` |
| `auth.builtin.initial_admin.username` | `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME` | | First administrator, created while no user exists |
| `auth.builtin.initial_admin.password` | `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD` | | Its password, at least 8 characters |
| `auth.builtin.initial_admin.password_file` | `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD_FILE` | | File holding the password |
| `auth.builtin.service_accounts` | | | Service accounts kept as the list declares. See [Declare Accounts in the Configuration](./service-accounts#declare-accounts-in-the-configuration) |

## Related

- [User Management](./user-management)
- [API Keys](./api-keys)
- [OIDC](./oidc)
- [Proxy Authentication](./proxy)
- [TLS/HTTPS](./tls)
