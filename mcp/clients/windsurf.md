---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to Windsurf, now Devin Desktop, through mcp_config.json or the devin CLI, and check the connection.
---

# Windsurf

Windsurf became Devin Desktop in June 2026. Devin Desktop and the Devin CLI read MCP servers from `mcp_config.json`. For every project it is `~/.config/devin/mcp_config.json` by default (`%APPDATA%\devin\mcp_config.json` on Windows); `.devin/mcp_config.json` in a repository applies to that project.

## Requirements

- Devin Desktop, or Windsurf from before the rename.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

Open **Customize** in the Agents window and select **MCPs**. In the **This computer** list, open the config file, so you edit the file the app reads. Add the entry:

::: code-group

```json [Dagu Cloud]
{
  "mcpServers": {
    "dagu": {
      "serverUrl": "https://console.dagu.sh/mcp"
    }
  }
}
```

```json [Your server]
{
  "mcpServers": {
    "dagu": {
      "serverUrl": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

:::

`${env:NAME}` reads an environment variable and `${file:/path}` reads a file, so the config holds no secret. Devin Desktop also accepts `url` in place of `serverUrl`. Windsurf before the rename read `~/.codeium/windsurf/mcp_config.json` and needs `serverUrl`.

With the Devin CLI, add the server instead with `devin mcp add -s user dagu https://console.dagu.sh/mcp`, then `devin mcp login dagu` to sign in.

For Dagu Cloud, select **Authenticate** on the `dagu` server when it shows **Needs authentication**, and sign in in the browser.

## Verify

Open **Customize** > **MCPs**. `dagu` is listed under **This computer** and turned on. Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`. From the CLI, `devin mcp list` shows it.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| **Needs authentication** | Select **Authenticate**, or run `devin mcp login dagu`. |
| `401 Unauthorized` from your server | `DAGU_MCP_API_KEY` was not set when the app started. |

See [Troubleshooting](./#troubleshooting) for errors from Dagu.

Reference: [Devin Desktop MCP documentation](https://docs.devin.ai/desktop/cascade/mcp), [Devin CLI MCP configuration](https://docs.devin.ai/cli/extensibility/mcp/configuration)
