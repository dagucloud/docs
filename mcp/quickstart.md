---
description: Connect Claude Code, Codex, Cursor, or another MCP client to your server's /mcp endpoint, confirm the connection, and try your first prompts.
---

# MCP Quickstart

Connect Claude Code, Codex, Cursor, or another MCP client to your server, then ask it to read, run, and debug your workflows. The client calls the server's `/mcp` endpoint with an API key of its own.

To connect Claude or ChatGPT, or to reach several servers through one URL, use [Dagu Cloud MCP](/mcp/dagu-cloud) instead.

## Before You Begin

- A running server, and an admin account on it. Servers use built-in authentication by default.
- An MCP client, such as Claude Code, on a machine that can reach the server.

## Connect Your Agent {#connect-from-the-ui}

1. In the navigation, select **Configure** › **Integrations**, then **AI agents**.
2. Select your client. If it is not listed, select **Other MCP client**: the dialog gives you instructions to paste into a coding agent, which adds the server in your client's format.

   ![The Connect an AI agent dialog. Under Coding agents it lists Claude Code, Codex, Gemini CLI, GitHub Copilot CLI, opencode, Qwen Code, Factory Droid, Amp, Kilo CLI, Cline, Goose, Kiro, pi, and DeepSeek Harness. Under Editors and apps it lists Cursor, VS Code, Claude Desktop, Devin Desktop, and Zed. Other MCP client is last.](/mcp-quickstart-clients.png)

3. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job:

   | Role | The agent can |
   | --- | --- |
   | **Viewer** | Read workflows, runs, and logs |
   | **Operator** | Also start, retry, and stop runs, and approve waiting steps |
   | **Developer** (default) | Also create, edit, and delete workflows |

   ::: warning Developer means shell access
   A **Developer** agent can write workflow steps that run commands on the server's host. Choose **Viewer** or **Operator** for an agent that should not author workflows.
   :::

4. Copy the setup under **Add Dagu to the agent**. Run the command, or add the entry to the file it names, and restart the client if it is open. The setup holds the new key, which the dialog shows only once, so keep it out of files you commit.
5. Start the client. When its first call reaches the server, **Ask the agent** in the dialog changes from **Waiting for the first call** to **Connected**.

## Try It

Ask in plain language. The agent picks the tools and calls them.

| Ask | What the agent does | Role |
| --- | --- | --- |
| "Which workflows failed today?" | Lists today's failed runs | Viewer |
| "Why did the last `etl-daily` run fail?" | Reads the failed step's log and explains the cause | Viewer |
| "Run `etl-daily` and tell me when it finishes." | Starts a run and waits for its result | Operator |
| "Write a workflow that backs up Postgres every night at 3:00." | Drafts the YAML, has the server validate it, and saves it | Developer |

A request beyond the key's role fails with `unauthorized`, and the agent reports it. See [Tools](/mcp/tools) for everything an agent can call.

## Create the Key Yourself {#connect-with-a-key-you-create}

Create the key on **API Keys** to limit it to some workspaces, to script the setup, or when the **AI agents** dialog is not available. A server with `none` or `basic` authentication issues no keys; see [Authentication](/mcp/authentication) for what the client sends there.

1. Open **Administration** › **API Keys**, and select **Create API Key**.
2. Enter a **Name**, such as `claude-code`, and choose a **Role** and the workspaces the key may reach.
3. Under **Accepted Surfaces**, clear **REST API** so only **MCP** stays checked. Select **Create key**, and copy the key.
4. Export the MCP URL, which is the server's URL followed by `/mcp`, and the key in the shell that starts your client:

   ```bash
   export DAGU_MCP_URL=http://localhost:8080/mcp
   export DAGU_MCP_API_KEY=dagu_...
   ```

   A server with `base_path: /dagu` serves the endpoint at `https://dagu.example.com/dagu/mcp`.

5. Add the server to your client:

   ::: code-group

   ```bash [Claude Code]
   claude mcp add --transport http --scope user \
     dagu "$DAGU_MCP_URL" \
     --header "Authorization: Bearer $DAGU_MCP_API_KEY"
   ```

   ```bash [Codex]
   codex mcp add dagu --url "$DAGU_MCP_URL" \
     --bearer-token-env-var DAGU_MCP_API_KEY
   ```

   :::

   Codex stores the variable's name, not the key, so `DAGU_MCP_API_KEY` must be set wherever you start Codex. For Cursor, VS Code, Gemini CLI, and other clients, see [Clients](/mcp/clients/).

6. Check the connection:

   ```bash
   claude mcp list
   ```

   `dagu` shows `✔ Connected`. In Codex, run `/mcp` in a session instead.

## Replace or Revoke a Key

The dialog gives each client its own MCP-only key, named after the client and you, such as `Claude Code MCP (admin)`. Each call with it is recorded in the [audit log](/mcp/auditability) under your name.

- **Lost the setup?** Select the client in the dialog again, and select **Replace key**. The old key stops working.
- **Disconnect an agent:** open **Administration** › **API Keys**, and select **Revoke** in the key's menu. The agent's next call fails with `401 Unauthorized`.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| **AI agents** is missing from **Integrations** | The dialog needs an admin account and built-in authentication, and it is hidden while a [remote node](/server-admin/remote-nodes) is selected. Otherwise, [create the key yourself](#connect-with-a-key-you-create). |
| The dialog stays at **Waiting for the first call** | Restart the client, and check that its MCP list shows `dagu`. If the client runs on another machine or in a container, replace `localhost` in the URL with an address it can reach. |
| `401 Unauthorized` | The key is wrong, revoked, or replaced. Run the setup again with a new key. |
| `403 Forbidden` | The key does not accept MCP calls. Create a key with **MCP** under **Accepted Surfaces**. |
| Claude Desktop shows no `dagu` server | Its setup runs `npx mcp-remote`, which needs Node.js. Install Node.js, and restart Claude Desktop. |

For errors in a specific client, see [Clients](/mcp/clients/#troubleshooting).

## Next Steps

- [Tools](/mcp/tools): every target, action, and input
- [Clients](/mcp/clients/): setup for each MCP client
- [Authentication](/mcp/authentication): roles, surfaces, and key attribution
- [Skill for Coding Tools](/ai/skills): give the agent the authoring guide outside MCP too
