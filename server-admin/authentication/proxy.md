---
description: Sign users in through an authenticating reverse proxy such as oauth2-proxy, which passes the user and groups to Dagu in trusted identity headers.
---

# Proxy Authentication

Proxy authentication signs users in from identity headers set by an authenticating reverse proxy, such as oauth2-proxy in front of your identity provider. It adds a login option to `auth.mode: builtin`, so local login, OIDC, and API keys keep working.

Proxy authentication needs a Team or Pro license; see [Plans and Licenses](/overview/self-host-license).

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as Authenticating proxy
  participant D as Dagu
  B->>P: Click "Continue with SSO"
  Note over P: Authenticate, then overwrite<br/>the identity headers
  P->>D: GET /proxy-login<br/>X-Auth-Request-User, X-Auth-Request-Groups
  Note over D: Trusted peer? Map groups,<br/>find or create the user
  D-->>B: Redirect to /login with a session token
  B->>P: Later requests carry the session token
  P->>D: Forwarded unchanged
```

Dagu reads the identity headers only on `GET {base_path}/proxy-login`. After that, the browser uses a normal Dagu session token. Identity headers have no effect on the REST API, webhooks, health checks, or any other route; scripts use [API keys](./api-keys).

::: danger Make the proxy the only path to Dagu
Dagu treats the user header as proof of identity, and accepts it only from a [trusted proxy address](#trusted-proxy-addresses). A client that reaches Dagu from a trusted address without passing through the authenticating proxy can impersonate any user. Allow only the proxy to reach the Dagu UI service, with private service exposure, firewall rules, or a Kubernetes NetworkPolicy, and keep the trusted proxy list narrow.
:::

## Requirements

- Create the first administrator through `/setup` or `auth.builtin.initial_admin`. A proxy identity cannot create it. Keep that local administrator for recovery.
- The proxy sends a stable, unique user identifier that is never reassigned.
- One Dagu UI process. The Helm chart enforces one UI replica when proxy authentication is on.
- The proxy connects to Dagu from loopback or an address in `ip_access.trusted_proxies`. See [Trusted Proxy Addresses](#trusted-proxy-addresses).
- `tunnel.enabled: false`, because the tunnel opens another way in. Dagu also refuses proxy authentication with `headless: true` or an auth mode other than `builtin`.

## Configure Dagu

```yaml
auth:
  mode: builtin
  proxy:
    enabled: true
    headers:
      user: X-Auth-Request-User
      groups: X-Auth-Request-Groups
    role_mapping:
      default_role: viewer
      default_namespace_access: none
      group_mappings:
        dagu-admins: admin
      namespace_mappings:
        payments-team:
          - namespace: payments
            role: developer
```

Restart Dagu after you change it. The login page then shows **Continue with SSO**.

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `false` | Turns on the login endpoint and the login-page button |
| `source` | empty | Name for the login system; see below |
| `button_label` | `Continue with SSO` | Login-page button text |
| `headers.user` | | Header with the stable user identifier. Required when enabled. |
| `headers.groups` | | Header with comma-separated groups. Required with group or namespace mappings. |
| `auto_signup` | `true` | Create users on their first login |
| `role_mapping.default_role` | `viewer` | Server-wide role for an unmatched user when `default_namespace_access` is `all` |
| `role_mapping.default_namespace_access` | `none` | `all` or `none`: what an unmatched user gets; see [Access Mapping](#access-mapping) |
| `role_mapping.require_mapping` | `false` | Reject identities that match no mapping |
| `role_mapping.skip_org_role_sync` | `false` | Keep access unchanged on later logins |
| `role_mapping.group_mappings` | `{}` | Group to server-wide role |
| `role_mapping.namespace_mappings` | `{}` | Group to a list of `namespace` and `role` grants |

An account is identified by `source` and the user header value together. Leave `source` empty when one proxy supplies every login. Give each login system its own `source` when two might send the same user value. Changing `source` creates new accounts; it does not move existing ones. `source` holds up to 128 characters, without control characters or surrounding whitespace.

::: details Environment variables

```bash
DAGU_AUTH_MODE=builtin
DAGU_AUTH_PROXY_ENABLED=true
DAGU_AUTH_PROXY_SOURCE=corporate-sso
DAGU_AUTH_PROXY_BUTTON_LABEL='Continue with SSO'
DAGU_AUTH_PROXY_HEADERS_USER=X-Auth-Request-User
DAGU_AUTH_PROXY_HEADERS_GROUPS=X-Auth-Request-Groups
DAGU_AUTH_PROXY_AUTO_SIGNUP=true
DAGU_AUTH_PROXY_DEFAULT_ROLE=viewer
DAGU_AUTH_PROXY_DEFAULT_NAMESPACE_ACCESS=none
DAGU_AUTH_PROXY_REQUIRE_MAPPING=false
DAGU_AUTH_PROXY_SKIP_ORG_ROLE_SYNC=false
DAGU_AUTH_PROXY_GROUP_MAPPINGS='{"dagu-admins":"admin"}'
DAGU_AUTH_PROXY_NAMESPACE_MAPPINGS='{"payments-team":[{"namespace":"payments","role":"developer"}]}'
```

Invalid JSON, duplicate keys, unknown grant fields, or trailing input in the mapping variables stops startup.

:::

### Trusted Proxy Addresses

The *peer* is the host that opens the TCP connection to Dagu. `/proxy-login` reads the identity headers only when the peer is trusted:

- With `ip_access.trusted_proxies` set, the peer must match one of its addresses or CIDR ranges. Loopback is trusted only when listed.
- With the list empty, only loopback (`127.0.0.0/8` and `::1`) is trusted.

`X-Forwarded-For` and `X-Real-IP` do not change the peer for this check. Any other peer gets `403 access denied`, and Dagu logs `Proxy login denied` with `reason=untrusted_source` and the peer address, which shows what to list.

The peer is not always the authentication service:

| Deployment | Peer Dagu sees | Configuration |
| --- | --- | --- |
| Proxy and Dagu on one host, no containers | `127.0.0.1` | None |
| Proxy sidecar in the Dagu pod, or a container sharing its network | `127.0.0.1` | None |
| Proxy on the host, Dagu in Docker with a published port | The Docker bridge gateway, usually `172.17.0.1` | List the gateway |
| Proxy in another container on a Docker network | That container's address | List the container or network |
| Gateway, ingress controller, or proxy pod in Kubernetes | That pod's address | List the pod range |
| Proxy on another host | That host's address | List the host |

```yaml
ip_access:
  trusted_proxies:
    - 10.42.0.0/16
```

The environment form is `DAGU_IP_ACCESS_TRUSTED_PROXIES=10.42.0.0/16`, with commas between entries. The same list decides which peers may supply forwarded client addresses for [`ip_access.allowed_ips`](/server-admin/server#ip-access-allowlist).

## What the Proxy Must Send {#identity-header-contract}

For every request to Dagu, the proxy must:

1. Remove the user and groups headers sent by the client.
2. Authenticate the request.
3. Set the user header, and the groups header if configured, from the authenticated session.
4. Forward the request to a private Dagu UI service.

Check which claim fills the user header. Email addresses and editable usernames are unsafe when the identity provider can rename or reassign them. Dagu does not link proxy identities to existing local or OIDC users.

- Header names must be valid HTTP field names, must differ from each other, and cannot be `Authorization`, `Cookie`, or `Host`.
- Values must be UTF-8 without control characters. Dagu trims surrounding spaces and tabs.
- Groups are case-sensitive, comma-separated values. Quoted fields and repeated groups headers work, and duplicates are removed. With mappings configured, the groups header must be present but may be empty.
- Dagu hides the identity headers from its request logs. Configure the proxy not to log them either.

| Input | Limit |
| --- | --- |
| User header | One value, 255 bytes |
| Groups header | 64 KiB across all values |
| One group | 512 bytes |
| Groups | 1,000 entries before duplicates are removed |

## Access Mapping

Dagu works out access from the groups in this order:

1. A `group_mappings` match grants its role server-wide. The highest matching role wins.
2. All matching `namespace_mappings` grants are merged. The highest role wins per namespace. In each namespace, the user gets the higher of this and the server-wide role.
3. With `require_mapping: true`, an identity with no match is rejected.
4. Otherwise `default_namespace_access` applies: `all` grants `default_role` server-wide; `none` grants no role in any namespace.

Roles rank `admin`, `manager`, `developer`, `operator`, `viewer`. `admin` cannot be a namespace role. A `namespace` value names the namespace of exactly that name, else of that name without regard to case; `default` names the default namespace. With the defaults, an unmatched user signs in with no role in any namespace. On a data directory upgraded from v2 whose configuration sets no default access and no namespace or workspace mappings, an unmatched user gets `viewer` in the default namespace instead. See [Namespace Access](./user-management#namespace-access).

`workspace_mappings` and `default_workspace_access` are read as `namespace_mappings` and `default_namespace_access` until v3.1, with a startup warning that says how to convert each. `default_workspace_access: none` keeps its v2 meaning, `viewer` in the default namespace for an unmatched user, where `default_namespace_access: none` gives no role. Setting a workspace key and its namespace key together stops startup. See [Upgrade to v3.0](/server-admin/upgrade-to-v3#after-the-upgrade).

Dagu recalculates access on every login. Set `skip_org_role_sync: true` to keep changes an administrator makes in the UI; new users still get the current mapping, and `require_mapping` still gates login.

## Configure the Authenticating Proxy

Any proxy or gateway works if it can authenticate requests, overwrite the identity headers, and keep clients from reaching Dagu directly.

### oauth2-proxy

Use oauth2-proxy v7.15.2 or later, and always set `trusted-proxy-ip`. Without it, oauth2-proxy trusts forwarded headers from every address. See the advisories for [trusted proxy headers](https://github.com/oauth2-proxy/oauth2-proxy/security/advisories/GHSA-7x63-xv5r-3p2x) and [`auth_request`](https://github.com/oauth2-proxy/oauth2-proxy/security/advisories/GHSA-5hvv-m4w4-gf6v).

```yaml
extraArgs:
  reverse-proxy: "true"
  trusted-proxy-ip: "<gateway IP or CIDR>"
  set-xauthrequest: "true"
  oidc-groups-claim: groups
```

`set-xauthrequest` makes oauth2-proxy return `X-Auth-Request-User` and `X-Auth-Request-Groups` from its auth endpoint. Confirm that your provider puts a stable identifier in the user header. `trusted-proxy-ip` is oauth2-proxy's own setting, separate from Dagu's `ip_access.trusted_proxies`; restrict it to the gateways that reach oauth2-proxy.

Configure the gateway to call `/oauth2/auth`, send unauthenticated users to `/oauth2/start`, and copy only the two identity headers to Dagu. The gateway must overwrite client-supplied values even when the auth response leaves a header out.

### Existing ingress-nginx Deployments

::: warning ingress-nginx is retired
The Kubernetes project retired ingress-nginx in March 2026, and it gets no more security fixes. Use this example only while you migrate an existing installation to a supported Gateway API implementation or ingress controller. See the [retirement notice](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/).
:::

```yaml
metadata:
  annotations:
    nginx.ingress.kubernetes.io/auth-url: "http://oauth2-proxy.auth.svc.cluster.local/oauth2/auth"
    nginx.ingress.kubernetes.io/auth-signin: "https://$host/oauth2/start?rd=$escaped_request_uri"
    nginx.ingress.kubernetes.io/auth-response-headers: "X-Auth-Request-User,X-Auth-Request-Groups"
```

Keep oauth2-proxy's `/oauth2/start` and callback routes reachable on the same public host name.

## Helm and Kubernetes

The chart uses camel-case values:

```yaml
ui:
  replicas: 1

auth:
  mode: builtin
  proxy:
    enabled: true
    headers:
      user: X-Auth-Request-User
      groups: X-Auth-Request-Groups
    roleMapping:
      defaultRole: viewer
      defaultNamespaceAccess: none
      groupMappings:
        dagu-admins: admin

config:
  ipAccess:
    # Pod range of the component that forwards requests to Dagu.
    trustedProxies:
      - 10.42.0.0/16
```

The chart refuses proxy authentication unless `ui.replicas` is `1`, `auth.mode` is `builtin`, the UI Service is a `ClusterIP`, and the chart-managed Ingress is off. It also refuses `DAGU_AUTH_PROXY_*` overrides in `extraEnv`. The UI Deployment uses the `Recreate` strategy, so UI upgrades briefly interrupt browser access.

Create the authenticated Ingress, Gateway, or service-mesh route yourself, and expose no `LoadBalancer`, `NodePort`, or route that skips authentication. Start from the chart's [NetworkPolicy example](https://github.com/dagucloud/dagu/blob/main/charts/dagu/examples/proxy-network-policy.yaml) and adjust its namespaces and selectors. Allow the component that forwards requests to Dagu, which is not always the authentication service.

## Verify the Deployment

Before you expose Dagu, check that:

- A valid proxy session creates the expected user and access.
- A forged user or groups header is rejected or overwritten.
- `/proxy-login` from an untrusted address returns `403 access denied`.
- An unrelated host or pod cannot reach the Dagu UI service directly.
- With `require_mapping` on, an unmatched identity is rejected.
- A disabled Dagu user cannot sign in.
- The local recovery administrator works through its restricted path.

## Troubleshoot a Login {#troubleshooting}

| `/proxy-login` result | Meaning |
| --- | --- |
| Redirect to `/setup` | The first administrator does not exist yet |
| `400 invalid request` | The request has a query string or body |
| `400 invalid proxy identity` | The user header is repeated, or a value is invalid or too large |
| `401 proxy identity unavailable` | The user header is missing or empty, or a required groups header is absent |
| `403 access denied` | Untrusted peer, or the license, sign-up policy, mapping, or account state denied login |
| `404 not found` | Proxy authentication is off |
| `405 method not allowed` | A method other than `GET` |

## Account Lifecycle

- Proxy users have no Dagu password: password login, change, and reset do not apply.
- Disabling a user blocks their next login and their next request with an existing session.
- Deleting a user lets the same identity sign up again while `auto_signup` is on. Disable the user to block them for good.
- With `skip_org_role_sync` off, mapping changes apply at the next login.
- Set `auto_signup: false` after rollout to admit only existing proxy users.

Reach the local recovery administrator through a restricted path that removes the identity headers and blocks `/proxy-login`.

## Related

- [Builtin Auth (RBAC)](./builtin)
- [User Management](./user-management)
- [OIDC](./oidc)
- [Kubernetes Deployment](/server-admin/deployment/kubernetes)
