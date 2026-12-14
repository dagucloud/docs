---
description: Write DAGs that use connections. Covers editor completion and warnings, the Tools panel with Try it and Copy as step, dagu connection tools and call, the model and MCP server sections of step forms, and the starter DAG.
---

# Author DAGs With Connections

## Editor Completion

The DAG editor in the Web UI completes connection fields from the connections of the DAG's workspace, the one its `workspace` label names, or the `global` connections without one:

| Field | Completes |
| --- | --- |
| `connection` in `mcp.call` | Every connection |
| `connection` in `http.request`, a mail account, and `smtp` | Every connection except `mcp` ones, whose token is only for their MCP server |
| `tool` and the keys of `arguments` in `mcp.call` | The tools of the `mcp` connection the step names, with their input schemas |

- The editor reads the connection list once per editing session, and the tools of each connection it names once. A keystroke reads nothing.
- Tools come from the connection's tool list, which the server lists again from the MCP server when it is over 10 minutes old. Reading it needs `developer` or above in the workspace.
- A DAG of a [remote node](/server-admin/remote-nodes) gets no completion, since this server does not serve that node's connections.

## Editor Warnings

While connections are on, the editor's validation checks the connections a DAG names, as warnings. A warning blocks no save.

| Warning | Cause |
| --- | --- |
| `connection "x" is not in workspace "ops"; a run fails before its first step` | The DAG's workspace has no such connection. For a mail account or `smtp`, mail sent through it fails instead |
| An [admission check](/features/connections/steps#checks-before-the-run) fails | A literal `http.request` URL is not HTTPS on a bound host, or an `mcp.call` sets `server` beside an `mcp` or `oauth2` connection |
| `connection "x" is an mcp connection, whose token is only for its MCP server; use an oauth2 connection` | An `mcp` connection in `http.request`, a mail account, or `smtp` |
| `the DAG's workspace labels name no single valid workspace` | The `workspace` labels are malformed, or name two workspaces |
| `the oauth block is deprecated, and keeps working; ...` | A mail `oauth` block. See [Move From `oauth` Blocks](/features/connections/import#the-editor-warning) |

The checks read each named connection's record, and no token. A `pending` or `needs_reconnect` connection passes them. Users with no role in the DAG's workspace get no connection warnings, since the warnings tell which connections it has.

## Step Forms

The visual editor's forms of `chat.completion` and `harness.run` steps read the connections of the DAG's workspace:

- **Model** holds **Connection** and **Model**, with **Agent CLI** and **Effort** on `harness.run`. The first item of **Connection** names what the step takes without `connection`: the DAG's `llm.connection`, or the CLI's own sign-in. A [model connection](/features/connections/models) that the step cannot use is listed disabled, with the reason. **Model** suggests the connection's models by display name, and accepts any text or a `${...}` reference. Picking a connection on a `chat.completion` step that sets `provider` removes `provider`, `base_url`, and `api_key_name`, and keeps `model` and `thinking`.
- **MCP servers**, on `chat.completion`: **Add an MCP server** lists the workspace's `mcp` connections. Each entry lists the tools of the connection's stored tool list with check boxes, which write `tools`, and a **Run without a person** toggle per tool, which writes `unattended`. An inline entry shows as read-only. See [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools).

The Model section warns, without blocking a save or a run, on a model the connection's model list lacks, with the closest ID; on an effort level the model lacks; on a model outside the connection's allowed models; and on a connection whose key was rejected. A reference and a truncated model list get no model warning.

## Try It and Copy as Step

The **Tools** panel of the connection page lists each tool of an MCP connection, with its input schema. Developers of the workspace can:

- **Try it**: fill in a form built from the tool's input schema and call the tool once. A tool not marked read-only asks first. A confirmation request from the server is shown inline, and only the user who started the call can answer it.
- **Copy as step**: copy the tool as an `mcp.call` step that names the connection, with the arguments in the form. A `$` in an argument is escaped, so the step sends the same text that Try it sent.

```yaml
- id: call_list_issues
  action: mcp.call
  with:
    connection: tracker
    tool: list_issues
    arguments:
      state: open
```

The CLI does the same:

```bash
dagu connection tools tracker --workspace ops
dagu connection call tracker --workspace ops --tool create_issue --args '{"title": "Disk full"}'
```

`dagu connection call` prints the step's output as JSON. A tool not marked read-only is called only after a yes, or with `--yes`. `--yes` never answers the server's own form. Without a terminal, the command declines each form and fails with `confirmation_required`.

Limits of Try it and `dagu connection call`:

| Limit | Value | When exceeded |
| --- | --- | --- |
| Wait per request for the output or the next form | 50 seconds | Fails with kind `timeout` |
| One call, with its waits for answers, from its start | 10 minutes | The call ends |
| Calls a server holds | 8 at once, 4 per user | Refused |
| Arguments or an answer | 64 KiB | Refused |
| Output, or all responses of a call | 128 KiB, or 192 KiB | Fails with kind `too_large` |

The server that took a call holds it. Behind several frontend replicas, an answer that reaches another replica fails with `call_not_found`, and the page offers **Call again**.

Tool lists are cached for 10 minutes per connection on each host, so the panel, `dagu connection tools`, and repeated reads cost the MCP server at most one listing per 10 minutes.

## Starter DAG

After a sign-in, the connect dialog offers a starter DAG under **Start from a template**, and **Create DAG** saves it. The CLI prints it too, with the connection's name filled in:

```bash
dagu example connection-mcp-call --connection tracker
```

`dagu example` lists the starter DAG, as `connection-mcp-call`, unless connections are [off](/features/connections/#turn-connections-off) in the configuration it reads. `--connection` applies only to the `connection-*` examples. `GET /connection-templates?connection=tracker` returns the same DAGs.

The DAG takes the URL, tool, and arguments as parameters. For an `mcp` connection, `URL` is the MCP server's own URL, the one the connection was created with:

```yaml
type: graph
params:
  - name: URL
    type: string
    description: The MCP server's URL, on one of the connection's bound hosts
    required: true
  - name: TOOL
    type: string
    description: The tool to call. The connection page and dagu connection tools list them
    required: true
  - name: ARGUMENTS
    type: string
    description: The tool's arguments, as a JSON object
    required: true
    default: "{}"
steps:
  - id: call
    action: mcp.call
    with:
      connection: "tracker"
      url: ${params.URL}
      tool: ${params.TOOL}
      arguments: ${params.ARGUMENTS}
```

The getting started list on the home page offers **Connect an account** until the workspace has a connection that signed in.

## Read Connections From an MCP Client

Dagu's own MCP server lets an AI client read connections while they are on. `dagu_read` takes `target=connections`, a page of 50 connections unless `perPage` says otherwise, and `target=connection`, one connection with the tools of each MCP service from its saved tool list. Both return names, providers, services, bound hosts, the MCP server's URL, and status, with the roles of the Connections page, and never a token or secret. The tools need `developer` or above in the connection's workspace.
