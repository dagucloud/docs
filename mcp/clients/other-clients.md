---
description: Connect an MCP client without a page of its own to Dagu, including ChatGPT, clients that cannot send headers, and clients that only start local servers.
---

# Other Clients

Any MCP client that supports Streamable HTTP can use Dagu. If your client has no page under [Clients](/mcp/clients/), start here.

The quickest way is to let your server write the setup. In the UI, the **AI agents** dialog lists more clients than these pages do, and **Other MCP client** gives you instructions to paste into a coding agent. See [Generate the Setup](./#generate-the-setup).

## Add the Server by Hand {#generic-setup}

Add a remote server with the Streamable HTTP transport and these values:

| Field | Your server | Dagu Cloud |
| --- | --- | --- |
| Name | `dagu` | `dagu` |
| URL | `https://dagu.example.com/mcp` | `https://console.dagu.sh/mcp` |
| Authentication | Header `Authorization: Bearer dagu_...`, with an [API key](/mcp/authentication#create-a-key) | OAuth sign-in in the browser |

Many clients take this JSON:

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

Some clients need `"type": "http"`, others work it out from `url`, and a few use another name for the URL. [Write an Entry by Hand](./#configuration-shapes) lists the names for each client.

## ChatGPT

ChatGPT connects to servers that use OAuth or no authentication. It cannot send an API key, so connect it through Dagu Cloud. See [Add Dagu Cloud to ChatGPT](/mcp/dagu-cloud-clients#chatgpt).

## Clients That Cannot Send Headers

Put the key in the URL:

```text
https://dagu.example.com/mcp?token=dagu_...
```

Logs and client history record full URLs, so read [Send the Key](/mcp/authentication#send-the-key) before you use this.

## Clients That Only Start Local Servers {#stdio-only-clients}

Some clients cannot open a URL. They only start an MCP server as a local program and talk to it over stdio, its standard input and output. For these, `mcp-remote` runs as the local program and passes each call to your server. It needs Node.js 18 or later.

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
| `--transport http-only` | Use Streamable HTTP only. Dagu does not serve the older SSE transport. |
| `--header "Name:${VAR}"` | Send a header. Some clients split arguments at spaces, so write it without a space and pass the value through `env`. |
| `--allow-http` | Allow a plain `http://` URL, for a trusted private network |

Reference: [mcp-remote](https://github.com/geelen/mcp-remote)
