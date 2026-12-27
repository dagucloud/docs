---
description: Connect the Cline CLI or the Cline IDE extension to your server's /mcp endpoint with an API key, choose which tools run without asking, and fix connection errors.
---

# Cline

Connect Cline to your server so it can read, run, and debug your workflows. Cline calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do. Your server writes the command for the Cline CLI. In the IDE extension, you add the entry by hand.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server to the Cline CLI {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **Cline**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. Copy the command under **Add Dagu to the agent**, and run it in a terminal. Restart Cline if it is open.
4. Ask Cline to list your Dagu workflows. When the call arrives, **Ask the agent** changes to **Connected**.

The command writes the key in plain text to `~/.cline/data/settings/cline_mcp_settings.json`, and the dialog shows it only once. Keep that file out of version control. To get a new key, select **Replace key** in the dialog, and run the new command. The old key stops working.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has only **MCP** under **Accepted Surfaces**, with the lowest role that covers the job. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

```bash
cline mcp add dagu https://dagu.example.com/mcp --transport http \
  --header "Authorization: Bearer dagu_..." --yes
```

## Add the Server to the IDE Extension {#in-the-ide-extension}

1. In the Cline panel, select the **MCP Servers** icon in the top toolbar.
2. Open the **Configure** tab, and select **Configure MCP Servers**. The **Remote Servers** tab has no field for the key.
3. Add this entry with [your key](#use-an-existing-key), and save the file:

   ```json
   {
     "mcpServers": {
       "dagu": {
         "type": "streamableHttp",
         "url": "https://dagu.example.com/mcp",
         "headers": {
           "Authorization": "Bearer dagu_..."
         },
         "disabled": false,
         "autoApprove": []
       }
     }
   }
   ```

- **Keep `"type": "streamableHttp"`.** Without `type`, Cline uses the older SSE transport, which Dagu does not serve.
- **`autoApprove`** lists the tools that Cline may call without asking. Leave it empty, or list only `dagu_read`, so that Cline still asks before it edits or runs a workflow.

Cline stores the key as written, so keep the file out of version control.

## Check the Connection {#verify}

Open the **MCP Servers** panel, or run `cline mcp` and list the servers. `dagu` is enabled and lists its [tools](/mcp/tools), such as `dagu_read`.

## Troubleshooting {#troubleshooting}

| Symptom | Fix |
| --- | --- |
| The connection fails with an entry written by hand | The entry has no `type`. Add `"type": "streamableHttp"`. |
| `401 Unauthorized` | The entry has no `Authorization` header, or its key is wrong, revoked, or replaced. |

For other errors, see [Troubleshooting](./#troubleshooting).

To disconnect Cline, delete the `dagu` entry from the file, then revoke the key on **Administration** › **API Keys**.

Reference: [Cline MCP documentation](https://docs.cline.bot/mcp/configuring-mcp-servers)
