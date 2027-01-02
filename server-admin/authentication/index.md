---
description: Choose how people, scripts, and external systems sign in to a Dagu server, and see how each request is authenticated.
---

# Authentication

The setting `auth.mode` decides how people and programs sign in to the UI and the REST API: `builtin`, `basic`, or `none`. The default, `builtin`, gives each person an account with a role, and adds API keys for automation, webhook tokens for external triggers, and single sign-on through OIDC or an authenticating proxy.

## Choose a Mode

| Setup | Use | Configure |
| --- | --- | --- |
| A team, or any server reachable from a network you do not fully control | `builtin` (default) | [Builtin Auth (RBAC)](./builtin) |
| Sign-in through Google, Okta, Entra ID, Keycloak, Auth0, or another OpenID Connect provider | `builtin` with `auth.oidc` | [OIDC](./oidc) |
| A reverse proxy (oauth2-proxy, a gateway) already authenticates users | `builtin` with `auth.proxy` | [Proxy Authentication](./proxy) |
| A gateway signs people in and a policy engine decides access to the API, the UI, and MCP | `none` with `auth.external` | [External Authorization](./external-authorization) |
| One shared account for a small private server | `basic` | [Basic Auth](./basic) |
| A single-user machine, or a network where something else controls access | `none` | [Server Configuration](/server-admin/server#allowed-host-names) |

OIDC, proxy authentication, external authorization, and RBAC need a Team or Pro license. User management needs none; without a license, every user you add is an admin. See [Plans and Licenses](/overview/self-host-license).

## How a Request Is Authenticated

In `builtin` mode, every sign-in method ends in the same Dagu session token. Scripts send an API key instead, and external systems call a webhook with a token that starts one workflow.

```mermaid
flowchart TB
  P[Password login] --> S[Session token]
  O[OIDC provider] --> S
  X[Authenticating proxy] --> S
  S --> C[Check token, apply role]
  K["API key (dagu_...)"] --> C
  C --> A[UI and REST API]
  W["Webhook token (dagu_wh_...)"] --> H[One workflow's webhook]
```

- **Session token**: a JWT signed by the server. The browser sends it as `Authorization: Bearer <token>`. It expires after `auth.builtin.token.ttl` (24 hours by default).
- **API key**: a long-lived credential for automation. It acts as its owner, a user or a [service account](./service-accounts), and can expire. See [API Keys](./api-keys).
- **Webhook token**: valid only for the trigger endpoint of one workflow. See [Webhooks](./webhooks).
- A request without a valid credential gets `401 Unauthorized`. A valid credential whose role is too low gets `403 Forbidden`.

`/api/v1/health`, `/api/v1/auth/login`, and `/api/v1/auth/setup` need no credential. Webhook trigger endpoints check their own token.

In `basic` mode, every request carries the shared username and password and acts as an admin. In `none` mode, Dagu checks only the request's host name, unless [external authorization](./external-authorization) is on.

## Roles

| Role | Can do |
| --- | --- |
| `admin` | Everything, including users, API keys, and server settings |
| `manager` | Everything a developer can, plus audit and event logs |
| `developer` | Create, edit, delete, run, and stop workflows; manage webhooks |
| `operator` | Run, stop, retry, and approve workflow runs |
| `viewer` | Read workflows, runs, and logs |

Roles apply to users and service accounts. A service account's keys use the account's roles. A user owned key has its own roles, capped by its owner's current access. [User Management](./user-management) covers server-wide and per-namespace roles.

## Related {#in-this-section}

- [TLS/HTTPS](./tls): serve the UI and API over HTTPS
- [OIDC Namespace Access](./oidc-workspace-access): give roles by the groups of your identity provider
- [Public Webhook URLs](./public-webhook-urls): receive GitHub, Stripe, or Slack events without an open port
- [Remote Nodes](./remote-nodes): the credential that one Dagu server uses to reach another
- [MCP Authentication](/mcp/authentication): API keys for MCP clients
