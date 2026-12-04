---
description: Let people sign in to Dagu with their Google or Google Workspace account through an OAuth client in Google Cloud.
---

# Google OIDC Setup

Connect [OIDC](./oidc) to Google so people sign in with their Google or Google Workspace account. OIDC needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

## What You Need

- A Google Cloud project you can edit
- Dagu's public URL, such as `https://dagu.example.com`
- A local Dagu administrator for recovery

## Create the OAuth Client

1. In the Google Cloud console, open **Google Auth Platform**. If the project has no app yet, click **Get started**, enter an **App name** and **User support email**, and choose the **Audience**: **Internal** admits only accounts in your Google Workspace organization, **External** admits any Google account.
2. Open **Clients** and click **Create client**.
3. For **Application type**, choose **Web application**.
4. Under **Authorized redirect URIs**, add `https://dagu.example.com/oidc-callback`.
5. Click **Create**, then copy the **Client ID** and the client secret. Google shows the full secret only now, so store it at once.

Redirect URI changes can take from 5 minutes to a few hours to apply at Google.

## Configure Dagu

::: code-group

```yaml [config.yaml]
auth:
  mode: builtin
  oidc:
    client_id: 123456789012-abc123.apps.googleusercontent.com
    client_secret_file: /run/secrets/dagu_google_client_secret
    client_url: https://dagu.example.com
    issuer: https://accounts.google.com
    allowed_domains: [example.com]
```

```bash [Environment]
export DAGU_AUTH_MODE=builtin
export DAGU_AUTH_OIDC_CLIENT_ID=123456789012-abc123.apps.googleusercontent.com
export DAGU_AUTH_OIDC_CLIENT_SECRET_FILE=/run/secrets/dagu_google_client_secret
export DAGU_AUTH_OIDC_CLIENT_URL=https://dagu.example.com
export DAGU_AUTH_OIDC_ISSUER=https://accounts.google.com
export DAGU_AUTH_OIDC_ALLOWED_DOMAINS=example.com
dagu start-all
```

:::

The issuer for every Google account is `https://accounts.google.com`. With an **External** audience, set `allowed_domains` or `whitelist` so only your people get accounts.

## Verify Sign-In

1. Restart Dagu and open its login page.
2. Click **Login with SSO** and choose a Google account in the allowed domain.
3. Dagu opens with a new `viewer` account. An administrator can change its role on **Administration** > **Users**.

Google ID tokens carry no group claim, so assign roles to Google users in Dagu, or set `role_mapping.default_role`. See [User Management](./user-management).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Google shows `redirect_uri_mismatch` | Add exactly `{client_url}/oidc-callback` under **Authorized redirect URIs**, and wait for the change to apply. |
| `your email domain is not authorized` | The account's domain is not in `allowed_domains`. |
| Google says access is blocked for the account | With an **Internal** audience, only accounts in your Workspace organization can sign in. |

For other login errors, see [OIDC Troubleshooting](./oidc#troubleshooting).
