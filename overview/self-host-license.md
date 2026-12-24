---
description: Compare Community, Team, and Pro, connect a self-hosted Dagu server to a Dagu Console workspace, and see what happens when a plan or trial ends.
---

# Plans and Licenses

Dagu is open source and free to run on any number of servers. This is the Community plan. A Team or Pro license turns on single sign-on, role-based access control (RBAC), audit logs, and incident routing on each server it covers, and gives those servers paid monitoring in [Dagu Cloud](/overview/dagu-cloud). Team and Pro differ only in how many servers they cover.

| Plan | Monthly | Yearly | Servers covered |
| --- | --- | --- | --- |
| Community | Free | Free | Any number, without license features |
| Team | $50 | $500 | 3 |
| Pro | $150 | $1,500 | 15 |

- **Workers** do not count as servers and need no license.
- **Yearly billing** costs ten months. Plans are paid by card.
- **More servers, other terms, or payment by invoice and bank transfer**: [contact the Dagu team](https://dagu.sh/contact) for a custom plan. The [pricing page](https://dagu.sh/pricing) lists the same prices.

## What Each Plan Turns On

### On Each Server

| Capability | Community | Team or Pro |
| --- | --- | --- |
| Workflows, UI, workers, notification routing | ✓ | ✓ |
| [API keys](/server-admin/authentication/api-keys) | Unlimited | Unlimited |
| Single sign-on ([OIDC](/server-admin/authentication/oidc) or a [trusted proxy](/server-admin/authentication/proxy)) | - | ✓ |
| [User management](/server-admin/authentication/user-management) | Unlimited users, all admins | Unlimited users |
| [Role-based access control (RBAC)](/server-admin/authentication/user-management#roles) | - | ✓ |
| [Audit logs](/server-admin/server#audit-logging) | - | ✓ |
| [Incident routing](/web-ui/incidents) | - | ✓ |

The **Features** list on a server's **Plan & features** page shows which of these its license includes.

### In Dagu Cloud

A Community server can still use Dagu Cloud on free monitoring: up to 3 servers per workspace, on Dagu v2.19.2 or later. [Free and Paid](/overview/console-monitoring#free-and-paid) lists every monitoring limit.

| Capability | Free monitoring | Team or Pro |
| --- | --- | --- |
| Servers | 3 per workspace | 3 or 15 |
| [Workload identity](/features/identity/) (beta) | ✓ | ✓ |
| Reports | Every 5 minutes, up to 100 runs a day | Every minute, up to 2,000 runs a day |
| Run history | 7 days | 30 days |
| Alerts | Email to owners | Email to owners and the members and addresses you add, Slack, Teams, Google Chat, Discord, PagerDuty, and webhooks |
| Alert rules and deadlines | - | ✓ |
| Machine CPU, memory, and disk, weekly summary | - | ✓ |
| [Server audit logs, kept 90 days](/overview/console-audit-logs) | - | ✓ |
| [People in the workspace](/overview/console-members) | Owner only | Up to 10 |
| [Public webhook URLs](/server-admin/authentication/public-webhook-urls) | 1 per server | Up to 1,000 per server |
| [Remote access](/overview/cloud-remote-access): MCP clients and actions from Dagu Console | - | ✓ |
| [Job runs](/overview/console-job-runs) a month | 1,000 | 10,000 on Team, 20,000 on Pro |

Run Monitoring plans add job runs without covering any server: 10,000 runs a month for $19 per month or $190 per year, and 100,000 for $99 per month or $990 per year. See [Job Runs](/overview/console-job-runs).

## Trial

A 14-day trial gives up to 3 servers everything Team and Pro include, with two exceptions:

- The workspace cannot invite people.
- Each server has one public webhook URL.

It needs no credit card. Start it with **Start free trial** on **Plan & features**, checked by default when you connect a server and offered again for a server on free monitoring, or with **Start 14-Day Free Trial** on the **Servers** page in Dagu Console. Workspace owners get an email when the trial is about to end and another when it has ended.

## Connect a Server

A Dagu Console workspace has one server slot per server its plan covers, or 3 slots in a trial or on free monitoring. Each Dagu server that uses the workspace's license takes one slot. The **Servers** page in Dagu Console lists every connected server with its status, Dagu version, and last report.

```mermaid
sequenceDiagram
    participant D as Dagu server
    participant C as Dagu Console
    actor O as Workspace owner
    D->>C: Request a license, with a code
    O->>C: Check the code, choose the workspace, approve
    C-->>D: Signed license
    loop Every hour
        D->>C: Check in
        C-->>D: License, renewed or changed
    end
```

The server always opens the connection. Connecting shares only the license check-in unless [monitoring](/overview/console-monitoring), [public webhook URLs](/server-admin/authentication/public-webhook-urls), or [remote access](/overview/cloud-remote-access) is on. See [Security and Data Flow](/overview/security).

### From the UI {#from-the-web-ui}

![The Connect to Dagu Cloud card on Plan & features, with three reporting levels, a checkbox to use the server from MCP clients, a checkbox to try paid features for 14 days, and the Connect for free button](/license-connect-card.png)

1. Open **Plan & features** as an administrator.
2. On the **Connect to Dagu Cloud** card, choose what the server reports. Check **Remote MCP through Dagu Cloud** to turn on [remote access](/overview/cloud-remote-access) as well. **Start free trial** is checked by default; uncheck it to connect without starting the trial.
3. Select **Connect and start trial**, or **Connect for free** when the trial is unchecked.
4. Dagu Console opens in a new tab. Sign in or sign up, check that it shows the same code as Dagu, choose the workspace, and approve the server. Dagu waits up to an hour for the approval.

Dagu loads the license within a few seconds. The **Overview** card then shows the plan, workspace, server name, and last check-in, and **Manage in Dagu Console** opens the server's page.

### From the Command Line

Run `dagu license activate` without a key when the server's UI is not reachable from your browser:

```bash
dagu license activate --report runs
```

Dagu prints a URL. Open it in any browser and approve the server as a workspace owner. The license is saved once approved; restart a running Dagu server to load it.

- `--report` sets what the server reports: `runs`, `errors`, `health`, or `off`. Dagu asks when it is omitted. See [Monitoring](/overview/console-monitoring#from-the-command-line).
- `--remote-access` sets the highest role for calls through Dagu Cloud: `off`, `viewer`, `operator`, or `developer`.
- `dagu license check` prints the license status.

### With a Server Key

For containers, fleets, and other automated setups, select **Create server key** under **Add a server** on the **Servers** page in Dagu Console, and give the key to each server:

```bash
export DAGU_LICENSE_KEY=DAGU-XXXX-XXXX-XXXX-XXXX
```

The key also works as `license.key` in the configuration file, or in **License key** on **Plan & features**.

- Every server that starts with the key takes a slot until the workspace's slots are used up.
- **Replace server key** issues a new key. Servers already connected stay connected; the previous key stops connecting new ones.
- New servers, and servers that lost their data directory, need the current key.

### Keep the Server's Identity {#keep-the-server-s-identity}

Dagu stores the server's ID and license in the `license` folder of the data directory (`paths.data_dir`). Persist that directory in containers. Without it, every restart registers as a new server and takes another slot, until the workspace runs out of slots.

### Name Servers

Dagu Console shows each server by the name it reports: `license.server_name`, else the hostname. In Docker and Kubernetes the hostname is often a random container ID, so set a name:

```yaml
license:
  server_name: prod-eu-1
```

or `DAGU_LICENSE_SERVER_NAME=prod-eu-1`. The server sends it at every check-in, so a change shows in Dagu Console within an hour.

To rename a server by hand, use **Server name** on the server's **Settings** tab in Dagu Console, or **Rename** next to **Server** on **Plan & features** in Dagu. Both set the same name, which Dagu Console and Dagu show in place of the reported one. Clear it to show the reported name again.

### Check-ins and Disconnecting {#check-ins-and-disconnecting}

Connected servers check in with Dagu Console every hour. **Check now** on **Plan & features** checks in at once, and the page also checks in when you return to it from Dagu Console.

| To disconnect | Where | Effect |
| --- | --- | --- |
| From the server | **Disconnect** on **Plan & features**, or `dagu license deactivate` | Frees the slot right away |
| From Dagu Console | **Disconnect server** on the server's **Settings** tab, or **Disconnect** on the **Servers** page for a server that stopped reporting | The server stops using the license at its next check-in |

- A server whose license comes from `DAGU_LICENSE` or `DAGU_LICENSE_KEY` cannot disconnect itself. Remove the variable and restart Dagu.
- A server that still has the server key connects again when it restarts. Replace the key to prevent that.
- Slots are never freed automatically. A server that is gone for good keeps its slot until it is disconnected.

### Air-Gapped Servers

A server that cannot reach Dagu Console uses an offline license, which never checks in. On a plan or during a trial:

1. On the **Servers** page in Dagu Console, open **Add a server**, enter a **Server name** under **Offline server**, and select **Add offline server**.
2. Copy the license token. It is shown once.
3. Give it to the server as `DAGU_LICENSE=<token>`, or save it to a file and set `DAGU_LICENSE_FILE`. Dagu also reads `license/license.jwt` in the data directory.

An offline server holds a slot until its license is revoked. A license made during a trial is valid until the trial ends. For central monitoring and alerts inside an air-gapped network, see [Private Control Plane](/server-admin/deployment/closed-network#private-control-plane).

## When a Plan or Trial Ends

When a plan ends, its license is suspended. At each server's next check-in, within an hour:

- Up to 3 servers on Dagu v2.19.2 or later move to free monitoring, in the order they check in, while a free slot is open.
- Every other server stops using the license and runs as Community.

Single sign-on, audit logs, and incident routing turn off. With RBAC off, users keep their roles, but any role you assign is `admin`. A server that cannot reach Dagu Console keeps its paid features until 14 days after the license's end date.

When a trial ends, its servers move to free monitoring the same way, with no 14-day period.

## Related Pages

- [Dagu Cloud](/overview/dagu-cloud)
- [Monitoring](/overview/console-monitoring)
- [Remote Access from Dagu Cloud](/overview/cloud-remote-access)
- [Members](/overview/console-members)
- [Licensing FAQ](/overview/licensing-faq)
