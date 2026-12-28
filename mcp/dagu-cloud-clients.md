---
description: Connect Claude, ChatGPT, Claude Code, Codex, Cursor, and other MCP clients to Dagu Cloud, sign in, and choose what the client may reach.
---

# Connect a Client

Add `https://console.dagu.sh/mcp` to your MCP client and sign in. First, a server administrator [turns on Remote MCP](/overview/cloud-remote-access) on each server that the client should use.

## Add the Endpoint to Your Client

### Claude

1. Open **Customize** › **Connectors**, and select **+ Add** › **Add custom connector**.
2. Enter `Dagu` as the name and `https://console.dagu.sh/mcp` as the URL, and select **Continue**.
3. Keep the detected sign-in, and select **Add**.

This works for Claude on the web, Claude Desktop, and the mobile apps. The Free plan allows one custom connector.

On Team and Enterprise, an owner first adds the connector for the organization: under **Organization settings** › **Connectors**, select **Add**, hover over **Custom**, and select **Web**. Members then open **Customize** › **Connectors**, find it, and select **Connect**.

### ChatGPT

1. Open [Plugins](https://chatgpt.com/plugins), and select **+** › **Add custom MCP server**.
2. Enter a name, and paste the URL under **Connection**.
3. Choose **OAuth**, check **I understand and want to continue**, and select **Create as a plugin**.
4. Install the plugin.

Full MCP needs ChatGPT Business, Enterprise, or Edu, on the web. On Business, only admins and owners add servers.

### Coding Agents and Editors {#coding-agents}

Run the command, or add the entry to the client's configuration file:

::: code-group

```bash [Claude Code]
claude mcp add --transport http --scope user \
  dagu https://console.dagu.sh/mcp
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
```

```bash [OpenCode]
opencode mcp add dagu --url https://console.dagu.sh/mcp
opencode mcp auth dagu
```

```json [Zed]
{
  "context_servers": {
    "dagu": { "url": "https://console.dagu.sh/mcp" }
  }
}
```

```bash [Cline CLI]
cline mcp add dagu https://console.dagu.sh/mcp --transport http --yes
cline mcp
```

```json [Windsurf]
{
  "mcpServers": {
    "dagu": { "serverUrl": "https://console.dagu.sh/mcp" }
  }
}
```

:::

Then start the sign-in. Codex and OpenCode start it with the second command above. In the other clients:

- **Claude Code:** run `/mcp`, select `dagu`, and sign in.
- **Cursor:** the entry goes in `~/.cursor/mcp.json`. Or select [Add to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=dagu&config=eyJ1cmwiOiJodHRwczovL2NvbnNvbGUuZGFndS5zaC9tY3AifQ%3D%3D), which adds it for you.
- **VS Code:** the entry goes in `~/.copilot/mcp-config.json`. Select **Authenticate** on the server.
- **Gemini CLI:** run `/mcp auth dagu`.
- **Zed:** the entry goes in `settings.json`, which `zed: open settings file` opens. Zed asks you to sign in.
- **Cline CLI:** in the wizard that `cline mcp` opens, choose **Authorize OAuth**.
- **Cline IDE extension:** select the **MCP Servers** icon, and open the **Remote Servers** tab. Enter `dagu` and the URL, choose **Streamable HTTP** as **Transport Type**, and select **Add Server**.
- **Windsurf, now Devin Desktop:** the entry goes in the config file that **Customize** › **MCPs** opens from the **This computer** list. Select **Authenticate** when the server shows **Needs authentication**. In the Devin CLI, run `devin mcp add -s user dagu https://console.dagu.sh/mcp`, then `devin mcp login dagu`.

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

When a call is refused, the client shows why. In these examples, Production is a workspace, and batch-1 is a server:

| The client says | Fix |
| --- | --- |
| Production has neither a plan nor a trial | An owner starts a trial on **Servers** in Dagu Console. |
| Remote access is off on batch-1 | The server's administrator turns it on in **Administration** › **Plan & features**. |
| Remote access on batch-1 stops at viewer | The server's administrator raises the level in **Administration** › **Plan & features**. |
| This connection may read only in Production | An owner raises the MCP policy or your server role. Then sign in again and choose more. |
| This connection may not decide waiting steps | An owner allows approvals in the MCP policy. Sign in again with approvals checked. |
| batch-1 runs Dagu 2.21.3; calls from Dagu Cloud need Dagu v2.22.0 or later | Upgrade the server. |
| batch-1 is not connected for calls | Start the server, and check that Remote MCP is on. |
| batch-1 refused Dagu Cloud's signature | The server's clock is more than a minute off. Sync it with NTP. |
| batch-1 did not answer within 100 seconds | The call may still have run. Read the run before you try again. |

If the client never asks you to sign in, remove the `Authorization` header from its entry: while one is set, the client skips the sign-in. If a tool is missing, sign in again from the client and allow more, since the tools follow the access you chose.

## Related

- [Access and Security](/mcp/dagu-cloud-access): what limits a call, and how to revoke access
- [Clients](/mcp/clients/): connect a client to one server's own endpoint with an API key
