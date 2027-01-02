---
description: Add teammates, assign roles, limit people to selected namespaces, and reset, disable, or remove accounts in builtin authentication.
---

# User Management

Administrators manage accounts on **Administration** > **Users**. Each account has a role on the whole server, or only in the [namespaces](/server-admin/namespaces) that you choose.

User management needs [builtin authentication](./builtin). It works on every plan, with any number of users.

Without a Team or Pro license, every user you add is an admin of every namespace. Other roles, and roles in single namespaces, are role-based access control (RBAC), which needs the license; see [Plans and Licenses](/overview/self-host-license). Users who got other roles under an earlier license keep them.

![Users page listing accounts with their role, sign-in method, and status](/auth-users.png)

The **Role** column shows the server-wide role, or **Namespace roles only** for an account without one. The **Auth** column shows how each person signs in: **Local** for a Dagu password, **SSO** for [OIDC](./oidc), and **Proxy** for [proxy authentication](./proxy).

## Roles

| Role | View workflows, runs, logs | Run, stop, retry, approve | Create, edit, delete workflows and webhooks | Audit and event logs | Users, API keys, server settings |
| --- | :-: | :-: | :-: | :-: | :-: |
| `admin` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `manager` | ✓ | ✓ | ✓ | ✓ | |
| `developer` | ✓ | ✓ | ✓ | | |
| `operator` | ✓ | ✓ | | | |
| `viewer` | ✓ | | | | |

Dagu reads the role on every request, so a change takes effect at once, even for people who are signed in. [API keys](./api-keys) and [service accounts](./service-accounts) use the same roles. A `manager` of a namespace can manage [some of them](./api-keys#where-keys-are-managed).

The audit log needs a [server-wide role](#access).

## Where a Role Applies {#access}

An account has one or both of these:

- **Server-wide role**: applies in every namespace, also in those created later. `admin` is always server-wide.
- **Namespace roles**: a role in each namespace that you select.

If both apply in a namespace, the higher role counts. For example, `bob` has no server-wide role, and two namespace roles:

| Namespace | What Bob can do |
| --- | --- |
| `intraday` | Everything that a `developer` can |
| `day-ahead` | Look at workflows, runs, and logs, as a `viewer` |
| Any other, such as `default` | Nothing. Bob does not see that it exists |

[Give Access](/server-admin/namespaces#access) says which role each setting of a namespace needs.

::: warning Roles do not limit what a workflow does
Bob writes workflows in `intraday`, and their steps can read the runs and secrets of every namespace. [Multi-Tenancy](/server-admin/multi-tenancy/) says when to use separate servers.
:::

## Manage Accounts in the UI {#manage-accounts-in-the-web-ui}

### Add a User

1. Open **Administration** > **Users** and click **Add user**.
2. Enter a **Username** and a **Password** of at least 8 characters.
3. Choose a **Server-wide role**. To limit the person to some namespaces, choose **None, namespace roles only**.
4. Under **Namespace roles**, select each namespace that the person needs, and a role for it.
5. Click **Create**.

Without a license, the form has no role choices. It shows the role `admin`, and the new user is an admin of every namespace.

Share the password with the person over a secure channel. They can change it with **Change Password** in the user menu.

### Change an Account

Open the **⋯** menu on the user's row:

| Action | What it does |
| --- | --- |
| **Edit** | Change the username or the roles. Without a license, change the username; the roles stay as they are. |
| **Reset password** | Set a new password for a local user. Their existing sessions end. |
| **Disable** / **Enable** | Block or restore sign-in. A disabled user's sessions stop working at their next request. History and ownership stay. |
| **Delete** | Remove the account. |

You cannot disable or delete your own account.

At least one enabled admin always remains. Dagu refuses to delete, disable, or demote the last one. If single sign-on leaves no enabled admin, Dagu refuses every delete until someone is an admin again.

### Accounts From Single Sign-On

OIDC and proxy users have no Dagu password, so **Reset password** does not appear for them. When the identity provider's groups decide their access, the row shows a badge such as **Managed by SSO**, and their roles are read-only here; change the [group mapping](/server-admin/namespaces#groups) instead.

Deleting an SSO user does not block them: with sign-up on, their next login creates a new account. Disable the account to keep them out.

## API

All user endpoints need an admin session or admin API key.

Without a license, a create or update must make the user an admin of every namespace, or leave access as it is:

- **Create**: send `"role": "admin"` without `namespaceGrants`.
- **Update**: leave out `role`, `clearRole`, and `namespaceGrants` to keep access as it is, or send the same values as a create.

Any other role or namespace role returns `403`.

A change that would leave no enabled admin returns `403` with `At least one enabled admin must remain`.

| Action | Endpoint |
| --- | --- |
| List users | `GET /api/v1/users` |
| Create a user | `POST /api/v1/users` |
| Get a user | `GET /api/v1/users/{userId}` |
| Change the username or roles, or disable | `PATCH /api/v1/users/{userId}` |
| Delete a user | `DELETE /api/v1/users/{userId}` |
| Reset a local user's password | `POST /api/v1/users/{userId}/reset-password` |
| Change your own password | `POST /api/v1/auth/change-password` |

With a license, create a user who has roles in two namespaces only:

```bash
curl -X POST http://localhost:8080/api/v1/users \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "bob",
    "password": "a-long-initial-password",
    "namespaceGrants": [
      { "namespace": "intraday", "role": "developer" },
      { "namespace": "day-ahead", "role": "viewer" }
    ]
  }'
```

Without `role`, the account has only the roles in `namespaceGrants`. For a server-wide role, send it in `role`; a create with neither gets `400`. To remove a server-wide role later, send `{"clearRole": true}` to `PATCH /api/v1/users/{userId}`; it cannot be sent with `role`. Responses, `/api/v1/auth/me` included, carry `role` only for an account with a server-wide role. A body that carries the v2 field `workspaceAccess` gets `400`. To disable an account, send `{"isDisabled": true}` to `PATCH /api/v1/users/{userId}`. To reset a password, send `{"newPassword": "..."}` to the reset endpoint.

## Related

- [Builtin Auth (RBAC)](./builtin)
- [API Keys](./api-keys)
- [Service Accounts](./service-accounts)
- [Namespaces](/server-admin/namespaces)
