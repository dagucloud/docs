---
description: Map identity-provider groups to a server-wide Dagu role or to roles in selected namespaces, and control what happens to users who match no group.
---

# OIDC Namespace Access

`role_mapping` turns the groups in a user's OIDC token into a server-wide Dagu role, roles in selected namespaces, or both. Dagu applies it at every OIDC login. It assumes [OIDC](./oidc) already works. See [Namespaces](/web-ui/namespaces#access) for how server-wide and namespace roles combine.

```yaml
auth:
  oidc:
    role_mapping:
      groups_claim: groups
      group_mappings:
        dagu-admins: admin
      namespace_mappings:
        payments-team:
          - namespace: payments
            role: developer
        sre-team:
          - namespace: infra
            role: operator
      default_namespace_access: none
```

With this mapping, `dagu-admins` members are admins in every namespace, the payments and SRE teams have roles only in their namespaces, and everyone else signs in with no role in any namespace. Group names are exact and case-sensitive: use the strings the token carries.

::: info Workspace keys
`workspace_mappings` and `default_workspace_access` are read as `namespace_mappings` and `default_namespace_access` until v3.1, and the server warns at startup with how to convert each. `default_workspace_access: none` keeps its v2 meaning, `viewer` in the default namespace for an unmatched user, where `default_namespace_access: none` gives no role. Setting a workspace key and its namespace key together stops startup. See [Upgrade to v3.0](/server-admin/upgrade-to-v3#after-the-upgrade).
:::

## Evaluation Order

1. `role_attribute_path` returns a valid role: that role server-wide.
2. Otherwise, a group is in `group_mappings`: the highest matching role server-wide.
3. A group is in `namespace_mappings`: its namespace grants, merged with those of the user's other groups.
4. Nothing matched and `role_attribute_strict` is `true`: login denied.
5. Nothing matched: `default_namespace_access` decides; see [Unmatched Users](#unmatched-users).

- Roles rank `admin`, `manager`, `developer`, `operator`, `viewer`. When several groups match, the highest wins, per namespace for namespace grants.
- In each namespace, a user gets the higher of the server-wide role and the namespace grant. A user who matches a global `viewer` and `payments: developer` is `developer` in `payments` and `viewer` in every other namespace.
- A user matched only by `namespace_mappings` has no server-wide role and no role in any namespace the grants leave out, the default namespace included.
- `default_role` (default `viewer`) applies only to unmatched users with `default_namespace_access: all`.

## Unmatched Users

| Setting | Result for a user who matches no mapping |
| --- | --- |
| `default_namespace_access: all` | `default_role` server-wide |
| `default_namespace_access: none` | No role in any namespace |
| `role_attribute_strict: true` | Login denied |

`default_namespace_access` defaults to `all` and must be set explicitly when `namespace_mappings` is not empty. Use `none` when namespaces must stay separate by default.

::: warning Test existing users before you turn on strict mode
`role_attribute_strict: true` applies at every login, including users who already exist. When their token no longer matches a mapping, login is denied instead of keeping their stored access.
:::

## Namespace Grants

- A namespace grant can be any role except `admin`, which only `group_mappings` and `role_attribute_path` give.
- `namespace` is a namespace's name. It matches the namespace of exactly that name, else the namespace of that name without regard to case. `default` names the default namespace.
- One group can grant several namespaces, and several groups can grant the same namespace.
- A grant for a namespace that does not exist gives no role, and Dagu logs `OIDC namespace grant references a nonexistent namespace` at login. Creating the namespace activates it at the user's next login.

```yaml
role_mapping:
  namespace_mappings:
    engineering:
      - namespace: platform
        role: developer
    on-call:
      - namespace: platform
        role: operator
      - namespace: incidents
        role: operator
  default_namespace_access: none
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

A valid role (any letter case) becomes the server-wide role, and `namespace_mappings` still adds the grants of the user's groups. `empty`, an unknown role, or an error lets evaluation continue to `group_mappings` and `namespace_mappings`.

## Synchronization and User Management

OIDC manages a user's namespace roles when `namespace_mappings` is not empty or `default_namespace_access` is `none`. With the default `skip_org_role_sync: false`:

- Dagu recomputes the server-wide role and namespace roles at every OIDC login and overwrites manual changes.
- **Administration** > **Users** shows **Managed by SSO**, and the roles are read-only there. Administrators can still rename, disable, enable, or delete the account.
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
| `group_mappings` | | Group to server-wide role. Configuration file only. |
| `namespace_mappings` | | Group to a list of `namespace` and `role` grants |
| `default_namespace_access` | `all` | `all` or `none` for unmatched users. Required with `namespace_mappings`. |
| `default_role` | `viewer` | Server-wide role for unmatched users with `all` |
| `role_attribute_path` | | jq expression returning a server-wide role |
| `role_attribute_strict` | `false` | Deny login when nothing matches |
| `skip_org_role_sync` | `false` | Keep first-login access |

`DAGU_AUTH_OIDC_NAMESPACE_MAPPINGS` is one JSON object, set together with the default access:

```bash
export DAGU_AUTH_OIDC_NAMESPACE_MAPPINGS='{"payments-team":[{"namespace":"payments","role":"developer"}]}'
export DAGU_AUTH_OIDC_DEFAULT_NAMESPACE_ACCESS=none
```

Dagu refuses to start on malformed JSON or unknown grant fields in that variable, blank group names, empty grant lists, invalid namespace names or roles, a namespace name listed twice, spelled the same, for one group, or an `admin` namespace grant.

## Rollout Checklist

1. Create a local recovery administrator and confirm it works.
2. Decode the ID token of a real test login and note the exact group values.
3. Map only the groups Dagu needs, and set `default_namespace_access` explicitly.
4. Test a user with a server-wide role, each namespace group, a user in overlapping groups, an unmapped user, and a removed membership.
5. Before turning on strict mode, confirm every existing user's token matches a mapping.
6. Grant `default` to each group that needs the default namespace's DAGs.

Provider-specific group claims: [Okta](./oidc-okta#groups-and-roles), [Microsoft Entra ID](./oidc-entra#groups-and-roles), [Keycloak](./oidc-keycloak#groups-and-roles). To try a mapping locally, see [Test OIDC Namespace Access With Keycloak](./oidc-workspace-access-keycloak).
