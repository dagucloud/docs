---
description: Add teammates, assign server-wide and project roles, and reset, disable, or remove accounts in builtin authentication.
---

# User Management

Administrators manage accounts on **Administration** > **Users**. Each account has a server-wide role, which applies in every project, roles in projects you choose, or both.

User management needs [builtin authentication](./builtin). Creating, editing, disabling, and deleting users needs a Team or Pro license ([Plans and Licenses](/overview/self-host-license)); password reset works on every plan.

![Users page listing accounts with their role, sign-in method, and status](/auth-users.png)

The **Role** column shows the server-wide role, or **Project roles only** for an account without one. The **Auth** column shows how each person signs in: **Local** for a Dagu password, **SSO** for [OIDC](./oidc), and **Proxy** for [proxy authentication](./proxy).

## Roles

| Role | View workflows, runs, logs | Run, stop, retry, approve | Create, edit, delete workflows and webhooks | Audit and event logs | Users, API keys, server settings |
| --- | :-: | :-: | :-: | :-: | :-: |
| `admin` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `manager` | ✓ | ✓ | ✓ | ✓ | |
| `developer` | ✓ | ✓ | ✓ | | |
| `operator` | ✓ | ✓ | | | |
| `viewer` | ✓ | | | | |

Dagu reads the role on every request, so a change takes effect at once, even for people who are signed in. [API keys](./api-keys) use the same roles.

## Project Access

Project access decides where a role applies. See [Projects](/web-ui/projects#access).

- **Server-wide role**: applies in every project. **None, project roles only** gives the account none.
- **Project roles**: each checked project gets its own role.

In each project, the account has the higher of the two. For example, `bob` has no server-wide role and these project roles:

| Where | Bob's role |
| --- | --- |
| DAGs in project `ops` | `developer` |
| DAGs in project `prod` | `operator` |
| Any other project, the default project included | No access. The project does not appear for him. |

Rules for project roles:

- A project role can be any role except `admin`, which is server-wide only.
- The project must exist when you save the role. See [Projects](/web-ui/projects).
- An account needs a server-wide role or a role in at least one project.

Project access narrows what each person sees and changes inside one server. To separate teams that must not share a server's files, secrets, or workers, run separate servers.

## Manage Accounts in the Web UI

### Add a User

1. Open **Administration** > **Users** and click **Add user**.
2. Enter a **Username** and a **Password** of at least 8 characters, and confirm it.
3. Under **Server-wide role**, choose a role, or **None, project roles only**.
4. Under **Project roles**, check each project the person works in and choose a role for it.
5. Click **Create**.

Share the password with the person over a secure channel. They can change it with **Change Password** in the user menu.

### Change an Account

Open the **⋯** menu on the user's row:

| Action | What it does |
| --- | --- |
| **Edit** | Change the username, server-wide role, or project roles. |
| **Reset password** | Set a new password for a local user. Their existing sessions end. |
| **Disable** / **Enable** | Block or restore sign-in. A disabled user's sessions stop working at their next request. History and ownership stay. |
| **Delete** | Remove the account. |

You cannot disable or delete your own account.

### Accounts From Single Sign-On

OIDC and proxy users have no Dagu password, so **Reset password** does not appear for them. When the identity provider's groups decide their access, the row shows a badge such as **Managed by SSO**, and their roles are read-only here; change the group mapping instead. See [OIDC Project Access](./oidc-workspace-access) and [Proxy Authentication](./proxy#access-mapping).

Deleting an SSO user does not block them: with sign-up on, their next login creates a new account. Disable the account to keep them out.

## API

All user endpoints need an admin session or admin API key. Create, update, and delete also need the license.

| Action | Endpoint |
| --- | --- |
| List users | `GET /api/v1/users` |
| Create a user | `POST /api/v1/users` |
| Get a user | `GET /api/v1/users/{userId}` |
| Change username, roles, or disable | `PATCH /api/v1/users/{userId}` |
| Delete a user | `DELETE /api/v1/users/{userId}` |
| Reset a local user's password | `POST /api/v1/users/{userId}/reset-password` |
| Change your own password | `POST /api/v1/auth/change-password` |

Create a user with roles in two projects only:

```bash
curl -X POST http://localhost:8080/api/v1/users \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "bob",
    "password": "a-long-initial-password",
    "projectGrants": [
      { "project": "ops", "role": "developer" },
      { "project": "prod", "role": "operator" }
    ]
  }'
```

Without `role`, the account has only the roles in `projectGrants`. For a server-wide role, send it in `role`; a create with neither gets `400`. To remove a server-wide role later, send `{"clearRole": true}` to `PATCH /api/v1/users/{userId}`; it cannot be sent with `role`. Responses, `/api/v1/auth/me` included, carry `role` only for an account with a server-wide role. A body that carries the v2 field `workspaceAccess` gets `400`. To disable an account, send `{"isDisabled": true}` to `PATCH /api/v1/users/{userId}`. To reset a password, send `{"newPassword": "..."}` to the reset endpoint.

## Related

- [Builtin Auth (RBAC)](./builtin)
- [API Keys](./api-keys)
- [OIDC Project Access](./oidc-workspace-access)
- [Projects](/web-ui/projects)
