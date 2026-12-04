---
description: Let people sign in to Dagu through Auth0, including the social and enterprise connections your Auth0 tenant offers.
---

# Auth0 OIDC Setup

Connect [OIDC](./oidc) to Auth0 so people sign in through your Auth0 tenant, with any connection it offers, such as a database, Google, or GitHub. OIDC needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

## What You Need

- An Auth0 tenant and access to its Dashboard
- Dagu's public URL, such as `https://dagu.example.com`
- A local Dagu administrator for recovery

## Create the Application

1. In the Auth0 Dashboard, open **Applications** > **Applications** and click **Create Application**.
2. Enter a name, such as `Dagu`, choose **Regular Web Applications**, and click **Create**.
3. On the **Settings** tab, copy the **Domain**, **Client ID**, and **Client Secret** from **Basic Information**.
4. Under **Application URIs**, set **Allowed Callback URLs** to `https://dagu.example.com/oidc-callback`.
5. Click **Save Changes**.
6. On the **Connections** tab, turn on the connections people may sign in with.

## Configure Dagu

The issuer is `https://` plus the **Domain**, with a trailing slash:

::: code-group

```yaml [config.yaml]
auth:
  mode: builtin
  oidc:
    client_id: AbCdEf0123456789AbCdEf0123456789
    client_secret_file: /run/secrets/dagu_auth0_client_secret
    client_url: https://dagu.example.com
    issuer: https://example.us.auth0.com/
    allowed_domains: [example.com]
```

```bash [Environment]
export DAGU_AUTH_MODE=builtin
export DAGU_AUTH_OIDC_CLIENT_ID=AbCdEf0123456789AbCdEf0123456789
export DAGU_AUTH_OIDC_CLIENT_SECRET_FILE=/run/secrets/dagu_auth0_client_secret
export DAGU_AUTH_OIDC_CLIENT_URL=https://dagu.example.com
export DAGU_AUTH_OIDC_ISSUER=https://example.us.auth0.com/
export DAGU_AUTH_OIDC_ALLOWED_DOMAINS=example.com
dagu start-all
```

:::

With an Auth0 custom domain, use it in the issuer instead, such as `https://login.example.com/`. When social connections are on, set `allowed_domains` or `whitelist` so only your people get accounts.

## Verify Sign-In

1. Restart Dagu and open its login page.
2. Click **Login with SSO** and sign in through Auth0.
3. Dagu opens with a new `viewer` account. An administrator can change its role on **Administration** > **Users**.

## Groups and Roles

To map Auth0 roles, add them to the ID token with a Post Login Action. Use a claim name without dots, because Dagu reads a dot in `groups_claim` as a nested claim:

```js
exports.onExecutePostLogin = async (event, api) => {
  api.idToken.setCustomClaim("dagu_roles", event.authorization?.roles ?? []);
};
```

```yaml
auth:
  oidc:
    role_mapping:
      groups_claim: dagu_roles
      group_mappings:
        dagu-admin: admin
```

Decode a test login's ID token to confirm the claim is there. See [OIDC Workspace Access](./oidc-workspace-access) for workspace mappings.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Auth0 shows a callback URL mismatch | Add exactly `{client_url}/oidc-callback` to **Allowed Callback URLs**. |
| Dagu does not start: `failed to initialize builtin OIDC` | Check the issuer, including `https://` and the trailing slash. |
| Users from a social connection are rejected | Their email domain is not in `allowed_domains`, or the connection releases no email. |

For other login errors, see [OIDC Troubleshooting](./oidc#troubleshooting).
