---
description: Add single sign-on through Google, Okta, Entra ID, Keycloak, Auth0, or any OpenID Connect provider, with accounts and roles kept in Dagu.
---

# OIDC

OIDC adds single sign-on (SSO) to [builtin authentication](./builtin). People sign in through your OpenID Connect provider, and Dagu keeps their account, role, and workspace access. Local login and [API keys](./api-keys) keep working.

OIDC needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as Dagu
  participant P as Identity provider
  B->>D: Click "Login with SSO"
  D-->>B: Redirect to the provider
  B->>P: Sign in
  P-->>B: Redirect to /oidc-callback with a code
  B->>D: GET /oidc-callback
  D->>P: Exchange the code, verify the ID token
  Note over D: Check the email, find or create<br/>the user, map groups to roles
  D-->>B: Redirect to /login with a session token
```

## Set Up OIDC

1. Create the first administrator through `/setup` or `auth.builtin.initial_admin`. Until a user exists, OIDC login redirects to `/setup`. Keep this account to recover access when the provider is down.
2. In your provider, create a web application client and register the redirect URI `{client_url}/oidc-callback`, for example `https://dagu.example.com/oidc-callback`. Follow a [provider guide](#provider-guides) for the exact steps.
3. Configure Dagu with the client ID, client secret, public URL, and issuer, then restart it:

::: code-group

```yaml [config.yaml]
auth:
  mode: builtin
  oidc:
    client_id: dagu
    client_secret_file: /run/secrets/dagu_oidc_client_secret
    client_url: https://dagu.example.com
    issuer: https://login.example.com
    allowed_domains: [example.com]
```

```bash [Environment]
export DAGU_AUTH_MODE=builtin
export DAGU_AUTH_OIDC_CLIENT_ID=dagu
export DAGU_AUTH_OIDC_CLIENT_SECRET_FILE=/run/secrets/dagu_oidc_client_secret
export DAGU_AUTH_OIDC_CLIENT_URL=https://dagu.example.com
export DAGU_AUTH_OIDC_ISSUER=https://login.example.com
export DAGU_AUTH_OIDC_ALLOWED_DOMAINS=example.com
dagu start-all
```

:::

4. Open the login page and click **Login with SSO**. After the provider signs you in, Dagu opens with a new account.

OIDC turns on when `client_id`, a client secret, `client_url`, and `issuer` are all set. At startup, Dagu reads the provider's discovery document from `{issuer}/.well-known/openid-configuration` and stops with `failed to initialize builtin OIDC` if it cannot.

Serve Dagu over [HTTPS](./tls). The login cookies are marked `Secure`, so browsers do not send them over plain HTTP except to `localhost`.

## Who Can Sign In

Every login needs an email address from the provider. Dagu reads claims from the ID token and adds missing ones from the provider's userinfo endpoint.

| Setting | Effect |
| --- | --- |
| `allowed_domains` | Allows email addresses in these domains |
| `whitelist` | Allows these exact email addresses |
| Neither set | Allows every email the provider accepts |
| `auto_signup: false` | Only people who already have a Dagu account from an earlier OIDC login may sign in |

An address passes when it matches either list. Domains and addresses are compared case-insensitively. With either list set, `scopes` must include `email`, or Dagu refuses to start.

Dagu matches an account by the provider's issuer and the user's subject ID. A new account takes its username from `preferred_username`, or from the part of the email before `@`, with a number added when the name is taken. OIDC accounts are separate from local accounts with the same name and have no Dagu password.

## Roles and Workspaces

New OIDC users get `viewer` in every workspace. To set roles from provider groups, add `role_mapping`:

```yaml
auth:
  oidc:
    role_mapping:
      groups_claim: groups
      group_mappings:
        dagu-admins: admin
      workspace_mappings:
        payments-team:
          - workspace: payments
            role: developer
      default_workspace_access: none
```

Dagu applies the mapping at each OIDC login. See [OIDC Workspace Access](./oidc-workspace-access) for the evaluation order, strict mode, and synchronization.

`auto_signup`, `allowed_domains`, `whitelist`, and `role_mapping` are read again from the configuration file at every OIDC login, so changes apply without a restart. If the new values are invalid, Dagu keeps the last valid ones and logs `OIDC authorization policy reload rejected`. The other fields take effect at restart.

## Configuration Reference

All keys are under `auth.oidc`. Each has an environment variable: `DAGU_AUTH_OIDC_` plus the key in upper case, such as `DAGU_AUTH_OIDC_CLIENT_ID`. List values are comma-separated there.

| Key | Default | Description |
| --- | --- | --- |
| `client_id` | | Client ID from the provider |
| `client_secret` | | Client secret |
| `client_secret_file` | | File holding the client secret. See [Secrets From Files](/server-admin/configuration#secrets-from-files). |
| `client_url` | | Public URL of Dagu, including any `base_path`. The redirect URI is this value plus `/oidc-callback`. |
| `issuer` | | Issuer URL, exactly as the provider's discovery document states it |
| `scopes` | `openid`, `profile`, `email` | Scopes to request |
| `allowed_domains` | | Allowed email domains |
| `whitelist` | | Allowed email addresses |
| `auto_signup` | `true` | Create accounts at first login |
| `button_label` | `Login with SSO` | Login-page button text |
| `role_mapping` | | Roles and workspace access from claims. See [OIDC Workspace Access](./oidc-workspace-access#configuration-reference). |

## Troubleshooting

Login errors appear on the Dagu login page.

| Message or symptom | Fix |
| --- | --- |
| Provider shows a redirect URI mismatch | Register exactly `{client_url}/oidc-callback`, with the same scheme, host, port, and base path. |
| `Authentication failed: state not found` | The login cookies did not come back. Serve Dagu over HTTPS, use the host name in `client_url`, and finish signing in within 2 minutes. |
| `email claim is required but not provided by identity provider` | Request the `email` scope and make the provider release the user's email. |
| `your email domain is not authorized` | Add the domain to `allowed_domains` or the address to `whitelist`. |
| `automatic account creation is disabled, contact administrator` | Set `auto_signup: true`, or have the person sign in once while it is on. |
| `no valid role found from OIDC claims` | Strict mapping found no match; see [OIDC Workspace Access](./oidc-workspace-access). |
| `SSO requires an active Dagu license` | Configure a Team or Pro license. |
| Dagu does not start: `failed to initialize builtin OIDC` | The server cannot read the discovery document. Check `issuer` and that the server can reach it over IPv4. |

`auth.mode: oidc` is not a valid mode. Dagu logs a warning and uses `builtin`; set `mode: builtin` to clear it. The `auth.oidc` settings work unchanged.

## Provider Guides

| Provider | Guide |
| --- | --- |
| Google | [Google OIDC Setup](./oidc-google) |
| Microsoft Entra ID | [Microsoft Entra ID OIDC Setup](./oidc-entra) |
| Okta | [Okta OIDC Setup](./oidc-okta) |
| Keycloak | [Keycloak OIDC Setup](./oidc-keycloak) and a [local test with workspace mapping](./oidc-workspace-access-keycloak) |
| Auth0 | [Auth0 OIDC Setup](./oidc-auth0) |
