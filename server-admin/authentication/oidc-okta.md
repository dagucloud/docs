---
description: Let people sign in to Dagu with Okta, and map Okta groups to Dagu roles and workspaces through a groups claim.
---

# Okta OIDC Setup

Connect [OIDC](./oidc) to Okta so people sign in with their Okta account. Roles can come from Okta groups. OIDC needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

## What You Need

- Okta administrator access
- Dagu's public URL, such as `https://dagu.example.com`
- A local Dagu administrator for recovery

## Create the App Integration

1. In the Okta Admin Console, open **Applications and Resources** > **Applications**, click **Create App Integration**, and choose **Classic experience**.
2. For **Sign-in method**, choose **OIDC - OpenID Connect**. For the application type, choose **Web Application**. Click **Next**.
3. Enter an **App integration name**, such as `Dagu`. Keep the **Authorization Code** grant type.
4. Under **Sign-in redirect URIs**, enter `https://dagu.example.com/oidc-callback`.
5. Under **Assignments**, choose **Limit access to selected groups** and enter the groups that may use Dagu. Click **Save**.
6. On the **General** tab, under **Client Credentials**, copy the **Client ID** and the client secret.

## Configure Dagu

The issuer is your Okta domain, the org authorization server:

::: code-group

```yaml [config.yaml]
auth:
  mode: builtin
  oidc:
    client_id: 0oa1b2c3d4e5f6g7h8i9
    client_secret_file: /run/secrets/dagu_okta_client_secret
    client_url: https://dagu.example.com
    issuer: https://example.okta.com
```

```bash [Environment]
export DAGU_AUTH_MODE=builtin
export DAGU_AUTH_OIDC_CLIENT_ID=0oa1b2c3d4e5f6g7h8i9
export DAGU_AUTH_OIDC_CLIENT_SECRET_FILE=/run/secrets/dagu_okta_client_secret
export DAGU_AUTH_OIDC_CLIENT_URL=https://dagu.example.com
export DAGU_AUTH_OIDC_ISSUER=https://example.okta.com
dagu start-all
```

:::

With a custom authorization server, the issuer is `https://example.okta.com/oauth2/<server ID>`, such as `/oauth2/default`.

## Verify Sign-In

1. Restart Dagu and open its login page.
2. Click **Login with SSO** and sign in as a user assigned to the app.
3. Dagu opens with a new account.

## Groups and Roles

1. Open the app's **Sign On** tab and click **Edit** in the **OpenID Connect ID Token** section.
2. Set **Group claim type** to **Filter**.
3. Under **Group claims filter**, keep the name `groups`, choose **Starts with**, and enter a prefix your Dagu groups share, such as `Dagu-`. Click **Save**.
4. Add `groups` to Dagu's scopes and map the group names:

```yaml
auth:
  oidc:
    scopes: [openid, profile, email, groups]
    role_mapping:
      groups_claim: groups
      default_workspace_access: none
      group_mappings:
        Dagu-Admins: admin
      workspace_mappings:
        Dagu-Payments:
          - workspace: payments
            role: developer
```

Okta refuses to issue the token when the filter matches more than 100 of a user's groups, so filter for Dagu's groups only. These steps add the claim on the org authorization server; a custom authorization server defines claims under its own **Claims** tab. See [OIDC Workspace Access](./oidc-workspace-access) for how mappings are evaluated.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Okta shows `redirect_uri` is not allowed | Add exactly `{client_url}/oidc-callback` under **Sign-in redirect URIs**. |
| Okta says the user is not assigned to the app | Assign the user, or one of their groups, under the app's **Assignments** tab. |
| Users get no workspace grants | Check that `scopes` includes `groups`, then decode an ID token and compare its `groups` values with your mapping keys. |
| Login fails after you add a groups claim | The filter matches more than 100 groups for that user. Narrow it. |

For other login errors, see [OIDC Troubleshooting](./oidc#troubleshooting).
