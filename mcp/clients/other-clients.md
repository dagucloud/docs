---
description: Connect ChatGPT and any other MCP client to Dagu, including clients that cannot send headers or only launch local stdio servers.
---

# Other Clients

Any MCP client that speaks Streamable HTTP can use Dagu without a page of its own. This page covers the generic setup, ChatGPT, and clients that cannot send headers or only start local stdio servers.

## Generic Setup

Add a remote Streamable HTTP server with these values:

| Field | Dagu Cloud | Your server |
| --- | --- | --- |
| Name | `dagu` | `dagu` |
| URL | `https://console.dagu.sh/mcp` | `https://dagu.example.com/mcp` |
| Authentication | OAuth sign-in in the browser | Header `Authorization: Bearer dagu_...` |

Most clients take one of these JSON shapes. Some need `"type": "http"`, others infer the transport from `url`, and a few use another key for the URL. The [configuration shapes](./#configuration-shapes) table lists them.

```json
{
  "mcpServers": {
    "dagu": {
      "type": "http",
      "url": "https://dagu.example.com/mcp",
      "headers": { "Authorization": "Bearer dagu_..." }
    }
  }
}
```

## ChatGPT

ChatGPT adds servers that use OAuth or no authentication, and cannot send an API key header. Connect it through Dagu Cloud:

1. Open [Plugins](https://chatgpt.com/plugins), select **+**, then **Add custom MCP server**.
2. Enter a name, and under **Connection**, the URL `https://console.dagu.sh/mcp`.
3. Choose **OAuth**, check **I understand and want to continue**, and select **Create as a plugin**.
4. Install the plugin and sign in to Dagu Cloud.

Full MCP needs ChatGPT Business, Enterprise, or Edu, on the web. On Business, only admins and owners add servers.

## Clients That Cannot Send Headers

Dagu reads a `token` query parameter as a bearer token when the request has no `Authorization` header:

```text
https://dagu.example.com/mcp?token=dagu_...
```

Web server logs, proxy logs, and client history record query strings. Use a key that accepts only the `mcp` surface, with the narrowest role that fits, and rotate it.

## Stdio-Only Clients

A client that only starts local stdio servers can reach Dagu through `mcp-remote`, which runs locally and forwards to the HTTP endpoint:

```json
{
  "mcpServers": {
    "dagu": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote@latest", "https://dagu.example.com/mcp",
        "--transport", "http-only",
        "--header", "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer dagu_..." }
    }
  }
}
```

| Flag | Use |
| --- | --- |
| `--transport http-only` | Use Streamable HTTP only. Dagu does not serve SSE. |
| `--header "Name:${VAR}"` | Send a header. Writing it without a space and passing the value through `env` avoids clients that split arguments at spaces. |
| `--allow-http` | Allow a plain `http://` URL, for a trusted private network |

`mcp-remote` needs Node.js 18 or later. Reference: [mcp-remote](https://github.com/geelen/mcp-remote)
