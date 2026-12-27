---
description: "Dagu Cloud is the control plane for self-hosted Dagu servers: watch, alert on, and act on runs from Dagu Console or MCP clients. Servers connect out; workflows run only on them."
---

# Dagu Cloud

Dagu Cloud is the control plane for the Dagu servers that you host: one place to see their runs, get alerts, and retry or stop a run. Connect each server once, then use all of them from [Dagu Console](https://console.dagu.sh), the web app of Dagu Cloud, or from MCP clients such as Claude and ChatGPT.

Workflows run only on your servers. Each server opens its own outbound connections to Dagu Cloud, nothing connects in, and a server keeps running its workflows while Dagu Cloud is out of reach.

```mermaid
flowchart TB
    P[Members] -->|Dagu Console| C[Dagu Cloud]
    A[MCP clients] -->|MCP, OAuth| C
    S[Your Dagu servers] <-->|outbound only| C
    C -->|alerts| N[Email, chat, PagerDuty, webhooks]
```

## What It Does

| Area | What you get |
| --- | --- |
| **See** | Every server's health, runs, failures, and trends on one set of pages, with each machine's CPU, memory, and disk over the last day and its distributed workers. See [Monitoring](/overview/console-monitoring). |
| **Alert** | One alert per problem: a failed workflow, a missed deadline, a run far past its usual time, a silent server, a full disk, too few workers. By email, and with a plan or trial to chat, PagerDuty, or a webhook. See [Alerts and Email](/overview/console-monitoring-alerts). |
| **Act** | Read a failed step's log, retry or stop a run, and approve or reject a step waiting for a person, from Dagu Console. See [Manage Runs](/overview/console-manage-runs). |
| **MCP** | One endpoint, `https://console.dagu.sh/mcp`, for every server in a workspace. Clients read runs and logs, start and retry workflows, and edit DAGs, as each member's role and each server allow. See [MCP](/mcp/dagu-cloud). |
| **Audit** | Each server's audit entries, which record who did what. Dagu Cloud keeps them for 90 days, next to the changes made in Dagu Console, also when the server or its disk is lost. See [Audit Logs](/overview/console-audit-logs). |
| **Team** | Up to 10 people per workspace on Team or Pro, each with their own sign-in and server roles. See [Members](/overview/console-members). |
| **Licenses** | With Team, Pro, or a trial, each connected server gets its license from Dagu Cloud, which turns on single sign-on, role-based access control, audit logs, and incident routing on the server. See [Plans and Licenses](/overview/self-host-license). |

Dagu Cloud also gives a DAG's webhook a [public URL](/server-admin/authentication/public-webhook-urls) for servers with no public address, and lets short-lived machines such as Kubernetes Jobs report [job runs](/overview/console-job-runs) without a server.

## Get Started

1. **Connect the server**: in its UI under **Administration** › **Plan & features**, from a shell with `dagu license activate`, or with a server key. See [Connect a Server](/overview/console-connect).
2. **Turn on monitoring** so the server reports its health and runs. See [Choose What a Server Reports](/overview/console-monitoring#turn-it-on).
3. **Turn on Remote MCP** to use the server from MCP clients and act on runs from Dagu Console, and choose the highest role the server allows. See [Remote MCP](/overview/cloud-remote-access#turn-it-on).

[Get Your First Alert](/overview/console-monitoring#get-your-first-alert) walks through steps 1 and 2 from the UI in a few minutes.

## What Stays on Your Servers

- **Workflows**, their commands, and their secrets run only on your servers. Dagu Cloud never runs them.
- **Reports** carry metadata, plus the error messages of failed steps only at the level that sends them. Full logs, outputs, parameters, and secrets are [never sent](/overview/console-monitoring#never-sent).
- **Audit entries** are sent only after an administrator sets `cloud.audit`, with known secrets masked. See [Audit Logs](/overview/console-audit-logs).
- **Remote MCP** is off until the server's administrator turns it on, and the server sets the highest role any call gets. Each call is signed for one request and recorded in the server's own audit log. See [Security and Data Flow](/overview/security).
- **Offline licenses** never connect to Dagu Cloud.

## Plans

- **Free**: up to 3 servers per workspace with [free monitoring](/overview/console-monitoring#free-and-paid): reports every 5 minutes, 7 days of run history, and alert emails to owners and admins. The servers stay on Community.
- **Team and Pro**: 3 or 15 servers with every feature above, including licenses, alerts to chat, PagerDuty, and webhooks, acting on runs, and up to 10 people.
- **Trial**: 14 days for up to 3 servers with Team's features, no card needed. Inviting people needs Team or Pro.

Prices and the full comparison are on [Plans and Licenses](/overview/self-host-license) and the [pricing page](https://dagu.sh/pricing).

## Private Deployment

Organizations that cannot connect to Dagu Cloud, or that want the control plane inside their own network, can have it deployed there under an Enterprise agreement. See [Private Control Plane](/server-admin/deployment/closed-network#private-control-plane).

## Related Pages

- [Monitoring](/overview/console-monitoring)
- [Alerts and Email](/overview/console-monitoring-alerts)
- [Remote MCP](/mcp/dagu-cloud)
- [Plans and Licenses](/overview/self-host-license)
- [Security and Data Flow](/overview/security)
