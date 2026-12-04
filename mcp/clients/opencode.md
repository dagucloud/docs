---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to OpenCode with opencode mcp add or opencode.json, sign in, and check the connection.
---

# OpenCode

OpenCode reads MCP servers from `opencode.json` (or `.jsonc`): `~/.config/opencode/opencode.json` for every project, or one in a repository root for that project. `opencode mcp add` writes the entry.

## Requirements

- OpenCode.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

::: code-group

```bash [Dagu Cloud]
opencode mcp add dagu --global --url https://console.dagu.sh/mcp
opencode mcp auth dagu
```

```bash [Your server]
opencode mcp add dagu --global --url "$DAGU_MCP_URL" \
  --header 'Authorization=Bearer {env:DAGU_MCP_API_KEY}'
```

:::

Without `--global`, the entry goes to the project's configuration. `opencode mcp auth dagu` signs in to Dagu Cloud in the browser; `/mcps` inside OpenCode does the same.

OpenCode tries OAuth on every remote server unless told not to. For your own server, add `"oauth": false` to the entry, so it looks like this:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "dagu": {
        "type": "remote",
        "url": "https://dagu.example.com/mcp",
        "oauth": false,
        "headers": {
          "Authorization": "Bearer {env:DAGU_MCP_API_KEY}"
        }
      }
    }
  }
}
```

`{env:NAME}` reads an environment variable and `{file:path}` reads a file, so the file holds no secret. `"disabled": true` keeps the entry without connecting. Older configurations that put servers directly under `mcp`, with `enabled`, still load.

## Verify

```bash
opencode mcp list
```

`dagu` shows as `connected`. Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `needs authentication` for your own server | Add `"oauth": false` to the entry. |
| `needs authentication` for Dagu Cloud | Run `opencode mcp auth dagu`, or `/mcps` and select `dagu`. |
| `401 Unauthorized` from your server | `DAGU_MCP_API_KEY` was not set when OpenCode started. An unset `{env:...}` becomes an empty string. |

See [Troubleshooting](./#troubleshooting) for errors from Dagu.

## OpenCode as a Workflow Step

The reverse direction also exists: Dagu can run OpenCode as a step through the [OpenCode harness](/step-types/harness/opencode). Managed harness sessions never create or change MCP configuration. They honor your existing entries, and an entry that reads an environment variable needs that exact name in the Dagu server's `opencode.env_passthrough` list.

Reference: [OpenCode MCP servers documentation](https://opencode.ai/docs/mcp-servers/)
