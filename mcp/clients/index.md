---
description: Choose between Dagu Cloud and a server's own /mcp endpoint, find the setup page for your MCP client, and fix common connection errors.
---

# MCP Clients

Every MCP client connects to Dagu one of two ways: to Dagu Cloud, which reaches all your servers with one sign-in, or to one server's own `/mcp` endpoint with an API key. Nothing is installed per client.

To connect a client to your server without creating its key by hand, select **AI agents** on the **Integrations** page: it creates the key and shows the client's setup, as the [Quickstart](/mcp/quickstart#connect-from-the-ui) describes.

| | Dagu Cloud | Your server |
| --- | --- | --- |
| **URL** | `https://console.dagu.sh/mcp` | `https://dagu.example.com/mcp` |
| **Reaches** | Every server in the workspaces you choose at sign-in | That one server |
| **Sign-in** | OAuth in the browser | An [API key](/mcp/authentication) in the `Authorization` header |
| **The server needs** | A [connection to Dagu Console](/mcp/dagu-cloud#connect), and remote access for logs and actions | To be reachable from the client |

## Pick Your Client

| Client | Setup |
| --- | --- |
| [Claude Code](./claude-code) | `claude mcp add` |
| [Codex](./codex) | `codex mcp add` |
| [Cursor](./cursor) | Install link, or `mcp.json` |
| [VS Code](./vscode) | Copilot `mcp-config.json`, or `.mcp.json` |
| [Gemini CLI](./gemini-cli) | `gemini mcp add`; Antigravity CLI uses `mcp_config.json` |
| [OpenCode](./opencode) | `opencode mcp add` |
| [Zed](./zed) | Settings, or `context_servers` |
| [Cline](./cline) | **MCP Servers** panel, or `cline mcp add` |
| [Windsurf](./windsurf) | Devin Desktop `mcp_config.json` |
| [Claude Desktop and Web](./claude-apps) | Custom connector |
| [ChatGPT and others](./other-clients) | Plugins, generic JSON, or the `mcp-remote` bridge |

For a setup that teammates share through a repository, see [Team Setup](./team-setup).

## Configuration Shapes

Clients agree on the idea and differ in key names. Use this table to translate an example from one client to another.

| Client | Configuration | URL key | Secret from the environment |
| --- | --- | --- | --- |
| Claude Code | `.mcp.json`, `~/.claude.json` | `"type": "http"` and `url` | `${VAR}`, `${VAR:-default}` |
| Codex | `~/.codex/config.toml` | `url` | `bearer_token_env_var` |
| Cursor | `.cursor/mcp.json`, `~/.cursor/mcp.json` | `url` | `${env:VAR}` |
| VS Code (Copilot) | `.mcp.json`, `~/.copilot/mcp-config.json` | `"type": "http"` and `url` | `${VAR}` |
| Gemini CLI | `.gemini/settings.json`, `~/.gemini/settings.json` | `httpUrl` | `$VAR`, `${VAR}` |
| OpenCode | `opencode.json` | `"type": "remote"` and `url` | `{env:VAR}` |
| Zed | `settings.json` | `url` under `context_servers` | Stored as written |
| Cline | MCP settings JSON | `"type": "streamableHttp"` and `url` | Stored as written |
| Windsurf (Devin Desktop) | `mcp_config.json` | `serverUrl` or `url` | `${env:VAR}` |

Three keys cause most failures: Gemini CLI reads `url` as SSE, Cline falls back to SSE without `type`, and Claude Code refuses a `url` without `type`. Dagu serves only Streamable HTTP.

## Verify Any Client

A client connected to your server lists four tools: `dagu_read`, `dagu_change`, `dagu_execute`, and `dagu_watch`. Through Dagu Cloud, the tools follow what you allowed at sign-in. Ask the client to list your Dagu workflows to confirm a call works.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `401 Unauthorized` | The key is missing, wrong, or was not in the client's environment when it started. See [Authentication](/mcp/authentication). |
| `403 Forbidden`: `API key is not allowed for this surface` | The key does not accept the `mcp` surface. Create a key with **MCP** under **Accepted Surfaces**. |
| `404 Not Found` | The URL lacks the server's base path. A server at `/dagu` serves MCP at `/dagu/mcp`. |
| The client reports a missing command or a stdio server | The entry has a URL but no HTTP type. Add the client's type key. |
| Tools appear, but calls fail with `unauthorized` | The key's role or workspaces do not allow the call. See [Roles](/mcp/authentication#roles). |
| The client only supports stdio | Use the [`mcp-remote` bridge](./other-clients#stdio-only-clients). |
| Every call to a remote server times out | The client cannot reach the URL. Check the host, port, and TLS from the machine running the client. |
