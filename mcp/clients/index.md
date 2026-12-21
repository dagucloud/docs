---
description: Find the setup for your MCP client, generate it from your server with a new key, and fix connection errors such as 401, 403, and 405.
---

# MCP Clients

Connect any MCP client that supports Streamable HTTP. Every client needs a URL and a credential:

- **Your server:** `https://dagu.example.com/mcp`, with an [API key](/mcp/authentication) in the `Authorization` header. The client reaches that one server.
- **Dagu Cloud:** `https://console.dagu.sh/mcp`, with an OAuth sign-in in the browser. The client reaches every server in the workspaces you allow.

To decide between them, see [Choose How to Connect](/mcp/#choose-how-to-connect).

## Pick Your Client

<div class="basic-next-grid">
  <a href="/mcp/clients/claude-code"><b>Claude Code</b><span><code>claude mcp add</code>, or a shared <code>.mcp.json</code></span></a>
  <a href="/mcp/clients/codex"><b>Codex</b><span><code>codex mcp add</code>, for the CLI and the IDE extension</span></a>
  <a href="/mcp/clients/cursor"><b>Cursor</b><span>An install link, or <code>mcp.json</code></span></a>
  <a href="/mcp/clients/vscode"><b>VS Code</b><span>GitHub Copilot's <code>mcp-config.json</code></span></a>
  <a href="/mcp/clients/gemini-cli"><b>Gemini CLI</b><span><code>gemini mcp add</code>, and Antigravity CLI</span></a>
  <a href="/mcp/clients/opencode"><b>OpenCode</b><span><code>opencode mcp add</code>, or <code>opencode.json</code></span></a>
  <a href="/mcp/clients/zed"><b>Zed</b><span>The MCP Servers settings, or <code>context_servers</code></span></a>
  <a href="/mcp/clients/cline"><b>Cline</b><span>The MCP Servers panel, or <code>cline mcp add</code></span></a>
  <a href="/mcp/clients/windsurf"><b>Windsurf</b><span>Devin Desktop and the Devin CLI</span></a>
  <a href="/mcp/clients/claude-apps"><b>Claude Desktop and Web</b><span>A custom connector, or a bridge to a private server</span></a>
  <a href="/mcp/clients/other-clients"><b>ChatGPT and others</b><span>ChatGPT, generic JSON, and clients that run only stdio servers</span></a>
  <a href="/mcp/clients/team-setup"><b>Team Setup</b><span>One entry in the repository, and a key for each person</span></a>
</div>

## Generate the Setup {#generate-the-setup}

Let your server write the setup, with a new MCP-only key in it. You need an admin account and built-in authentication, the default.

1. In the UI, select **Configure** › **Integrations**, then **AI agents**.
2. Select your client, choose a **Role**, and select **Create key**.
3. Run the command or add the entry under **Add Dagu to the agent**, and restart the client.

When the first call arrives, **Ask the agent** changes from **Waiting for the first call** to **Connected**. The [Quickstart](/mcp/quickstart#connect-from-the-ui) explains each role.

The dialog lists most clients above, plus GitHub Copilot CLI, Qwen Code, Factory Droid, Amp, Kilo CLI, Goose, Kiro, pi, and DeepSeek Harness. For any other client, select **Other MCP client** to get instructions to paste into a coding agent.

The setup holds the key itself. Keep it in your user configuration, not in a file you commit. To share an entry, see [Team Setup](./team-setup).

## Write an Entry by Hand {#configuration-shapes}

Every entry holds the URL, the transport, and the credential, but clients name them differently. Use this table to adapt an example to another client, or to check an entry you wrote.

| Client | URL key | Transport key | Key from the environment |
| --- | --- | --- | --- |
| Claude Code | `url` | `"type": "http"` | `${VAR}` |
| Codex | `url` | Not needed | `bearer_token_env_var` |
| Cursor | `url` | Not needed | `${env:VAR}` |
| VS Code | `url` | `"type": "http"` | `${VAR}` |
| Gemini CLI | `httpUrl` | Not needed | `${VAR}` |
| OpenCode | `url` | `"type": "remote"` | `{env:VAR}` |
| Zed | `url` | Not needed | None. Stored as written. |
| Cline | `url` | `"type": "streamableHttp"` | None. Stored as written. |
| Windsurf | `serverUrl` | Not needed | `${env:VAR}` |

Copy the URL key and transport key exactly. Claude Code skips a `url` without `type`, Gemini CLI reads `url` as an SSE endpoint, and Cline uses SSE without `type`. Dagu serves Streamable HTTP.

## Check the Connection

Open your client's MCP list, where `dagu` shows as connected. Then ask the client to list your Dagu workflows.

- **Your server** offers five tools to every key: `dagu_read`, `dagu_change`, `dagu_execute`, `dagu_sync`, and `dagu_watch`. The key's role decides which calls succeed.
- **Dagu Cloud** offers the tools that match the access you chose at sign-in. See [Control What a Client Can Do](/mcp/dagu-cloud#what-a-call-may-do).

## Troubleshooting

Your client's MCP status or log shows the error. Find it below, in the order a connection fails.

| Symptom | Fix |
| --- | --- |
| `ECONNREFUSED`, or calls time out | The client cannot reach the URL. Check the host, port, and TLS from the machine that runs the client. In a container or on another machine, `localhost` is not your server. |
| Claude or ChatGPT cannot reach your server | They connect from their vendor's cloud, not from your machine. Connect through [Dagu Cloud](/mcp/dagu-cloud). Claude also accepts a public HTTPS URL; see [Claude Desktop and Web](./claude-apps). |
| An SSE error, or the client skips the entry or asks for a `command` | The entry lacks the client's Streamable HTTP key. Set it as [the table above](#configuration-shapes) shows. |
| `405 Method Not Allowed` | The URL path is wrong. Use the server's URL followed by `/mcp`. A server with `base_path: /dagu` serves `/dagu/mcp`. |
| A JSON parse error at `<`, or a prompt to sign in to your server | The entry sends no `Authorization` header. Add one with your API key. OAuth sign-in is for Dagu Cloud. |
| `401 Unauthorized` | The key is wrong, revoked, or replaced, or its variable was unset when the client started. Export the variable and restart the client, or [generate a new setup](#generate-the-setup). |
| `403 Forbidden`: `API key is not allowed for this surface` | The key does not accept MCP calls. Create a key with **MCP** under **Accepted Surfaces**. |
| A call fails with `unauthorized`: `Insufficient permissions` | The key's role or workspace access does not allow the call. Use a key with a higher [role](/mcp/authentication#roles). |
| Dagu Cloud never asks you to sign in | Remove the `Authorization` header from the entry. While one is set, the client skips the sign-in. |
| A Dagu Cloud tool is missing | The tools follow the access you chose at sign-in. Sign in again from the client, and allow more. See [Control What a Client Can Do](/mcp/dagu-cloud#what-a-call-may-do). |

For errors that Dagu Cloud returns about a plan, remote access, or a server, see [Dagu Cloud troubleshooting](/mcp/dagu-cloud#troubleshooting).
