---
description: Add Dagu Cloud or a Dagu server's /mcp endpoint to Codex with codex mcp add or config.toml, sign in, and check the connection.
---

# Codex

Codex reads MCP servers from `config.toml`, which the Codex CLI and IDE extension share. `codex mcp add` writes the entry for you.

## Requirements

- The Codex CLI or IDE extension.
- For your own server: its MCP URL and an API key that accepts the `mcp` surface. See the [Quickstart](/mcp/quickstart).

## Add the Server

::: code-group

```bash [Dagu Cloud]
codex mcp add dagu --url https://console.dagu.sh/mcp
codex mcp login dagu
```

```bash [Your server]
export DAGU_MCP_API_KEY=dagu_...
codex mcp add dagu --url "$DAGU_MCP_URL" \
  --bearer-token-env-var DAGU_MCP_API_KEY
```

:::

`codex mcp login` opens the browser to sign in to Dagu Cloud. `--bearer-token-env-var` stores the variable's name, not the key: Codex reads `DAGU_MCP_API_KEY` from its own environment each time it connects, so export it before you start Codex.

Both commands write `~/.codex/config.toml`:

```toml
[mcp_servers.dagu]
url = "https://dagu.example.com/mcp"
bearer_token_env_var = "DAGU_MCP_API_KEY"
```

| Key | Use |
| --- | --- |
| `url` | The MCP endpoint. Required. |
| `bearer_token_env_var` | Environment variable that holds the API key |
| `http_headers`, `env_http_headers` | Other request headers, as fixed values or from environment variables |
| `enabled` | `false` keeps the entry without connecting |
| `startup_timeout_sec`, `tool_timeout_sec` | Connection and tool-call timeouts, 10 and 60 seconds by default |

A `.codex/config.toml` in a repository applies to that project, once you trust the project in Codex.

## Verify

```bash
codex mcp list
```

`dagu` is listed with its URL. In a Codex session, `/mcp` shows whether it connected and its tools. Your own server lists `dagu_read`, `dagu_change`, and `dagu_execute`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `401 Unauthorized` from your server | `DAGU_MCP_API_KEY` was not set in the shell that started Codex. Export it and restart. |
| Dagu Cloud tools never appear | Run `codex mcp login dagu`. Adding the server does not start the sign-in. |
| Wrong URL or variable name | `codex mcp get dagu --json` prints the resolved entry. Fix it, or `codex mcp remove dagu` and add it again. |

See [Troubleshooting](./#troubleshooting) for errors from Dagu.

Reference: [Codex MCP documentation](https://learn.chatgpt.com/docs/extend/mcp)
