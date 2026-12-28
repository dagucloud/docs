---
description: Connect OpenCode to your server's /mcp endpoint with an API key, let calls that wait for a run finish, ask before changes, share the entry with a project, and fix connection errors.
---

# OpenCode

Connect OpenCode to your server so its agent can read, run, and debug your workflows from the terminal. OpenCode calls the server's `/mcp` endpoint with an [API key](/mcp/authentication), and the key's role limits what it can do.

To connect through Dagu Cloud with OAuth instead, see [Connect a Client](/mcp/dagu-cloud-clients).

## Add the Server {#add-the-server}

You need an admin account on a server with built-in authentication, the default. Otherwise, [use a key you already have](#use-an-existing-key).

1. In the UI, select **Configure** › **Integrations**, then **AI agents** › **opencode**.
2. Choose a **Role**, and select **Create key**. Pick the lowest role that covers the job: **Viewer** reads, **Operator** also starts and stops runs, and **Developer**, the default, also edits workflows.
3. Copy the entry under **Add Dagu to the agent** into `~/.config/opencode/opencode.json`. If the file already has an `mcp` object, put the `dagu` entry inside it.
4. In the `dagu` entry, add `"timeout": 310000`. Without it, a call that waits for a run fails after 60 seconds.
5. Start OpenCode, or restart it if it is open. It reads the file only when it starts. When it connects, **Ask the agent** changes to **Connected**.

![The Connect an AI agent dialog for opencode. Step 2 shows the dagu entry to add to ~/.config/opencode/opencode.json, with the server URL and an Authorization header that holds the new key. Step 3, Ask the agent, shows Connected and "opencode called Dagu a few seconds ago".](/mcp-opencode-setup.png)

The entry holds the key in plain text, and the dialog shows it only once. Keep `~/.config/opencode/opencode.json` out of shared files, or [read the key from a variable](#use-an-existing-key) instead. To get a new key, select **Replace key** in the dialog, and paste the new key over the old one. The old key stops working.

### Use an Existing Key {#use-an-existing-key}

Use a key from **Administration** › **API Keys** that has **MCP** under **Accepted Surfaces**. To make one, see [Create a Key for a Client](/mcp/authentication#create-a-key).

Add this entry to `~/.config/opencode/opencode.json`. It names the variable, not the key:

```json
{
  "mcp": {
    "dagu": {
      "type": "remote",
      "url": "https://dagu.example.com/mcp",
      "oauth": false,
      "timeout": 310000,
      "headers": {
        "Authorization": "Bearer {env:DAGU_MCP_API_KEY}"
      }
    }
  }
}
```

Export the variable in your shell profile, then restart OpenCode:

```bash
export DAGU_MCP_API_KEY=dagu_...
```

- `"oauth": false` keeps OpenCode from looking for an OAuth sign-in, which your server does not offer. A wrong key then shows as `401`.
- `"timeout": 310000`, in milliseconds, lets a call wait for a run up to the server's limit of 5 minutes.
- `{env:DAGU_MCP_API_KEY}` is read when OpenCode starts. If the variable is unset then, OpenCode sends an empty key, and the connection fails with `401`.

A server with `auth.mode: none` needs no key: leave out `headers`.

## Check the Connection {#verify}

```bash
opencode mcp list
```

```text
●  ✓ dagu connected
│      https://dagu.example.com/mcp
```

A failed connection shows `✗ dagu failed` with the error below it. Find the error in [Troubleshooting](#troubleshooting).

The agent gets the server's five [tools](/mcp/tools), each with a `dagu_` prefix: `dagu_dagu_read`, `dagu_dagu_change`, `dagu_dagu_execute`, `dagu_dagu_sync`, and `dagu_dagu_watch`. Every key sees all five, and its role decides which calls succeed.

## Work in a Session {#use-in-a-session}

Ask in plain language, such as "Why did the last `etl-daily` run fail?" OpenCode picks the tools. To start from a built-in prompt, type `/dagu:` and pick one, such as `/dagu:dagu_debug_failed_run`. See [Prompts](/mcp/resources#built-in-prompts).

## Ask Before Changes {#permissions}

OpenCode runs every Dagu call without asking. To have it ask before a call that changes something, and let reads through, add this `permission` object at the top level of `~/.config/opencode/opencode.json`:

```json
{
  "permission": {
    "dagu_*": "ask",
    "dagu_dagu_read": "allow",
    "dagu_dagu_watch": "allow"
  }
}
```

OpenCode applies the last rule that matches, so keep `dagu_*` first. It then asks before each `dagu_dagu_change`, `dagu_dagu_execute`, and `dagu_dagu_sync` call. A rule never goes past the key's role.

::: warning Keep the prompt on edits
Workflow steps run commands on the server's host, so `dagu_change` with a **Developer** key amounts to shell access. Without the rules above, OpenCode makes that call without asking you.
:::

## Share the Server With a Project {#share}

Commit the entry from [Use an Existing Key](#use-an-existing-key) as `opencode.json` at the repository root. It names the variable, not the key, so each person connects with their own key. OpenCode reads the file when it starts in that repository.

Each person then:

1. Gets a key of their own. See [Team Setup](./team-setup) for the role to give it.
2. Exports `DAGU_MCP_API_KEY` in their shell profile.
3. Starts `opencode` in the repository.

## Troubleshooting {#troubleshooting}

`opencode mcp list` shows the error under `✗ dagu failed`. Find it below.

| Symptom | Fix |
| --- | --- |
| `JSON Parse error: Unrecognized token '<'`, or `Failed to parse JSON` | The key is missing or wrong, and the entry has no `"oauth": false`. Add `"oauth": false` to see the status code, then fix the key as for `401`. |
| `Non-200 status code (401)` | The entry sends no key, or the key is wrong, revoked, or replaced. If the entry reads `{env:DAGU_MCP_API_KEY}`, export the variable and restart OpenCode. Otherwise, create a new key. |
| `Non-200 status code (403)` | The key does not accept MCP calls. In the key's menu, select **Edit**, and check **MCP** under **Accepted Surfaces**. |
| `ECONNREFUSED` | OpenCode cannot reach the URL. Check the host and port from the machine that runs OpenCode. In a container or on another machine, `localhost` is not your server. |
| `Invalid content type, expected "text/event-stream"`, or `Non-200 status code (400)` | The path is wrong. Use the server's URL followed by `/mcp`, with no trailing slash. A server with `base_path: /dagu` serves `/dagu/mcp`. |
| A call fails with `MCP error -32001: Request timed out` after 60 seconds | The entry has no `timeout`. Add `"timeout": 310000` to the `dagu` entry, and restart OpenCode. |
| A call fails with `Insufficient permissions` | The key's role in the namespace does not allow the call. Use a key with a higher [role](/mcp/authentication#roles). |

To disconnect OpenCode, delete the `dagu` entry from `opencode.json`, then revoke the key on **Administration** › **API Keys**.

Reference: [OpenCode MCP documentation](https://opencode.ai/docs/mcp-servers/)
