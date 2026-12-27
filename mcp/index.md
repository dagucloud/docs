---
description: Let Claude Code, Codex, Cursor, Claude, or ChatGPT write, run, and debug Dagu workflows over MCP, through a server's own /mcp endpoint or through Dagu Cloud.
---

# MCP

Dagu serves the Model Context Protocol (MCP), so an AI client can write workflows, run them, read their logs, and act on steps that wait for a person. You describe the job in chat, and the client calls Dagu's tools.

```mermaid
flowchart TB
  agent["Coding agent"] -->|"/mcp with an API key"| servers["Dagu servers"]
  apps["Claude, ChatGPT,<br/>or a coding agent"] -->|"OAuth"| cloud["Dagu Cloud"]
  cloud -->|"over a connection<br/>each server opens"| servers
```

## Choose How to Connect

A client connects to one server's own `/mcp` endpoint, or to Dagu Cloud, which reaches every server in a workspace.

| | Your server's `/mcp` | Dagu Cloud |
| --- | --- | --- |
| **URL** | `http://localhost:8080/mcp`, or your server's URL | `https://console.dagu.sh/mcp` |
| **Reaches** | That one server | Every server in the workspaces you choose |
| **Sign-in** | An API key in the `Authorization` header | OAuth in the browser, as yourself |
| **Network** | The client reaches the server. Claude and ChatGPT need a public HTTPS URL. | The client reaches `console.dagu.sh`. Servers connect out and open no port. |
| **Setup** | None. Every server serves `/mcp`. | Connect each server to Dagu Console. Logs and actions also need [Remote MCP turned on](/overview/cloud-remote-access) on the server, and the Team or Pro plan, or a trial. |

- **Use your server's endpoint** for a coding agent that reaches the server, such as Claude Code on the same machine or network. Start with the [Quickstart](/mcp/quickstart).
- **Use Dagu Cloud** for Claude and ChatGPT, for several servers, or for servers behind a firewall. Clients that support MCP Apps also draw the answers as a view you can act on. See [Remote MCP](/mcp/dagu-cloud).

## What a Client Can Do

| Tool | Use it to | Role |
| --- | --- | --- |
| `dagu_read` | Read DAGs, runs, logs, Wiki pages, and the authoring reference | `viewer` |
| `dagu_change` | Create, edit, rename, and delete DAGs, after a preview that validates them | `developer` |
| `dagu_execute` | Start, retry, and stop runs, and approve or reject waiting steps | `operator` |
| `dagu_sync` | Publish, pull, or discard [Git Sync](/server-admin/git-sync) changes | `developer` |
| `dagu_watch` | Wait until a run or a DAG changes | `viewer` |

[Tools](/mcp/tools) lists every target, action, and input. Through Dagu Cloud, a client gets `dagu_read`, `dagu_change`, and `dagu_execute`, follows a run with `wait`, and also gets `dagu_show`, which draws the answer in the chat. See [Dagu Cloud Tools](/mcp/dagu-cloud-tools).

## Control Access

Every call that reaches a server acts as a person or a key, with a role. With a Team or Pro license, or in a trial, the server also records each call in its [audit log](/mcp/auditability).

- **On your server's `/mcp`**, a call gets the role of its API key. Give each client its own key, and let the key work only for MCP. See [Authentication](/mcp/authentication).
- **Through Dagu Cloud**, a call gets the lowest of four limits: what the member allowed at sign-in, the workspace's MCP policy, the member's server role, and the server's Remote MCP role. See [Control What a Client Can Do](/mcp/dagu-cloud-access#what-a-call-may-do).

::: warning Edit runs commands
`dagu_change` edits DAGs, and DAG steps run commands on the host. Give the `developer` role, or the edit access in Dagu Cloud, only where you would give shell access.
:::

## Security

- **The same checks as the UI.** MCP tools call the same API as the UI, so each call passes the same permission checks, validation, and Git Sync write policy. See [Architecture](/mcp/architecture).
- **No inbound port for Dagu Cloud.** Servers connect out, Remote MCP is off until the server's administrator turns it on, and Dagu Cloud signs each call for one request and one server and stores no answers. See [Access and Security](/mcp/dagu-cloud-access#security).
- **Your model provider sees what the client reads**, logs included, under that provider's terms. Load credentials through [`secrets:`](/writing-workflows/secrets) so they are masked.

## Next Steps

- [Quickstart](/mcp/quickstart): connect a coding agent to your server
- [Remote MCP](/mcp/dagu-cloud): connect Claude, ChatGPT, or an agent to every server
- [Clients](/mcp/clients/): setup for each MCP client
- [Tools](/mcp/tools): every target, action, and input
