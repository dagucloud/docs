---
description: Connect Claude on the web, desktop, and mobile to Dagu, through Dagu Cloud, a public server URL, or an entry in Claude Desktop for a server on your private network.
---

# Claude Desktop and Web

Connect Claude to Dagu so you can read, run, and debug your workflows from a chat. Choose the connection by where your server is:

| Your server | Connect with | Works in |
| --- | --- | --- |
| Anywhere, or several servers at once | [Dagu Cloud](/mcp/dagu-cloud-clients#claude), with an OAuth sign-in | Web, desktop, and mobile |
| At a public HTTPS URL | [A custom connector](#add-your-own-server) with an API key | Web, desktop, and mobile |
| On your machine or private network | [An entry in Claude Desktop](#bridge-claude-desktop-to-a-private-server) with an API key | Claude Desktop |

Dagu Cloud also draws answers in an interactive view. See [Work in the Chat](/mcp/dagu-cloud#in-the-chat).

## Add a Server at a Public URL {#add-your-own-server}

Claude adds remote servers as **custom connectors**. Anthropic's cloud makes the connection, not your device, so the server must be reachable from the public internet. You need:

- A server at a public HTTPS URL on port 443.
- An [API key](/mcp/authentication#create-a-key) that accepts only **MCP**.
- A Claude plan with custom connectors. The Free plan allows one. On Team and Enterprise, an owner adds the connector for the organization first.

1. In Claude, open **Customize** › **Connectors**, and select **+ Add** › **Add custom connector**.
2. Enter your server's MCP URL, such as `https://dagu.example.com/mcp`, and choose **No sign in** under **Authentication**.
3. Under **Request headers**, add `Authorization` with the value `Bearer dagu_...`. If the dialog refuses that name, put the key in the URL instead: `https://dagu.example.com/mcp?token=dagu_...`.

::: warning A key in a URL leaks
Proxy logs and history record it. Use a key with the lowest role that works, and replace it often.
:::

To use the connector in a chat, select **+** › **Connectors** and turn it on. Then ask Claude to list your Dagu workflows. [Tools](/mcp/tools) lists what Claude can do on your server.

## Connect Claude Desktop to a Private Server {#bridge-claude-desktop-to-a-private-server}

Claude Desktop can start a local program, `mcp-remote`, that passes its calls to a server your machine can reach. `mcp-remote` needs Node.js 18 or later.

You need an admin account on a server with built-in authentication, the default. Otherwise, use a key you already have in the entry under [Clients That Only Start Local Servers](./other-clients#stdio-only-clients).

1. In the Dagu UI, select **Configure** › **Integrations**, then **AI agents** › **Claude Desktop**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. In Claude Desktop, open **Settings** › **Developer** › **Edit Config**. This opens `claude_desktop_config.json`:
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - Windows: `%LOCALAPPDATA%\Claude-Data\claude_pzs8sxrjxfjjc\claude_desktop_config.json`
4. Add the entry under **Add Dagu to the agent** to that file. If the file already lists servers, put the `dagu` entry inside its `mcpServers` object. For a plain `http://` URL on a trusted private network, also add `"--allow-http"` to `args`.
5. Quit and reopen Claude Desktop, and ask Claude to list your Dagu workflows. When the call arrives, **Ask the agent** changes to **Connected**.

The entry holds the key in plain text, and the dialog shows it only once. To get a new key, select **Replace key** in the dialog, and paste the new entry over the old one. The old key stops working.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| The connector cannot reach your server | The server must be public, on port 443. A URL such as `https://dagu.example.com:8443/mcp` fails. Use [Dagu Cloud](/mcp/dagu-cloud-clients#claude), or the entry in Claude Desktop. |
| **Add** reports an error for the header | Claude does not accept the header name. Put the key in the URL instead. |
| Claude Desktop shows no `dagu` server | Install Node.js 18 or later, and restart Claude Desktop. Its logs are in `~/Library/Logs/Claude` on macOS and `%LOCALAPPDATA%\Claude\logs` on Windows. |

For errors that your server returns, see [Troubleshooting](./#troubleshooting).

Reference: [Custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)
