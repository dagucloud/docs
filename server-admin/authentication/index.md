---
description: Choose how people, scripts, and external systems sign in to a Dagu server, and see how each request is authenticated.
---

# Authentication

Dagu checks every Web UI and REST API request against one of three modes set by `auth.mode`. The default, `builtin`, gives each person an account with a role, and adds API keys for automation, webhook tokens for external triggers, and single sign-on through OIDC or an authenticating proxy.

## Choose a Mode

| Setup | Use | Configure |
| --- | --- | --- |
| A team, or any server reachable from a network you do not fully control | `builtin` (default) | [Builtin Auth (RBAC)](./builtin) |
| Sign-in through Google, Okta, Entra ID, Keycloak, Auth0, or another OpenID Connect provider | `builtin` with `auth.oidc` | [OIDC](./oidc) |
| A reverse proxy (oauth2-proxy, a gateway) already authenticates users | `builtin` with `auth.proxy` | [Proxy Authentication](./proxy) |
| A gateway signs people in and a policy engine decides access to the API, the Web UI, and MCP | `none` with `auth.external` | [External Authorization](./external-authorization) |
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
  C --> A[Web UI and REST API]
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

Roles apply to users and service accounts. A service account's keys use the account's role. A user owned key has its own role, capped by its owner's current access. [User Management](./user-management) covers per-workspace roles.

## In This Section

| Page | Covers |
| --- | --- |
| [Builtin Auth (RBAC)](./builtin) | Token settings, first admin, password login |
| [User Management](./user-management) | Accounts, roles, workspace access |
| [API Keys](./api-keys) | Credentials for CI, scripts, MCP clients, A2A callers, and remote nodes |
| [Service Accounts](./service-accounts) | Identities for automation that hold a role and several keys |
| [Webhooks](./webhooks) | Starting a workflow from another system |
| [Public Webhook URLs](./public-webhook-urls) | Receiving GitHub, Stripe, or Slack events without an open port |
| [OIDC](./oidc) and [OIDC Workspace Access](./oidc-workspace-access) | Single sign-on and group-to-role mapping |
| [Proxy Authentication](./proxy) | Identity headers from an authenticating proxy |
| [External Authorization](./external-authorization) | A gateway's signed identity token and an AuthZEN policy decision point |
| [TLS/HTTPS](./tls) | Serving the Web UI and API over HTTPS |
| [Remote Nodes](./remote-nodes) | Credentials one Dagu server uses to reach another |

MCP clients authenticate with API keys too. See [MCP Authentication](/mcp/authentication).
