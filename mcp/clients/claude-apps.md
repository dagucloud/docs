---
description: Add Dagu Cloud or a Dagu server to Claude on the web, desktop, and mobile as a custom connector, or bridge Claude Desktop to a private server.
---

# Claude Desktop and Web

Claude on the web, Claude Desktop, and the mobile apps add remote MCP servers as **custom connectors**. Anthropic's cloud makes the connection, not your device, so the server must be reachable from the public internet over HTTPS on port 443. Dagu Cloud meets that for every server in a workspace.

## Requirements

- A Claude plan with custom connectors. The Free plan allows one.
- On Team and Enterprise, an owner adds the connector for the organization first.
- For your own server: a public HTTPS URL on port 443 and an API key that accepts the `mcp` surface.

## Add Dagu Cloud

1. Open **Customize**, then **Connectors**. Select **+ Add**, then **Add custom connector**.
2. Enter `Dagu` as the name and `https://console.dagu.sh/mcp` as the URL, and select **Continue**.
3. Keep the detected sign-in, select **Add**, and sign in to Dagu Cloud in the browser.

On Team and Enterprise, an owner adds it under **Organization settings** > **Connectors**: select **Add**, hover over **Custom**, and select **Web**. Members then open **Customize** > **Connectors**, find it, and select **Connect**.

## Add Your Own Server

Add a custom connector with your server's URL, such as `https://dagu.example.com/mcp`, and choose **No sign in** under **Authentication**. Pass the API key one of two ways:

- **Request headers:** add `Authorization` with the value `Bearer dagu_...`, if the dialog accepts that name.
- **URL token:** use `https://dagu.example.com/mcp?token=dagu_...`. Dagu reads `?token=` as a bearer token.

::: warning
A token in a URL ends up in proxy logs and history. Use a key that accepts only the `mcp` surface, with the narrowest role that fits, and rotate it.
:::

## Bridge Claude Desktop to a Private Server

Claude Desktop also runs local MCP servers, so `mcp-remote` can reach a server on your private network. Open the config file from **Settings** > **Developer** > **Edit Config**:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "dagu": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote@latest", "https://dagu.internal:8080/mcp",
        "--transport", "http-only",
        "--header", "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer dagu_..." }
    }
  }
}
```

Quit and reopen Claude Desktop after saving. `mcp-remote` needs Node.js 18 or later. See [Other Clients](./other-clients#stdio-only-clients) for its flags.

## Verify

In a chat, select **+** > **Connectors** and turn on the connector. Ask Claude to list your Dagu workflows. Your own server offers `dagu_read`, `dagu_change`, and `dagu_execute`. Dagu Cloud also draws answers in an interactive view; see [Work in the Chat](/mcp/dagu-cloud#in-the-chat).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| The connector cannot reach your server | It must be public on port 443. A URL such as `:8443` fails. Use Dagu Cloud, or the bridge on Claude Desktop. |
| **Add** reports an error for the header | The header name is not accepted. Use the URL token instead. |
| The bridge does not start | Check the logs in `~/Library/Logs/Claude` on macOS or `%APPDATA%\Claude\logs` on Windows. |

Reference: [Custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)
