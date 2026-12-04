---
description: Map identity-provider groups to Dagu roles in every workspace or in selected workspaces, and control what happens to users who match no group.
---

# OIDC Workspace Access

`role_mapping` turns the groups in a user's OIDC token into a Dagu role for all workspaces, or roles in selected workspaces. Dagu applies it at every OIDC login. It assumes [OIDC](./oidc) already works.

```yaml
auth:
  oidc:
    role_mapping:
      groups_claim: groups
      group_mappings:
        dagu-admins: admin
      workspace_mappings:
        payments-team:
          - workspace: payments
            role: developer
        sre-team:
          - workspace: infra
            role: operator
      default_workspace_access: none
```

With this mapping, `dagu-admins` members are admins everywhere, the payments and SRE teams work only in their workspaces, and everyone else signs in with no named workspace. Group names are exact and case-sensitive: use the strings the token carries.

## Evaluation Order

Dagu stops at the first rule that applies:

1. `role_attribute_path` returns a valid role: that role in all workspaces.
2. A group is in `group_mappings`: the highest matching role in all workspaces.
3. A group is in `workspace_mappings`: `viewer`, plus the merged workspace grants.
4. Nothing matched and `role_attribute_strict` is `true`: login denied.
5. Nothing matched: `default_workspace_access` decides; see [Unmatched Users](#unmatched-users).

- Roles rank `admin`, `manager`, `developer`, `operator`, `viewer`. When several groups match, the highest wins, per workspace for workspace grants.
- A global match stops evaluation. A user who matches a global `viewer` and a workspace `payments: developer` gets global `viewer` only, so avoid catch-all global mappings when workspaces must stay separate.
- `default_role` (default `viewer`) applies only to unmatched users with `default_workspace_access: all`.

## Unmatched Users

| Setting | Result for a user who matches no mapping |
| --- | --- |
| `default_workspace_access: all` | `default_role` in all workspaces |
| `default_workspace_access: none` | `viewer`, with no named workspace |
| `role_attribute_strict: true` | Login denied |

`default_workspace_access` defaults to `all` and must be set explicitly when `workspace_mappings` is not empty. Use `none` when named workspaces must stay separate by default. Workflows without a workspace label stay visible to every user through the `viewer` role, so label workflows that need isolation.

::: warning Test existing users before you turn on strict mode
`role_attribute_strict: true` applies at every login, including users who already exist. When their token no longer matches a mapping, login is denied instead of keeping their stored access.
:::

## Workspace Grants

- Workspace-scoped users always have the top-level role `viewer`.
- A workspace grant can be any role except `admin`.
- One group can grant several workspaces, and several groups can grant the same workspace.
- A grant for a workspace that does not exist yet stays inactive, and Dagu logs a warning at login. Creating the workspace activates it.

```yaml
role_mapping:
  workspace_mappings:
    engineering:
      - workspace: platform
        role: developer
    on-call:
      - workspace: platform
        role: operator
      - workspace: incidents
        role: operator
  default_workspace_access: none
```

A user in both groups gets `developer` in `platform` and `operator` in `incidents`.

## Read Groups From the Token

`groups_claim` names the claim that holds the groups, `groups` by default. Dagu reads it from the ID token, or from the userinfo response when the ID token lacks it.

- A dot reaches into nested claims: `realm_access.roles` reads `roles` inside `realm_access`. A claim whose own name contains a dot cannot be addressed.
- The claim can be a list of strings or one space-separated string.

For other claim shapes, `role_attribute_path` takes a jq expression that returns a role name:

```yaml
role_mapping:
  role_attribute_path: >-
    if (.groups | index("dagu-admins")) then "admin"
    elif (.groups | index("dagu-developers")) then "developer"
    else empty end
```

A valid role (any letter case) grants that role in all workspaces. `empty`, an unknown role, or an error lets evaluation continue to `group_mappings` and `workspace_mappings`.

## Synchronization and User Management

OIDC manages a user's workspace access when `workspace_mappings` is not empty or `default_workspace_access` is `none`. With the default `skip_org_role_sync: false`:

- Dagu recomputes role and workspace access at every OIDC login and overwrites manual changes.
- **Administration** > **Users** shows **Managed by SSO**, and role and workspace access are read-only there. Administrators can still rename, disable, enable, or delete the account.
- If Dagu cannot save the new access, the login is denied and the stored access stays.
- Signed-in sessions use the stored access on their next request.

Dagu learns about a group change only at the next OIDC login. Until then, an existing session keeps the access stored at the last login; a new login usually happens when the session token expires (`auth.builtin.token.ttl`, 24 hours by default).

Set `skip_org_role_sync: true` to keep the access assigned at the first login. Later logins do not change it, administrators can edit it in the Web UI, and strict mode still checks each login.

OIDC users have no Dagu password. Keep a local administrator for recovery.

## Configuration Reference

All keys are under `auth.oidc.role_mapping`. Each key except `group_mappings` also has an environment variable: `DAGU_AUTH_OIDC_` plus the key in upper case, such as `DAGU_AUTH_OIDC_GROUPS_CLAIM`.

| Key | Default | Description |
| --- | --- | --- |
| `groups_claim` | `groups` | Claim holding the groups. Dots address nested claims. |
| `group_mappings` | | Group to role in all workspaces. Configuration file only. |
| `workspace_mappings` | | Group to a list of `workspace` and `role` grants |
| `default_workspace_access` | `all` | `all` or `none` for unmatched users. Required with `workspace_mappings`. |
| `default_role` | `viewer` | Role for unmatched users with `all` |
| `role_attribute_path` | | jq expression returning a role for all workspaces |
| `role_attribute_strict` | `false` | Deny login when nothing matches |
| `skip_org_role_sync` | `false` | Keep first-login access |

`DAGU_AUTH_OIDC_WORKSPACE_MAPPINGS` is one JSON object, set together with the fallback:

```bash
export DAGU_AUTH_OIDC_WORKSPACE_MAPPINGS='{"payments-team":[{"workspace":"payments","role":"developer"}]}'
export DAGU_AUTH_OIDC_DEFAULT_WORKSPACE_ACCESS=none
```

Dagu refuses to start on malformed JSON, unknown grant fields, blank group names, empty grant lists, invalid workspace names or roles, a workspace listed twice for one group, or a workspace-scoped `admin`.

## Rollout Checklist

1. Create a local recovery administrator and confirm it works.
2. Decode the ID token of a real test login and note the exact group values.
3. Map only the groups Dagu needs, and set `default_workspace_access` explicitly.
4. Test a globally mapped user, each workspace group, a user in overlapping groups, an unmapped user, and a removed membership.
5. Before turning on strict mode, confirm every existing user's token matches a mapping.
6. Confirm unlabelled workflows hold nothing that needs workspace isolation.

Provider-specific group claims: [Okta](./oidc-okta#groups-and-roles), [Microsoft Entra ID](./oidc-entra#groups-and-roles), [Keycloak](./oidc-keycloak#groups-and-roles). To try a mapping locally, see [Test OIDC Workspace Access With Keycloak](./oidc-workspace-access-keycloak).
