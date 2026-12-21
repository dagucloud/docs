---
description: Connect Claude, ChatGPT, Cursor, or a coding agent to every Dagu server in a workspace through one endpoint. Members sign in with OAuth; servers open no inbound port.
---

# MCP

Connect Claude, ChatGPT, Cursor, or a coding agent to every Dagu server in a workspace through one endpoint:

```text
https://console.dagu.sh/mcp
```

Each member signs in with OAuth and chooses what the client may reach. Servers connect out to Dagu Cloud, so they need no public address, open port, or API key. To connect a client to one server with an API key instead, see [Connect Directly to a Server](#connect-directly-to-a-server).

## Connect a Client {#connect}

### 1. Turn On Remote MCP on Each Server

A server administrator does this once per server, in Dagu:

1. Open **Plan & features**.
2. On the **Connect to Dagu Cloud** card, check **Remote MCP through Dagu Cloud**, and choose the most a call may do: **Viewer**, **Operator**, or **Developer**.
3. Select **Connect and start trial**, then approve the server in Dagu Console.

On a server that is already connected, select **Turn on** in the **Remote MCP** section instead. For configuration files and approvals, see [Remote Access from Dagu Cloud](/overview/cloud-remote-access).

Logs and actions need remote access and the Team or Pro plan, or a trial. Until both are in place, clients read only what the server [reports](/overview/console-monitoring) to Dagu Console.

### 2. Add the Endpoint to Your Client

**Claude**

1. Open **Customize** › **Connectors**.
2. Select **+ Add** › **Add custom connector**, paste the URL, and select **Continue**.

On Team and Enterprise, an owner first adds the connector under **Organization settings** › **Connectors**.

**ChatGPT**

1. Open [Plugins](https://chatgpt.com/plugins), and select **+** › **Add custom MCP server**.
2. Paste the URL under **Connection**, choose **OAuth**, check **I understand and want to continue**, and select **Create as a plugin**.
3. Install the plugin.

**Coding agents**

::: code-group

```bash [Claude Code]
claude mcp add --transport http --scope user \
  dagu https://console.dagu.sh/mcp
# Then run /mcp in Claude Code, select dagu, and sign in.
```

```bash [Codex]
codex mcp add dagu --url https://console.dagu.sh/mcp
codex mcp login dagu
```

```json [Cursor]
{
  "mcpServers": {
    "dagu": { "url": "https://console.dagu.sh/mcp" }
  }
}
```

```json [VS Code]
{
  "mcpServers": {
    "dagu": {
      "type": "http",
      "url": "https://console.dagu.sh/mcp",
      "tools": ["*"]
    }
  }
}
```

:::

Cursor reads `~/.cursor/mcp.json`, or installs from [Add to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=dagu&config=eyJ1cmwiOiJodHRwczovL2NvbnNvbGUuZGFndS5zaC9tY3AifQ%3D%3D). VS Code reads `~/.copilot/mcp-config.json`; select **Authenticate** on the server to sign in. For other clients, see [Clients](/mcp/clients/).

::: details Any other coding agent: paste a prompt
Paste this into the agent. It adds the server in its own format and starts the sign-in.

```text
Add the Dagu Cloud MCP server to this tool so it works in
every project.

URL: https://console.dagu.sh/mcp
Transport: Streamable HTTP
Sign-in: OAuth in the browser. No API key or header.
Name: dagu

When it is added, start the sign-in, or tell me exactly what
to run to sign in.
```
:::

### 3. Sign In and Choose Access

The client opens Dagu Cloud in your browser. Choose what it may reach, and select **Allow**.

![The Connect Claude to Dagu Cloud page. The Production and Staging workspaces are checked, each set to Read and operate with All servers. Below are a checkbox to let Claude approve and reject waiting steps, a note that what Claude reads goes to its AI provider, and the Allow and Deny buttons.](/mcp-consent.png)

| Choice | Options | Default |
| --- | --- | --- |
| Workspaces | Each workspace you belong to | Every workspace with a server |
| Access | **Read**, **Read and operate**, or **Read, operate, and edit DAGs** | The most the workspace allows, up to **Read and operate** |
| Servers | **All servers, including ones connected later**, or **Only these servers** | All servers |
| Approvals | Approve and reject steps that wait for a person | Off; offered only where an owner allows it |

A level the workspace does not allow is not offered. To change a choice later, sign in from the client again.

### 4. Ask

| Ask | The client |
| --- | --- |
| "What needs attention across my servers?" | Lists failed runs, waiting steps, and server alerts, the most urgent first |
| "Why did `nightly-backup` fail on batch-1?" | Reads the run and the failed step's log |
| "Retry it from the failed step." | Retries the run from that step. Needs operate. |
| "Run `nightly-backup` at 2:00 instead." | Previews the DAG change, then applies it. Needs edit. |

## Work in the Chat {#in-the-chat}

Claude, ChatGPT, and other clients that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) draw the answer as a view you can act on:

![The Dagu Cloud view in a chat, on the Attention tab: nightly-backup failed on batch-1 with an S3 AccessDenied error and Retry, Explain, and Acknowledge buttons; deploy-api waits for a person with a Review button; and the etl server's disk is almost full.](/mcp-in-chat.png)

- Move between **Attention**, **Servers**, **Alerts**, **Runs**, and **Workflows**.
- Open a run's steps and logs, and retry it from the start or from a failed step, or stop it.
- Approve or reject a waiting step, and fill in the form of a human task.
- Acknowledge or snooze an alert, or select **Explain** to ask the client about it.
- Compare a DAG change with what is on the server before you apply it.

The view offers only actions that would work. Where a plan, a limit, or remote access stands in the way, it says so and links to the fix. The client's model sees what you do in the view. Clients without MCP Apps get the same answers as text.

## Control What a Client Can Do {#what-a-call-may-do}

Each call gets the lowest of four limits:

<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-access-portrait.svg" width="480" height="586">
  <img src="/mcp/mcp-access.svg" width="720" height="470" alt="A call gets the lowest of four limits: the connection, the MCP policy, the member's server role, and the server's remote access level. With edit, operate, developer, and viewer, the call may only read." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

| Limit | Set by | Where | Default |
| --- | --- | --- | --- |
| Connection | The member | The sign-in page | Chosen at sign-in |
| MCP policy | Workspace owners | **MCP** in Dagu Console | **Read and operate**, no approvals |
| Server role | Workspace owners | **Server roles** on **MCP** | `developer` for owners, `viewer` for others |
| Remote access level | The server's administrator | **Plan & features** in Dagu | Off |

A member who is not an owner reads only, until an owner raises their server role. Deciding a waiting step also needs approvals allowed by the connection, the MCP policy, and the server.

::: warning Edit runs commands
Edit lets a client change DAGs, and DAG steps run commands on the host. Allow edit, and the server's `developer` level, only where you would allow shell access.
:::

## Troubleshooting

When a call is refused, the client shows why:

| The client says | Fix |
| --- | --- |
| Production has neither a plan nor a trial | An owner starts a trial on **Servers** in Dagu Console. |
| Remote access is off on batch-1 | The server's administrator turns it on in **Plan & features**. |
| Remote access on batch-1 stops at viewer | The server's administrator raises the level in **Plan & features**. |
| This connection may read only in Production | An owner raises the MCP policy or your server role. Then sign in again and choose more. |
| This connection may not decide waiting steps | An owner allows approvals in the MCP policy. Sign in again with approvals checked. |
| batch-1 runs Dagu 2.21.3; calls from Dagu Cloud need Dagu v2.22.0 or later | Upgrade the server. |
| batch-1 is not connected for calls | Start the server, and check that remote access is on. |
| batch-1 refused Dagu Cloud's signature | The server's clock is more than a minute off. Sync it with NTP. |
| batch-1 did not answer within 100 seconds | The call may still have run. Read the run before you try again. |

## Security

| Property | Detail |
| --- | --- |
| **No inbound connections** | Servers connect out to `console.dagu.sh` and `relay.dagu.sh`. Clients never connect to your servers. |
| **Off by default** | Only the server's administrator can turn remote access on or raise its level. |
| **The server sets the ceiling** | Calls run at or below the server's level, reach only the MCP tools, and never get `manager` or `admin`. |
| **Signed per call** | Each call is signed for one request and one server, valid for at most one minute, and accepted once. The relay cannot create or alter a call. |
| **Runs as a person** | Each call runs as the member who signed in. Access tokens expire after one hour. A connection unused for 90 days ends. |
| **Nothing kept per call** | Dagu Cloud stores no answers and no record of calls. For each connection it keeps who connected, the client's name, what it may reach, and when it was last used, until the connection ends. |
| **In your audit log** | Each call that reaches a server is in its [audit log](/mcp/auditability) with the person's email and the client's name. Entries are kept for 7 days by default. |

<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-architecture-portrait.svg" width="480" height="790">
  <img src="/mcp/mcp-architecture.svg" width="720" height="500" alt="An MCP client connects to Dagu Console at console.dagu.sh with OAuth. Dagu Console sends signed calls through the relay at relay.dagu.sh to Dagu servers over a WebSocket each server opens, and servers report to Dagu Console. Servers accept no inbound connections." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

::: details Each call, step by step
<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-call-portrait.svg" width="480" height="690">
  <img src="/mcp/mcp-call.svg" width="720" height="520" alt="1: the MCP client sends a tool call with its token. 2: Dagu Console checks the four limits. 3: it signs the call for one request and one server, valid for at most a minute. 4: the relay forwards it over the server's WebSocket. 5 to 7: the server verifies the signature, applies its level and runs the tool, and writes its audit log. 8: the answer returns, and Dagu Cloud does not store it." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>
:::

### Data

What a client reads passes through Dagu Cloud without being stored, and goes to the client's model provider, such as Anthropic or OpenAI, under that provider's terms.

| Data | Stored in Dagu Cloud | Reaches the model provider |
| --- | --- | --- |
| Logs, outputs, parameters, and DAG YAML | No | When a client reads them, with remote access on |
| Run status, and DAG, queue, and step names | At monitoring level `runs` or `errors` | When a client reads them |
| Error messages of failed steps | At monitoring level `errors` | When a client reads them |
| Values of declared secrets | No | No. They are masked in logs and error messages. |

Finished runs are kept for 30 days. See [Retention and Limits](/overview/console-monitoring#retention-and-limits).

::: warning Only declared secrets are masked
Load credentials through [`secrets:`](/writing-workflows/secrets). Values loaded through `env:` or `dotenv:` are not masked, and reach the model provider when a client reads a log that prints them.
:::

To keep a server's logs from the model provider, leave its remote access off and its monitoring level below `errors`. To keep DAG, queue, and step names out too, set the monitoring level to `health`. To stop the provider keeping what it reads, use a client covered by a zero data retention (ZDR) agreement with that provider; ZDR limits storage, not processing.

### Revoke Access

A change applies to the next request.

| To stop | Who | How |
| --- | --- | --- |
| One connection | Its member, or a workspace owner | **End** on **MCP** in Dagu Console |
| Every MCP client in a workspace | A workspace owner | Set the MCP policy to **Nothing: MCP is off** |
| One member | A workspace owner | Remove the member from the workspace |
| Calls to one server | The server's administrator | Turn remote access off. Calls in flight end at once. |

## Connect Directly to a Server

Each Dagu server also serves MCP at `/mcp` for that one server, with its own API keys and no Dagu Cloud account. See the [Quickstart](/mcp/quickstart) and [Tools](/mcp/tools).
