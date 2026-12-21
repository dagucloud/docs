---
description: Share one Dagu MCP server entry with a team through the repository, with each person's own API key or Dagu Cloud sign-in.
---

# Team Setup

Commit the MCP server entry to the repository once, and let each person bring their own credential. Then every call in the [audit log](/mcp/auditability) names who made it, and removing one person's access leaves everyone else connected.

```mermaid
flowchart LR
  repo["Repository<br/>.mcp.json: URL, no secret"] --> alice["Alice<br/>her own key or sign-in"]
  repo --> bob["Bob<br/>his own key or sign-in"]
  alice --> dagu["Dagu"]
  bob --> dagu
```

## Choose the Credential

- **Dagu Cloud:** commit only `https://console.dagu.sh/mcp`. Each person signs in with OAuth, and workspace owners decide in Dagu Console what members may do. Nothing secret is shared or rotated.
- **Your server:** create one API key per person, as below, and commit an entry that reads the key from an environment variable.

| Key setting | Choose |
| --- | --- |
| **Accepted Surfaces** | **MCP** only |
| **Role** | `viewer` to read, `operator` to run and stop workflows, `developer` to edit them |
| **Attribution** | **User owned**. Use a service account only for a shared bot or CI runner. |

See [Authentication](/mcp/authentication) for roles and surfaces.

## Commit the Entry

Each person exports `DAGU_MCP_API_KEY` in their own shell profile. The committed file holds only a reference:

| Client | Commit | Secret reference |
| --- | --- | --- |
| [Claude Code](./claude-code), [VS Code](./vscode) | `.mcp.json` | `${DAGU_MCP_API_KEY}` |
| [Cursor](./cursor) | `.cursor/mcp.json` | `${env:DAGU_MCP_API_KEY}` |
| [Gemini CLI](./gemini-cli) | `.gemini/settings.json` | `${DAGU_MCP_API_KEY}` |
| [OpenCode](./opencode) | `opencode.json` | `{env:DAGU_MCP_API_KEY}` |
| [Codex](./codex) | `.codex/config.toml` | `bearer_token_env_var = "DAGU_MCP_API_KEY"` |
| [Windsurf](./windsurf) | `.devin/mcp_config.json` | `${env:DAGU_MCP_API_KEY}` |
| [Zed](./zed), [Cline](./cline) | Do not commit | The key is stored as written |

Claude Code and VS Code read the same `.mcp.json`, so one file serves both:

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

Claude Code asks each person to approve a project server the first time it starts in the repository. Codex reads `.codex/config.toml` only after the person trusts the project.

## Several People, One Server

Give each person the role their work needs, rather than one broad key for everyone. A reviewer who reads runs needs `viewer`; an on-call operator needs `operator`. [Namespace access](/web-ui/namespaces#access) applies to MCP calls as it does in the Web UI, so a client sees only what its key may see.
