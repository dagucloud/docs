---
description: Offer DAGs and MCP server tools to a chat.completion step, and skills as instructions. The model calls them in a loop; a DAG call runs as a child run.
---

# Tool Calling

A `chat.completion` step can offer the model your DAGs as tools. When the model asks for one, the DAG runs as a child run with the model's arguments as parameters, and its outputs go back to the model. The loop repeats until the model answers without asking for a tool.

The step can also offer the tools of MCP servers; see [Call MCP Tools](#call-mcp-tools).

Use it when the model should decide which operations to run, and in what order, inside one step. To let a model choose the order of a whole workflow, use an [Agent DAG](/writing-workflows/agent).

```mermaid
sequenceDiagram
    participant S as chat.completion step
    participant M as Model
    participant T as Tool DAG
    S->>M: prompt and tool schemas
    M-->>S: call get-weather(city: Paris)
    S->>T: child run with city=Paris
    T-->>S: outputs as JSON
    S->>M: tool result
    M-->>S: answer with no tool call
    Note over S: answer becomes the step's stdout
```

## Minimal Example

The tool is a DAG. Its `description` and `params` become the tool's description and argument schema:

```yaml
steps:
  - id: ask
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: What is the weather in Paris? Do I need a jacket?
      dags:
        - name: get-weather
    output: ANSWER

---
name: get-weather
description: Get the current weather for a city.
params:
  - name: city
    type: string
    description: City name, such as Paris
    required: true
steps:
  - id: fetch
    run: curl -fsS "https://wttr.in/$city?format=3"
    output: WEATHER
```

The model calls `get-weather` with `{"city": "Paris"}`, receives the `WEATHER` output as JSON, and writes its answer to stdout, which `ANSWER` captures. The step's **Chat** tab shows each turn:

![The Chat tab of a chat.completion step: Available Tools lists get-weather with its city parameter, the assistant calls get-weather with city Paris, the tool returns the WEATHER output, and the assistant answers](/chat-tool-calling-transcript.png)

The tool DAG reads the argument as `"$city"`, a shell variable. Writing `${params.city}` in the command would fail the step; see [Keep Model Text Out of Commands](#keep-model-text-out-of-commands).

## How a Tool Is Built

| Part of the tool | Comes from |
|---|---|
| Name | The entry's `name`, with each character outside `A-Z a-z 0-9 _ -` replaced by `_`: `ops.notify` becomes `ops_notify`. At most 64 characters |
| Description | The DAG's `description`, else `Run the DAG <name>.` |
| Argument schema | The DAG's declared `params`. Each param's `type`, `description`, `required`, `enum`, `minimum`, `maximum`, `min_length`, `max_length`, and `pattern` carry over |

Write a `description` on the DAG and on each param. The model reads nothing else when it decides whether and how to call the tool.

A DAG with a params string instead of a list gets a schema inferred from the defaults:

| Params string entry | Schema |
|---|---|
| `query` | Required string |
| `limit=10` | Optional integer, default 10 |
| `ratio=0.7` | Optional number |
| `verbose=false` | Optional boolean |
| `label="daily report"` | Optional string |

Dagu looks up each DAG in the same file (after `---`) first, then in the DAGs directory. A DAG it cannot find fails the step when it starts.

## What Happens on a Call

1. The model's arguments become the child run's parameters. Numbers keep decimal form (`0.00001`, not `1e-05`), and arrays and objects are passed as JSON text.
2. The DAG runs as a child run of the step, in the parent's working directory. The step list shows the child runs, and each one opens like any other run.
3. The tool result goes back to the model:
   - The DAG succeeded with outputs: a JSON object of its step outputs, such as `{"WEATHER": "..."}`.
   - The DAG succeeded without outputs: `Tool execution completed successfully`.
   - The DAG failed: `Tool execution failed with status: failed`, or the error that stopped it.
4. When one response asks for several tools, they run one after another.

Problems in a call never fail the step. A tool name outside the catalog, an argument the schema does not list, or a failed child run sends an error message to the model, and the loop continues. An argument the schema does not list starts no child run, so the model cannot set a variable such as `PATH`.

## Fix Some Inputs

`params` on an entry sets inputs that the workflow controls. The model never sees a fixed input in the schema, and a model argument that names one gets an error:

```yaml
steps:
  - id: triage
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: Read the alert below and post a one-line summary for the on-call team.
      dags:
        - name: post-message
          params:
            channel: ops-alerts
            text:
              from_ai:
                description: The summary to post, under 200 characters

---
name: post-message
description: Post a message to a chat channel.
params:
  - name: channel
    type: string
    required: true
  - name: text
    type: string
    required: true
steps:
  - id: post
    run: ./post-message.sh "$channel" "$text"
```

- A plain value fixes the input. It may use references such as `${params.team}`, resolved when the step starts.
- `from_ai: true` leaves the input to the model. `from_ai.description` replaces the input's description in the schema the model sees.
- An input that `params` does not name stays open for the model.
- A key the DAG does not declare fails the step when it starts.
- `dagu validate` rejects a secret reference in a fixed input, because a child run's parameters are not masked.

## Keep Model Text Out of Commands

A tool argument is text the model chose, and a model can be steered by what it reads. Dagu refuses a tool DAG that would run that text as code. The step fails when it starts if a command, script, precondition, or `eval` in the tool DAG writes an input as `${params.NAME}`, `${env.NAME}`, `${params}`, `"${NAME}"`, or a JSON path such as `${NAME.field}`:

```text
tool DAG "get-weather": the command of step "fetch" refers to ${params.city},
which holds text that the model sets, and that text would run as code; read it
as "$city" in the command, which the shell keeps as data
```

Read each input as a quoted shell variable instead:

| Instead of | Write |
|---|---|
| `run: echo ${params.city}` | `run: echo "$city"` |
| `run: ./lookup.sh ${params.query}` | `run: ./lookup.sh "$query"` |

An `env` entry whose value reads an input counts as the input. A shell variable is safe only in a local step that a POSIX shell runs: in SSH, container, and other remote steps Dagu substitutes `$NAME` itself, so the check fails there too. Within a `foreach` body, copy the item into a step `env` entry and read that variable.

## Call MCP Tools

`mcp_servers` offers the model the tools of MCP servers. For an entry that names a connection, Dagu's MCP gateway holds the credential and calls the server. An inline entry resolves its headers in the step's own process, which calls the server, also on a worker. Either way, the model never sees a token or a header value:

```yaml
secrets:
  - name: WIKI_TOKEN
    provider: env
    key: WIKI_TOKEN

steps:
  - id: answer
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: Find the runbook for a full disk and summarize its first steps.
      mcp_servers:
        - connection: docs
          tools: [search, read_page]
          unattended: [search, read_page]
        - name: wiki
          url: https://wiki.example.com/mcp
          headers:
            authorization: Bearer ${WIKI_TOKEN}
          tools: [search]
          unattended: [search]
```

An entry names a server in one of three forms:

| Entry | Server |
|---|---|
| `- docs` | The `mcp` connection `docs` of the run's workspace, every tool offered |
| `- connection: docs` with `tools` and `unattended` | The same connection, with the lists below |
| `- name: wiki` with `url`, and optional `headers`, `tools`, and `unattended` | An inline entry: the DAG names the server, and no connection is needed |

A connection signs in with OAuth, or holds a [static token or headers](/features/connections/mcp-servers#static-token-or-headers).

- `tools` lists the tools the step offers. Left out, every tool of the server is offered; empty, none. The model never sees a tool outside the list.
- Dagu counts every tool of an MCP server as a write tool. A `chat.completion` step calls only the tools `unattended` names. A call of another offered tool gets `approval_required`, and the server never receives it.
- Each tool is named `<server>__<tool>`, with each character outside `A-Z a-z 0-9 _ -` replaced by `_`, such as `docs__read_page`. The server is the connection, or the inline entry's `name`.
- Names are literals. A reference, an unknown key, and two entries that name one server fail validation. `mcp_servers` goes under `with`; the DAG-level `llm` block refuses it.
- MCP tools count against `max_tools`, and each result is cut at `tool_result_max_bytes`.

An inline entry:

- `name` follows the rules of a connection name, is not `dagu`, and is not the server of another entry.
- `url` is `http` or `https`, without a user name or password. `headers` take the rules of a [static connection's headers](/features/connections/mcp-servers#static-token-or-headers), at most 16.
- `url` and the header values can hold references, such as a secret, resolved when the step starts. A literal value is stored and shown with the DAG, so give a credential as a secret.
- The step's own process lists and calls the server, also on a worker. A 401 gives `auth_rejected`, with no retry.

### When the Step Starts

Before its first model request, the step reads the tool list of each server, and fails, naming the tool or the connection, when:

- a connection is not `connected`: `reconnect_required`
- a name in `tools` or `unattended` is not a tool of the server, or a name in `unattended` is not offered
- a tool name is over 64 characters, or is the name of another tool of the step
- the run has no MCP gateway, as when connections are [off](/features/connections/#turn-connections-off) on the host that runs the step: `gateway_unavailable`

The step offers each tool as it was listed at the start. When the server later changes a tool's description, schema, or annotations, or drops it, calls of that tool get `tool_changed` for the rest of the step.

### Calls

- The gateway opens a session with the server for each call, and closes it when the call ends. Calls to one server run one at a time.
- A result holds the text content and the structured content of the server's answer. Each other content item, such as an image, becomes one line that names its type.
- A refused or failed call returns an error result to the model, and the loop goes on. A tool name outside the catalog returns `tool "<name>" not found`.
- The gateway declines a server's confirmation request, and the call gets `confirmation_required`. See [Confirmation Requests](/features/connections/steps#confirmation-requests).
- The gateway removes a connection's stored values, an inline entry's header values and the secrets they hold, and the server's URL past its host from what the server returns.

| Limit | Value |
|---|---|
| Calls per step attempt, refused calls included | 100. Later calls get `budget_exhausted` |
| Arguments of one call | 1 MiB, as a JSON object |
| One call, with its wait behind another call | 35 seconds |
| The server's answer to one call | 8 MiB |

A 429 from the server gives `rate_limited`, and holds the step's calls to that server until its `Retry-After` passes. A `Retry-After` over 15 minutes, or past the step's remaining time, stops calls to that server for the rest of the step.

| Outcome | Cause |
|---|---|
| `approval_required` | The tool is not in `unattended` |
| `reconnect_required` | The connection needs a reconnect, or its credential was rejected |
| `connection_changed` | The connection was rotated, reconnected, removed, or replaced since the step started |
| `catalog_unavailable` | The tool list could not be read again for over 10 minutes |
| `auth_rejected`, `insufficient_scope` | The server refused the credential, or answered 403 with a missing scope |
| `upstream_unavailable`, `upstream_error` | A network failure, timeout, or 5xx; or another HTTP status, or an answer that is not MCP |
| `tool_error` | The server answered with an error, which the model receives |
| `result_too_large`, `request_too_large`, `invalid_arguments` | The answer or the arguments are over a limit, or the arguments are not a JSON object |

### Records

The step log has one line per call, without its arguments or result:

```text
mcp call docs search: ok in 41 ms, 13 bytes sent, 52 bytes received
```

The run record lists each MCP tool of the step with the source `mcp:<server>`. In the run details of the [REST API](/web-ui/api), the step's node has `mcpConnections`, each with `name`, `account`, and `lastOutcome`, and the counts `mcpCalls` and `mcpRefused` of the final attempt.

### On Workers

A step on a worker applies its lists and limits on the worker. The coordinator holds each connection's credential, lists the tools, and calls the server, and the worker never receives a credential. An inline entry needs no coordinator: the worker calls its server.

- A coordinator before v2.29.0 cannot serve the gateway. A step whose `mcp_servers` names a connection then fails when it starts with `gateway_unavailable`.
- A child DAG that runs in its parent's process on a worker fails such a step with `connection_forbidden`. Dispatch the child DAG to a worker of its own, such as with `worker_selector`.
- The coordinator refuses a server that resolves only to a loopback address.

## Give the Model Skills

A skill is a folder of instructions that the model reads only when it needs them. `skills` names the skills a step offers:

<!-- dagu-example: no-validate -->
```yaml
steps:
  - id: answer
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: A customer asks for a refund on order 1042. Draft the reply.
      skills:
        - refund-policy
```

Dagu reads `skills/refund-policy/SKILL.md` from the `skills` folder at the top of the DAGs directory:

```text
dags/
├── support-reply.yaml
└── skills/
    └── refund-policy/
        ├── SKILL.md          # front matter with name and description, then instructions
        └── references/
            └── regions.md    # read on demand with read_skill_file
```

- The system message lists each skill as `- <name>: <description>`. The model calls the `load_skill` tool to read a skill's instructions, and `read_skill_file` for a text file under `references/` or `scripts/`.
- Dagu never runs a skill's scripts, and fetches no skill from the network.
- `SKILL.md` follows the [Agent Skills](https://agentskills.io/specification) format. `name` must match the folder name, and `description` is required.
- A step names at most 20 skills. `dagu validate` rejects a skill that does not exist or breaks the format.
- `load_skill` and `read_skill_file` count against `max_tools`.

A step reads each skill from the folder when it starts, also on a worker and on a retry, so an edit applies to the steps that start after it. A skill that was removed, or that now breaks the format, fails the step when it starts, and the error names it. The run records the name, description, and hash of each skill a step read.

The **Skills** page of the Web UI lists the skills with their errors and warnings, and shows, edits, deletes, and downloads them as a ZIP file. Users who may edit DAGs, with `developer` or above, create and change skills there.

A [`harness.run`](/step-types/harness/#skills) step can name the same skills; Dagu copies them into the agent's working directory. Skills here are for the model or agent in a step. To teach your coding tool to write workflows, see [Skills](/ai/skills).

## When the Loop Ends

| How it ends | Step result |
|---|---|
| The model answers without a tool call | Succeeded. The answer is the step's stdout |
| `max_tool_iterations` rounds pass (default 10) | Succeeded, with a warning in the log. Stdout is the last assistant text, or `[Max tool iterations (10) reached. The LLM may not have provided a complete response.]` |
| The step has `output_schema` and the model calls `respond` | Succeeded with the [structured answer](/step-types/llm/#structured-output) |
| The step has `output_schema` and the rounds run out | That model fails. The next [fallback model](/step-types/llm/reliability) starts over, and the step fails when none is left |
| A model request fails after its retries | Failed |

Raise `max_tool_iterations` for tasks that need many calls. Each round is one model request.

## Configuration

These keys go in the step's `with`, or in the DAG's `llm` block to apply to every `chat.completion` step:

| Field | Default | Description |
|---|---|---|
| `dags` | None | DAGs offered as tools. Each entry has `name` and optional `params` |
| `skills` | None | Skill names offered to the model |
| `mcp_servers` | None | MCP servers whose tools the model may call. Under `with` only. See [Call MCP Tools](#call-mcp-tools) |
| `max_tool_iterations` | `10` | Most request and tool-call rounds |
| `max_tools` | `64` | Most tools in the step's catalog. A larger catalog fails the step when it starts |
| `tool_result_max_bytes` | `524288` | Most bytes of one tool result sent to the model. A longer result is cut and ends with `[truncated: N bytes omitted]`. `0` means no limit |

The defaults of `max_tools` and `tool_result_max_bytes` come from the `agent_tools` block of the server's `config.yaml`, which only the file sets.

`tools`, a plain list of DAG names, is the deprecated form of `dags`. It still works, `dagu validate` warns about it, and a step cannot set both.

## Step Form

The visual editor's form of a `chat.completion` step has a section for each kind of tool:

- **DAG tools**: **Add a DAG** searches the DAG list and writes a `dags` entry. An entry's `params` show read-only. The first add or remove rewrites a deprecated `tools` list as `dags`.
- **MCP servers**: **Add an MCP server** picks an `mcp` connection, with check boxes for its tools and a **Run without a person** toggle per tool. See [Step Forms](/features/connections/authoring#step-forms).
- **Skills**: **Add a skill** picks a skill of the skills folder, shown with its description. A skill with an error shows **Refused** with the reason, and cannot be picked.

## Providers

Tool calling works with every built-in provider: `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, and `local` when the local model supports function calling. It works with a [model connection](/features/connections/models) too. Tool-calling requests are never streamed, whatever `stream` says.

With `thinking` on, or on a model that always reasons, each turn goes back to the provider exactly as it was returned, so reasoning blocks and thought signatures stay valid on the next request.

## Related

- [LLM Steps](/step-types/llm/): prompts, sessions, structured output, and every `chat.completion` field.
- [Agent DAGs](/writing-workflows/agent): a model chooses the order of a whole workflow.
- [Parameters](/writing-workflows/parameters): declaring typed params on a tool DAG.
- [Chat & LLM Examples](/writing-workflows/examples/ai): more complete workflows.
