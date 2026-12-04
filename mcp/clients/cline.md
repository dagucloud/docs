---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to Cline, in the IDE extension or the Cline CLI, and check the connection.
---

# Cline

Cline keeps MCP servers in its MCP settings JSON, under `mcpServers`. The IDE extension edits it from the **MCP Servers** panel, and the Cline CLI with `cline mcp`.

## Requirements

- The Cline IDE extension or the Cline CLI.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

### In the IDE Extension

1. In the Cline panel, select the **MCP Servers** icon in the top toolbar and open the **Remote Servers** tab.
2. Enter `dagu` as **Server Name** and the MCP URL as **Server URL**.
3. Choose **Streamable HTTP** as **Transport Type**, and select **Add Server**.

The tab has no header field. For your own server, open the **Configure** tab, select **Configure MCP Servers**, and add `headers` to the entry:

```json
{
  "mcpServers": {
    "dagu": {
      "type": "streamableHttp",
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer dagu_..."
      },
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

Keep `"type": "streamableHttp"`: without `type`, Cline uses the legacy SSE transport, which Dagu does not serve. `autoApprove` lists tools Cline may call without asking. Leave it empty, or list only `dagu_read`, so edits and runs still need your confirmation.

### In the Cline CLI

::: code-group

```bash [Dagu Cloud]
cline mcp add dagu https://console.dagu.sh/mcp --transport http --yes
cline mcp
```

```bash [Your server]
cline mcp add dagu "$DAGU_MCP_URL" --transport http \
  --header "Authorization: Bearer $DAGU_MCP_API_KEY" --yes
```

:::

For Dagu Cloud, `cline mcp` opens the wizard: choose **Authorize OAuth** and sign in in the browser. The CLI stores servers in `~/.cline/data/settings/cline_mcp_settings.json`.

Cline stores the header value as written. Use a key that accepts only the `mcp` surface, with the narrowest role that fits.

## Verify

Open the **MCP Servers** panel, or run `cline mcp` and list servers. `dagu` is enabled, and your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Connection fails with an entry written by hand | The entry has no `type`. Add `"type": "streamableHttp"`. |
| `401 Unauthorized` from your server | The entry has no `Authorization` header. Add it in the settings JSON. |

See [Troubleshooting](./#troubleshooting) for errors from Dagu.

Reference: [Cline MCP documentation](https://docs.cline.bot/mcp/configuring-mcp-servers)
