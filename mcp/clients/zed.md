---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to Zed through Settings or context_servers in settings.json, and check the connection.
---

# Zed

Zed reads MCP servers from `context_servers` in its `settings.json`. The **Settings → AI → MCP Servers** page writes the entry for you.

## Requirements

- Zed.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

Open **Settings → AI → MCP Servers**, select `Add Server`, then `Add Remote Server`. Or open `settings.json` with `zed: open settings file` and add the entry:

::: code-group

```json [Dagu Cloud]
{
  "context_servers": {
    "dagu": {
      "url": "https://console.dagu.sh/mcp"
    }
  }
}
```

```json [Your server]
{
  "context_servers": {
    "dagu": {
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer dagu_..."
      }
    }
  }
}
```

:::

With no `Authorization` header, Zed asks you to sign in with OAuth, which is how Dagu Cloud connects.

Zed stores the header value as written, so the key sits in `settings.json`. Use a key that accepts only the `mcp` surface, keep the file out of version control, and rotate the key if the file is shared.

## Verify

Open **Settings → AI → MCP Servers**. The dot next to `dagu` is green, with the tooltip "Server is active". Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Zed asks to sign in to your own server | The `Authorization` header is missing. Add it. |
| The dot is not green | Check the URL and key from the same machine. See [Troubleshooting](./#troubleshooting). |

Reference: [Zed MCP documentation](https://zed.dev/docs/ai/mcp)
