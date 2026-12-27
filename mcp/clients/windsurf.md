---
description: Connect Windsurf, now Devin Desktop, and the Devin CLI to your server's /mcp endpoint with an API key, keep the key in an environment variable, and fix connection errors.
---

# Windsurf (Devin Desktop) {#windsurf}

Windsurf is now called Devin Desktop. Connect it to your server so its agent can read, run, and debug your workflows. It calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do. The Devin CLI reads the same configuration file, so one entry serves both.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **Devin Desktop**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. In Devin Desktop, open **Customize** in the Agents window, and select **MCPs**. In the **This computer** list, open the config file.
4. Add the entry under **Add Dagu to the agent** to that file. If the file already lists servers, put the `dagu` entry inside its `mcpServers` object. Restart Devin Desktop.
5. Ask the agent to list your Dagu workflows. When the call arrives, **Ask the agent** changes to **Connected**.

The config file is `~/.config/devin/mcp_config.json` by default, or `%APPDATA%\devin\mcp_config.json` on Windows. The entry holds the key in plain text, and the dialog shows it only once. Keep the file out of version control, or [read the key from a variable](#use-an-existing-key) instead. To get a new key, select **Replace key** in the dialog, and paste the new entry over the old one. The old key stops working.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has **MCP** under **Accepted Surfaces**. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

Add this entry to the config file. It names the variable, not the key:

```json
{
  "mcpServers": {
    "dagu": {
      "serverUrl": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

Export `DAGU_MCP_API_KEY` in your shell profile, then restart the app. To read the key from a file instead, write `${file:/path}`.

### Windsurf Before the Rename {#windsurf-before-the-rename}

Windsurf became Devin Desktop in June 2026. Versions from before that read `~/.codeium/windsurf/mcp_config.json` and need `serverUrl`. Devin Desktop accepts `serverUrl` or `url`.

## Check the Connection {#verify}

Open **Customize** › **MCPs**. `dagu` is listed under **This computer**, turned on, with its [tools](/mcp/tools), such as `dagu_read`. In the Devin CLI, run `devin mcp list`.

## Share the Server With a Project {#share}

Commit the entry from [Use an Existing Key](#use-an-existing-key) as `.devin/mcp_config.json` in the repository. It applies to that project only, and each person connects with their own key. See [Team Setup](./team-setup).

## Troubleshooting {#troubleshooting}

| Symptom | Fix |
| --- | --- |
| `401 Unauthorized` | `DAGU_MCP_API_KEY` was not set when the app started, or the key is wrong, revoked, or replaced. Export the variable, and restart the app. |

For other errors, see [Troubleshooting](./#troubleshooting).

To disconnect Devin Desktop, delete the `dagu` entry from the config file, then revoke the key on **Administration** › **API Keys**.

Reference: [Devin Desktop MCP documentation](https://docs.devin.ai/desktop/cascade/mcp), [Devin CLI MCP configuration](https://docs.devin.ai/cli/extensibility/mcp/configuration)
