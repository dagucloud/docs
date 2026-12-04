---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to Claude Code with claude mcp add, share it through .mcp.json, and check the connection.
---

# Claude Code

Claude Code adds remote MCP servers with `claude mcp add --transport http`. It signs in to Dagu Cloud with OAuth and sends an API key header to a Dagu server.

## Requirements

- Claude Code installed.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface, exported as `DAGU_MCP_URL` and `DAGU_MCP_API_KEY`. See the [Quickstart](/mcp/quickstart).

## Add the Server

::: code-group

```bash [Dagu Cloud]
claude mcp add --transport http --scope user dagu https://console.dagu.sh/mcp
```

```bash [Your server]
claude mcp add --transport http --scope user dagu "$DAGU_MCP_URL" \
  --header "Authorization: Bearer $DAGU_MCP_API_KEY"
```

:::

For Dagu Cloud, start Claude Code, run `/mcp`, select `dagu`, and sign in in the browser.

`--scope` sets where the entry lives:

| Scope | Loads in | Stored in |
| --- | --- | --- |
| `local` (default) | The current project, for you only | `~/.claude.json` |
| `user` | Every project, for you only | `~/.claude.json` |
| `project` | The current project, for everyone who clones it | `.mcp.json` in the repository root |

## Share It Through the Repository

Commit a `.mcp.json` that reads the URL and key from each person's environment. Claude Code expands `${VAR}` and `${VAR:-default}` in `url` and `headers`:

```json
{
  "mcpServers": {
    "dagu": {
      "type": "http",
      "url": "${DAGU_MCP_URL:-http://localhost:8080/mcp}",
      "headers": {
        "Authorization": "Bearer ${DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

`"type": "http"` is required: an entry with a `url` and no `type` is refused. Each person approves a project server the first time Claude Code starts in the repository. See [Team Setup](./team-setup).

To fetch a short-lived token from a script instead of a fixed key, replace `headers` with `"headersHelper": "/path/to/script"`. The script prints a JSON object of headers.

## Verify

```bash
claude mcp list
```

`dagu` shows `✔ Connected`. Inside a session, `/mcp` shows the same status and the tools. Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`. Through Dagu Cloud, the list follows what you allowed at sign-in.

## Troubleshooting

| Status or symptom | Fix |
| --- | --- |
| `! Needs authentication` | Run `/mcp`, select `dagu`, and sign in. |
| `⏸ Pending approval` | Start `claude` in the repository and approve the project server. To ask again, run `claude mcp reset-project-choices`. |
| `✘ Failed to connect` | Run `claude mcp get dagu` and check the URL and header. See [Troubleshooting](./#troubleshooting). |
| Dagu Cloud never asks you to sign in | Remove any `Authorization` header from the entry. Claude Code does not start OAuth while one is set. |
| A `${VAR}` stays literal | The variable was unset when Claude Code started. Export it, then restart Claude Code. |

Reference: [Claude Code MCP documentation](https://code.claude.com/docs/en/mcp)
