---
description: Give CI jobs, bots, and agents their own identity with service accounts. Each account holds a server-wide role, namespace roles, or both, and its API keys prove who is calling.
---

# Service Accounts

A service account is an identity for automation, such as a CI (continuous integration) job, a bot, or an AI agent. It holds the access: a server-wide role, namespace roles, or both. Its [API keys](./api-keys) only prove that the caller is the account.

```text
service account "ci-bot"      role: operator
 ├─ key "ci-deploy"            acts as ci-bot
 └─ key "ci-deploy-20261214"   acts as ci-bot
```

Every key of an account acts as the same account. Runs show the account's name, whichever key was used. So you can replace a key without changing what the automation may do.

A service account never signs in to the Web UI. Service accounts need [builtin authentication](./builtin) and Dagu v2.29.0 or later.

![Service Accounts page listing two accounts with their access, key count, last use, and status](/auth-service-accounts.png)

## Who Can Manage Them

- **Admins** manage every account on **Administration** > **Service Accounts**.
- **Namespace managers**, users with the `manager` role in a namespace, find **Service Accounts** under **Configure** in the sidebar. They manage accounts whose only roles are in namespaces they manage.

An account with a server-wide role needs an admin. Accounts a namespace manager cannot manage are not listed.

## Create an Account

1. Open **Service Accounts** and click **Create account**.
2. Enter a **Name** and an optional description. Names are unique, ignoring case, and up to 64 characters.
3. Choose the account's access: a **Server-wide role**, **Namespace roles**, or both. They work as for users; see [User Management](./user-management#namespace-access).
4. Click **Create account**.

The account's page opens. The account starts enabled and with no keys.

## Add a Key

An account's page shows its access and its keys.

![Service account page with its access and one API key that accepts A2A](/auth-service-account.png)

1. On the account's page, click **Create key**.
2. Enter a **Name** and an optional description. Key names are unique across the server.
3. Under **Accepted Surfaces**, keep only the interfaces the key needs. See [Accepted Surfaces](./api-keys#accepted-surfaces).
4. Click **Create key**, then copy the key. It is shown only once.

The key has no access fields of its own. It always uses the account's current access.

Limits:

- An account holds at most 10 keys. Expired keys count until you delete them.
- Without a Team or Pro license, creating a key is refused once the server holds 2 keys. See [Key Limit](./api-keys#key-limit).

You can also create an account's key from the [API Keys](./api-keys#create-a-key) page.

## Rotate a Key

Rotate replaces a key without a gap. While the account is enabled, both keys work until the old one expires.

![Rotate API Key dialog with the new key's name, its description, and the time the old key expires](/auth-service-account-rotate.png)

1. On the account's page, open the key's menu and click **Rotate**.
2. Keep or change the new key's **Name**. It defaults to the old name with today's date.
3. Keep or change the **Description**. It defaults to the old key's.
4. Keep or change **Old key expires**.
5. Click **Rotate**, then copy the new key. It is shown only once.
6. Move your automation to the new key before the old one expires.

**Old key expires** defaults to 7 days from now. When the old key already expires sooner, it defaults to that time. The old key's expiry can only move earlier, never later.

The new key gets the old key's surfaces. Rotate is also on the key's menu on the [API Keys](./api-keys) page.

Rotate needs:

- an old key that has not expired. For an expired key, create a new key instead.
- room for one more key, under both [limits](#add-a-key).

When a limit is reached, Rotate is refused and nothing changes. Delete a key you no longer use, then try again.

### When Rotate Shows a Warning

Rotate creates the new key first, then sets the old key's expiry. If the second step does not finish, the new key is still shown once, with a warning:

| Warning | What to do |
| --- | --- |
| The old key was not set to expire | It keeps its previous expiry. Delete it once the new key is in use. |
| No answer came when setting the old key's expiry | Check the old key's **Expires** column. Delete it once the new key is in use. |

## Edit, Disable, or Delete

| Action | Where | Effect |
| --- | --- | --- |
| **Edit** | Account page | Change the name, description, or access. Applies to the next request of every key. |
| **Disable** | Account page | Every key of the account stops working. The keys stay listed. |
| **Enable** | Account page | Keys that have not expired work again. |
| **Delete** | Account page | Deletes the account and all its keys. Anything using them loses access at once. |
| **Delete** a key | Key's menu | Deletes only that key. The account and its other keys stay. |

A key of a disabled account gets `401 Unauthorized`, the same answer as an unknown key.

Runs and audit entries keep the account's ID after it is deleted.

Deleting a namespace removes the account's roles in it. An account left with no role is deleted with its keys.

## Audit Entries

When [audit logging](/server-admin/server#audit-logging) is on and licensed, every change is recorded under the `api_key` category. No entry holds a key secret.

| Change | Action |
| --- | --- |
| Create, edit, or delete an account | `service_account_create`, `service_account_update`, `service_account_delete` |
| Disable or enable an account | `service_account_disable`, `service_account_enable` |
| Create, edit, or delete a key | `api_key_create`, `api_key_update`, `api_key_delete` |

Actions taken with a key are recorded as the account. The key's name is recorded as the credential.

## Manage by API

The endpoints need an admin, or a namespace manager for the accounts they manage.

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

`ADMIN_TOKEN` below is an admin's API key, or a session token from [`POST /api/v1/auth/login`](/web-ui/api#sign-in-for-a-token).

Create an account. `name` is required, with `role`, the server-wide role, or `namespaceGrants`, or both:

```bash
curl -X POST http://localhost:8080/api/v1/service-accounts \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "ci-bot", "description": "Deploy jobs", "role": "operator"}'
```

The response holds the account under `serviceAccount`. Set `ACCOUNT_ID` to its `id`, then create a key. `name` and `allowedSurfaces` are required:

```bash
curl -X POST "http://localhost:8080/api/v1/service-accounts/$ACCOUNT_ID/keys" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "ci-deploy", "allowedSurfaces": ["rest_api"]}'
```

- The key response holds the secret in `key`, returned only this once.
- `expiresAt` on a key is optional. See [Key Expiry](./api-keys#key-expiry).
- `PATCH` changes only the fields you send. Send `{"disabled": true}` to disable an account, or `{"clearRole": true}` to remove its server-wide role.
- A body with the v2 field `workspaceAccess` gets `400`.

| Answer | When |
| --- | --- |
| `400` | A name, role, grant, or surface is invalid, or a grant names a namespace the caller cannot see. |
| `403` | The caller may not manage accounts, or the change would leave an account the caller cannot manage. Also the 2-key limit without a license. |
| `404` | The account or key does not exist, or the caller cannot manage it. |
| `409` | The account name or key name is taken, or the account already holds 10 keys. |

## Related

- [API Keys](./api-keys)
- [User Management](./user-management)
- [Publish DAGs as A2A Agents](/ai/a2a-agents)
