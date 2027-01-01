---
description: What a self-hosted Dagu server sends to Dagu Cloud, what Dagu Cloud keeps and for how long, how remote calls are checked, and where Dagu Cloud runs.
---

# Security and Data Flow

Workflows run only on your servers and their workers. Dagu contains no telemetry, and a server contacts Dagu Cloud only after you connect it to [Dagu Console](https://console.dagu.sh). This page lists what a connected server sends, what Dagu Cloud keeps, and what you trust Dagu Cloud with.

A connected server checks its license with Dagu Cloud. Every other feature stays off until an administrator of the server turns it on, except [workload identity](#workload-identity), which starts when it is first used. Dagu Cloud cannot turn a feature on, or raise what the server allows. A server that must never connect uses an [offline license](/overview/console-connect#air-gapped-servers).

```mermaid
flowchart LR
    D["dagu server or start-all"] -->|"check-in · reports · audit · public keys · token requests"| C["console.dagu.sh"]
    D -->|"Remote MCP"| R["relay.dagu.sh"]
    S["active scheduler"] -->|"public webhooks"| R
    M["MCP clients"] --> C
    C -->|"signed calls"| R
    H["Webhook senders"] --> K["hooks.dagu.sh"] --> R
```

Your server opens every connection between it and Dagu Cloud, over outbound HTTPS. Calls and webhook requests come back over the connections that it opened, so it needs no inbound port, public address, or tunnel.

Dagu Cloud never stores full logs or outputs. It stores the following only when an administrator chooses to send it:

- **Error messages** of failed steps, at the `errors` level of [monitoring](#monitoring).
- **Run parameters**, in [audit entries](#audit-logs).

Dagu masks the secret values that it knows in both before it sends them. See what it can miss in [error messages](/overview/console-monitoring#error-messages) and in [audit entries](/overview/console-audit-logs#masking).

## Connections

Each section says when a connection starts, what the server sends, and what Dagu Cloud keeps. [Firewall](#firewall) lists the hosts to allow.

### License Check-In

For servers you connect to Dagu Console. `dagu server` or `dagu start-all` checks in with `console.dagu.sh`.

- **Sent**: the license and server IDs, the server's name, its Dagu version, and a heartbeat secret.
- **Kept**: the server's record, with the secret only as a hash. A disconnected server is marked inactive.

### Monitoring

Off until you choose a level. The process that holds the license reports to `console.dagu.sh`. See [Monitoring](/overview/console-monitoring).

- **Sent**: health, and at the level you choose, run status and failed steps' error messages. See [What Is Sent](/overview/console-monitoring#what-is-sent).
- **Kept**: runs for 30 days, daily totals for 13 months, and resolved alerts for 90 days. A server silent for 30 days is deleted with what it reported.
- Alert emails and chat messages carry the workflow, server, run ID, and failed steps, and at the error-message level the end of the first error. Emails come from `no-reply@dagu.sh`.

### Audit Logs

Off until you set `cloud.audit`. `dagu server` or `dagu start-all` sends to `console.dagu.sh`. See [Audit Logs](/overview/console-audit-logs).

- **Sent**: the server's audit entries: who did what, when, from which IP address, and through the UI, the API, or MCP, with details such as a run's parameters. For a terminal session, that is its start and end, not what was typed; Dagu 2.31.1 and earlier also recorded typed lines. The values of secrets in Dagu's store and common token formats are masked before they leave.
- **Kept**: for 90 days after they arrive, or longer on a custom plan, in the United States. Only the workspace's owners can read them.

### Public Webhook URLs

Off until you give a webhook a public URL. The scheduler keeps a WebSocket to `relay.dagu.sh`. With [standby schedulers](/server-admin/deployment/high-availability), only the active one does. See [Public Webhook URLs](/server-admin/authentication/public-webhook-urls).

- **Sent**: the server's name and version, the URLs it serves, and each delivery's outcome.
- **Kept**: each request's body and headers, without credentials, until the server takes it, at most 7 days. Each URL's token is kept only as its SHA-256.

### Remote MCP {#remote-access}

Off until an administrator turns it on. Each `dagu server` or `dagu start-all` process keeps a WebSocket to `relay.dagu.sh`, and closes it at once when an administrator turns Remote MCP off. See [Remote MCP](/overview/cloud-remote-access).

- **Sent**: answers to the calls MCP clients make, within the server's level. Dagu Cloud passes them on without storing them.
- **Kept**: nothing. Dagu Cloud keeps no log of calls. Each server records the calls it receives in its own [audit log](/overview/cloud-remote-access#audit-log), which reaches Dagu Cloud only when the server sends its [audit logs](#audit-logs).

### Workload Identity {#workload-identity}

[Workload identity](/features/identity/) lets a DAG sign in to a cloud without a stored key. It starts when a DAG, a setup, or a test first uses an identity on a server connected to Dagu Console. Any DAG author can do that. Dagu then sends the following to `console.dagu.sh`. See the [Security Model](/features/identity/security) of workload identity.

- **Sent**: the server's public signing keys, its license ID, and its server ID. Never the private key, a token, a cloud credential, or the name of a DAG.
- **Kept**: the public keys. Anyone can read them at the server's issuer URL, and clouds use them to check the server's tokens. After you disconnect the server, Dagu Cloud stops publishing the keys and keeps its copy. No date of deletion is set.

### GitHub Accounts {#github-accounts}

Off until you set up Git Sync [through a GitHub account](/server-admin/git-sync#github-account) linked in Dagu Console. The server then asks `console.dagu.sh` for a short-lived access token each time it needs one. It exchanges files with GitHub directly, and Dagu Cloud does not read or write them.

- **Sent**: the server's license and server IDs, and the account, repository, and permissions that the token is for.
- **Kept**: the account's name, ID, and type, whether the app reaches all or selected repositories, who linked it, and when. Dagu Cloud also notes which server uses which repository. Disconnecting the account in Dagu Console deletes all of this, except its entries in the workspace's audit log.

### Other Outbound Connections

- **Update check.** `dagu server` and `dagu start-all` ask the GitHub API for the latest release when they start and once a day, to show an update notice in the UI. Only the release list is fetched; nothing about the server is sent. Turn it off with `check_updates: false`. `dagu upgrade` checks GitHub only when you run it.
- **Tracing.** Traces go only to your own [OpenTelemetry collector](/server-admin/opentelemetry), and only if you configure one.

## Firewall

Allow outbound HTTPS (port 443) for the features you use. Workers need nothing for them. A step with an identity also needs its [cloud's endpoints](/features/identity/architecture#connections-to-allow).

| Feature | Opened by | Host |
| --- | --- | --- |
| License check-in, monitoring, audit logs | `dagu server` or `dagu start-all` | `console.dagu.sh` |
| Public webhook URLs | The active scheduler | `console.dagu.sh`, `relay.dagu.sh` |
| Remote MCP | Each process that serves the UI | `console.dagu.sh`, `relay.dagu.sh` |
| Workload identity | The Dagu server, the coordinator, and runs on the server's host | `console.dagu.sh` |
| Git Sync through a GitHub account | `dagu server`, `dagu start-all`, or `dagu sync` | `console.dagu.sh`, `api.github.com`, `github.com` |
| Update notice (`check_updates`) | `dagu server` or `dagu start-all` | `api.github.com` |

`hooks.dagu.sh` is where webhook senders post; your server never contacts it.

## How a Remote Call Is Checked

<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-call-portrait.svg" width="480" height="690">
  <img src="/mcp/mcp-call.svg" width="720" height="520" alt="1: the MCP client sends a tool call with its token. 2: Dagu Console checks the four limits. 3: it signs the call for one request and one server, valid for at most a minute. 4: the relay forwards it over the server's WebSocket. 5 to 7: the server verifies the signature, applies its level and runs the tool, and writes its audit log. 8: the answer returns, and Dagu Cloud does not store it." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

- **Dagu Cloud signs each call.** It first checks what the connection may do (below), then signs the call with its Ed25519 key. The signature names the user, their role, and the MCP client, lasts one minute, is accepted once, and covers the exact request.
- **The relay passes it on.** It holds no signing key, so it cannot make a call your server accepts, and a call changed on the way fails the server's check.
- **Your server decides.** It verifies the signature with Dagu Cloud's public key and refuses a call that is expired, reused, or made for another server or request. It runs the call as `cloud:` and the user's ID, with the lower of the signed role and the server's own level, and never as `manager` or `admin`.
- **Calls reach only the MCP tools**: never the terminal, users, API keys, the license, or the Remote MCP settings.

## What an MCP Client May Do

An MCP client connected to Dagu Cloud reads what servers reported and, where Remote MCP is on, calls the servers themselves. A call gets the lowest of four limits:

- **The connection**: the workspaces, servers, and access (read, operate, or edit) chosen when the client was connected.
- **The workspace's MCP policy**, set by its owners in Dagu Console.
- **The member's role on the workspace's servers**, set by its owners.
- **The server's Remote MCP [role](/overview/cloud-remote-access#levels)**, set by the server's administrator, for calls to the server itself.

Deciding a step that waits for a person also needs approvals allowed by the connection, the MCP policy, and the server. Owners see every connection to their workspace and can end any of them. Members can end their own, and leaving a workspace ends a member's access to it. See [Revoke Access](/mcp/dagu-cloud-access#revoke-access).

## What You Trust Dagu Cloud With

Each point applies only to a server that uses the feature.

- **Answers to remote calls.** The relay runs on Cloudflare and terminates TLS, so each answer passes through its memory unencrypted. An answer can include logs.
- **Remote calls.** Whoever controlled Dagu Cloud could call the server, up to its Remote MCP level, and approve waiting steps if the server allows approvals. Choose the lowest level that you need.
- **Webhook requests.** Dagu Cloud delivers the requests that start a DAG through its public URL. Each URL starts only its own DAG. Once you [choose its sender](/server-admin/authentication/public-webhook-urls#choose-the-sender), your server accepts only requests with that sender's valid signature.
- **Identity keys.** AWS, Azure, and OIDC services trust the keys that Dagu Cloud publishes for your server. Whoever controlled Dagu Cloud could publish a key of their own and sign in as any DAG that these services trust. Google Cloud and Vault take the keys from you alone.

## AI Providers

When an MCP client reads a run or its logs through Dagu Cloud, the answer goes to the client and to its provider, such as Anthropic or OpenAI, under that provider's terms. Every level, viewer included, can read logs. Choose each server's level and the workspace's MCP policy with that in mind. How long a provider keeps that data depends on your agreement with it and on the client you use. Zero data retention, where offered, is arranged with the provider, not in Dagu. It limits storage, not processing, and does not cover every client, so check yours.

## Where Dagu Cloud Runs

- **Dagu Console and its database**: Google Cloud, `us-central1` (United States), encrypted at rest. Each workspace's data is kept apart by row-level security in the database.
- **Relay and waiting webhook requests**: Cloudflare Workers and Durable Objects.
- **Sign-in**: Auth0. **Email**: Resend. **Payments**: Stripe.

See the [Privacy Policy](https://dagu.sh/privacy) for how personal data is handled.

## Reporting a Vulnerability

Email `company@descarty.com` with a subject such as `Security report: Dagu`, or use GitHub's private vulnerability reporting for `dagucloud/dagu`. Please do not open a public issue. See the [security policy](https://github.com/dagucloud/dagu/security/policy).

## Related Pages

- [Monitoring](/overview/console-monitoring)
- [Public Webhook URLs](/server-admin/authentication/public-webhook-urls)
- [Remote MCP](/mcp/dagu-cloud)
- [Architecture](/overview/architecture)
- [Plans and Licenses](/overview/self-host-license)
