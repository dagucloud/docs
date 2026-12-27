---
description: Try a tool of an MCP connection and copy it as a step, pick connections in the visual editor, use completion and warnings in the YAML editor, and start from a ready-made DAG.
---

# Author DAGs With Connections

After you [add a connection](/features/connections/#add-a-connection), Dagu helps you use it in a DAG. You can try a tool on its page and copy the call as a step, or pick the connection in the editor. This page covers these helpers. For the fields and rules of each step, see [Use Connections in Steps](/features/connections/steps).

## Try It and Copy as Step

The page of an MCP connection lists the tools of its server. To try a tool and use it in a DAG:

1. On **Connections**, open the connection, and open a tool under **Tools**.
2. Fill in the form with the arguments of the tool.
3. Click **Try it** to call the tool once and see its result. Dagu asks first if the tool is not marked read-only, because the call can change data.
4. Click **Copy as step**, and paste the step into your DAG:

```yaml
- id: call_list_issues
  action: mcp.call
  with:
    connection: tracker
    tool: list_issues
    arguments:
      state: open
```

This needs the role `developer` or above in the workspace. If the MCP server asks for a confirmation, its form appears below the tool, and only you can answer it. The copied step escapes each `$` in the arguments, so that Dagu does not read it as a reference.

### From the CLI

```bash
dagu connection tools tracker --workspace ops
dagu connection call tracker --workspace ops --tool create_issue --args '{"title": "Disk full"}'
```

`dagu connection call` prints the result as JSON. It asks before it calls a tool that is not marked read-only. `--yes` skips this question.

A confirmation form of the MCP server always needs a person. Without a terminal, the command declines the form and fails with `confirmation_required`, even with `--yes`.

## Visual Editor {#step-forms}

The form of a step offers the connections of the DAG's workspace that the step can use:

- **`mcp.call`:** Pick the connection, then one of its tools. The form then shows a field for each argument of the tool.
- **`http.request`:** Pick the connection whose token the request sends.
- **`chat.completion` and `harness.run`:** Pick a [model connection](/features/connections/models) and a model, as described below.
- **`chat.completion` with MCP tools:** Under **MCP servers**, click **Add an MCP server** and pick an `mcp` connection. Select the tools that the model can use, and turn on **Run without a person** for each tool that it can call by itself. [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools) explains these settings. An entry that gives a URL in the DAG is read-only in the form.

A manager can also add a connection from the list, with **New connection**.

### Model Fields

- **Connection:** The first item names what the step uses without a connection, such as the DAG's default connection or the CLI's own sign-in. A connection that the step cannot use is disabled and shows the reason.
- **Model:** The field suggests the models of the connection. You can also type a model ID or a `${...}` reference.
- **Agent CLI** and **Effort:** Only `harness.run` has these fields.

If a chat step has a `provider`, picking a connection removes `provider`, `base_url`, and `api_key_name`. It keeps `model` and `thinking`.

The form shows a warning in these cases, but you can still save and run the DAG:

- The model is not in the [model list](/features/connections/models#the-model-list) of the connection. The warning suggests the closest ID. A reference gets no warning, and neither does any model when the list was too long to keep in full.
- The connection does not allow the model.
- The model does not support the effort level.
- The provider rejected the key of the connection.

## YAML Editor

### Editor Completion

The editor completes connection fields from the workspace that the DAG's `workspace` label names, or from `global` without the label:

| Field | Suggestions |
| --- | --- |
| `connection` in `mcp.call` | `mcp`, `oauth2`, and Google Workspace connections |
| `connection` in `http.request`, a mail account, and `smtp` | `oauth2` and Google Workspace connections |
| `connection` in `chat.completion`, `harness.run`, and `llm` | Model connections |
| `tool` and the keys of `arguments` in `mcp.call` | The tools of the named connection and their arguments. This needs the role `developer` or above |

A DAG of a [remote node](/server-admin/remote-nodes) gets no suggestions, because each server keeps its own connections.

### Editor Warnings

The editor also checks the connections that a DAG names. You can save a DAG that has warnings.

| Warning | Cause |
| --- | --- |
| `connection "x" is not in workspace "ops"; a run fails before its first step` | The workspace of the DAG has no connection with this name. For a mail account or `smtp`, the warning says that mail sent through it fails |
| `connection "x" is an mcp connection, whose token is only for its MCP server; use an oauth2 connection` | `http.request`, a mail account, or `smtp` names an `mcp` connection |
| `http.request URL ... is not HTTPS`, or its host `is not one of its bound hosts` | The step has a written-out URL that the connection does not send its token to. A URL from a reference, such as `${params.URL}`, gets no warning, and fails the step instead |
| `takes no server`, or `server "..." is not one of its services` | An `mcp.call` sets `server` with an `mcp` or `oauth2` connection |
| `the DAG's workspace labels name no single valid workspace` | The `workspace` label is malformed, or the DAG names two workspaces |
| `the oauth block is deprecated, and keeps working; ...` | A mail account or `smtp` has an `oauth` block. See [Move From `oauth` Blocks](/features/connections/import#the-editor-warning) |

The other [checks before a run](/features/connections/steps#checks-before-the-run) appear as warnings too. The editor does not check whether a connection is signed in. It shows these warnings only to users with a role in the workspace of the DAG.

## Starter DAG

The starter DAG calls one tool of an MCP server. When you start it, you enter the URL of the server, the tool, and the arguments. For an `mcp` connection, the URL is the one that you created the connection with.

In the UI, the sign-in dialog offers it after you confirm the account, under **Start from a template**. Click **Create DAG** to save it. The CLI prints the same DAG:

```bash
dagu example connection-mcp-call --connection tracker
```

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

The REST API returns it at `GET /connection-templates?connection=tracker`.

## Find Connections From an AI Client

An AI client that uses [Dagu's MCP server](/mcp/) can look up connections while it writes a DAG:

- `dagu_read` with `target=connections` lists them, 50 per page by default.
- `dagu_read` with `target=connection` and a `name` shows one connection. It includes the tools of its MCP server for the role `developer` or above.

Both return names, providers, hosts, and status, and never a token or a secret.

## Limits of Try It

These limits apply to **Try it** and `dagu connection call`:

| Limit | Value | When a call exceeds it |
| --- | --- | --- |
| Wait for a result or a confirmation form | 50 seconds | It fails with `timeout` |
| Whole call, including the time to answer forms | 10 minutes | It ends |
| Open calls | 8 per Dagu server, 4 per user | A new call is refused |
| Size of the arguments or of an answer to a form | 64 KiB | It is refused |
| Size of the result | 128 KiB | It fails with `too_large` |
| Size of all responses of the MCP server | 192 KiB | It fails with `too_large` |

Dagu keeps a tool list for 10 minutes, so a new tool can take that long to appear.

If several UI servers run behind a load balancer, your answer to a confirmation form can reach a server that does not hold the call. The call then fails with `call_not_found`, and the page offers **Call again**.
