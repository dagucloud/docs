---
description: Use every Dagu server in a workspace from Claude, ChatGPT, Cursor, or a coding agent through one Dagu Cloud endpoint, with OAuth sign-in and no inbound port.
---

# Remote MCP

Remote MCP gives Claude, ChatGPT, and coding agents one endpoint for every Dagu server in a workspace. The client reads runs and logs, retries and stops runs, and edits DAGs, as far as you allow:

```text
https://console.dagu.sh/mcp
```

Each member signs in with OAuth and chooses what the client may reach. Servers connect out to Dagu Cloud, so they need no public address, open port, or API key. To connect a client to one server with an API key instead, see the [Quickstart](/mcp/quickstart).

## How It Works

<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-architecture-portrait.svg" width="480" height="790">
  <img src="/mcp/mcp-architecture.svg" width="720" height="500" alt="An MCP client connects to Dagu Console at console.dagu.sh with OAuth. Dagu Console sends signed calls through the relay at relay.dagu.sh to Dagu servers over a WebSocket each server opens, and servers report to Dagu Console. Servers accept no inbound connections." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

Without Remote MCP on a server, clients read only what that server [reports](/overview/console-monitoring) to Dagu Console. Logs and actions need it, and the Team or Pro plan, or a [trial](/overview/self-host-license#trial).

## Set It Up {#connect}

1. **[Turn it on](/overview/cloud-remote-access)** on each server, and choose the highest role that a call may get. A server administrator does this once.
2. **[Connect a client](/mcp/dagu-cloud-clients)** to the endpoint, sign in, and choose what it may reach. Each member does this for their own clients.

## What You Can Ask

| Ask | The client |
| --- | --- |
| "What needs attention across my servers?" | Lists failed runs, waiting steps, and server alerts, the most urgent first |
| "Why did `nightly-backup` fail on batch-1?" | Reads the run and the failed step's log |
| "Retry it from the failed step." | Retries the run from that step |
| "Run `nightly-backup` at 2:00 instead." | Previews the DAG change, then applies it |
| "Which `env=prod` servers have failed runs?" | Finds the servers [labeled](/mcp/dagu-cloud-tools#labels) `env=prod`, then reads their failed runs |
| "Create a DAG on batch-1 that backs up `/srv/data` to S3 every night." | Writes the DAG from what batch-1's DAGs use, previews and applies it, then runs it until it succeeds |

The retry needs **Read and operate** access, and the DAG changes need **Read, operate, and edit DAGs**. Each member [chooses the access](/mcp/dagu-cloud-clients#sign-in-and-choose-access) at sign-in.

## Work in the Chat {#in-the-chat}

Claude, ChatGPT, and other clients that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) draw the answer as a view you can act on:

![The Dagu Cloud view in a chat, on the Attention tab: nightly-backup failed on batch-1 with an S3 AccessDenied error and Retry, Explain, and Acknowledge buttons; deploy-api waits for a person with a Review button; and the etl server's disk is almost full.](/mcp-in-chat.png)

- Move between **Attention**, **Servers**, **Alerts**, **Runs**, and **Workflows**.
- Open a run's steps and logs, and retry it from the start or from a failed step, or stop it.
- Approve or reject a waiting step, and fill in the form of a human task.
- Acknowledge or snooze an alert, or select **Explain** to ask the client about it.
- Compare a DAG change with what is on the server before you apply it.

The view offers only actions that would work. Where a plan, a limit, or Remote MCP stands in the way, it says so and links to the fix. The client's model sees what you do in the view. Clients without MCP Apps get the same answers as text.

## Pages in This Section

| Page | Covers |
| --- | --- |
| [Turn On Remote MCP](/overview/cloud-remote-access) | The setting on a server, its role, approvals, and audit log |
| [Connect a Client](/mcp/dagu-cloud-clients) | Setup for each client, sign-in, and refused calls |
| [Access and Security](/mcp/dagu-cloud-access) | What limits a call, what leaves your server, and how to revoke access |
| [Dagu Cloud Tools](/mcp/dagu-cloud-tools) | Every tool, read target, and prompt |
