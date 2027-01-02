---
description: Connect GitHub Copilot in VS Code to your server's /mcp endpoint with an API key, keep the key in an environment variable, control tool approvals, and fix connection errors.
---

# VS Code

Connect GitHub Copilot in VS Code to your server so it can read, run, and debug your workflows. Copilot calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do.

Copilot reads MCP servers from `~/.copilot/mcp-config.json`, the file GitHub Copilot CLI also reads, so one entry serves both. Chat with the **Copilot** harness: the deprecated **Local** harness does not read this file.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **VS Code**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. Copy the entry under **Add Dagu to the agent** into `~/.copilot/mcp-config.json`. If the file already lists servers, put the `dagu` entry inside its `mcpServers` object. Restart VS Code if it is open.
4. In the Chat view, start a new chat with **Copilot** selected under **Session Target**, and ask it to list your Dagu workflows. When the call arrives, **Ask the agent** changes to **Connected**.

![The Connect an AI agent dialog for VS Code. Step 2 shows the dagu entry to add to ~/.copilot/mcp-config.json, with type http, all tools, the server URL, and an Authorization header that holds the new key. Step 3, Ask the agent, shows Connected and "VS Code called Dagu a few seconds ago".](/mcp-vscode-setup.png)

The entry holds the key in plain text, and the dialog shows it only once. Keep `mcp-config.json` out of shared files, or [read the key from a variable](#use-an-existing-key) instead. To get a new key, select **Replace key** in the dialog, and paste the new entry over the old one. The old key stops working.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has **MCP** under **Accepted Surfaces**. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

Add this entry to `~/.copilot/mcp-config.json`. It names the variable, not the key:

```json
{
  "mcpServers": {
    "dagu": {
      "type": "http",
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${DAGU_MCP_API_KEY}"
      },
      "tools": ["*"]
    }
  }
}
```

Export the variable in your shell profile, then quit and reopen VS Code:

```bash
export DAGU_MCP_API_KEY=dagu_...
```

Keep the braces: Copilot sends a bare `$DAGU_MCP_API_KEY` as literal text. If the variable is unset when VS Code starts, every call fails with `401`.

A server with `auth.mode: none` needs no key: leave out `headers`.

## Check the Connection {#verify}

Run **Chat: Open Customizations** from the Command Palette, and select **MCP Servers**. `dagu` is listed.

Copilot gets the server's five [tools](/mcp/tools): `dagu_read`, `dagu_change`, `dagu_execute`, `dagu_sync`, and `dagu_watch`. `"tools": ["*"]` in the entry exposes all of them, and the key's role decides which calls succeed.

In the reply to your first question, expand the tool call. It names a `dagu_` tool. An answer without a tool call did not reach your server.

If `dagu` does not connect, find the error in [Troubleshooting](#troubleshooting).

## Control Approvals {#approvals}

The permission level of the chat decides which Dagu calls wait for you. Choose it in the permissions picker in the chat input.

| Permission level | What happens to a Dagu call |
| --- | --- |
| **Manual permissions**, the default | Copilot asks before a call that no saved approval covers. |
| **Assisted permissions** | A model reviews the call, and runs it or asks you. |
| **Allow all** | Every call runs without asking. |

When Copilot asks, select **Allow Once** or **Skip**. To save the approval, choose **In this Session** or **Always Allow** from the menu next to **Allow Once**. Run **Chat: Manage Tool Approval** to review saved approvals. The key's role still limits every call.

::: warning Keep the prompt on edits
Workflow steps run commands on the server's host, so `dagu_change` with a **Developer** key amounts to shell access. Keep **Manual permissions** and never select **Always Allow** for it, or use a **Viewer** or **Operator** key.
:::

## Share the Server With a Project {#share}

Commit the entry from [Use an Existing Key](#use-an-existing-key) as `.mcp.json` at the repository root. It names the variable, not the key, so each person connects with their own key. Edit the file directly: the **Add Server** form rejects `${...}` values.

Each person then:

1. Gets a key of their own. See [Team Setup](./team-setup) for the role to give it.
2. Exports `DAGU_MCP_API_KEY` in their shell profile.
3. Opens the repository in VS Code, and trusts the workspace. Copilot starts servers from `.mcp.json` only in a trusted workspace.

## Troubleshooting {#troubleshooting}

To see the error, open **Chat: Open Customizations** › **MCP Servers**, then select **Show Output** in the **...** menu of `dagu`.

| Symptom | Fix |
| --- | --- |
| `dagu` is missing from **MCP Servers** | The chat uses the **Local** harness, `mcp-config.json` is not valid JSON, or the entry is in `.vscode/mcp.json` with `${input:...}`. Select **Copilot** under **Session Target**, and keep one `mcpServers` object in `~/.copilot/mcp-config.json`. |
| `dagu` is missing in a Remote SSH, WSL, or Dev Container window | Copilot reads `~/.copilot/mcp-config.json` on the remote host. Add the entry there, and export the variable on that host. |
| `tcp connect error`, or the connection times out | Copilot cannot reach the URL. Check the host and port from the machine that runs Copilot. In a container or on another machine, `localhost` is not your server. |
| `HTTP 405 Method Not Allowed` | The path is wrong. Use the server's URL followed by `/mcp`. A server with `base_path: /dagu` serves `/dagu/mcp`. |
| `401`, or `OAuth discovery failed` | The entry sends no key, or the key is wrong, revoked, or replaced. If the entry reads `${DAGU_MCP_API_KEY}`, export it, then quit and reopen VS Code. Otherwise, create a new key. |
| `403`: `API key is not allowed for this surface` | The key does not accept MCP calls. In the key's menu, select **Edit**, and check **MCP** under **Accepted Surfaces**. |
| A call fails with `Insufficient permissions` | The key's role in the namespace does not allow the call. Use a key with a higher [role](/mcp/authentication#roles). |

To disconnect VS Code, delete the `dagu` entry from `mcp-config.json`, then revoke the key on **Administration** › **API Keys**.

Reference: [VS Code MCP configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)
