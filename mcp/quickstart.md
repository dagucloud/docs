---
description: Connect Claude Code, Codex, Cursor, or another MCP client to one Dagu server's /mcp endpoint from the UI or with an API key you create, check that it works, and try first prompts.
---

# MCP Quickstart

Connect an AI agent, such as Claude Code, Codex, or Cursor, to your Dagu server, so it can read, write, and run your workflows. To reach every server in a workspace through one URL with OAuth sign-in, use [Dagu Cloud](/mcp/dagu-cloud) instead.

## Connect from the UI

![The Connect an AI agent dialog with Claude Code picked: step 1 is done, step 2 shows the claude mcp add command with the server's MCP URL and the new key, and step 3 waits for the first call with three example prompts](/mcp-connect-agent.png)

1. Open **Integrations** under **Configure** in the navigation, and select **AI agents**.
2. Pick your client.
3. Pick a **Role**, and select **Create key**. **Viewer** reads, **Operator** also runs and stops workflows, and **Developer**, the default, also edits them.
4. Copy the setup, and run the command or add the `dagu` entry to the file shown. Restart the client if it is open.
5. Start the agent. When its first call arrives, the dialog shows **Connected**.

The setup holds a new API key, which the dialog shows only once. Keep it out of files you share. To disconnect the agent, revoke its key on **API Keys**.

The dialog is for admins on a server with built-in authentication, the default. Otherwise, [create a key yourself](#connect-with-a-key-you-create).

::: tip Dagu Desktop
On macOS and Linux, select **Connect** in the dialog, and Dagu Desktop writes the client's configuration itself.
:::

::: details More about the dialog
- **Clients without a command or file**, under **Other MCP client**, get instructions to paste into a coding agent, which adds Dagu in the client's own format.
- **The URL** is the server's address in your browser, followed by `/mcp`. If the agent reaches the server at another address, change it.
- **Each client keeps one key**, which accepts only MCP calls. **Replace key** issues a new one and revokes the old one, for example if you closed the dialog before copying the setup.
- **The key acts as you.** The [audit log](/mcp/auditability) names you, and the key never has more access than your account.
- **Claude Desktop** runs the server through `npx mcp-remote`, so it needs Node.js.
:::

## Try It

Ask in plain language. The agent picks the tools:

| Ask | The agent calls |
| --- | --- |
| "Which of my Dagu workflows failed today?" | `dagu_read` with `runs` |
| "Why did the last `report-weekly` run fail?" | `dagu_read` with `run`, then `step_log` for the failed step |
| "Write a DAG that backs up Postgres every night at 3:00." | `dagu_read` with `reference`, then `dagu_change` preview and apply |
| "Run `etl-daily` for 2026-12-01 and tell me when it finishes." | `dagu_execute` `start` with `wait` |

The server asks the agent to preview each DAG edit before it writes it. See [Tools](/mcp/tools) for all four tools. If the client fails to connect, see [Troubleshooting](/mcp/clients/#troubleshooting).

## Connect with a Key You Create

Create the API key yourself when you are not an admin, when the agent connects to a [remote node](/server-admin/remote-nodes), or when you script the setup. A server with `basic` or `none` authentication issues no API keys; see [Authentication](/mcp/authentication).

### 1. Find the MCP URL

The MCP endpoint is the server's URL followed by `/mcp`:

| Server | MCP URL |
| --- | --- |
| On the same machine as the client | `http://localhost:8080/mcp` |
| Another port | `http://localhost:<port>/mcp` |
| Shared server | `https://dagu.example.com/mcp` |
| Server with `base_path: /dagu` | `https://dagu.example.com/dagu/mcp` |

### 2. Create an API Key

1. Open **API Keys** under **Administration**, and select **Create API Key**.
2. Enter a **Name**, such as `claude-code`.
3. Choose a **Role**: `viewer` to read, `operator` to also run and stop workflows, `developer` to also edit them.
4. Under **Accepted Surfaces**, select only **MCP**.
5. Select **Create key** and copy the secret.

Then export both values in the shell that starts your client:

```bash
export DAGU_MCP_URL=http://localhost:8080/mcp
export DAGU_MCP_API_KEY=dagu_...
```

::: tip Let the agent do it
After step 5, **Copy MCP setup prompt** copies instructions with the URL and key. Paste them into a coding agent and it adds the server in its own format.
:::

### 3. Add the Server to Your Client

::: code-group

```bash [Claude Code]
claude mcp add --transport http --scope user dagu "$DAGU_MCP_URL" \
  --header "Authorization: Bearer $DAGU_MCP_API_KEY"
```

```bash [Codex]
codex mcp add dagu --url "$DAGU_MCP_URL" \
  --bearer-token-env-var DAGU_MCP_API_KEY
```

```json [Other clients (JSON)]
{
  "mcpServers": {
    "dagu": {
      "type": "http",
      "url": "http://localhost:8080/mcp",
      "headers": { "Authorization": "Bearer dagu_..." }
    }
  }
}
```

:::

Each client names the fields a little differently. See [Clients](/mcp/clients/) for the exact file and keys of each one. Then open the client's MCP list, such as `/mcp` in Claude Code or Codex: the `dagu` server should show as connected.

## Next Steps

- [Tools](/mcp/tools): every target, action, and input
- [Authentication](/mcp/authentication): roles, surfaces, and key attribution
- [Skill for Coding Tools](/ai/skills): give the agent Dagu's authoring guide outside MCP too
