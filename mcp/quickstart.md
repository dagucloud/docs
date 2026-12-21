---
description: Connect an AI coding agent or chat client to one Dagu server's /mcp endpoint with an API key, check that it works, and try first prompts.
---

# MCP Quickstart

Connect an MCP client, such as an AI coding agent, to one Dagu server's built-in `/mcp` endpoint. It takes a running server, an API key, and one command in the client. To reach every server in a workspace through one URL with OAuth sign-in, use [Dagu Cloud](/mcp/#connect) instead.

## 1. Start Dagu

[Install Dagu](/getting-started/installation/), then start the server:

```bash
dagu start-all
```

The MCP endpoint is the server's URL followed by `/mcp`:

| Server | MCP URL |
| --- | --- |
| On the same machine as the client | `http://localhost:8080/mcp` |
| Another port | `http://localhost:<port>/mcp` |
| Shared server | `https://dagu.example.com/mcp` |
| Server with `base_path: /dagu` | `https://dagu.example.com/dagu/mcp` |

## 2. Create an API Key

A server uses built-in authentication unless you turn it off, so the client needs an API key:

1. Open **API Keys** under **Administration**, and select **Create API Key**.
2. Choose a role: `viewer` to read, `operator` to also run and stop workflows, `developer` to also edit them.
3. Under **Accepted Surfaces**, select only **MCP**.
4. Select **Create key** and copy the secret.

Then export both values in the shell that starts your client:

```bash
export DAGU_MCP_URL=http://localhost:8080/mcp
export DAGU_MCP_API_KEY=dagu_...
```

::: tip Let the agent do it
After step 4, **Copy MCP setup prompt** copies instructions with the URL and key. Paste them into a coding agent and it adds the server in its own format.
:::

## 3. Add the Server to Your Client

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

Each client names the fields a little differently. See [Clients](/mcp/clients/) for the exact file and keys of each one.

## 4. Check the Connection

Open the client's MCP list. Claude Code and Codex both use `/mcp` inside a session. The `dagu` server should show as connected with three tools:

| Tool | Does |
| --- | --- |
| `dagu_read` | Reads DAGs, runs, logs, and Wiki pages |
| `dagu_change` | Previews and applies DAG and Wiki edits |
| `dagu_execute` | Starts, retries, and stops runs, and decides waiting steps |

If it fails to connect, see [Troubleshooting](/mcp/clients/#troubleshooting).

## 5. Try It

Ask in plain language. The agent picks the tools:

| Ask | The agent calls |
| --- | --- |
| "Which of my Dagu workflows failed today?" | `dagu_read` with `runs` |
| "Why did the last `report-weekly` run fail?" | `dagu_read` with `run`, then `step_log` for the failed step |
| "Write a DAG that backs up Postgres every night at 3:00." | `dagu_read` with `reference`, then `dagu_change` preview and apply |
| "Run `etl-daily` for 2026-12-01 and tell me when it finishes." | `dagu_execute` `start` with `wait` |

The agent previews every DAG edit before it writes. Its calls appear in the server's [audit log](/mcp/auditability).

## Next Steps

- [Tools](/mcp/tools): every target, action, and input
- [Authentication](/mcp/authentication): roles, surfaces, and key attribution
- [Skill for Coding Tools](/ai/skills): give the agent Dagu's authoring guide outside MCP too
