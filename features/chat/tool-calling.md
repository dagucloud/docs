---
description: Offer DAGs and MCP server tools to a chat.completion step, and skills as instructions. The model calls them in a loop; a DAG call runs as a child run.
---

# Tool Calling

With tools, the model of a `chat.completion` step can do more than write text: it can look something up or start an operation, and use the result in its answer. Use tools when the model should decide which operations to run inside one step. To let a model choose the steps of a whole workflow, use an [Agent DAG](/writing-workflows/agent).

A step can offer its model three kinds of tools:

- **DAGs:** the model starts one of your workflows and gets its outputs.
- **[MCP servers](#call-mcp-tools):** the model calls the tools of a server, such as a search in your documentation.
- **[Skills](#give-the-model-skills):** the model reads instructions for a job when it needs them.

When the model calls a tool, Dagu runs it and sends the result back. The model can then call another tool. This goes on until it answers without a call. With a DAG as the tool, it looks like this:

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

## Let the Model Call a DAG {#minimal-example}

`dags` lists the DAGs that the model can call. Here, the DAG `get-weather` is in the same file, after `---`:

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

The model calls `get-weather` with the city Paris and gets the output `WEATHER`. It then writes its answer, which the step saves as `ANSWER`. In the UI, the **Chat** tab of the step shows each message and call:

![The Chat tab of a chat.completion step: Available Tools lists get-weather with its city parameter, the assistant calls get-weather with city Paris, the tool returns the WEATHER output, and the assistant answers](/chat-tool-calling-transcript.png)

The DAG `get-weather` reads the city as `"$city"`, a quoted shell variable. [Keep Model Text Out of Commands](#keep-model-text-out-of-commands) gives the reason.

### Add Tools in the Editor {#step-form}

In the visual editor, the form of a `chat.completion` step has a section for each kind of tool:

- **DAG tools**: **Add a DAG** searches the DAG list and writes a `dags` entry. An entry's `params` show read-only. The first add or remove rewrites a deprecated `tools` list as `dags`.
- **MCP servers**: **Add an MCP server** picks an `mcp` connection, with check boxes for its tools and a **Run without a person** toggle per tool. See [Step Forms](/features/connections/authoring#step-forms).
- **Skills**: **Add a skill** picks a skill of the skills folder, shown with its description. A skill with an error shows **Refused** with the reason, and cannot be picked.

## Describe the DAG to the Model {#how-a-tool-is-built}

The model decides from the description of the DAG and of its params whether and how to call it. It does not see the steps of the DAG, so write a `description` for the DAG and for each param. Dagu builds the tool like this:

| Part of the tool | Comes from |
|---|---|
| Name | The entry's `name`, with each character outside `A-Z a-z 0-9 _ -` replaced by `_`: `ops.notify` becomes `ops_notify`. At most 64 characters |
| Description | The DAG's `description`, else `Run the DAG <name>.` |
| Inputs | The DAG's declared `params`. Each param's `type`, `description`, `required`, `enum`, `minimum`, `maximum`, `min_length`, `max_length`, and `pattern` carry over |

If the DAG has its `params` as one string instead of a list, Dagu takes the type of each input from its default value:

| Entry of the string | Input of the tool |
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
3. The result goes back to the model:
   - The DAG succeeded with outputs: a JSON object of its step outputs, such as `{"WEATHER": "..."}`.
   - The DAG succeeded without outputs: `Tool execution completed successfully`.
   - The DAG failed: `Tool execution failed with status: failed`, or the error that stopped it.
4. When one response asks for several tools, they run one after another.

A problem in a call never fails the step. When the model calls a tool that the step does not offer, sets an input that the tool does not have, or gets a failed child run, it receives an error message and can go on. A call with an unknown input starts no child run, so the model cannot set a variable such as `PATH`.

## Fix Some Inputs

By default, the model sets every input of the DAG. With `params`, the workflow sets some of them. The model does not see such a fixed input, and gets an error when it tries to set it. Here, the workflow chooses the channel, and the model writes the text:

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
- `from_ai: true` leaves the input to the model. With `from_ai.description`, the model sees this description of the input instead of the one in the DAG.
- The model sets every input that `params` does not name.
- An input that the DAG does not declare fails the step when it starts.
- `dagu validate` rejects a reference to a secret in a fixed input, because Dagu does not mask the parameters of a child run. Declare the secret in the DAG of the tool instead.

## Keep Model Text Out of Commands

The model writes the text of each argument, and what it has read can influence that text. Dagu puts the value of `${params.NAME}` or `${env.NAME}` into a command before the shell reads the command, so the shell can run the text as code. Dagu does not check for this.

In a command that a POSIX shell runs on the host or in a sandbox, read each input as a quoted shell variable instead. The shell then treats it as data:

| Instead of | Write |
|---|---|
| `run: echo ${params.city}` | `run: echo "$city"` |
| `run: ./lookup.sh ${env.QUERY}` | `run: ./lookup.sh "$QUERY"` |

A container or another interpreter needs another form, and over SSH no form is safe for free text. See [Model Output in Shell Commands](/writing-workflows/quoting-and-escaping#model-output-in-shell-commands).

In the body of a `foreach`, copy the item into an `env` entry of the step, and read that variable in the same way.

## Call MCP Tools

An MCP server is a program that offers tools to models through the Model Context Protocol. `mcp_servers` lists the servers whose tools the model can call. An entry usually names an MCP [connection](/features/connections/mcp-servers), which holds the URL and the credential of the server:

```yaml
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
```

- **`connection`** is the name of an `mcp` connection in the run's workspace.
- **`tools`** lists the tools that the model sees. Without it, the model sees every tool of the server. With an empty list, it sees none.
- **`unattended`** lists the tools that the model can call. A tool can change something on the server, so Dagu treats every other tool as one that needs the approval of a person. A `chat.completion` step cannot ask for approval. It refuses the call with `approval_required`, and the server never receives it.

An entry can also be the name of a connection alone, such as `- docs`. The model then sees every tool of the server but can call none.

The model sees a tool under the name `<connection>__<tool>`, such as `docs__read_page`. Each character outside `A-Z a-z 0-9 _ -` becomes `_`.

Dagu's MCP gateway calls the server for the model. It removes the credential from what the server returns, so the model never sees a token or a header value.

### Name a Server by Its URL

An entry with `url` needs no connection. Put the credential in a secret, because Dagu stores and shows the DAG as you wrote it:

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
        - name: wiki
          url: https://wiki.example.com/mcp
          headers:
            authorization: Bearer ${WIKI_TOKEN}
          tools: [search]
          unattended: [search]
```

- **`name`** stands in place of the connection in the names of the tools. It follows the rules of a [connection name](/features/connections/#names-and-workspaces), and cannot be `dagu` or the server of another entry.
- **`url`** starts with `http` or `https`, and has no user name or password.
- **`headers`** is optional, with at most 16 headers. They follow the rules of a [static connection](/features/connections/mcp-servers#static-token-or-headers).

`url` and the header values can hold references, which Dagu resolves when the step starts.

[MCP Tool Limits and Errors](#mcp-tool-limits-and-errors) has the details for both kinds of entries, also on workers.

## Give the Model Skills

A [skill](/features/skills/) is a folder of instructions for one kind of job. `skills` lists the ones that the model can read:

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

`refund-policy` is a skill on the **Skills** page of the UI. [Add and Manage Skills](/features/skills/manage) shows how to add one.

- At first, the model sees only a line with the name and the description of each skill. It calls the `load_skill` tool to read a skill's instructions, and `read_skill_file` for a text file under `references/` or `scripts/`.
- Dagu never runs a skill's scripts, and fetches no skill from the network.
- `load_skill` and `read_skill_file` count against `max_tools`.

[Use Skills in Steps](/features/skills/use) explains how to add skills in the workflow editor, when a step reads them, and which other steps can use them.

## When the Step Ends {#when-the-loop-ends}

Each request to the model and the calls that follow it are one round. `max_tool_iterations` limits the rounds:

| How it ends | Step result |
|---|---|
| The model answers without a tool call | Succeeded. The answer is the step's stdout |
| `max_tool_iterations` rounds pass (default 10) | Succeeded, with a warning in the log. The stdout is the text that came with the last calls, which can be empty |
| The step has `output_schema` and the model calls `respond` | Succeeded with the [structured answer](/step-types/llm/output) |
| The step has `output_schema` and the rounds run out | That model fails. The next [fallback model](/step-types/llm/reliability) starts over, and the step fails when none is left |
| A model request fails after its retries | Failed |

Raise `max_tool_iterations` for tasks that need many calls.

## Configuration

These keys go under `with` of the step, or in the `llm` block of the DAG, which applies to [steps that have only a prompt](/step-types/llm/providers#dag-level-defaults):

| Field | Default | Description |
|---|---|---|
| `dags` | None | DAGs offered as tools. Each entry has `name` and optional `params` |
| `skills` | None | Skill names offered to the model |
| `mcp_servers` | None | MCP servers whose tools the model may call. Under `with` only. See [Call MCP Tools](#call-mcp-tools) |
| `max_tool_iterations` | `10` | Most request and tool-call rounds |
| `max_tools` | `64` | Most tools that the step can offer. With more, the step fails when it starts |
| `tool_result_max_bytes` | `524288` | Most bytes of one tool result sent to the model. A longer result is cut and ends with `[truncated: N bytes omitted]`. `0` means no limit |

The defaults of `max_tools` and `tool_result_max_bytes` come from the `agent_tools` block of the server's `config.yaml`. No environment variable sets them.

`tools`, a plain list of DAG names, is the deprecated form of `dags`. It still works, `dagu validate` warns about it, and a step cannot set both.

## Providers

Tool calling works with every built-in provider: `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, and `local` when the local model supports function calling. It works with a [model connection](/features/connections/models) too. It also works while the model [reasons](/step-types/llm/reasoning-web-search#reasoning). A step with tools never streams its answer, whatever `stream` says.

## MCP Tool Limits and Errors

### Limits

| Limit | Value |
|---|---|
| Calls in one attempt of the step, refused calls included | 100 |
| Time for one call, with its wait for earlier calls | 35 seconds |
| Arguments of one call | 1 MiB |
| Answer of the server to one call | 8 MiB |

- Calls to one server run one at a time.
- MCP tools count against `max_tools`. `tool_result_max_bytes` cuts the text of a result. Structured content cannot be cut, so a call with more of it fails.
- The model gets the text and the structured content of an answer. For anything else, such as an image, it gets one line that names the type.
- When a server answers 429 with a `Retry-After`, the step refuses calls to it until that time has passed. If the wait is longer than 15 minutes, or than the time that the step has left, the step cannot call the server again.

### Errors When the Step Starts

`dagu validate` rejects an unknown key, a reference in place of a name, and two entries for one server.

The step fails before its first request to the model when:

- A connection is not `connected`. The error is `reconnect_required`.
- The server does not have a tool that `tools` or `unattended` names, or `unattended` names a tool that `tools` leaves out.
- A tool name has more than 64 characters, or another tool of the step has the same name.
- The run has no MCP gateway, such as when connections are [off](/features/connections/#turn-connections-off) on the host that runs the step. The error is `gateway_unavailable`.

### Errors of a Call

A failed call does not fail the step. The model gets the error and decides what to do:

| Error | Cause |
|---|---|
| `tool "<name>" not found` | The step offers no tool with this name |
| `approval_required` | `unattended` does not name the tool |
| `budget_exhausted` | The attempt already made 100 calls |
| `reconnect_required` | The connection needs a reconnect, or the server rejected its credential |
| `connection_changed` | The connection was rotated, reconnected, removed, or replaced after the step started |
| `tool_changed` | The server removed the tool or changed its definition after the step started. The step cannot call it again |
| `catalog_unavailable` | Dagu could not read the server's list of tools for over 10 minutes |
| `rate_limited` | The server answered 429, or the wait that it asked for has not passed |
| `confirmation_required` | The server asked a person to confirm the action. See [Confirmation Requests](/features/connections/steps#confirmation-requests) |
| `auth_rejected` | The server rejected a new OAuth token too, or the headers of an entry with `url` |
| `insufficient_scope` | The credential lacks a scope that the server requires |
| `upstream_unavailable` | The server could not be reached, did not answer in time, or answered with a 5xx status |
| `upstream_error` | The server answered with another HTTP error, or not as an MCP server |
| `tool_error` | The tool itself reported an error. The model gets its text |
| `request_too_large` | The arguments are over the limit |
| `result_too_large` | The answer is over a limit |
| `invalid_arguments` | The arguments are not a JSON object |

### Records of Calls

The step log has one line for each call, without its arguments or result:

```text
mcp call docs search: ok in 41 ms, 13 bytes sent, 52 bytes received
```

The run record lists each MCP tool of the step with the source `mcp:<server>`. In the run details of the [REST API](/web-ui/api), the step's node has `mcpConnections`, each with `name`, `account`, and `lastOutcome`, and the counts `mcpCalls` and `mcpRefused` of the final attempt.

### MCP Tools on Workers

For an entry with a connection, the coordinator keeps the credential and calls the server. The coordinator must be able to reach the server, at an address other than loopback. For an entry with `url`, the worker itself calls the server.

On a worker, two more errors can stop a step with a connection when it starts:

- **`connection_forbidden`**: the step is in a child DAG that runs in the process of its parent. Send the child DAG to a worker of its own, such as with `worker_selector`.
- **`gateway_unavailable`**: the coordinator is too old to call MCP servers. Upgrade it.

## Related

- [LLM Steps](/step-types/llm/): prompts, sessions, structured output, and every `chat.completion` field.
- [Agent DAGs](/writing-workflows/agent): a model chooses the order of a whole workflow.
- [Parameters](/writing-workflows/parameters): declaring typed params on a tool DAG.
- [Chat & LLM Examples](/writing-workflows/examples/ai): more complete workflows.
