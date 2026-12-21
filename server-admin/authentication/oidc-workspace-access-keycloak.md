---
description: Try OIDC group-to-namespace mapping on one machine with a Keycloak container, a mapped test user, and an unmapped test user.
---

# Test OIDC Namespace Access With Keycloak

Run Keycloak in a container on your machine to test [OIDC namespace mapping](./oidc-workspace-access) without an account at a hosted identity provider. You create a realm, a client that puts groups in the ID token, one user mapped to a namespace, and one unmapped user.

This setup is for local testing only: Keycloak development mode and the example passwords are not fit for production. End-to-end OIDC login needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

## What You Need

- Docker
- A `dagu` binary
- Ports `8080` (Dagu) and `8081` (Keycloak) free

## 1. Start Keycloak

```bash
docker run --name dagu-keycloak -d \
  -p 127.0.0.1:8081:8080 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=admin \
  -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
  -v dagu-keycloak-data:/opt/keycloak/data \
  quay.io/keycloak/keycloak:latest \
  start-dev
```

Open `http://localhost:8081/admin` and sign in as `admin` / `admin`. The named volume keeps the realm across `docker stop dagu-keycloak` and `docker start dagu-keycloak`.

## 2. Create a Realm

1. Open the realm selector in the upper-left corner and choose **Create realm**.
2. Enter `dagu` as the realm name and click **Create**.

Check that the realm selector shows `dagu` before you continue. Clients, groups, and users created in `master` are not visible in `dagu`.

## 3. Create the Client

1. Open **Clients** and click **Create client**.
2. Choose **OpenID Connect**, enter `dagu-client` as the **Client ID**, and click **Next**.
3. Turn on **Client authentication**, keep **Standard flow** on, and click **Next**.
4. Set **Valid redirect URIs** to `http://localhost:8080/oidc-callback` and **Web origins** to `http://localhost:8080`. Click **Save**.
5. On the client's **Credentials** tab, copy the **Client secret**.

Regenerating the secret invalidates the old one at once, so update Dagu after every regeneration.

## 4. Add Groups to the ID Token

1. In `dagu-client`, open the **Client scopes** tab.
2. Click the scope in the row described as **Dedicated scope and mappers for this client**. Its generated name varies.
3. On the **Mappers** tab, click **Configure a new mapper** (or **Add mapper** > **By configuration**).
4. Choose **Group Membership**, not **Organization Group Membership**.
5. Configure it and click **Save**:

| Setting | Value |
| --- | --- |
| Name | `groups` |
| Token Claim Name | `groups` |
| Full group path | On |
| Add to ID token | On |

With **Full group path** on, a top-level group `payments-team` appears in the token as `/payments-team`. The Dagu mapping key needs the same leading slash.

## 5. Create Groups and Test Users

1. Open **Groups**, click **Create group**, enter `payments-team`, and click **Create**.
2. Open **Users**, click **Add user**, enter `payments-user` with an email address, turn on **Email verified**, and click **Create**.
3. On the user's **Credentials** tab, set a password with **Temporary** off.
4. On the user's **Groups** tab, click **Join group** and choose `payments-team`.
5. Repeat steps 2 and 3 for `unmapped-user`, without a group.

## 6. Configure and Start Dagu

```yaml
auth:
  mode: builtin
  builtin:
    initial_admin:
      username: admin
      password: local-admin-password
  oidc:
    client_id: dagu-client
    client_secret: copy-from-keycloak-credentials
    client_url: http://localhost:8080
    issuer: http://localhost:8081/realms/dagu
    role_mapping:
      groups_claim: groups
      namespace_mappings:
        /payments-team:
          - namespace: payments
            role: developer
      default_namespace_access: none
```

```bash
dagu start-all
```

Plain HTTP works here only because both services run on `localhost`.

## 7. Create the Namespace

Sign in as `admin`, open **Administration** > **Namespaces**, choose **New namespace**, enter `payments` as the display name, check that the name is `payments`, and choose **Create namespace**. A grant for a namespace that does not exist gives no role until you create it. See [Namespaces](/web-ui/namespaces#create-a-namespace).

## 8. Check the Mapping

Use a private browser window for each account, so no earlier Keycloak or Dagu session is reused.

**Mapped user.** Sign in with **Login with SSO** as `payments-user`. The account has `developer` in `payments`, no server-wide role, and no role in any other namespace, so the default namespace's DAGs do not appear.

**Unmapped user.** Sign in as `unmapped-user`. Login succeeds with no role in any namespace. As `admin`, open **Administration** > **Users**: the account shows **Managed by SSO**, and has no **Reset password** action.

**Revocation.** In Keycloak, remove `payments-user` from `payments-team`, then sign in to Dagu again: the `payments` grant is gone. Add the user back and sign in again: the grant returns. Dagu applies group changes only at the next OIDC login; see [Synchronization and User Management](./oidc-workspace-access#synchronization-and-user-management).

## Check the Token Claim

The ID token must carry the exact group path from the Dagu configuration:

```json
{ "groups": ["/payments-team"] }
```

In the client's dedicated scope, the **Evaluate** view can generate an ID token for `payments-user`. A token from a real login is authoritative when the two differ.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| The **Credentials** tab is missing | Turn on **Client authentication** under the client's **Settings** and save. |
| The ID token has no `groups` claim | Check the mapper type is **Group Membership**, **Add to ID token** is on, the mapper belongs to `dagu-client`, the user joined the group in the `dagu` realm, and you signed in with a new session. |
| Login works but the grant is missing | Compare the token's group value with the mapping key exactly, leading slash included. Check that the `payments` namespace exists: Dagu logs `OIDC namespace grant references a nonexistent namespace` when it does not. |
| A membership change does not show | Sign out of Dagu and Keycloak and sign in again. If `skip_org_role_sync` is `true`, Dagu keeps first-login access on purpose. |
| Keycloak rejects the callback | **Valid redirect URIs** must allow exactly `http://localhost:8080/oidc-callback`. |

## Next Steps

- [OIDC Namespace Access](./oidc-workspace-access): evaluation order, strict mode, and fallbacks
- [Keycloak OIDC Setup](./oidc-keycloak): a Keycloak realm in production
- [Keycloak container guide](https://www.keycloak.org/server/containers): development and production modes
