---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to Gemini CLI or Antigravity CLI, sign in, and check the connection.
---

# Gemini CLI

Gemini CLI reads MCP servers from `settings.json`: `~/.gemini/settings.json` for every project, or `.gemini/settings.json` in a repository. `gemini mcp add` writes the entry. For Antigravity CLI, which replaced Gemini CLI on some Google plans, see [Antigravity CLI](#antigravity-cli).

## Requirements

- Gemini CLI.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

::: code-group

```bash [Dagu Cloud]
gemini mcp add --transport http --scope user dagu https://console.dagu.sh/mcp
```

```bash [Your server]
gemini mcp add --transport http --scope user \
  --header "Authorization: Bearer $DAGU_MCP_API_KEY" \
  dagu "$DAGU_MCP_URL"
```

:::

`--transport http` is required, since the default is `stdio`. `--scope` defaults to `project`. For Dagu Cloud, run `/mcp auth dagu` in a session and sign in in the browser.

The command writes this entry. Gemini CLI expands `$VAR` and `${VAR}` in it, so a committed project file can read the key from each person's environment:

```json
{
  "mcpServers": {
    "dagu": {
      "httpUrl": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

Use `httpUrl`. Gemini CLI reads `url` as an SSE endpoint, which Dagu does not serve.

## Verify

```bash
gemini mcp list
```

`dagu` shows as connected. Inside a session, `/mcp` lists its status and tools. Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `dagu` is missing in another project | It was added with the default `project` scope. Add it again with `--scope user`. |
| Connection fails with an entry written by hand | The entry uses `url`. Rename it to `httpUrl`. |
| Dagu Cloud tools never appear | Run `/mcp auth` to see servers waiting for sign-in, then `/mcp auth dagu`. |

See [Troubleshooting](./#troubleshooting) for errors from Dagu.

## Antigravity CLI

Antigravity CLI reads `~/.gemini/config/mcp_config.json` for every workspace, or `.agents/mcp_config.json` in a workspace. It takes `serverUrl` and does not accept `httpUrl`:

```json
{
  "mcpServers": {
    "dagu": {
      "serverUrl": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer dagu_..."
      }
    }
  }
}
```

For Dagu Cloud, set `serverUrl` to `https://console.dagu.sh/mcp` without headers. Antigravity runs the OAuth sign-in itself. Type `/mcp` to open the MCP Manager, which shows each server's status and connection log.

Reference: [Gemini CLI MCP documentation](https://geminicli.com/docs/tools/mcp-server/), [Antigravity MCP documentation](https://antigravity.google/docs/mcp)
