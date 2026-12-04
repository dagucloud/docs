---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to Cursor (Grok Build) with an install link or mcp.json, and check the connection.
---

# Cursor

Cursor, now named Grok Build, reads MCP servers from `mcp.json`: `~/.cursor/mcp.json` for every project, or `.cursor/mcp.json` in a repository for that project.

## Requirements

- Cursor (Grok Build) desktop app.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

For Dagu Cloud, open this install link and confirm: [Add Dagu Cloud to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=dagu&config=eyJ1cmwiOiJodHRwczovL2NvbnNvbGUuZGFndS5zaC9tY3AifQ%3D%3D). Or add the entry to `mcp.json` yourself:

::: code-group

```json [Dagu Cloud]
{
  "mcpServers": {
    "dagu": {
      "url": "https://console.dagu.sh/mcp"
    }
  }
}
```

```json [Your server]
{
  "mcpServers": {
    "dagu": {
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

:::

Dagu Cloud needs an OAuth sign-in, which Cursor completes in the browser. For your own server, `${env:DAGU_MCP_API_KEY}` reads the key from the environment Cursor started in, so the file holds no secret. Set the variable in your shell profile, or start Cursor from a shell that exports it.

## Verify

Open **Customize** in the sidebar. `dagu` is listed with a switch to turn it on or off. Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `401 Unauthorized` from your server | `DAGU_MCP_API_KEY` was not in Cursor's environment when it started. Export it and restart Cursor. |
| The server fails without a clear message | Open the Output panel and select **MCP Logs**. |
| The server works in the app but not in Cloud Agents | Cloud Agents do not read `~/.cursor/mcp.json`. Add the server at cursor.com/agents. |

See [Troubleshooting](./#troubleshooting) for errors from Dagu.

Reference: [Grok Build MCP documentation](https://docs.grok.com/build/agents-window/mcp)
