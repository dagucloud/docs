---
description: Call one tool on a remote MCP server from a workflow step with mcp.call, over Streamable HTTP and without a model.
---

# MCP Call

`mcp.call` calls one tool on a remote MCP server and publishes the tool's result as step output. It needs no model: the step connects, sends one `tools/call`, and closes the session.

Use it when the workflow already knows the tool and its arguments, such as a scraper, a search index, or an internal service. To let a model choose an MCP server's tools, see [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools). To let an AI client operate Dagu, see [MCP](/mcp/).

## Basic Usage

```yaml
secrets:
  - name: MCP_TOKEN
    provider: env
    key: MCP_TOKEN

steps:
  - id: scrape
    action: mcp.call
    with:
      url: https://mcp.example.com/mcp
      tool: scrape
      arguments:
        url: https://example.com
        formats: [markdown]
      headers:
        Authorization: Bearer ${MCP_TOKEN}
    timeout_sec: 60
    output: PAGE

  - id: report
    depends: scrape
    run: echo "${PAGE.content[0].text}"
```

The step writes one JSON object to stdout, with the tool's `content`, `structured_content`, `json`, and `is_error`. `output: PAGE` lets later steps read it by path. The server must use the Streamable HTTP transport of MCP; see [Limits](#limits).

## Pass Arguments

Values in `arguments` keep their YAML types, so numbers, booleans, lists, and nested objects reach the tool as JSON of the same type. A reference inside the object always sends text: `limit: ${params.LIMIT}` reaches the tool as `"10"`, not as the number 10.

```yaml
params:
  - QUERY: dagu

steps:
  - id: search
    action: mcp.call
    with:
      url: ${MCP_URL}
      tool: search
      arguments:
        query: ${params.QUERY}
        limit: 10
```

To pass a whole object from a parameter or an earlier step, set `arguments` to one reference whose value is a JSON object:

```yaml
params:
  - ARGS: '{"query": "dagu", "limit": 10}'

steps:
  - id: search
    action: mcp.call
    with:
      url: ${MCP_URL}
      tool: search
      arguments: ${params.ARGS}
```

To send a number from a parameter, write the object as JSON text: `arguments: '{"query": "dagu", "limit": ${params.LIMIT}}'`. A value with a quotation mark would break the JSON, so use this form only for values such as numbers.

Integers in a JSON string keep full precision, so IDs beyond 2<sup>53</sup> reach the tool unchanged.

## Read the Result

| Field | Description |
| --- | --- |
| `content` | The tool's content list, or `[]` when it returned none. |
| `structured_content` | The tool's structured result, or `null`. |
| `json` | The JSON object or array that the tool returned as text. Set only when `structured_content` is `null` and `content` is exactly one text that holds JSON. Otherwise `null`. |
| `is_error` | The MCP `isError` flag. |
| `raw` | The full MCP result. Only with `include_raw: true`. |

```json
{"content": [{"type": "text", "text": "# Example Domain"}], "is_error": false, "json": null, "structured_content": {"pages": 1}}
```

Many tools return JSON as text. References cannot read into a JSON string, so read such a result through `json`, as `${PAGE.json.title}`.

To hand a JSON value to a shell command, pass it through `env` so its quotes do not end the shell string:

```yaml
steps:
  - id: scrape
    action: mcp.call
    with:
      url: ${MCP_URL}
      tool: scrape
      arguments: {url: https://example.com}
    output: PAGE

  - id: save
    depends: scrape
    env:
      - CONTENT: ${PAGE.content}
    run: printf '%s\n' "$CONTENT" > content.json
```

- `json` repeats the tool's text, so such a result counts about twice toward the DAG's `max_output_size` (1 MB by default).
- Numbers in `structured_content` and `raw` are 64-bit floats, so integers beyond 2<sup>53</sup> lose precision. Numbers in `json` keep every digit.

## Save Images and Files

Image and audio items carry base64 data in `data`, and embedded resources in `resource.blob`. A large image can push the output past `max_output_size`. With `save_binary: true`, each such item is written to the run's [artifacts](/writing-workflows/artifacts), and the item carries `path` in place of the data:

```yaml
steps:
  - id: chart
    action: mcp.call
    with:
      url: ${MCP_URL}
      tool: chart
      save_binary: true
    output: CHART

  - id: archive
    depends: chart
    run: cp "$DAG_RUN_ARTIFACTS_DIR/${CHART.content[1].path}" ./chart.png
```

```json
{"type": "image", "mimeType": "image/png", "path": "mcp/chart/1234567/content-1.png"}
```

- `path` is relative to the artifacts directory: `mcp/<step id>/<call>/content-<index><ext>`. Each call writes to its own directory, so retries and `foreach` items keep separate files. `<ext>` follows the MIME type, `.bin` when unknown.
- The item keeps its other fields. The data is written as received and is not masked. `raw` keeps the base64.
- `save_binary` turns on artifacts for the DAG. A DAG that sets `artifacts.enabled: false` fails the step before it connects.

## Credentials

Put credentials in `headers` and read them from [secrets](/writing-workflows/secrets), which Dagu masks in step logs. Never put them in the URL: a URL with user info, such as `https://user:pass@host`, fails validation.

The step also replaces these values with `***` in its output and error messages:

- The value of a header whose name contains `auth`, `cookie`, `key`, `token`, `secret`, or `password`, in any case, and the part after the first space, such as the token in `Bearer <token>`.
- The value of a URL query parameter whose name contains one of those words, both decoded and as written.

Other header and query values are left alone, so a value such as `X-Region: us` never alters the tool result. Masking applies to string values, not to object keys.

## Use a Connection

For an MCP server that signs in with OAuth, add it once as an [`mcp` connection](/features/connections/mcp-servers) and name it in place of `url` and the `Authorization` header:

```yaml
steps:
  - id: open_issues
    action: mcp.call
    with:
      connection: tracker
      tool: list_issues
```

Which server the step calls depends on the kind of connection:

- **`mcp`**: the MCP server that you signed in to. The step needs no `url`.
- **Google Workspace**: the Google service in `server`, such as `gmail`, or the MCP server in `url`.
- **`oauth2`**: the MCP server in `url`.

With a connection, `url` must be an `https` address on one of the connection's bound hosts.

A [static](/features/connections/mcp-servers#static-token-or-headers) `mcp` connection, which holds a fixed token or headers, works only in `mcp_servers`. In `mcp.call`, it fails the run before the first step.

Dagu sends the token only over HTTPS to the bound hosts, refreshes it once on HTTP 401, and masks it in the step's logs and output. See [Use Connections in Steps](/features/connections/steps#mcp-call) for the errors a connection adds.

## Retries, Timeouts, and Stop

`mcp.call` never retries on its own. A step `retry_policy`, or one under `defaults`, runs the whole call again, so the tool runs again too. Set one only for tools that are safe to call twice:

```yaml
steps:
  - id: lookup
    action: mcp.call
    with:
      url: ${MCP_URL}
      tool: lookup
      arguments: {id: "42"}
    retry_policy:
      limit: 3
      interval_sec: 10
```

- The action sets no timeout of its own. Set `timeout_sec` on the step to bound a slow tool.
- On a timeout or a stop, the client tells the server the request is canceled, then closes the session. Against a server that does not answer, the step can take up to 10 seconds longer to return.
- When the server closes the stream during a call and supports resuming it, the step reconnects and reads the rest of the answer. The tool does not run again.

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `url` | Without `connection`, and with an `oauth2` one | | Absolute `http` or `https` endpoint. Accepts references such as `${MCP_URL}`. Must not contain user info. |
| `tool` | Yes | | Name of the tool to call. |
| `arguments` | No | | Tool arguments as an object, or as text that holds a JSON object, such as one reference. |
| `headers` | No | | Headers sent with every request of the session. Values are strings. |
| `include_raw` | No | `false` | Also write the full MCP result under `raw`. |
| `save_binary` | No | `false` | Save image, audio, and blob data as run artifacts. See [Save Images and Files](#save-images-and-files). |
| `connection` | No | | A [connection](/features/connections/) whose token the call sends, by its literal name. `Authorization` and `Host` are then not allowed in `headers`. |
| `server` | With a Google Workspace connection and no `url` | | The Google service to call, such as `gmail`, by its literal name. Not allowed with an `mcp` or `oauth2` connection. |

Unknown fields fail validation.

## Errors

The step fails when the call fails or the tool reports `isError: true`. When the call produced no result, stdout holds the error kind:

```json
{"error": {"kind": "auth", "message": "server rejected credentials (HTTP 401)"}}
```

The step error starts with `mcp.call: <kind> error:`. When the step's own `timeout_sec` elapses, Dagu reports its step timeout error instead, and stdout still carries the kind.

| Kind | Meaning |
| --- | --- |
| `tool` | The tool ran and reported `isError: true`. The normal output is still written. |
| `auth` | The server answered HTTP 401 or 403, or a connection could not give the call a token. |
| `protocol` | A JSON-RPC error, such as an unknown tool, a lost session, an invalid response, or an HTTP 3xx redirect. Redirects are not followed, so configure the final URL. |
| `transport` | A network failure, or HTTP 500, 502, 503, or 504. |
| `rate_limited` | The server answered HTTP 429. Carries `retry_after` when the server sent `Retry-After`. |
| `confirmation_required` | Through a connection, the server asked a person to confirm the action. See [Confirmation Requests](/features/connections/steps#confirmation-requests). |
| `timeout` | The step or DAG timeout elapsed. |
| `canceled` | The run was stopped. |

## Limits

- Servers must use the Streamable HTTP transport. Local stdio servers and the legacy HTTP+SSE transport are not supported.
- One tool call per step. MCP resources, prompts, tasks, and sampling are not supported.
- A step cannot answer a question that the server asks during a call, which MCP calls elicitation. Dagu declines it. Through a connection, the call then fails with `confirmation_required`.
- Without a connection, send a token the server accepts in `headers`. Each run opens and closes its own session.

Need one of these? [Request it](https://github.com/dagucloud/dagu/issues).
