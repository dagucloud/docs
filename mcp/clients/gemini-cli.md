---
description: Connect Gemini CLI to your server's /mcp endpoint with an API key, trust the folder, allow reads without a prompt, share the entry with your team, and fix connection errors.
---

# Gemini CLI

Connect Gemini CLI to your server so it can read, run, and debug your workflows from the terminal. Gemini CLI calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **Gemini CLI**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. Copy the command under **Add Dagu to the agent**, and run it in a terminal. Restart Gemini CLI if it is open.
4. Start `gemini` in your project folder. When it asks **Do you trust the files in this folder?**, select **Trust folder**. Gemini CLI connects to MCP servers only in folders you trust.
5. Ask Gemini CLI to list your Dagu workflows. When the call arrives, **Ask the agent** changes to **Connected**.

![The Connect an AI agent dialog for Gemini CLI. Step 2 shows the gemini mcp add command with user scope, the http transport, an Authorization header that holds the new key, and the server URL. Step 3, Ask the agent, shows Connected and "Gemini CLI called Dagu a few seconds ago".](/mcp-gemini-cli-setup.png)

The command adds a server named `dagu` to `~/.gemini/settings.json`, so it loads in every folder you trust. It writes the key there in plain text, and the dialog shows it only once. To get a new key, select **Replace key** in the dialog, and run the new command. It updates the `dagu` entry, and the old key stops working.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has **MCP** under **Accepted Surfaces**. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

```bash
export DAGU_MCP_API_KEY=dagu_...
gemini mcp add --scope user --transport http \
  --header 'Authorization: Bearer ${DAGU_MCP_API_KEY}' \
  dagu https://dagu.example.com/mcp
```

The single quotes store the variable's name, not the key. Gemini CLI reads `DAGU_MCP_API_KEY` each time it starts, so export it in your shell profile.

Keep both flags. Without `--transport http`, Gemini CLI adds a `stdio` server that never connects. Without `--scope user`, it adds the server to the current folder only.

A server with `auth.mode: none` needs no key: leave out `--header`.

## Check the Connection {#verify}

In a folder you trust, run:

```bash
gemini mcp list
```

```text
✓ dagu: https://dagu.example.com/mcp (http) - Connected
```

A failed connection shows `✗` and `Disconnected`. Find the cause in [Troubleshooting](#troubleshooting).

In a session, `/mcp list` shows `dagu - Ready` and the server's five [tools](/mcp/tools): `dagu_read`, `dagu_change`, `dagu_execute`, `dagu_sync`, and `dagu_watch`, each with an `mcp_dagu_` prefix. Every key sees all five, and its role decides which calls succeed.

## Work in a Session {#use-in-a-session}

- **Ask in plain language,** such as "Why did the last `etl-daily` run fail?" Gemini CLI picks the tools.
- **Attach runs or logs** with `@`, such as `@dagu:dagu://runs`. See [Resources](/mcp/resources#attach-a-resource-to-a-prompt).
- **Start from a built-in prompt:** type `/dagu_` and pick one, such as `/dagu_debug_failed_run`, then pass its arguments in order. See [Prompts](/mcp/resources#built-in-prompts).

## Allow Reads Without Asking {#permissions}

By default, Gemini CLI asks before each Dagu tool call. To let it read runs, logs, and workflows without asking, save this policy as `~/.gemini/policies/dagu.toml`:

```toml
[[rule]]
mcpName = "dagu"
toolName = ["dagu_read", "dagu_watch"]
decision = "allow"
priority = 200
```

`mcpName` is the name you gave the server. To check the rules, run `/policies list` in a new session. It shows `ALLOW tool: mcp_dagu_dagu_read` and `ALLOW tool: mcp_dagu_dagu_watch`. Gemini CLI ignores policy files in a repository, so keep this one in your home folder. A rule never goes past the key's role.

::: warning Keep the prompt on edits
Workflow steps run commands on the server's host, so `dagu_change` with a **Developer** key amounts to shell access. Do not allow it in a policy, and do not add the server with `--trust`, which skips every prompt.
:::

## Share the Server With Your Team {#share}

Commit this `.gemini/settings.json` at the repository root. It names the variable, not the key, so each person connects with their own key:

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

To write the file, trust the repository folder, then run the command in [Use an Existing Key](#use-an-existing-key) in the repository root with `--scope project`.

Each person then:

1. Gets a key of their own. See [Team Setup](./team-setup) for the role to give it.
2. Exports `DAGU_MCP_API_KEY` in their shell profile.
3. Starts `gemini` in the repository, and selects **Trust folder**. Gemini CLI ignores the file until the folder is trusted.

In that repository, the project entry replaces your user-level `dagu` entry.

## Use Antigravity CLI {#antigravity-cli}

Antigravity CLI keeps its own list of MCP servers, apart from Gemini CLI's settings. Add the server with an MCP key, such as one created as in [Use an Existing Key](#use-an-existing-key):

```bash
agy mcp add -H "Authorization: Bearer dagu_..." \
  dagu https://dagu.example.com/mcp
```

The command writes the entry to `~/.gemini/config/mcp_config.json`, with the key in plain text. In a session, type `/mcp` to open the **MCP Manager**, which shows `✓` next to `dagu` once it connects.

## Troubleshooting {#troubleshooting}

`gemini mcp list` shows whether `dagu` connected, but not why it failed. To find the cause, test the URL and key with `curl` from the machine that runs Gemini CLI:

```bash
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer $DAGU_MCP_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"ping"}' \
  https://dagu.example.com/mcp
```

`200` means the URL and key work. Match any other result below.

| Symptom | Fix |
| --- | --- |
| `dagu` shows `Disabled`, and a warning names `this folder is untrusted` | Start `gemini` in the folder, and select **Trust folder**. If you chose **Don't trust** before, run `/permissions` to change it. |
| `gemini mcp add` fails with `untrusted workspace` | The command wrote to the current folder, the default scope. Add `--scope user`, or trust the folder first. |
| `/mcp list` shows `OAuth not authenticated`, or `curl` prints `401` | The entry sends no key, or the key is wrong, revoked, or replaced. If the entry reads `${DAGU_MCP_API_KEY}`, export it and restart Gemini CLI. Otherwise, create a new key. Skip `/mcp auth dagu`: your server takes API keys, not OAuth sign-in. |
| `curl` prints `000` | The machine cannot reach the URL. Check the host and port. In a container or on another machine, `localhost` is not your server. |
| `curl` prints `405` or `301` | The path is wrong. Use the server's URL followed by `/mcp`, with no trailing slash. A server with `base_path: /dagu` serves `/dagu/mcp`. |
| `curl` prints `403` | The key does not accept MCP calls. In the key's menu, select **Edit**, and check **MCP** under **Accepted Surfaces**. |
| `curl` prints `200`, but `dagu` is `Disconnected` | `gemini mcp list` shows `(stdio)` or `(sse)` after the URL. Run `gemini mcp remove --scope user dagu`, and add it again with `--transport http`. |
| A call fails with `Insufficient permissions` | The key's role in the namespace does not allow the call. Use a key with a higher [role](/mcp/authentication#roles). |

To disconnect Gemini CLI, run `gemini mcp remove --scope user dagu`, then revoke the key on **Administration** › **API Keys**.

Reference: [Gemini CLI MCP documentation](https://geminicli.com/docs/tools/mcp-server/), [Antigravity MCP documentation](https://antigravity.google/docs/mcp)
