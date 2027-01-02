---
description: Share one Dagu MCP server entry with a team through the repository, with each person's own API key or Dagu Cloud sign-in.
---

# Team Setup

Commit the MCP server entry to the repository once, and let each person bring their own credential. Then every call in the [audit log](/mcp/auditability) names who made it, and removing one person's access leaves everyone else connected.

```mermaid
flowchart LR
  repo["Repository<br/>.mcp.json: URL, no secret"] --> alice["Alice<br/>own key or sign-in"]
  repo --> bob["Bob<br/>own key or sign-in"]
  alice --> dagu["Dagu"]
  bob --> dagu
```

There are two ways to connect a team:

- **Through Dagu Cloud:** commit an entry with only the URL `https://console.dagu.sh/mcp`. Each person signs in with OAuth, and workspace owners decide in Dagu Console what members may do. There is no key to share or replace. [Connect a Client](/mcp/dagu-cloud-clients) shows the entry for each client.
- **To your own server:** give each person an API key, and commit an entry that reads the key from an environment variable. The rest of this page covers this way.

## Create a Key for Each Person {#choose-the-credential}

An admin [creates the keys](/mcp/authentication#create-a-key), one per person, with these settings:

| Setting | Choose |
| --- | --- |
| **Owner** | **User owned**, with the person's user ID. Use a service account only for a shared bot or CI runner. |
| **Server-wide role** | **None, namespace roles only**, unless the person works in every namespace |
| **Namespace roles** | The lowest role the person's work needs, in each [namespace](/web-ui/namespaces) the person works in: `viewer` to read runs, `operator` to also run and stop workflows, `developer` to also edit them. The client sees only what its key may see, as in the UI. |
| **Accepted Surfaces** | **MCP** only |

Each person exports their key as `DAGU_MCP_API_KEY` in their own shell profile.

## Commit the Entry

The committed file names the variable, not the key. Where the file goes, and how it names the variable, depends on the client:

| Client | File to commit | How it names the variable |
| --- | --- | --- |
| [Claude Code](./claude-code), [VS Code](./vscode) | `.mcp.json` | `${DAGU_MCP_API_KEY}` |
| [Cursor](./cursor) | `.cursor/mcp.json` | `${env:DAGU_MCP_API_KEY}` |
| [Gemini CLI](./gemini-cli) | `.gemini/settings.json` | `${DAGU_MCP_API_KEY}` |
| [OpenCode](./opencode) | `opencode.json` | `{env:DAGU_MCP_API_KEY}` |
| [Codex](./codex) | `.codex/config.toml` | `bearer_token_env_var = "DAGU_MCP_API_KEY"` |
| [Windsurf](./windsurf) | `.devin/mcp_config.json` | `${env:DAGU_MCP_API_KEY}` |

Do not commit an entry for [Zed](./zed) or [Cline](./cline). They store the key itself, so each person adds the server on their own machine.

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

The page of each client has its entry. Claude Code asks each person to approve the server the first time it starts in the repository. Codex, Gemini CLI, and VS Code read the file only after the person trusts the repository.
