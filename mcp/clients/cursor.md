---
description: Connect Cursor to your server's /mcp endpoint with an API key, keep the key out of mcp.json, choose which calls need approval, and fix connection errors.
---

# Cursor

Connect Cursor to your server so its agent can read, run, and debug your workflows. Cursor, now named Grok Build, calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do.

To connect through Dagu Cloud with OAuth instead, see [Dagu Cloud MCP](/mcp/dagu-cloud#connect).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **Cursor**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. Copy the entry under **Add Dagu to the agent** into `~/.cursor/mcp.json`. If the file already lists servers, put the `dagu` entry inside its `mcpServers` object. Restart Cursor if it is open.
4. Ask Cursor's agent to list your Dagu workflows. When Cursor connects, **Ask the agent** changes to **Connected**.

![The Connect an AI agent dialog for Cursor. Step 2 shows the dagu entry to add to ~/.cursor/mcp.json, with the server URL and an Authorization header that holds the new key. Step 3, Ask the agent, shows Connected and "Cursor called Dagu a few seconds ago".](/mcp-cursor-setup.png)

The entry holds the key in plain text, and the dialog shows it only once. Keep `~/.cursor/mcp.json` out of shared files, or [read the key from a variable](#use-an-existing-key) instead. To get a new key, select **Replace key** in the dialog, and paste the new entry over the old one. The old key stops working.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has **MCP** under **Accepted Surfaces**. See [Create the Key Yourself](/mcp/quickstart#connect-with-a-key-you-create).

Add this entry to `~/.cursor/mcp.json`. It names the variable, not the key:

```json
{
  "mcpServers": {
    "dagu": {
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

Export the variable in your shell profile, then quit and reopen Cursor:

```bash
export DAGU_MCP_API_KEY=dagu_...
```

Cursor reads the variable only when it starts. If the variable was unset then, every call fails with `401`.

A server with `auth.mode: none` needs no key: leave out `headers`.

## Check the Connection {#verify}

Open **Customize** in Cursor's sidebar, then **MCPs**. `dagu` is listed, with its toggle on.

The agent gets the server's five [tools](/mcp/tools): `dagu_read`, `dagu_change`, `dagu_execute`, `dagu_sync`, and `dagu_watch`. Every key sees all five, and its role decides which calls succeed.

If `dagu` does not connect, find the error in [Troubleshooting](#troubleshooting).

## Control Approvals {#approvals}

Cursor's run mode decides which Dagu calls wait for you. Set it in **Settings** › **Agents** › **Approvals & Execution**.

| Run mode | What happens to a Dagu call |
| --- | --- |
| **Auto-review**, the default | A call on your allowlist runs. A classifier reviews the rest, and runs the call, blocks it, or asks you. |
| **Allowlist** | A call on your allowlist runs. Cursor asks before every other call. |
| **Run Everything** | Every call runs without asking. |

When Cursor asks, it shows the call's arguments, with **Run tool** and **Skip**. The key's role still limits every call.

::: warning Keep the prompt on edits
Workflow steps run commands on the server's host, so `dagu_change` with a **Developer** key amounts to shell access. Under **Auto-review**, a classifier can approve that call without you. Use **Allowlist** mode, or a **Viewer** or **Operator** key.
:::

## Share the Server With a Project {#share}

Commit the entry from [Use an Existing Key](#use-an-existing-key) as `.cursor/mcp.json` at the repository root. It names the variable, not the key, so each person connects with their own key.

Each person then:

1. Gets a key of their own. See [Team Setup](./team-setup) for the role to give it.
2. Exports `DAGU_MCP_API_KEY` in their shell profile.
3. Opens the repository in Cursor.

## Troubleshooting {#troubleshooting}

Cursor writes MCP errors to its Output panel. Open it with `Cmd+Shift+U` (`Ctrl+Shift+U` on Windows and Linux), and select **MCP Logs**.

| Symptom | Fix |
| --- | --- |
| `dagu` is missing from **Customize** | `mcp.json` is not valid JSON, or holds two `mcpServers` objects. Merge the entries into one `mcpServers` object, and restart Cursor. |
| `ECONNREFUSED`, or the connection times out | Cursor cannot reach the URL. Check the host and port from the machine that runs Cursor. In a container or on another machine, `localhost` is not your server. |
| `405` | The path is wrong. Use the server's URL followed by `/mcp`. A server with `base_path: /dagu` serves `/dagu/mcp`. |
| `401`, a JSON parse error at `<`, or a prompt to sign in to `dagu` | The entry sends no key, or the key is wrong, revoked, or replaced. If the entry reads `DAGU_MCP_API_KEY`, export it, then quit and reopen Cursor. Otherwise, create a new key. |
| `403`: `API key is not allowed for this surface` | The key does not accept MCP calls. In the key's menu, select **Edit**, and check **MCP** under **Accepted Surfaces**. |
| A call fails with `Insufficient permissions` | The key's role or workspaces do not allow the call. Use a key with a higher [role](/mcp/authentication#roles). |
| `dagu` works in the editor, but not in Cloud Agents | Cloud Agents run on remote machines and do not read your `mcp.json`. Add the server in the Grok Build web app at [cursor.com/agents](https://cursor.com/agents), with a URL those machines can reach. |

To disconnect Cursor, delete the `dagu` entry from `mcp.json`, then revoke the key on **Administration** › **API Keys**.

Reference: [Grok Build MCP documentation](https://docs.grok.com/build/agents-window/mcp)
