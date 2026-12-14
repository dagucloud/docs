---
description: Give CI jobs, bots, and agents their own identity with service accounts. Each account holds a role and workspace access, and its API keys prove who is calling.
---

# Service Accounts

A service account is an identity for automation, such as a CI runner, a bot, or an AI agent. It holds the role and workspace access. Its [API keys](./api-keys) only prove that the caller is the account.

```text
service account "ci-bot"   role: operator
 ├─ key "ci-deploy"         acts as ci-bot
 └─ key "ci-deploy-20261214"  acts as ci-bot
```

Every key of an account acts as the same account. Runs and audit entries show the account's name, whichever key was used. So you can replace a key without changing what the automation may do or how its runs are labeled.

A service account never signs in to the Web UI. Service accounts need [builtin authentication](./builtin).

![Service Accounts page listing two accounts with their access, key count, last use, and status](/auth-service-accounts.png)

## Who Can Manage Them

- **Admins** manage every service account on **Administration** > **Service Accounts**.
- **Project managers** manage accounts whose only access is on projects they manage, while projects are turned on. They find the page as **Service Accounts** in the sidebar.

## Create an Account

1. Open **Administration** > **Service Accounts** and click **Create account**.
2. Enter a **Name** and an optional description. Names are unique, ignoring case, and up to 64 characters.
3. Choose a **Role** and **Workspace Access**. They work as for users; see [User Management](./user-management#workspace-access).
4. Click **Create account**.

The account starts enabled and with no keys. Open it to add one.

## Add a Key

An account's page shows its access and its keys.

![Service account page with its access and one API key that accepts A2A](/auth-service-account.png)

1. On the account's page, click **Create key**.
2. Enter a **Name** and an optional description. Key names are unique across the server.
3. Under **Accepted Surfaces**, keep only the interfaces the key needs. See [Accepted Surfaces](./api-keys#accepted-surfaces).
4. Click **Create key**, then copy the key. It is shown only once.

The key has no access fields of its own. It always uses the account's current access.

An account holds at most 10 keys. Expired keys count until you delete them. You can also create an account's key from the [API Keys](./api-keys#create-a-key) page.

## Rotate a Key

Rotate replaces a key without a gap. Both keys work until the old one expires.

![Rotate API Key dialog with the new key's name and the time the old key expires](/auth-service-account-rotate.png)

1. On the account's page, open the key's **Actions** menu and click **Rotate**.
2. Keep or change the new key's **Name**. It defaults to the old name with today's date.
3. Keep or change **Old key expires**. It defaults to 7 days from now.
4. Click **Rotate**, then copy the new key. It is shown only once.
5. Move your automation to the new key before the old one expires.

The new key gets the old key's surfaces and description. The old key's expiry can only move earlier, never later. Rotate is also on the key's menu on the [API Keys](./api-keys) page.

When the account already holds 10 keys, Rotate is refused and nothing changes. Delete a key you no longer use, then try again.

## Edit, Disable, or Delete

| Action | Where | Effect |
| --- | --- | --- |
| **Edit** | Account page | Change the name, description, role, or workspace access. Applies to the next request of every key. |
| **Disable** | Account page | Every key of the account stops working. The keys stay listed. |
| **Enable** | Account page | Keys that have not expired work again. |
| **Delete** | Account page | Deletes the account and all its keys. Anything using them loses access at once. |
| **Delete** a key | Key's **Actions** menu | Deletes only that key. The account and its other keys stay. |

A request with a key of a disabled account gets `401 Unauthorized`, the same answer as an unknown key.

Runs and audit entries keep the account's ID after it is deleted.

## Audit Entries

Every change is recorded in the [audit log](/server-admin/server#audit-logging) under the `api_key` category. No entry holds a key secret.

| Change | Action |
| --- | --- |
| Create, edit, or delete an account | `service_account_create`, `service_account_update`, `service_account_delete` |
| Disable or enable an account | `service_account_disable`, `service_account_enable` |
| Create, edit, or delete a key | `api_key_create`, `api_key_update`, `api_key_delete` |

Requests made with a key are recorded as the account, with the key's name as the credential.

## Manage by API

The endpoints need an admin, or a project manager for accounts they manage.

| Action | Endpoint |
| --- | --- |
| List accounts | `GET /api/v1/service-accounts` |
| Create an account | `POST /api/v1/service-accounts` |
| Read an account and its keys | `GET /api/v1/service-accounts/{id}` |
| Change, disable, or enable an account | `PATCH /api/v1/service-accounts/{id}` |
| Delete an account and its keys | `DELETE /api/v1/service-accounts/{id}` |
| Create a key | `POST /api/v1/service-accounts/{id}/keys` |
| Change a key | `PATCH /api/v1/service-accounts/{id}/keys/{keyId}` |
| Delete a key | `DELETE /api/v1/service-accounts/{id}/keys/{keyId}` |

Create an account, then a key for it:

```bash
curl -X POST http://localhost:8080/api/v1/service-accounts \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "ci-bot", "description": "GitHub Actions deploy jobs", "role": "operator"}'

curl -X POST http://localhost:8080/api/v1/service-accounts/$ACCOUNT_ID/keys \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "ci-deploy", "allowedSurfaces": ["rest_api"]}'
```

- The account's `id` is in the first response, under `serviceAccount`.
- The key response holds the secret in `key`, returned only this once.
- `expiresAt` on a key is optional. See [Key Expiry](./api-keys#key-expiry).
- `PATCH` changes only the fields you send. Send `{"disabled": true}` to disable an account.

## Related

- [API Keys](./api-keys)
- [User Management](./user-management)
- [Publish DAGs as A2A Agents](/ai/a2a-agents)
