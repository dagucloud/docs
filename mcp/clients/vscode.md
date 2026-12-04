---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to GitHub Copilot in VS Code with the Copilot mcp-config.json or a workspace .mcp.json.
---

# VS Code

GitHub Copilot in VS Code reads MCP servers from Copilot's own configuration: `~/.copilot/mcp-config.json` for every workspace, or `.mcp.json` at a workspace root to share with a team. Both use a top-level `mcpServers` object.

## Requirements

- VS Code with GitHub Copilot, using the **Copilot** harness in chat.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

Run **Chat: Open Customizations**, select **MCP Servers**, then **Add Server**, and choose **Global** > **Copilot Global**. Or add the entry to the file yourself:

::: code-group

```json [Dagu Cloud]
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

```json [Your server]
{
  "mcpServers": {
    "dagu": {
      "type": "http",
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${DAGU_MCP_API_KEY}"
      },
      "tools": ["*"]
    }
  }
}
```

:::

For Dagu Cloud, select **Authenticate** in the server's actions when Copilot offers it, and sign in in the browser. For your own server, `${DAGU_MCP_API_KEY}` reads the key from the environment VS Code runs in. Use the braced form: VS Code treats a bare `$NAME` as literal text.

::: info Editor-managed mcp.json
`.vscode/mcp.json`, the profile `mcp.json`, and `code --add-mcp` write VS Code's older editor-managed format with a top-level `servers` key. Copilot does not read those files directly, and a server that uses `${input:...}` prompts never reaches it. Use the files above for a new setup.
:::

## Verify

Open **Chat: Open Customizations** > **MCP Servers**. `dagu` is listed with its tools. Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`. Ask Copilot to list your Dagu workflows to confirm a tool call works.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `401 Unauthorized` from your server | `DAGU_MCP_API_KEY` was not set where VS Code runs. In a remote or Dev Container session, set it on that host. |
| The server is missing in Copilot | The entry is in `.vscode/mcp.json` or uses `${input:...}`. Move it to `~/.copilot/mcp-config.json` or `.mcp.json`. |
| The form for `.mcp.json` refuses `${DAGU_MCP_API_KEY}` | That form rejects `${...}`. Edit `.mcp.json` directly, or use **Other Properties**. |

See [Troubleshooting](./#troubleshooting) for errors from Dagu.

Reference: [VS Code MCP configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)
