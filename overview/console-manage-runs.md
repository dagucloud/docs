---
description: Read logs, retry and stop runs, and approve waiting steps of your own servers from Dagu Console in a browser.
---

# Manage Runs

In [Dagu Console](https://console.dagu.sh), you can read the log of a failed step, retry or stop a run, and approve a step that waits for a person. The run stays on your own server, and you need no access to the server's network.

## Before You Begin

- An admin of the server turns on [Remote Access](/overview/cloud-remote-access#turn-it-on) and chooses the highest role that it allows.
- The server's [monitoring](/overview/console-monitoring) is on. A run appears in Console once the server reports it.

## Actions {#actions}

| Action | Where | Role needed |
| --- | --- | --- |
| **View log** | A run's page, or a failure alert | Viewer |
| **Retry** | A finished run's page, or a failure alert | Operator |
| **Stop** | A running run's page, or an alert for a run that runs too long | Operator |
| **Approve**, **Reject** | A waiting run's page, linked from **Needs attention** on **Overview** | Operator, and [**Human tasks**](/overview/cloud-remote-access#approvals) on the server |

- You get the lower of your **Server role** in Dagu Cloud and the role that the server allows. A button that you cannot use is disabled and says why.
- **View log** shows the last 200 lines of a step's log. Dagu Cloud does not keep them.
- A step that asks for a form, or a wait inside a sub-workflow, opens in Dagu instead.
- Each action is in the server's [audit log](/overview/cloud-remote-access#audit-log) with your email.

## When an Action Is Refused {#troubleshooting}

Console shows the reason next to the disabled button or after the action.

| Message | Fix |
| --- | --- |
| The server is not connected for calls. | Start the server, and check that **Connection** shows **Connected** in its **Remote MCP** section. |
| Remote access on this server allows only reading. | Change the server's role to **Operator** or **Developer**. |
| Remote approvals are off on this server. | Turn on **Human tasks** on the server. |
| This server's Dagu is too old for calls from Dagu Cloud. | Upgrade the server to v2.22 or later. |
| The server refused Dagu Cloud's signature. | Sync the server's clock with NTP. A signature is valid for one minute. |
| The server did not answer in time. | The action may have run anyway. Check the run before you try again. |

## Related

- [Console Pages](/overview/console-monitoring-pages): what each page shows
- [Members](/overview/console-members): who gets which server role
- [Dagu Cloud MCP](/mcp/dagu-cloud): do the same from Claude, ChatGPT, and other MCP clients
