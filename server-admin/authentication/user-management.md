---
description: Add teammates, assign roles, limit people to selected workspaces, and reset, disable, or remove accounts in builtin authentication.
---

# User Management

Administrators manage accounts on **Administration** > **Users**. Each account has a role, which applies in every workspace or only in workspaces you choose.

User management needs [builtin authentication](./builtin). It works on every plan, with any number of users.

Without a Team or Pro license, every user you add is an admin of every workspace. Other roles and workspace limits are role-based access control (RBAC), which needs the license; see [Plans and Licenses](/overview/self-host-license). A user who got another role under an earlier license keeps it.

![Users page listing accounts with their role, sign-in method, and status](/auth-users.png)

The **Auth** column shows how each person signs in: **Local** for a Dagu password, **SSO** for [OIDC](./oidc), and **Proxy** for [proxy authentication](./proxy).

## Roles

| Role | View workflows, runs, logs | Run, stop, retry, approve | Create, edit, delete workflows and webhooks | Audit and event logs | Users, API keys, server settings |
| --- | :-: | :-: | :-: | :-: | :-: |
| `admin` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `manager` | ✓ | ✓ | ✓ | ✓ | |
| `developer` | ✓ | ✓ | ✓ | | |
| `operator` | ✓ | ✓ | | | |
| `viewer` | ✓ | | | | |

Dagu reads the role on every request, so a change takes effect at once, even for people who are signed in. [API keys](./api-keys) use the same roles.

## Workspace Access

Workspace access decides where a role applies.

- **All workspaces**: the role applies everywhere.
- **Selected workspaces**: each listed workspace gets its own role. The account's top-level role is fixed to `viewer`.

For example, `bob` has `viewer` with these grants:

| Where | Bob's role |
| --- | --- |
| Workflows in workspace `ops` | `developer` |
| Workflows in workspace `prod` | `operator` |
| Workflows in any other named workspace | No access |
| Workflows without a workspace label (the `default` view) | `viewer` |

Rules for grants:

- A workspace grant can be any role except `admin`, which applies only to all workspaces.
- The workspace must exist when you save the grant. See [Workspaces](/web-ui/workspaces).
- Workflows without a workspace label stay visible to everyone through the top-level `viewer` role. Label workflows that must not be visible to everyone.

Workspace access narrows what each person sees and changes inside one server. To separate teams that must not share a server's files, secrets, or workers, run [separate servers](/server-admin/multi-tenancy/).

## Manage Accounts in the UI {#manage-accounts-in-the-web-ui}

### Add a User

1. Open **Administration** > **Users** and click **Add user**.
2. Enter a **Username** and a **Password** of at least 8 characters, and confirm it.
3. Choose a **Role**.
4. Under **Workspace Access**, choose **All workspaces**, or **Selected workspaces** and a role for each workspace.
5. Click **Create**.

Without a license, the form has no role or workspace choices. It shows the role `admin`, and the new user is an admin of every workspace.

Share the password with the person over a secure channel. They can change it with **Change Password** in the user menu.

### Change an Account

Open the **⋯** menu on the user's row:

| Action | What it does |
| --- | --- |
| **Edit** | Change the username, role, or workspace access. Without a license, change the username; the role stays as it is. |
| **Reset password** | Set a new password for a local user. Their existing sessions end. |
| **Disable** / **Enable** | Block or restore sign-in. A disabled user's sessions stop working at their next request. History and ownership stay. |
| **Delete** | Remove the account. |

You cannot disable or delete your own account.

At least one enabled admin always remains. Dagu refuses to delete, disable, or demote the last one. If single sign-on leaves no enabled admin, Dagu refuses every delete until someone is an admin again.

### Accounts From Single Sign-On

OIDC and proxy users have no Dagu password, so **Reset password** does not appear for them. When the identity provider's groups decide their access, the row shows a badge such as **Managed by SSO**, and their role and workspace access are read-only here; change the group mapping instead. See [OIDC Workspace Access](./oidc-workspace-access) and [Proxy Authentication](./proxy#access-mapping).

Deleting an SSO user does not block them: with sign-up on, their next login creates a new account. Disable the account to keep them out.

## API

All user endpoints need an admin session or admin API key.

Without a license, a create or update must make the user an admin of every workspace, or leave access as it is:

- **Create**: send `"role": "admin"`. Leave out `workspaceAccess`, or send `{ "all": true }`.
- **Update**: leave out `role` and `workspaceAccess` to keep them, or send the same values as a create.

Any other role or workspace access returns `403`.

A change that would leave no enabled admin returns `403` with `At least one enabled admin must remain`.

| Action | Endpoint |
| --- | --- |
| List users | `GET /api/v1/users` |
| Create a user | `POST /api/v1/users` |
| Get a user | `GET /api/v1/users/{userId}` |
| Change username, role, workspace access, or disable | `PATCH /api/v1/users/{userId}` |
| Delete a user | `DELETE /api/v1/users/{userId}` |
| Reset a local user's password | `POST /api/v1/users/{userId}/reset-password` |
| Change your own password | `POST /api/v1/auth/change-password` |

With a license, create a user limited to two workspaces:

```bash
curl -X POST http://localhost:8080/api/v1/users \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "bob",
    "password": "a-long-initial-password",
    "role": "viewer",
    "workspaceAccess": {
      "all": false,
      "grants": [
        { "workspace": "ops", "role": "developer" },
        { "workspace": "prod", "role": "operator" }
      ]
    }
  }'
```

For access everywhere, send `"workspaceAccess": { "all": true }` with any role. To disable an account, send `{"isDisabled": true}` to `PATCH /api/v1/users/{userId}`. To reset a password, send `{"newPassword": "..."}` to the reset endpoint.

## Related

- [Builtin Auth (RBAC)](./builtin)
- [API Keys](./api-keys)
- [OIDC Workspace Access](./oidc-workspace-access)
- [Workspaces](/web-ui/workspaces)
