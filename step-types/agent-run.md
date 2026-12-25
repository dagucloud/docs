---
description: Run a coding-agent CLI such as Claude Code or Codex with agent.run, with only the tools, skills, and MCP servers the step names, a key that Dagu holds, and typed outputs.
---

# Agent Run (`agent.run`)

`action: agent.run` runs a coding-agent CLI, such as Claude Code or Codex, as one step with only what the step names. The CLI reads none of its own settings, login, MCP servers, or skills from the host, so a personal setting never changes the step.

Use it when an agent does one bounded job in a workflow, such as classifying a ticket, and later steps need typed values from it.

## `agent.run` or `harness.run` {#agent-run-or-harness-run}

[`harness.run`](/step-types/harness/) runs the same CLIs as you would in a terminal. The two differ in what the agent gets:

| | `agent.run` | `harness.run` |
| --- | --- | --- |
| Model access | A [model connection](#model-connection) | The CLI's own login, or a model connection |
| Settings of the CLI on the host | Not read | Read, unless the step uses a model connection |
| The CLI's own tools | None, until [`tools.builtin`](#built-in-tools) names them | Those the CLI has, limited with `args` |
| Your DAGs as tools | [`dags`](#tools-and-skills) | No |
| Typed result | [`output_schema`](#typed-result), through the CLI's own structured output | `output_schema`, asked for in the prompt |
| Options of the CLI | No | `args` |
| Other agents after a failure | No | `fallback` |
| Run in a container | No | Yes |

Choose `harness.run` to use the CLI's own login or options, a container, or a fallback. Choose `agent.run` for the rest.

The `agent.run` column describes the CLIs that Dagu drives. `agent.run` also takes the other providers of `harness.run`, with fewer keys. See [Text and ACP Agents](#text-and-acp-agents).

## Quick Start

1. Install the CLI on the host, on the `PATH` of Dagu. It needs no login.
2. Add a [model connection](/features/connections/models#add-a-model-connection) that holds your API key. From a shell, with the server running:

   ```bash
   dagu connection add model anthropic-main --preset anthropic
   ```

3. Name the connection in the step:

```yaml
steps:
  - id: triage
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: |
        Classify this support note:
        The order arrived broken. The customer asks for a refund of 40 euros.
    output_schema:
      type: object
      additionalProperties: false
      properties:
        category: { type: string, enum: [refund, complaint, question] }
        amount: { type: number, description: "Euros the note asks for, or 0" }
      required: [category, amount]

  - id: report
    depends: triage
    env:
      - CATEGORY: ${steps.triage.outputs.category}
      - AMOUNT: ${steps.triage.outputs.amount}
    run: echo "category=$CATEGORY amount=$AMOUNT"
```

`triage` writes its result to stdout as one line of JSON, and `report` reads each property as an output:

```text
{"amount":40,"category":"refund"}
category=refund amount=40
```

The agent controls its outputs. Pass them to a command through `env`, as `report` does, and check a value in a later step before the workflow acts on it.

`dagu validate` warns that the step has no `working_dir`. The warning does not matter here: without `tools.builtin`, a CLI that Dagu drives runs in an empty folder.

## Model Connection {#model-connection}

A CLI with protocols in the [support table](/step-types/harness/#cli-support) never uses its own login in `agent.run`. The step sets `connection` and `model`, or takes them from the DAG:

```yaml
llm:
  connection: anthropic-main
  model: claude-sonnet-4-6

steps:
  - id: summarize
    action: agent.run
    with:
      provider: claude
      prompt: List three risks of running database backups at noon.
```

Without a connection, the step fails `dagu validate`:

```text
connection_required: an agent.run step runs its CLI on a model connection; set connection, or llm.connection of the DAG
```

The connection must serve one of the CLI's protocols, such as `anthropic-messages` for `claude` and `openai-responses` for `codex`. The CLI never holds the key. See [Model Connections](/features/connections/models).

## Keys

`with` takes these keys and no others. `prompt` and `provider` are required.

| Key | Description |
| --- | --- |
| `prompt` | The task. `${...}` references resolve in it, but a secret in it fails validation. |
| `provider` | A [provider](#providers), written literally |
| `connection`, `model` | The [model connection](#model-connection) and a model of it |
| `effort` | A level of the CLI in the [support table](/step-types/harness/#cli-support) |
| `system` | Text that the CLI adds to its instructions |
| `tools` | `builtin`, a map of the CLI's [own tools](#built-in-tools) to turn on |
| `dags` | [DAGs that the agent can call](#tools-and-skills) |
| `mcp_servers` | [MCP servers](#tools-and-skills) whose tools the agent can call |
| `skills` | [Skills](#tools-and-skills) of the **Skills** page |
| `max_tool_iterations` | Most model turns of one attempt. An attempt that needs more fails. |
| `max_tool_calls` | Most calls of `dags` tools in one attempt. Default `100`. |
| `chat`, `ask_user`, `conversation` | `claude` and `codex` only: talk with a person, or continue a conversation. See [Chat Steps](/writing-workflows/chat-steps). |
| `session`, `session_config` | ACP agents only. See [Sessions](/step-types/harness/acp#sessions). |

`output_schema`, `timeout_sec`, `retry_policy`, and `repeat_policy` go on the step, beside `with`.

## Providers

Dagu drives these CLIs. Each takes every key above, except the ACP keys, the chat keys outside `claude` and `codex`, and what the table says:

<!--
Taken from the agent CLI table of skills/dagu/references/steptypes.md in
the dagu repository, which `make schema` generates from the CLI registry.
Update the rows when that table changes.
-->

| `provider` | `output_schema` | Tools of `tools.builtin` |
| --- | --- | --- |
| `claude` | Yes | `read`, `write`, `edit`, `search`, `shell` |
| `codex` | Yes | `write` with `edit`, or `shell` |
| `goose` | Yes | `write`, `edit` |
| `qwen` | Yes | `read`, `write` with `edit`, `shell` |
| `cline` | No | `read`, `write` with `edit`, `search` |
| `copilot` | No | `read`, `write` with `edit`, `search` |
| `deepseek` | No | `read`, `write`, `edit`, `search` |
| `droid` | No | `read`, `write`, `edit`, `search` |
| `gemini` | No | `read`, `write` with `edit`, `search`, `shell` |
| `kilo` | No | `read`, `write` with `edit`, `search`, `shell` |
| `opencode` | No | `read`, `write` with `edit`, `search`, `shell` |
| `pi` | No | `read`, `write`, `edit`, `search` |

- "`write` with `edit`" means that the CLI turns on both or neither. `codex` takes that pair or `shell`, not both.
- `deepseek` does not take `system`. `goose` and `qwen` take no `effort`.
- `goose` does not run on Windows.

A key that the provider cannot honor fails validation:

```text
the provider "gemini" lacks a schema input, which output_schema needs
```

### Text and ACP Agents {#text-and-acp-agents}

The other providers run as `harness.run` runs them, in the step's working directory, and their reply is the step's stdout:

- **`aider`** needs a model connection.
- **`amp`, `cursor`, `kiro`, and `omp`** run on the CLI's own login and take no `connection`, `model`, or `effort`.
- **An entry of [`harnesses:`](/step-types/harness/#custom-harness-definitions)** runs on its own login too. With `protocol: acp`, it is an [ACP agent](/step-types/harness/acp).

None of them takes `system`, `dags`, `max_tool_calls`, `tools`, `max_tool_iterations`, or `output_schema`. They take `skills`, except a remote ACP agent. Of these, only an ACP agent on this host takes `mcp_servers`.

## Typed Result {#typed-result}

With `output_schema`, the CLI returns JSON through its own structured output, and Dagu checks it against the schema. Each top-level property becomes `${steps.<id>.outputs.<name>}`. A result that does not match fails the attempt, which then publishes no output.

The schema must be closed:

- `type: object` with `properties`, and `additionalProperties: false` on every object
- each name in `required` listed in `properties`
- top-level names of a letter followed by letters, digits, or `_`, and none named `tool_calls`

Without `output_schema`, the step's stdout is the agent's text reply. Save it with `output:`.

A CLI that Dagu drives also publishes `${steps.<id>.outputs.tool_calls}`, a JSON array with the name of each tool that the agent called.

## Built-In Tools {#built-in-tools}

`tools.builtin` turns on tools of the CLI itself. The agent then works in the step's working directory:

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: agent.run
    timeout_sec: 1200
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Make `make test` pass without editing the tests.
      max_tool_iterations: 40
      tools:
        builtin:
          read: true
          edit: true
          search: true
          shell:
            allow: ["make test"]
```

- `read`, `write`, `edit`, and `search` are each `true`.
- `shell` takes `allow`, a list of commands, and an optional `deny` that wins over it. A final ` *` allows any arguments, as in `git diff *`. `shell: true` and the pattern `*` are refused.

::: warning The agent runs as the Dagu user
It can read any file that this user can read, Dagu's data directory included. A later step that runs files the agent changed runs the agent's code.
:::

## DAGs, MCP Servers, and Skills {#tools-and-skills}

<!-- dagu-example: no-validate; the skill, the DAG, and both connections must exist -->
```yaml
steps:
  - id: answer
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Draft a reply to the customer of order 1042.
      dags:
        - name: lookup-order
      mcp_servers:
        - connection: docs
          tools: [search]
          unattended: [search]
      skills: [refund-policy]
```

- **`dags`** offers DAGs as functions, as [Tool Calling](/features/chat/tool-calling) describes. Each step of such a DAG must be a command that runs on the same host, without a container, SSH, or `approval`. On a worker, put the DAG in the same file as the step.
- **`mcp_servers`** names `mcp` connections or inline servers. The agent can call only the tools under `unattended`. An inline entry cannot refer to a secret. See [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools).
- **`skills`** names up to 20 [skills](/features/skills/).

## Failures and Retries

| Exit code | Meaning |
| --- | --- |
| `75` | The provider limited the rate of requests |
| `77` | The provider rejected the key, or the key waits for rotation. `retry_policy` never retries it. |
| Other non-zero | The CLI's own exit code, or `1` |

To wait for a rate limit, retry on `75`:

```yaml
steps:
  - id: review
    action: agent.run
    retry_policy:
      limit: 3
      interval_sec: 60
      exit_code: [75]
    with:
      provider: codex
      connection: openai-team
      model: gpt-5.5
      prompt: List the risks of moving a cron job to UTC.
```

## Limits

- An `agent.run` step gets no secret. `secrets` on the step and a secret in `prompt` or `system` fail validation, and a variable whose value holds a secret does not reach the CLI.
- It cannot run in a container, in `foreach.steps`, or in a DAG of `type: agent`.
- On a [worker](/server-admin/distributed/), the CLI must be on the worker's `PATH`. The coordinator keeps the key and relays the model requests.

## Related

- [Coding agents (`harness.run`)](/step-types/harness/): the same CLIs with their own login and options
- [Model Connections](/features/connections/models): add a connection, presets, and shared keys
- [Chat Steps](/writing-workflows/chat-steps): talk with an agent inside a run
- [LLM Completion](/step-types/llm/): call a model without an agent CLI
