---
description: Connect Claude Code to your server's /mcp endpoint with an API key, share the entry through .mcp.json, allow reads without a prompt, and fix connection errors.
---

# Claude Code

Connect Claude Code to your server so it can read, run, and debug your workflows from the terminal. Claude Code calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **Claude Code**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. Copy the command under **Add Dagu to the agent**, and run it in a terminal. Restart Claude Code if it is open.
4. Start Claude Code, and ask it to list your Dagu workflows. When the call arrives, **Ask the agent** changes to **Connected**.

![The Connect an AI agent dialog for Claude Code. Step 2 shows the claude mcp remove and claude mcp add commands with the server URL and the new key. Step 3, Ask the agent, shows Connected and "Claude Code called Dagu a few seconds ago".](/mcp-claude-code-setup.png)

The command adds a server named `dagu` at user scope, so it loads in every project, and writes the key into `~/.claude.json`. The dialog shows the key only once. To get a new one, select **Replace key** in the dialog and run the new command. The old key stops working at once.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has **MCP** under **Accepted Surfaces**. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

```bash
export DAGU_MCP_API_KEY=dagu_...
claude mcp add --scope user --transport http dagu \
  https://dagu.example.com/mcp \
  --header 'Authorization: Bearer ${DAGU_MCP_API_KEY}'
```

The single quotes store the variable's name, not the key. Claude Code reads `DAGU_MCP_API_KEY` each time it starts, so export it in your shell profile.

A server with `auth.mode: none` needs no key: leave out `--header`.

## Check the Connection {#verify}

```bash
claude mcp list
```

```text
dagu: https://dagu.example.com/mcp (HTTP) - ✔ Connected
```

A failed connection shows `✘ Failed to connect` and the error. Find it in [Troubleshooting](#troubleshooting).

In a session, `/mcp` shows the same status and the server's five [tools](/mcp/tools): `dagu_read`, `dagu_change`, `dagu_execute`, `dagu_sync`, and `dagu_watch`. Every key sees all five, and its role decides which calls succeed.

## Work in a Session {#use-in-a-session}

- **Ask in plain language,** such as "Why did the last `etl-daily` run fail?" Claude Code picks the tools.
- **Attach runs or logs** with `@`, such as `@dagu:dagu://runs`. See [Resources](/mcp/resources#attach-a-resource-to-a-prompt).
- **Start from a built-in prompt:** type `/dagu:` and pick one, such as `dagu_debug_failed_run`, then pass its arguments in order. See [Prompts](/mcp/resources#built-in-prompts).

## Allow Reads Without Asking {#permissions}

By default, Claude Code asks before each Dagu tool call. To let it read runs, logs, and workflows without asking, add allow rules to `~/.claude/settings.json`, or to `.claude/settings.json` in a repository:

```json
{
  "permissions": {
    "allow": [
      "mcp__dagu__dagu_read",
      "mcp__dagu__dagu_watch"
    ]
  }
}
```

A rule names the server as you added it: for a server named `dagu-prod`, write `mcp__dagu-prod__dagu_read`. A rule never goes past the key's role.

::: warning Keep the prompt on edits
Workflow steps run commands on the server's host, so `dagu_change` with a **Developer** key amounts to shell access. Do not allow it, or all of `mcp__dagu__*`, without a prompt.
:::

## Share the Server With Your Team {#share}

Commit this `.mcp.json` at the repository root. It names the variable, not the key, so each person connects with their own key:

```json
{
  "mcpServers": {
    "dagu": {
      "type": "http",
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

To write the file, run the command in [Use an Existing Key](#use-an-existing-key) in the repository root, with `--scope project`. Keep `"type": "http"` if you edit it by hand: Claude Code skips an entry without it.

Each person then:

1. Gets a key of their own. See [Team Setup](./team-setup) for the role to give it.
2. Exports `DAGU_MCP_API_KEY` in their shell profile.
3. Starts `claude` in the repository, and approves `dagu` when asked. Until then, `claude mcp list` shows `⏸ Pending approval`.

Once approved, the project entry replaces your user-scope `dagu` entry in this repository.

## Troubleshooting {#troubleshooting}

`claude mcp list` prints the error after the status. To see which entry Claude Code uses, with its scope and URL, run `claude mcp get dagu`.

| Error | Fix |
| --- | --- |
| `ECONNREFUSED` | Claude Code cannot reach the URL. Check the host and port from the machine that runs Claude Code. In a container or on another machine, `localhost` is not your server. |
| `HTTP 405` | The path is wrong. Use the server's URL followed by `/mcp`. A server with `base_path: /dagu` serves `/dagu/mcp`. |
| `HTTP 400: SSE error` | The server was added with `--transport sse`. Remove it, and add it again with `--transport http`. |
| `JSON Parse error: Unrecognized token '<'` | The entry sends no key. Add the `Authorization` header. |
| `HTTP 401` | The key is wrong, revoked, or replaced, or `DAGU_MCP_API_KEY` was unset when Claude Code started. Export it and restart, or create a new key. If it fails in one repository only, that repository's `.mcp.json` entry is the one in use. |
| `HTTP 403`: `API key is not allowed for this surface` | The key does not accept MCP calls. In the key's menu, select **Edit**, and check **MCP** under **Accepted Surfaces**. |
| `⏸ Pending approval` | Start `claude` in the repository, and approve `dagu`. If you declined it, run `claude mcp reset-project-choices`, then start `claude` again. |
| `has a "url" but no "type"` | Add `"type": "http"` to the entry in `.mcp.json`. |
| A tool call fails with `Insufficient permissions` | The key's role in the namespace does not allow the call. Use a key with a higher [role](/mcp/authentication#roles). |

To disconnect Claude Code, run `claude mcp remove --scope user dagu`, then revoke the key on **Administration** › **API Keys**.

Reference: [Claude Code MCP documentation](https://code.claude.com/docs/en/mcp)
