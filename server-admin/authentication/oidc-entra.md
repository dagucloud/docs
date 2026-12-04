---
description: Let people sign in to Dagu with Microsoft Entra ID, and map Entra groups to Dagu roles and workspaces.
---

# Microsoft Entra ID OIDC Setup

Connect [OIDC](./oidc) to Microsoft Entra ID so people sign in with their work account. Roles can come from Entra groups. OIDC needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

## What You Need

- Permission to register applications in the Entra tenant
- Dagu's public URL, such as `https://dagu.example.com`
- A local Dagu administrator for recovery

## Register the Application

1. In the Microsoft Entra admin center, open **Entra ID** > **App registrations** and click **New registration**.
2. Enter a **Name**, such as `Dagu`. Under **Supported account types**, choose **Single tenant only**. Click **Register**.
3. On the **Overview** page, copy the **Application (client) ID** and the **Directory (tenant) ID**.
4. Open **Authentication**, click **Add Redirect URI**, choose **Web**, enter `https://dagu.example.com/oidc-callback`, and click **Configure**.
5. Open **Certificates & secrets** > **Client secrets** and click **New client secret**. Enter a description, choose an expiry, and click **Add**. Copy the **Value** column, not the **Secret ID**; it is shown only once.
6. Open **Token configuration**, click **Add optional claim**, choose the **ID** token type, select **email**, and click **Add**. Dagu needs an email address for every login.

Client secrets expire after at most 24 months. Note the date and rotate the secret in Dagu before it expires.

## Configure Dagu

Use the tenant ID in the issuer:

::: code-group

```yaml [config.yaml]
auth:
  mode: builtin
  oidc:
    client_id: 00000000-0000-0000-0000-000000000000
    client_secret_file: /run/secrets/dagu_entra_client_secret
    client_url: https://dagu.example.com
    issuer: https://login.microsoftonline.com/11111111-1111-1111-1111-111111111111/v2.0
```

```bash [Environment]
export DAGU_AUTH_MODE=builtin
export DAGU_AUTH_OIDC_CLIENT_ID=00000000-0000-0000-0000-000000000000
export DAGU_AUTH_OIDC_CLIENT_SECRET_FILE=/run/secrets/dagu_entra_client_secret
export DAGU_AUTH_OIDC_CLIENT_URL=https://dagu.example.com
export DAGU_AUTH_OIDC_ISSUER=https://login.microsoftonline.com/11111111-1111-1111-1111-111111111111/v2.0
dagu start-all
```

:::

## Verify Sign-In

1. Restart Dagu and open its login page.
2. Click **Login with SSO** and sign in with an account in the tenant.
3. Dagu opens with a new account. Its username comes from the account's `preferred_username`, usually the user principal name.

## Groups and Roles

1. In the app registration, open **Token configuration** and click **Add groups claim**.
2. Select **Groups assigned to the application**, and save.
3. In **Entra ID** > **Enterprise apps**, open the Dagu app, then **Users and groups** > **Add user/group**, and assign the groups that Dagu maps.

Entra puts group object IDs in the `groups` claim. Use those IDs as mapping keys:

```yaml
auth:
  oidc:
    role_mapping:
      groups_claim: groups
      default_workspace_access: none
      group_mappings:
        22222222-2222-2222-2222-222222222222: admin
      workspace_mappings:
        33333333-3333-3333-3333-333333333333:
          - workspace: payments
            role: developer
```

**Groups assigned to the application** includes only groups assigned to the app, by direct membership. A token holds at most 200 groups; above that, Entra leaves out the `groups` claim and Dagu sees no groups. Assigning only the groups Dagu maps keeps tokens under the limit. See [OIDC Workspace Access](./oidc-workspace-access) for how mappings are evaluated.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Entra shows a redirect URI mismatch (`AADSTS50011`) | Add exactly `{client_url}/oidc-callback` as a **Web** redirect URI. |
| `email claim is required but not provided by identity provider` | Add the **email** claim to the ID token, and give the user an email address in Entra. |
| `Authentication failed: could not exchange token` | The client secret is wrong or expired. Create a new one and update Dagu. |
| A user gets no workspace grants | Decode their ID token and compare the `groups` values with your mapping keys. Check that the group is assigned to the enterprise app. |

For other login errors, see [OIDC Troubleshooting](./oidc#troubleshooting).
