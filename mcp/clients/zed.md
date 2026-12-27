---
description: Connect Zed to your server's /mcp endpoint with an API key, keep the key out of shared files, and fix connection errors.
---

# Zed

Connect Zed to your server so its agent can read, run, and debug your workflows. Zed calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **Zed**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. In Zed, open `settings.json` with `zed: open settings file`, and add the entry under **Add Dagu to the agent**. If the file already has a `context_servers` object, put the `dagu` entry inside it.
4. Ask Zed's agent to list your Dagu workflows. When Zed connects, **Ask the agent** changes to **Connected**.

::: warning Zed stores the key as written
The key sits in `settings.json` in plain text. Keep the file out of version control. If the file is shared, replace the key: select **Replace key** in the dialog, and paste the new entry over the old one. The old key stops working.
:::

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has only **MCP** under **Accepted Surfaces**, with the lowest role that covers the job. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

Add this entry to Zed's `settings.json`:

```json
{
  "context_servers": {
    "dagu": {
      "url": "https://dagu.example.com/mcp",
      "headers": {
        "Authorization": "Bearer dagu_..."
      }
    }
  }
}
```

Zed can also write the entry for you: open **Settings → AI → MCP Servers**, select **Add Server**, then **Add Remote Server**.

## Check the Connection {#verify}

Open **Settings → AI → MCP Servers**. The dot next to `dagu` is green, with the tooltip "Server is active", and the server lists its [tools](/mcp/tools), such as `dagu_read`.

## Troubleshooting {#troubleshooting}

| Symptom | Fix |
| --- | --- |
| Zed asks you to sign in to your server | The entry has no `Authorization` header. Add it. |
| The dot is not green | Check the URL and the key from the machine that runs Zed. [Troubleshooting](./#troubleshooting) lists the errors a server returns. |

To disconnect Zed, delete the `dagu` entry from `settings.json`, then revoke the key on **Administration** › **API Keys**.

Reference: [Zed MCP documentation](https://zed.dev/docs/ai/mcp)
