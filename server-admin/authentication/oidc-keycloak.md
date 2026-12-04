---
description: Let people sign in to Dagu with Keycloak, and map Keycloak groups to Dagu roles and workspaces through a groups claim.
---

# Keycloak OIDC Setup

Connect [OIDC](./oidc) to a Keycloak realm so people sign in with their Keycloak account. Roles can come from Keycloak groups. OIDC needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

To try this on a laptop with a Keycloak container first, follow [Test OIDC Workspace Access With Keycloak](./oidc-workspace-access-keycloak).

## What You Need

- Administrator access to a Keycloak realm
- Dagu's public URL, such as `https://dagu.example.com`
- A local Dagu administrator for recovery

## Create the Client

1. In the Keycloak admin console, select your realm in the realm selector.
2. Open **Clients** and click **Create client**.
3. Choose **OpenID Connect** as the client type, enter a **Client ID** such as `dagu`, and click **Next**.
4. Turn on **Client authentication**, keep **Standard flow** on, and click **Next**.
5. Set **Valid redirect URIs** to `https://dagu.example.com/oidc-callback` and **Web origins** to `https://dagu.example.com`. Click **Save**.
6. On the client's **Credentials** tab, copy the **Client secret**.

Every user who signs in needs an email address in Keycloak.

## Configure Dagu

The issuer is the realm URL:

::: code-group

```yaml [config.yaml]
auth:
  mode: builtin
  oidc:
    client_id: dagu
    client_secret_file: /run/secrets/dagu_keycloak_client_secret
    client_url: https://dagu.example.com
    issuer: https://keycloak.example.com/realms/example
```

```bash [Environment]
export DAGU_AUTH_MODE=builtin
export DAGU_AUTH_OIDC_CLIENT_ID=dagu
export DAGU_AUTH_OIDC_CLIENT_SECRET_FILE=/run/secrets/dagu_keycloak_client_secret
export DAGU_AUTH_OIDC_CLIENT_URL=https://dagu.example.com
export DAGU_AUTH_OIDC_ISSUER=https://keycloak.example.com/realms/example
dagu start-all
```

:::

## Verify Sign-In

1. Restart Dagu and open its login page.
2. Click **Login with SSO** and sign in with a realm user.
3. Dagu opens with a new account named after the user's Keycloak username.

## Groups and Roles

Add a groups claim to the ID token:

1. Open **Clients**, select the Dagu client, and open its **Client scopes** tab.
2. Click the scope in the row described as **Dedicated scope and mappers for this client**.
3. On the **Mappers** tab, click **Configure a new mapper** (or **Add mapper** > **By configuration**) and choose **Group Membership**.
4. Set **Name** and **Token Claim Name** to `groups`, turn on **Full group path** and **Add to ID token**, and click **Save**.

With **Full group path** on, groups appear with their path, such as `/Engineering/Backend`. Use the same string, leading slash included, as the mapping key:

```yaml
auth:
  oidc:
    role_mapping:
      groups_claim: groups
      default_workspace_access: none
      group_mappings:
        /dagu-admins: admin
      workspace_mappings:
        /Engineering/Backend:
          - workspace: backend
            role: developer
```

Moving or renaming a group changes its path, so update the mapping with it. To map realm roles instead, turn on **Add to ID token** for the **realm roles** mapper in the **roles** client scope, and set `groups_claim: realm_access.roles`; Dagu reads the nested claim. See [OIDC Workspace Access](./oidc-workspace-access) for how mappings are evaluated.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Keycloak shows `Invalid parameter: redirect_uri` | Add exactly `{client_url}/oidc-callback` to **Valid redirect URIs**. |
| The **Credentials** tab is missing | Turn on **Client authentication** in the client's **Settings** and save. |
| Users get no workspace grants | Decode an ID token and compare its `groups` values with your mapping keys, including the leading slash. |
| `email claim is required but not provided by identity provider` | Give the user an email address in Keycloak. |

For other login errors, see [OIDC Troubleshooting](./oidc#troubleshooting).
