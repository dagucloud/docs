---
description: Compare the Community, Team, and Pro plans, start a trial, and see what happens when a plan or trial ends.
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

The **Features** list under **Administration** › **Plan & features** in Dagu shows which of these the server's license includes.

### In Dagu Cloud

A Community server can still use Dagu Cloud on free monitoring: up to 3 servers per workspace. [Free and Paid](/overview/console-monitoring#free-and-paid) lists every monitoring limit.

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
| [Remote MCP](/overview/cloud-remote-access): MCP clients and actions from Dagu Console | - | ✓ |
| [Job runs](/overview/console-job-runs) a month | 1,000 | 10,000 on Team, 20,000 on Pro |

Run Monitoring plans add job runs without covering any server: 10,000 runs a month for $19 per month or $190 per year, and 100,000 for $99 per month or $990 per year. See [Job Runs](/overview/console-job-runs).

## Trial

A 14-day trial gives up to 3 servers everything Team and Pro include, with two exceptions:

- The workspace cannot invite people.
- Each server has one public webhook URL.

It needs no credit card. Start it in one of these places:

- **In Dagu**, with **Start free trial** under **Administration** › **Plan & features**. It is checked by default when you connect a server, and offered again for a server on free monitoring.
- **In Dagu Console**, with **Start 14-Day Free Trial** on the **Servers** page.

Workspace owners get an email when the trial is about to end and another when it has ended.

## When a Plan or Trial Ends

When a plan ends, its license is suspended. At each server's next check-in, within an hour:

- Up to 3 servers move to free monitoring, in the order they check in, while a free slot is open.
- Every other server stops using the license and runs as Community.

Single sign-on, audit logs, and incident routing turn off. With RBAC off, users keep their roles, but any role you assign is `admin`. A server that cannot reach Dagu Console keeps its paid features until 14 days after the license's end date.

When a trial ends, its servers move to free monitoring the same way, with no 14-day period.

## Connect a Server {#connect-a-server}

A plan or trial applies to a server once it is [connected to the workspace](/overview/console-connect). An air-gapped server uses an [offline license](/overview/console-connect#air-gapped-servers). To name or disconnect servers, see [Manage Servers](/overview/console-servers-manage).

## Related Pages

- [Dagu Cloud](/overview/dagu-cloud)
- [Monitoring](/overview/console-monitoring)
- [Remote MCP](/mcp/dagu-cloud)
- [Members](/overview/console-members)
- [Licensing FAQ](/overview/licensing-faq)
