---
description: Connect Claude Code, Codex, Cursor, or another MCP client to one Dagu server's /mcp endpoint from the UI or with an API key you create, check that it works, and try first prompts.
---

# MCP Quickstart

Connect an AI agent, such as Claude Code, Codex, or Cursor, to one Dagu server's built-in `/mcp` endpoint. In the UI, the **Connect an AI agent** dialog creates the agent's API key and shows the setup for its client. To reach every server in a workspace through one URL with OAuth sign-in, use [Dagu Cloud](/mcp/#connect) instead.

![The Connect an AI agent dialog with Claude Code picked: step 1 is done, step 2 shows the claude mcp add command with the server's MCP URL and the new key, and step 3 waits for the first call with three example prompts](/mcp-connect-agent.png)

## Connect from the UI

The UI offers the dialog when:

- you are an admin,
- the server uses built-in authentication, which it does unless you turn it off, and
- the server the UI runs on is selected, not a [remote node](/server-admin/remote-nodes).

Otherwise, [create a key yourself](#connect-with-a-key-you-create).

1. [Install Dagu](/getting-started/installation/), start it with `dagu start-all`, and sign in as an admin.
2. Open **Integrations**, under **Configure** in the navigation, and select **AI agents**. The **Connect an AI agent** button on the **API Keys** page opens the same dialog.
3. Pick your client. See [Clients](#clients) for what each one gets.
4. Under **Choose what the agent may do**, pick a **Role**, then select **Create key**. The default is **Developer**. See [The Key](#the-key).
5. Under **Add Dagu to the agent**, copy the setup with the button in the corner of the block. Run the command, or add the `dagu` entry to the file shown. Restart the client if it is open.
6. Start the agent. Under **Ask the agent**, **Waiting for the first call** changes to **Connected**. See [Check the Connection](#check-the-connection).

The setup holds the key, and the dialog shows it only once. Keep it out of files you share. For a setup that teammates share through a repository, see [Team Setup](/mcp/clients/team-setup).

::: tip Dagu Desktop
In the Dagu Desktop window on macOS and Linux, the dialog lists the clients the app sets up and dims those that have not run on this computer. Select **Connect**, and the app writes the client's configuration itself. On Windows, open the UI in a browser to connect an agent. **Settings** in Dagu Desktop shows its web address.
:::

### Clients

The dialog groups clients under **Coding agents** and **Editors and apps**, and ends with **Other MCP client**:

| Client | The dialog shows | Copy with |
| --- | --- | --- |
| Claude Code, Gemini CLI, GitHub Copilot CLI, Qwen Code, Factory Droid, Amp, Cline, pi | A command to run in a terminal | **Copy command** |
| Codex, opencode, Kilo CLI, Kiro, DeepSeek Harness, Cursor, VS Code, Claude Desktop, Devin Desktop, Zed | The `dagu` entry for the client's configuration file, and the file's path | **Copy configuration** |
| Goose | **Add to Goose Desktop**, a link that opens Goose Desktop to confirm the extension, and the entry for Goose's `config.yaml` | **Copy configuration** |
| **Other MCP client** | Instructions for your coding agent, which adds Dagu to your client in that client's own format | **Copy prompt** |

- **Files:** merge the `dagu` entry into the file, and keep the servers already there.
- **Paths and commands** follow the operating system of your browser, where the client usually runs.
- **The URL** is the server's address in your browser, with any base path, followed by `/mcp`. If the agent reaches the server at another address, such as from another machine, change it.
- **Claude Desktop** runs the server through `npx mcp-remote`, so it needs Node.js.

### The Key

The dialog creates one API key for each client and user:

- **Name:** `<client> MCP (<your username>)`, such as `Claude Code MCP (admin)`.
- **Role:** the one you picked, in every workspace. **Viewer** reads, **Operator** also runs and stops workflows, and **Developer** also edits them. A **Developer** key can write steps that run commands on the server's host. See [Roles](/mcp/authentication#roles).
- **Surface:** MCP only, so the key cannot call the REST API.
- **Owner:** you. The [audit log](/mcp/auditability) names you, and the key [never has more access than your account](/server-admin/authentication/api-keys#the-owner-caps-the-key).
- **Expiry:** none. To disconnect the agent, revoke its key on **API Keys**.

A client keeps one key. When it has one, the dialog says so and the button reads **Replace key**. The new key replaces the old one, which stops working at once, so apply the new setup to the client. Use **Replace key** too if you closed the dialog before copying the setup.

Each **Other MCP client** gets a key of its own, named `MCP client <date and time> <suffix> (<your username>)`, and replaces none.

## Check the Connection

**Ask the agent** shows **Waiting for the first call** and three prompts to try, each with **Copy prompt**. While the dialog is open, it checks every few seconds for a request made with the new key. The first one turns the step to **Connected**, with a line such as "Claude Code called Dagu a few seconds ago". Most clients connect when they start, so this can happen before you ask anything.

The list of clients in the dialog then marks the client **Connected**. A client whose key has made no call shows **Not used yet**, and one whose key has expired shows **Key expired**.

In the client, open its MCP list. Claude Code and Codex both use `/mcp` inside a session. The `dagu` server should show as connected with these tools:

| Tool | Does |
| --- | --- |
| `dagu_read` | Reads DAGs, runs, logs, and Wiki pages |
| `dagu_change` | Previews and applies DAG and Wiki edits |
| `dagu_execute` | Starts, retries, and stops runs, and decides waiting steps |
| `dagu_watch` | Waits until a run, a DAG, or a DAG's YAML changes |

If the dialog keeps waiting or the client fails to connect, see [Troubleshooting](/mcp/clients/#troubleshooting).

## Try It

Ask in plain language. The agent picks the tools:

| Ask | The agent calls |
| --- | --- |
| "Which of my Dagu workflows failed today?" | `dagu_read` with `runs` |
| "Why did the last `report-weekly` run fail?" | `dagu_read` with `run`, then `step_log` for the failed step |
| "Write a DAG that backs up Postgres every night at 3:00." | `dagu_read` with `reference`, then `dagu_change` preview and apply |
| "Run `etl-daily` for 2026-12-01 and tell me when it finishes." | `dagu_execute` `start` with `wait` |

The server asks the agent to preview each DAG edit before it writes it. Its calls appear in the server's [audit log](/mcp/auditability).

## Connect with a Key You Create

Create the API key yourself when the dialog does not fit:

- **You are not an admin.** Ask an admin for a key. See [Where Keys Are Managed](/server-admin/authentication/api-keys#where-keys-are-managed).
- **The server uses `basic` or `none` authentication.** It issues no API keys. See [Authentication](/mcp/authentication) for what the client sends instead.
- **The agent connects to a remote node.** Create the key on that server, and use its URL.
- **You script the setup.**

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

Each client names the fields a little differently. See [Clients](/mcp/clients/) for the exact file and keys of each one. Then open the client's MCP list, as in [Check the Connection](#check-the-connection).

## Next Steps

- [Tools](/mcp/tools): every target, action, and input
- [Authentication](/mcp/authentication): roles, surfaces, and key attribution
- [Skill for Coding Tools](/ai/skills): give the agent Dagu's authoring guide outside MCP too
