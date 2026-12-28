---
description: Connect Codex to your server's /mcp endpoint with an API key, keep the key in an environment variable, control tool approvals, and fix connection errors.
---

# Codex

Connect Codex to your server so it can read, run, and debug your workflows. Codex calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do. The Codex CLI and IDE extension share `~/.codex/config.toml`, so one entry serves both.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **Codex**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. Copy the entry under **Add Dagu to the agent** into `~/.codex/config.toml`. If the file already has a `[mcp_servers.dagu]` table, replace it. Restart Codex if it is open.
4. Start Codex, and ask it to list your Dagu workflows. When the call arrives, **Ask the agent** changes to **Connected**.

![The Connect an AI agent dialog for Codex. Step 2 shows the mcp_servers.dagu table to add to ~/.codex/config.toml, with the server URL and an Authorization header that holds the new key. Step 3, Ask the agent, shows Connected and "Codex called Dagu a few seconds ago".](/mcp-codex-setup.png)

The entry holds the key in plain text, and the dialog shows it only once. Keep `config.toml` out of shared files, or [read the key from a variable](#use-an-existing-key) instead. To get a new key, select **Replace key** in the dialog, and paste the new entry over the old one. The old key stops working.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has **MCP** under **Accepted Surfaces**. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

```bash
export DAGU_MCP_API_KEY=dagu_...
codex mcp add dagu --url https://dagu.example.com/mcp \
  --bearer-token-env-var DAGU_MCP_API_KEY
```

The command writes this entry, which names the variable, not the key:

```toml
[mcp_servers.dagu]
url = "https://dagu.example.com/mcp"
bearer_token_env_var = "DAGU_MCP_API_KEY"
```

Codex reads `DAGU_MCP_API_KEY` each time it starts, so export it in your shell profile. Running the command again replaces the `dagu` entry.

A server with `auth.mode: none` needs no key: leave out `--bearer-token-env-var`.

## Check the Connection {#verify}

Start Codex, and run `/mcp`. The list shows `dagu: connected (5 tools)`.

`/mcp verbose` lists the server's [tools](/mcp/tools): `dagu_read`, `dagu_change`, `dagu_execute`, `dagu_sync`, and `dagu_watch`. Every key sees all five, and its role decides which calls succeed.

If the connection fails, Codex shows `MCP startup incomplete (failed: dagu)` when the session starts, after a warning that ends with the error. Find it in [Troubleshooting](#troubleshooting).

## Control Approvals {#approvals}

By default, Codex calls `dagu_read` and `dagu_watch` without asking, because the server marks them read-only. It asks before each `dagu_change`, `dagu_execute`, and `dagu_sync` call.

To change that for one tool, add a table for it to `~/.codex/config.toml`. This one lets Codex start and stop runs without asking:

```toml
[mcp_servers.dagu.tools.dagu_execute]
approval_mode = "approve"
```

`approve` skips the prompt, and `prompt` asks before every call, reads included. To set one mode for all five tools, put `default_tools_approval_mode` in the `[mcp_servers.dagu]` table. The key's role still limits every call.

::: warning Keep the prompt on edits
Workflow steps run commands on the server's host, so `dagu_change` with a **Developer** key amounts to shell access. Do not set it to `approve`.
:::

## Share the Server With Your Team {#share}

Commit this `.codex/config.toml` at the repository root. It names the variable, not the key, so each person connects with their own key:

```toml
[mcp_servers.dagu]
url = "https://dagu.example.com/mcp"
bearer_token_env_var = "DAGU_MCP_API_KEY"
```

Each person then:

1. Gets a key of their own. See [Team Setup](./team-setup) for the role to give it.
2. Exports `DAGU_MCP_API_KEY` in their shell profile.
3. Starts Codex in the repository, and trusts the project when asked.

Codex ignores the file until the project is trusted. Once it is, its settings override those of your user-level `dagu` entry in that repository.

## Troubleshooting {#troubleshooting}

Codex shows the error in a warning when the session starts. Its last part names the cause. To see the entry Codex uses, run `codex mcp get dagu` in the same directory.

| Error | Fix |
| --- | --- |
| `Environment variable DAGU_MCP_API_KEY for MCP server 'dagu' is not set` | Export the variable in your shell profile, and restart Codex, or the editor that runs it. |
| `error sending request for url` | Codex cannot reach the URL. Check the host and port from the machine that runs Codex. In a container or on another machine, `localhost` is not your server. |
| `HTTP 405` | The path is wrong. Use the server's URL followed by `/mcp`. A server with `base_path: /dagu` serves `/dagu/mcp`. |
| `Auth required` | The entry sends no key, or the key is wrong, revoked, or replaced. Check the `Authorization` header or the variable, or create a new key. |
| `HTTP 403: API key is not allowed for this surface` | The key does not accept MCP calls. In the key's menu, select **Edit**, and check **MCP** under **Accepted Surfaces**. |
| `duplicate key` at `[mcp_servers.dagu]` | `config.toml` has two `dagu` tables, and Codex does not start. Delete the old one. |
| `codex mcp login dagu` fails with `Registration failed` | Your server takes API keys, not OAuth sign-in. Skip `codex mcp login`, and add the key as shown above. |
| A call fails with `requires approval, but approval policy is never` | Codex runs without approval prompts, so it refuses tools that need one. Set `approval_mode = "approve"` for the tool, as in [Control Approvals](#approvals). |
| A call fails with `Insufficient permissions` | The key's role in the namespace does not allow the call. Use a key with a higher [role](/mcp/authentication#roles). |

To disconnect Codex, run `codex mcp remove dagu`, then revoke the key on **Administration** › **API Keys**.

Reference: [Codex MCP documentation](https://learn.chatgpt.com/docs/extend/mcp)
