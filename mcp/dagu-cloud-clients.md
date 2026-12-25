---
description: Connect Claude, ChatGPT, Claude Code, Codex, Cursor, and other MCP clients to Dagu Cloud, sign in, and choose what the client may reach.
---

# Connect a Client

Add `https://console.dagu.sh/mcp` to your MCP client and sign in. First, a server administrator [turns on Remote MCP](/overview/cloud-remote-access) on each server that the client should use.

## Add the Endpoint to Your Client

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

```bash [Gemini CLI]
gemini mcp add --transport http --scope user \
  dagu https://console.dagu.sh/mcp
# Then run /mcp auth dagu in Gemini CLI, and sign in.
```

```bash [OpenCode]
opencode mcp add dagu --url https://console.dagu.sh/mcp
opencode mcp auth dagu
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

## Sign In and Choose Access

The client opens Dagu Cloud in your browser. Choose what it may reach, and select **Allow**.

![The Connect Claude to Dagu Cloud page. The Production and Staging workspaces are checked, each set to Read and operate with All servers. Below are a checkbox to let Claude approve and reject waiting steps, a note that what Claude reads goes to its AI provider, and the Allow and Deny buttons.](/mcp-consent.png)

| Choice | Options | Default |
| --- | --- | --- |
| Workspaces | Each workspace you belong to | Every workspace with a server |
| Access | **Read**, **Read and operate**, or **Read, operate, and edit DAGs** | The most the workspace allows, up to **Read and operate** |
| Servers | **All servers, including ones connected later**, or **Only these servers** | All servers |
| Approvals | Approve and reject steps that wait for a person | Off; offered only where an owner allows it |

A level the workspace does not allow is not offered. To change a choice later, sign in from the client again.

Then ask the client something, such as "What needs attention across my servers?" See [What You Can Ask](/mcp/dagu-cloud#what-you-can-ask).

## Troubleshooting

When a call is refused, the client shows why:

| The client says | Fix |
| --- | --- |
| Production has neither a plan nor a trial | An owner starts a trial on **Servers** in Dagu Console. |
| Remote access is off on batch-1 | The server's administrator turns it on in **Administration** › **Settings**. |
| Remote access on batch-1 stops at viewer | The server's administrator raises the level in **Administration** › **Settings**. |
| This connection may read only in Production | An owner raises the MCP policy or your server role. Then sign in again and choose more. |
| This connection may not decide waiting steps | An owner allows approvals in the MCP policy. Sign in again with approvals checked. |
| batch-1 runs Dagu 2.21.3; calls from Dagu Cloud need Dagu v2.22.0 or later | Upgrade the server. |
| batch-1 is not connected for calls | Start the server, and check that Remote MCP is on. |
| batch-1 refused Dagu Cloud's signature | The server's clock is more than a minute off. Sync it with NTP. |
| batch-1 did not answer within 100 seconds | The call may still have run. Read the run before you try again. |

If the client never asks you to sign in, remove the `Authorization` header from its entry: while one is set, the client skips the sign-in. If a tool is missing, sign in again from the client and allow more, since the tools follow the access you chose.

## Related

- [Access and Security](/mcp/dagu-cloud-access): what limits a call, and how to revoke access
- [Clients](/mcp/clients/): setup for each client, also with a server's own endpoint
