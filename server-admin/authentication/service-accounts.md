---
description: Give CI jobs, bots, and agents their own identity with service accounts. Each account holds a role and workspace access, and its API keys prove who is calling.
---

# Service Accounts

A service account is an identity for automation, such as a CI (continuous integration) job, a bot, or an AI agent. It holds the role and workspace access. Its [API keys](./api-keys) only prove that the caller is the account.

```text
service account "ci-bot"      role: operator
 ├─ key "ci-deploy"            acts as ci-bot
 └─ key "ci-deploy-20261214"   acts as ci-bot
```

Every key of an account acts as the same account. Runs show the account's name, whichever key was used. So you can replace a key without changing what the automation may do.

A service account never signs in to the UI. Service accounts need [builtin authentication](./builtin) and Dagu v2.29.0 or later.

![Service Accounts page listing two accounts with their access, key count, last use, and status](/auth-service-accounts.png)

## Who Can Manage Them

- **Admins** manage every account on **Administration** > **Service Accounts**.
- **Namespace managers** open **Service Accounts** from the sidebar while namespaces are turned on. They manage accounts whose only access is on namespaces they manage.

An account with a server-wide role or workspace access needs an admin. Accounts a namespace manager cannot manage are not listed.

## Create an Account

1. Open **Service Accounts** and click **Create account**.
2. Enter a **Name** and an optional description. Names are unique, ignoring case, and up to 64 characters.
3. Choose the account's access. With namespaces turned on, the fields are **Server-wide role** and **Namespace roles**. Otherwise they are **Role** and [**Workspace Access**](./user-management#workspace-access).
4. Click **Create account**.

The account's page opens. The account starts enabled and with no keys.

To have accounts from the first start, without signing in, [declare them in the configuration](#declare-accounts-in-the-configuration).

## Add a Key

An account's page shows its access and its keys.

![Service account page with its access and one API key that accepts A2A](/auth-service-account.png)

1. On the account's page, click **Create key**.
2. Enter a **Name** and an optional description. Key names are unique across the server.
3. Under **Accepted Surfaces**, keep only the interfaces the key needs. See [Accepted Surfaces](./api-keys#accepted-surfaces).
4. Click **Create key**, then copy the key. It is shown only once.

The key has no access fields of its own. It always uses the account's current access.

An account holds at most 10 keys. Expired keys count until you delete them.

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

An account [declared in the configuration](#declare-accounts-in-the-configuration) can only be disabled and enabled here.

## Declare Accounts in the Configuration

The server configuration can declare service accounts, each with one key read from a file, such as a mounted Docker or Kubernetes secret. A new deployment then has its machine credentials from the first start, without an admin signing in.

```yaml
auth:
  mode: builtin
  builtin:
    service_accounts:
      - name: ci-bot
        description: Deploy jobs     # optional
        role: operator
        allowed_surfaces: [rest_api]
        api_key_file: /run/secrets/dagu_ci_bot_key
```

| Key | Description |
| --- | --- |
| `name` | Name of the account and of its key. Unique among the entries, ignoring case, and up to 64 characters. |
| `description` | Optional, up to 500 characters. |
| `role` | `admin`, `manager`, `developer`, `operator`, or `viewer`. It applies in every workspace and namespace. |
| `allowed_surfaces` | One or more of `rest_api`, `mcp`, and `a2a`. See [Accepted Surfaces](./api-keys#accepted-surfaces). |
| `api_key_file` | File holding the complete key. Read at startup like the other [secret files](/server-admin/configuration#secrets-from-files). |

The key is `dagu_` followed by 32 to 67 letters, digits, `-`, or `_`. To make one:

```bash
echo "dagu_$(openssl rand -hex 32)" > dagu_ci_bot_key
```

The list has no environment variable form, and the key cannot be written in the configuration itself. Dagu v2.30.1 and earlier ignore `service_accounts`.

### What Each Start Does

Each start makes the declared accounts match the list:

| Change in the configuration | Effect at the next start |
| --- | --- |
| New entry | Creates the account, with the key in its file as its only key. |
| Changed description, role, or surfaces | Applied to the account and its key. The account keeps its ID. |
| New key in the file | Replaces the key. The old key stops working. |
| Name changed only in case | Renames the account. |
| Name changed otherwise | Deletes the old account and its key, and creates a new account with a new ID. |
| Entry removed | Deletes the account and its key. |

Whether an account is disabled stays as set in the UI or API. An account created again after a rename starts enabled.

These changes write no audit entry. The server log records each one.

### Changes in the UI and API

A declared account and its key are marked **Managed by Config**. The account's page offers only **Disable** and **Enable**, and the key has no menu. Any other change to the account or its key answers `403`. Change the configuration and restart instead.

In the API, the account has `"managedBy": "config"` and its key `"serviceAccountManagedBy": "config"`.

### When Startup Stops

Startup stops with an error that names the entry and never shows the key when:

- an entry is invalid. Nothing is written then.
- an account created in the UI or API has an entry's name. Rename or delete that account, or rename the entry.
- an entry's key is already stored as another key. Use a new key.
- another key has an entry's name. Rename that key or the entry.

Entries apply in order, so the entries before a conflicting one stay applied.

### Several Servers

Every server that shares a data directory applies its own list at each start, so give them all the same list. A server started without the list deletes the declared accounts.

A running server accepts a key that another server stored only after it restarts. After you change a key file, restart every server. A key that another server deleted stops working at once.

### After a Downgrade

An older Dagu does not know an account is declared. If it saves a change to the account, the mark is lost, and the next start of a current Dagu stops because an account created in the UI has the entry's name. Delete that account, which deletes its key too, then start again. Renaming it is not enough, since it keeps the entry's key.

## Audit Entries

When [audit logging](/server-admin/server#audit-logging) is on and licensed, every change is recorded under the `api_key` category. No entry holds a key secret.

| Change | Action |
| --- | --- |
| Create, edit, or delete an account | `service_account_create`, `service_account_update`, `service_account_delete` |
| Disable or enable an account | `service_account_disable`, `service_account_enable` |
| Create, edit, or delete a key | `api_key_create`, `api_key_update`, `api_key_delete` |

Actions taken with a key are recorded as the account. The key's name is recorded as the credential.

Changes that a start makes to [declared accounts](#what-each-start-does) are not recorded.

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

Create an account. `name` and `role` are required:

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
- `PATCH` changes only the fields you send. Send `{"disabled": true}` to disable an account.

| Answer | When |
| --- | --- |
| `400` | A name, role, access, or surface is invalid. |
| `403` | The caller may not manage accounts, or the change would leave an account the caller cannot manage. Also any change but `disabled` to a [declared account](#changes-in-the-ui-and-api) or its key. |
| `404` | The account or key does not exist, or the caller cannot manage it. |
| `409` | The account name or key name is taken, or the account already holds 10 keys. |

## Related

- [API Keys](./api-keys)
- [User Management](./user-management)
- [Publish DAGs as A2A Agents](/ai/a2a-agents)
