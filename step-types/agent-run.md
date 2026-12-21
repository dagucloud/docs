---
description: Run an agent CLI such as Claude Code or Codex as one step, on a model connection, with only the tools, DAGs, skills, and MCP servers that the step names, and get a typed result.
---

# Agent Run

`action: agent.run` runs an agent CLI, such as Claude Code or Codex, as one workflow step, under Dagu's control:

- **The agent gets only the tools that the step lists.** With none, it answers from the prompt alone.
- **The agent CLI never sees the API key.** The key is stored in a [model connection](/features/connections/models) on your Dagu server, and [Dagu's model gateway](/features/connections/models#the-model-gateway) adds it to each model request of the CLI.
- **The step can return typed values** that later steps read field by field.

To run an agent CLI as you run it in a terminal, with its own login and settings, use [`harness.run`](/step-types/harness/). To call a model without an agent CLI, use [`chat.completion`](/step-types/llm/).

## Quick Start

Install the agent CLI on the host that runs the step, and add a [model connection](/features/connections/models#add-a-model-connection) with the provider's API key:

```bash
dagu connection add model anthropic-main --preset anthropic --key-stdin < key.txt
```

Then name the CLI, the connection, and a model:

```yaml
params:
  - NOTE: "Checkout returned 502 errors from 09:10 to 09:25 UTC after a config push. The push was rolled back at 09:24."

steps:
  - id: status_update
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: |
        Write a two-sentence status page update from this incident note.

        ${params.NOTE}
    output: UPDATE
```

The agent's final reply is the step's stdout, and `output: UPDATE` keeps it for later steps.

## Choose the Model

Name the connection and the model on each step, or once in the DAG's `llm` block:

```yaml
llm:
  connection: anthropic-main
  model: claude-sonnet-4-6

steps:
  - id: draft
    action: agent.run
    with:
      provider: claude
      prompt: Draft a short notice of the database maintenance on Saturday from 02:00 to 04:00 UTC.
    output: NOTICE

  - id: review
    depends: [draft]
    action: agent.run
    with:
      provider: codex
      connection: openai-team
      model: gpt-5.5
      effort: high
      prompt: |
        List the unclear sentences in this notice.

        ${NOTICE}
```

- The connection must serve an API that the CLI speaks, such as the Anthropic Messages API for `claude` or the OpenAI Responses API for `codex`. [What Each CLI Supports](/step-types/harness/#cli-support) lists them.
- `effort` is `low`, `medium`, `high`, `xhigh`, or `max`, within the levels of the CLI.

## Let the Agent Work on Files {#built-in-tools}

`tools.builtin` turns on the CLI's own tools to read and change files and run commands:

```yaml
working_dir: /srv/repos/billing-api

steps:
  - id: fix_tests
    action: agent.run
    timeout_sec: 1800
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Make the failing tests in ./internal/invoice pass. Do not change the tests.
      tools:
        builtin:
          read: true
          edit: true
          search: true
          shell:
            allow: ["go test *", "git *"]
            deny: ["git push *", "git reset *"]
      max_tool_iterations: 40
```

- `read`, `write`, `edit`, and `search` turn on the file tools.
- `shell.allow` lists the commands the agent may run. A final ` *` matches any arguments, and `deny` wins over `allow`.
- With these tools, the agent works in the step's `working_dir`. Without them, it runs in an empty folder and sees none of your files.

Not every CLI has every tool. See [Providers](#providers).

## Let the Agent Call Your Workflows {#dags-as-tools}

`dags` gives the agent DAGs as tools. Each call runs the DAG as a child run of the step:

```yaml
params:
  - TICKET: T-1042

steps:
  - id: resolve
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: |
        The customer of ticket ${params.TICKET} says order 7731 was charged twice.
        Check the charges. If one is a duplicate, refund it.
      dags:
        - name: order-charges
        - name: refund
          params:
            TICKET: ${params.TICKET}
      max_tool_calls: 10

---
name: order-charges
description: List the charges of an order, with their amounts and times.
params:
  - name: ORDER_ID
    type: string
    description: Order number, such as 7731
    required: true
steps:
  - id: charges
    run: /opt/billing/bin/billing charges --order "$ORDER_ID"
    output: CHARGES

---
name: refund
description: Refund an amount on the order of a support ticket.
params:
  - name: TICKET
    type: string
    required: true
  - name: AMOUNT
    type: number
    description: Amount to refund, in euros
    required: true
steps:
  - id: refund
    run: /opt/billing/bin/billing refund --ticket "$TICKET" --amount "$AMOUNT"
    output: RESULT
```

- The tool's name, description, and inputs come from the DAG and its `params`.
- `params` on an entry fixes an input, so the agent cannot set it. Here the agent can refund only the ticket of the run.
- Read an input that the agent sets as a quoted shell variable, such as `"$AMOUNT"`. See [Keep Model Text Out of Commands](/features/chat/tool-calling#keep-model-text-out-of-commands).

::: details Which DAGs can be tools
A tool DAG must finish within the call, so the step fails when it starts if a tool DAG:

- has a step that is not a `run:` command on the host, such as `container`, `approval`, a sub-DAG, or `parallel`
- runs its steps in a container or over SSH, or has `type: agent`
- would run on a worker. Under distributed execution, set `worker_selector: local` on it.
- shares a separate file with other DAGs. Keep it in the step's file after `---`, as above, or alone in a file.
:::

## Get a Typed Result

`output_schema` on the step, not under `with`, makes the agent return values in that shape:

```yaml
params:
  - NOTE: The order of customer c-42 arrived broken. They ask for a refund of 40 euros.

steps:
  - id: classify
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      system: Answer only from the note.
      prompt: |
        Classify this support note, and give the amount it asks for.

        ${params.NOTE}
    output_schema:
      type: object
      additionalProperties: false
      properties:
        category:
          type: string
          enum: [refund, complaint, question]
        amount:
          type: number
          description: Euros the note asks for, or 0
      required: [category, amount]

  - id: record
    depends: [classify]
    env:
      - CATEGORY: ${steps.classify.outputs.category}
      - AMOUNT: ${steps.classify.outputs.amount}
    run: printf 'category=%s amount=%s\n' "$CATEGORY" "$AMOUNT"
```

Each property becomes an output, such as `${steps.classify.outputs.category}`, and the step's stdout is the whole result as one line of JSON.

- **The schema must be closed.** Every object sets `additionalProperties: false`.
- **A result that does not match fails the step.** The check covers the shape, not the truth, so leave a field out of `required` when the text may not hold it.
- **Only `claude`, `codex`, `goose`, and `qwen`** take `output_schema`.

The agent writes these values. Pass them to a command through `env`, as `record` does, so their text never becomes part of the command.

## Skills {#skills}

`skills` gives the agent skills of the [Skills](/features/skills) page, up to 20:

<!-- dagu-example: no-validate; refund-policy must exist in the skills folder -->
```yaml
steps:
  - id: reply
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: A customer asks for a refund on order 1042, delivered 40 days ago. Draft the reply.
      skills:
        - refund-policy
```

Each CLI gets the skills in the form it reads. `dagu validate` rejects a skill that does not exist.

## MCP Servers

`mcp_servers` gives the agent the tools of MCP servers. The agent can call only the tools listed under `unattended`:

```yaml
steps:
  - id: triage
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Find the open issues about login errors, and group them by cause.
      mcp_servers:
        - connection: tracker
          tools: [search_issues, get_issue]
          unattended: [search_issues, get_issue]
```

Each entry names an [`mcp` connection](/features/connections/mcp-servers), which holds the server's credentials. See [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools).

## Retry Rate Limits

A step that the provider rate-limits exits with code `75`. Retry only that code:

```yaml
steps:
  - id: summarize
    action: agent.run
    timeout_sec: 600
    retry_policy:
      limit: 3
      interval_sec: 60
      exit_code: [75]
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Summarize yesterday's failed runs for the on-call channel.
      max_tool_iterations: 10
```

Exit code `77` means the provider rejected the key. A retry cannot fix it: update the [connection](/features/connections/models).

## When a Step Fails

The step's error names the reason, such as `agent attempt ended error (schema_mismatch): ...`. To see what the agent did, read the stream file next to the step's stdout log, with `.stream.jsonl` added to its name. It holds the CLI's messages and tool calls, with secrets masked.

::: details Failure reasons
| Reason | Cause |
|--------|-------|
| `max_tool_iterations` | The agent needed more turns than `max_tool_iterations` allows. |
| `no_result`, `invalid_json`, `schema_mismatch` | The typed result is missing, not JSON, or does not match the schema. |
| `skills_mount` | Dagu could not give the agent a skill. |
| `bridge_unavailable` | The CLI did not connect to the tool server of `dags` and skills. |
| `gateway_unavailable` | The CLI did not connect to the MCP gateway of `mcp_servers`. |
| `exit` | The CLI exited with a code other than 0. |
| `interrupted` | A stop or `timeout_sec` ended the attempt. |
| `key_rejected`, `model_not_allowed`, and other gateway reasons | See [The Model Gateway](/features/connections/models#the-model-gateway). |
:::

## Reference

### Providers {#providers}

`provider` names the agent CLI. These CLIs take every key on this page:

| `provider` | Built-in tools | `effort` | `output_schema` |
|------------|----------------|----------|-----------------|
| `claude` | `read`, `write`, `edit`, `search`, `shell` | `low` to `max` | Yes |
| `cline` | `read`, `write` with `edit`, `search` | `low` to `xhigh` | No |
| `codex` | `write` with `edit`, or `shell` | `low` to `max` | Yes |
| `copilot` | `read`, `write` with `edit`, `search` | `low` to `max` | No |
| `deepseek` | `read`, `write`, `edit`, `search` | `low` to `max` | No |
| `droid` | `read`, `write`, `edit`, `search` | `low` to `xhigh` | No |
| `gemini` | `read`, `write` with `edit`, `search`, `shell` | `low` to `high` | No |
| `goose` | `write`, `edit` | None | Yes |
| `kilo` | `read`, `write` with `edit`, `search`, `shell` | `low` to `max` | No |
| `opencode` | `read`, `write` with `edit`, `search`, `shell` | `low` to `max` | No |
| `pi` | `read`, `write`, `edit`, `search` | `low` to `max` | No |
| `qwen` | `read`, `write` with `edit`, `shell` | None | Yes |

`aider`, `amp`, `cursor`, `kiro`, and `omp` run as text agents, as `harness.run` runs them. They take only `prompt`, `skills`, and the model keys, and all but `aider` use their own login instead of a connection.

::: details Provider limits
- `write` with `edit` turn on only together. On `codex`, `shell` cannot be on with them.
- `deepseek` takes no `system`.
- `codex` takes a shell pattern only as plain words, and `qwen` takes none with a comma.
- `goose` does not run on Windows.
- A configuration file of the host that would override the attempt, such as `/etc/codex/config.toml`, fails the step. See [Host Configuration](/step-types/harness/connections#host-configuration).
:::

### Keys

| Key | Default | Meaning |
|-----|---------|---------|
| `provider` | Required | The agent CLI. See [Providers](#providers) |
| `prompt` | Required | The task |
| `system` | None | Text the CLI adds to its instructions |
| `connection` | `llm.connection` | The [model connection](#choose-the-model) |
| `model` | `llm.model` | The model ID |
| `effort` | None | `low`, `medium`, `high`, `xhigh`, or `max` |
| `tools` | None | [Built-in tools](#built-in-tools) under `builtin` |
| `dags` | None | [DAGs as tools](#dags-as-tools) |
| `skills` | None | [Skills](#skills), at most 20 |
| `mcp_servers` | None | [MCP servers](#mcp-servers) |
| `max_tool_iterations` | None | Most model turns in one attempt |
| `max_tool_calls` | `100` | Most calls of DAG tools and skill tools in one attempt |
| `session`, `session_config` | None | ACP agents only. See [Sessions](/step-types/harness/acp#sessions) |

- `output_schema` goes on the step. A CLI of the table above also publishes `${steps.<id>.outputs.tool_calls}`, the list of tools the agent called.
- `secrets` and `container` fail validation. The step gets no secret and does not run in a container.
- In the workflow editor, the form of an `agent.run` step edits these keys.

### Security

- **The step gets no secret.** A secret reference in `prompt` or `system` fails validation.
- **The CLI runs as the OS user of the Dagu process**, and can read what that user can read.
- **A later step that runs files the agent changed**, such as `go test`, runs the agent's code with that step's secrets. See [Run Agent-Written Code Without Secrets](/writing-workflows/secrets#agent-written-code).

### On Workers

`agent.run` steps run on [workers](/server-admin/distributed/) too:

- Install the CLI on the worker.
- The coordinator holds the key and calls the provider. The worker never gets the key.
- A tool DAG must be in the step's file, or in the worker's DAGs directory.
