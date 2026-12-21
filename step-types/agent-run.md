---
description: Run an agent CLI such as Claude Code or Codex as one step, on a model connection, with only the tools, DAGs, skills, and MCP servers that the step names, and get a typed result.
---

# Agent Run

`action: agent.run` runs an agent CLI, such as Claude Code or Codex, as one workflow step. Dagu starts the CLI with a configuration made for the attempt, sends its model requests through a [model connection](/features/connections/models), and turns on only the tools that the step names. The step returns the agent's reply, or a typed result that later steps read field by field.

| You want | Use |
|----------|-----|
| Text or typed values from a model that Dagu calls itself, optionally with DAGs and MCP tools | [`chat.completion`](/step-types/llm/) |
| An agent CLI that works only with the tools the step names, with a typed result and a list of its tool calls | `agent.run` (this page) |
| An agent CLI as you run it in a terminal: its own sign-in, settings, and flags, with fallback providers or a container sandbox | [`harness.run`](/step-types/harness/) |
| A model that chooses which steps of the workflow run | [Agent DAG](/writing-workflows/agent) |

## Quick Start

1. Install the agent CLI, such as Claude Code, on the host that runs the step. Its program must be on the `PATH`. [Providers](/step-types/harness/#supported-providers) lists the program of each CLI.
2. Add a model connection that holds the model provider's API key, on the **Connections** page or with the CLI. See [Add a Model Connection](/features/connections/models#add-a-model-connection).

   ```bash
   dagu connection add model anthropic-main --preset anthropic --key-stdin < key.txt
   ```

3. Name the CLI, the connection, and a model in the step:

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

When the step runs:

- Dagu starts `claude` in a new, empty folder, with a configuration made for this attempt. The CLI reads none of your own settings, sign-in, MCP servers, or skills.
- Each model request goes through Dagu's model gateway, which adds the connection's key. The CLI never holds the key.
- The agent's final reply is the step's stdout. `output: UPDATE` keeps it for later steps.

## Choose the Model

`connection`, `model`, and `effort` choose the model. A step can also take the connection and the model from the DAG's `llm` block:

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

- **A connection is required** for every CLI that can use one. Without `connection` or `llm.connection`, `dagu validate` fails:

  ```text
  field 'steps.draft.with.connection': connection_required: an agent.run step runs its CLI on a model connection; set connection, or llm.connection of the DAG
  ```

- **The `llm` block** gives `llm.connection` to each step without `connection`, and `llm.model` to each step on that connection without `model`. An `llm` block with `provider` instead of `connection` gives an `agent.run` step nothing. The DAG-level `harness:` defaults do not apply to `agent.run`.
- **`connection` is a literal name.** A `${...}` reference fails validation. `model` can hold a reference.
- **The connection must serve a protocol of the CLI**, such as `anthropic-messages` for `claude` or `openai-responses` for `codex`. [What Each CLI Supports](/step-types/harness/#cli-support) lists the protocols of each CLI. A connection that serves none fails the run before its first step with `protocol_mismatch`.
- **`effort`** is `low`, `medium`, `high`, `xhigh`, or `max`, within the levels of the CLI in [Providers](#providers). Another level fails `dagu validate` with `effort_unsupported`.
- **At run time**, the gateway can refuse a request, such as one for a model outside the connection's allowed models (`model_not_allowed`). See [The Model Gateway](/features/connections/models#the-model-gateway).

The CLIs `amp`, `cursor`, `kiro`, and `omp` cannot use a connection. They run on their own sign-in on the host, and take no `connection`, `model`, or `effort`. With [`ai.require_connections: true`](/features/connections/models#require-connections), `dagu validate` refuses them.

## Give the Agent Tools

A [driven CLI](#providers) gets only the tools that the step names. With none of these keys, it answers from the prompt alone:

| Key | Gives the agent |
|-----|-----------------|
| [`tools.builtin`](#built-in-tools) | The CLI's own tools to read, write, edit, and search files, and to run commands |
| [`dags`](#dags-as-tools) | Your DAGs, as tools it can call |
| [`skills`](#skills) | Skills of the **Skills** page |
| [`mcp_servers`](#mcp-servers) | The tools of MCP servers |

### Built-in Tools

`tools.builtin` turns on the CLI's own tools:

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

| Tool | Value | The agent can |
|------|-------|---------------|
| `read` | `true` | Read files |
| `write` | `true` | Write files |
| `edit` | `true` | Edit files |
| `search` | `true` | Search files |
| `shell` | `allow` and `deny` lists | Run commands that match an `allow` pattern and no `deny` pattern |

- **Where the agent works.** With a built-in tool, the CLI runs in the step's working directory, which `working_dir` on the step or the DAG sets. Without one, it runs in a new, empty folder that Dagu removes after the attempt, so no file of the working directory reaches the agent.
- **Command patterns.** A pattern is a command prefix, and a final ` *` means any arguments: `go test *` matches `go test ./...`. A `deny` pattern wins over `allow`. `allow` needs at least one pattern. An empty pattern, `*` alone, and `shell: true` fail validation.
- **The CLI matches the patterns** with its own permission rules, so write them without shell operators such as `&&` or `|`. `codex` takes a pattern only as plain words, with no quote, backslash, or `*` other than the final one, and `qwen` takes none with a comma. Another pattern fails the attempt before the CLI starts.
- **Each CLI has its own set.** Some turn tools on only together, such as `write` and `edit` on `codex`. See [Providers](#providers). A tool the CLI lacks fails validation:

  ```text
  field 'steps.fix.with.tools.builtin.read': the provider "codex" has no built-in tool "read"
  ```

### DAGs as Tools

`dags` offers DAGs to the agent as tools, as on `chat.completion`:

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

The agent calls `order-charges` with an order number, reads the charges, and calls `refund` with an amount. The step fixes `TICKET`, so the agent never sets it.

- **The tool comes from the DAG.** Its name, description, and input schema come from the DAG, and `params` fixes inputs, as [Tool Calling](/features/chat/tool-calling#how-a-tool-is-built) describes. Read an input that the agent sets as a quoted shell variable, such as `"$AMOUNT"`; see [Keep Model Text Out of Commands](/features/chat/tool-calling#keep-model-text-out-of-commands).
- **Each call is a child run** of the step, one call at a time. The DAG's outputs go back to the agent as JSON.
- **A problem in a call does not fail the step.** A failed child run, an unknown tool, or a call over `max_tool_calls` gives the agent an error result, and the attempt continues.

A tool DAG must finish within the call. The step checks each one when it starts, and fails when:

- a step of the DAG, a handler included, is not a `run:` command on the host: a step with `container`, `approval`, a sub-DAG, `parallel`, or another action
- the DAG runs its steps in a container or over SSH, or has `type: agent`
- its child run would go to a worker. Under distributed execution, set `worker_selector: local` on the tool DAG
- its own file holds other DAGs too. Put the tool DAG in the step's file after `---`, as above, or alone in a file of the DAGs directory
- its tool name, with the prefix that the CLI adds, is longer than the CLI allows. The error gives the limit. Use a shorter DAG name

### Skills

`skills` names skills of the [Skills](/features/skills) page, at most 20:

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

Each CLI gets the skills in the form it reads:

- `claude`, `cline`, `deepseek`, and `goose` read the skill folders, which Dagu mounts for the attempt.
- The other driven CLIs read them through the tools `load_skill` and `read_skill_file`. A DAG tool cannot take one of these names.
- A text agent gets a copy of each skill in the step's working directory, and its prompt names each `SKILL.md`.

`dagu validate` rejects a skill that does not exist. A skill that Dagu cannot give the agent when the attempt starts fails the attempt with `skills_mount`.

### MCP Servers

`mcp_servers` gives the agent the tools of MCP servers:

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

Each entry names an `mcp` connection, or a server with `name` and `url`, as [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools) describes. Every driven CLI takes `mcp_servers`. The CLI reaches each server through Dagu's MCP gateway, which holds the credentials.

- **The agent calls only the tools that `unattended` names.** A call of another tool is refused with `approval_required`.
- **An inline entry cannot refer to a secret**, in its `url` or headers, since the CLI would hold it. Use an `mcp` connection for a server that needs a key.
- **A CLI that does not connect to the gateway** fails the attempt with `gateway_unavailable`.

## Get a Typed Result

Put `output_schema` on the step, not under `with`, to get named values instead of text:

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

On success, the step's stdout is the result as one line of JSON with sorted keys, such as `{"amount":40,"category":"refund"}`, and each property is an output, such as `${steps.classify.outputs.category}`.

`dagu validate` checks that the schema is closed:

- It has `type: object` and `properties`.
- Every object schema in it, nested ones included, sets `additionalProperties: false`.
- Each name in `required` is listed under `properties`.
- Each top-level property name starts with a letter and holds only letters, digits, and `_`. None is named `tool_calls`.
- It is at most 100,000 bytes as one line of JSON.
- The step has no `stdout.outputs`, no object form of `output`, and no `outputs` entry named as a property.

Only `claude`, `codex`, `goose`, and `qwen` take `output_schema`. Another provider fails validation with `the provider "cline" lacks a schema input, which output_schema needs`.

Dagu passes the schema to the CLI, takes the value only from the CLI's structured result, never from its reply text, and checks the value itself. A result that fails the check fails the attempt:

| Reason | Cause |
|--------|-------|
| `no_result` | The CLI gave no structured result. |
| `invalid_json` | The result is not valid JSON, or has a duplicate field. |
| `schema_mismatch` | The result does not match the schema, or has a field the schema does not list. |

The check covers the shape of the value, not its truth. For extraction, leave a field out of `required` when the text may not hold it, so the agent is not pushed to invent a value.

## Use the Outputs

| Output | Holds |
|--------|-------|
| stdout | The agent's final reply. With `output_schema`, the result as one line of JSON |
| `${steps.<id>.outputs.<name>}` | Each property of the typed result |
| `${steps.<id>.outputs.tool_calls}` | A JSON array of the tools the agent called, in order, failed calls included, such as `["order-charges","refund"]`. Only a driven CLI publishes it, after a successful attempt |

The agent controls these outputs. Check a value in a later step before the workflow acts on it, and pass it through `env`, as `record` does above, so its text never becomes part of a shell command.

## Limits and Retries

| Limit | Default | Effect |
|-------|---------|--------|
| `max_tool_iterations` | None | Most model turns in one attempt. An agent that needs another turn fails the attempt with `max_tool_iterations`. On `chat.completion` without `output_schema`, the same limit ends the loop and the step succeeds |
| `max_tool_calls` | `100` | Most calls of DAG tools and of `load_skill` and `read_skill_file` in one attempt. A call over it gets an error result |
| `timeout_sec` | None | Stops the CLI. The attempt ends with `interrupted` |
| `agent_tools.max_tools` in `config.yaml` | `64` | Most DAG tools and skill tools of a step. A larger set fails the step when it starts |
| `agent_tools.tool_result_max_bytes` in `config.yaml` | `524288` | Most bytes of one tool result. A longer result is cut |

The step's exit code tells why an attempt failed:

| Exit code | Kind | Cause | Retry |
|-----------|------|-------|-------|
| `77` | `auth_required` | The provider rejected the key (`key_rejected`), or the connection waits for a new key (`reconnect_required`) | Never. A new attempt with the same key cannot succeed |
| `75` | `rate_limited` | The provider limited the requests | As for any failure. `retry_policy.exit_code: [75]` retries rate limits only |
| The CLI's exit code, or `1` | `error` | Any other failure | As for any failure |

To wait out rate limits, retry exit code 75 with an interval:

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

Each retry is a new attempt, with a new configuration, and reads the skills again.

## Read the Logs

- **stdout** holds the reply, or the typed result.
- **stderr** holds the CLI's stderr, and a line for each failed attempt, `agent: attempt ended <kind>`. A variable of the step's environment that holds the value of a secret does not reach the CLI, and stderr names it: `agent: the variable NAME holds the value of a secret of the run and does not reach the CLI`.
- **The step's error** names the kind and the reason, such as `agent attempt ended error (schema_mismatch): ...`.
- **The stream file** holds the raw events that the CLI wrote, such as its messages and tool calls, with secrets masked. It sits next to the step's stdout log, which `dagu status <dag>` prints, with `.stream.jsonl` added to the name. Each attempt adds a record.
- **Each call of a DAG tool** is a child run of the step, which opens like any other run.

A failed attempt has one of these reasons:

| Reason | Cause |
|--------|-------|
| `max_tool_iterations` | The agent needed more turns than `max_tool_iterations` allows. |
| `no_result`, `invalid_json`, `schema_mismatch` | The typed result failed its check. See [Get a Typed Result](#get-a-typed-result). |
| `skills_mount` | Dagu could not give the agent a skill, such as one that no longer exists. |
| `bridge_unavailable` | The CLI did not connect to the tool server that serves `dags` and the skill tools. |
| `gateway_unavailable` | The CLI did not connect to the MCP gateway of `mcp_servers`. |
| `exit` | The CLI exited with a code other than 0. |
| `interrupted` | A stop or `timeout_sec` ended the attempt. |
| `turn_failed` | An ACP agent failed its turn. |
| A reason of the model gateway, such as `key_rejected` or `model_not_allowed` | See [The Model Gateway](/features/connections/models#the-model-gateway). |

## Providers

`provider` names the agent CLI. It takes the same names as on `harness.run`, written as a literal: a `${...}` reference fails validation. A [`harnesses:`](/step-types/harness/#custom-harness-definitions) entry wins over a built-in CLI of the same name. A provider runs in one of two ways:

- **A driven CLI** runs on a model connection, with a configuration made for each attempt, and takes the tool keys, `system`, and `max_tool_iterations`. It publishes `tool_calls`.
- **A text agent** runs as `harness.run` runs it, in the step's working directory, and its stdout is the reply. It takes `prompt` and `skills`, and `connection`, `model`, and `effort` when the CLI can use a connection.

### Driven CLIs

| `provider` | Built-in tools | `effort` | `output_schema` |
|------------|----------------|----------|-----------------|
| `claude` | `read`, `write`, `edit`, `search`, `shell` | `low` to `max` | Yes |
| `cline` | `read`, `write` with `edit`, `search` | `low` to `xhigh` | No |
| `codex` | `write` with `edit`, or `shell` | `low` to `max` | Yes |
| `copilot` | `read`, `write` with `edit`, `search` | `low` to `max` | No |
| `deepseek` | `read`, `write`, `edit`, `search` | `low` to `max`; up to `xhigh` on `gemini-generate-content` | No |
| `droid` | `read`, `write`, `edit`, `search` | `low` to `xhigh` | No |
| `gemini` | `read`, `write` with `edit`, `search`, `shell` | `low` to `high` | No |
| `goose` | `write`, `edit` | None | Yes |
| `kilo` | `read`, `write` with `edit`, `search`, `shell` | `low` to `max`; up to `high` on `gemini-generate-content` | No |
| `opencode` | `read`, `write` with `edit`, `search`, `shell` | `low` to `max` | No |
| `pi` | `read`, `write`, `edit`, `search` | `low` to `max` | No |
| `qwen` | `read`, `write` with `edit`, `shell` | None | Yes |

- **`write` with `edit`** turn on only together. On `codex`, `shell` cannot be on with them.
- **`effort`** levels run from `low` through `medium`, `high`, and `xhigh` to `max`. A limit "on" a protocol applies when the step uses that protocol of its connection.
- **Every driven CLI** takes `system`, except `deepseek`, and takes `dags`, `tools`, `skills`, `mcp_servers`, `max_tool_iterations`, and `max_tool_calls`.
- **`goose`** does not run on Windows. The step fails before the CLI starts.
- **A configuration file of the host** that would override the attempt, such as `/etc/codex/config.toml`, fails the step before the CLI starts. See [Host Configuration](/step-types/harness/connections#host-configuration).

### Text Agents

| `provider` | Model |
|------------|-------|
| `aider` | A model connection. `effort` applies on `openai-chat` only |
| `amp`, `cursor`, `kiro`, `omp` | The CLI's own sign-in. They take no `connection`, `model`, or `effort` |

A text agent takes none of `system`, `dags`, `tools`, `mcp_servers`, `max_tool_iterations`, `max_tool_calls`, and `output_schema`. A key that the provider cannot take fails validation:

```text
field 'steps.summarize.with.system': the provider "amp" lacks a system channel, which system needs
```

A `harnesses:` entry without `protocol` runs as a text agent on its own sign-in. An entry with `protocol: acp` runs as an [ACP agent](/step-types/harness/acp): the text of its answer is the reply, and Dagu denies each permission it asks for, except for the tools of `mcp_servers`. It takes `session` and `session_config`, and, when it runs on the host rather than as a remote agent, `skills` and `mcp_servers`.

## Keys

`with` takes only these keys. Any other, such as `args`, `fallback`, `prompt_files`, or `stdin` of `harness.run`, fails validation.

| Key | Type | Default | Meaning |
|-----|------|---------|---------|
| `provider` | string | Required | The agent CLI, or a `harnesses:` entry. See [Providers](#providers) |
| `prompt` | string | Required | The task. `${...}` references resolve when the step starts. No command runs |
| `system` | string | None | Text the CLI adds to its instructions |
| `connection` | string | `llm.connection` | The [model connection](#choose-the-model) |
| `model` | string | `llm.model`, on the same connection | The model ID |
| `effort` | string | None | `low`, `medium`, `high`, `xhigh`, or `max` |
| `tools` | map | None | `builtin`: the [built-in tools](#built-in-tools) to turn on |
| `dags` | list | None | [DAGs as tools](#dags-as-tools), each with `name` and optional `params` |
| `skills` | list | None | [Skill](#skills) names, at most 20 |
| `mcp_servers` | list | None | [MCP servers](#mcp-servers) |
| `max_tool_iterations` | integer | None | Most model turns in one attempt, at least 1 |
| `max_tool_calls` | integer | `100` | Most calls of DAG tools and skill tools in one attempt, at least 1 |
| `session` | string | None | An ACP agent only: the session to continue |
| `session_config` | list | None | An ACP agent only: session options, as single-key maps |

On the step, `output_schema` gives a [typed result](#get-a-typed-result). `output`, `env`, `depends`, `preconditions`, `timeout_sec`, `retry_policy`, and `repeat_policy` work as on any step. `secrets` and `container` fail validation.

In the workflow editor, the form of an `agent.run` step has the sections **Model**, **System message**, **Prompt**, **Tools**, **Skills**, **Limits**, and **Output**, which write these same keys.

## Validation Errors

`dagu validate` prints every error of a step, each with the field it concerns:

```text
ERROR  support.yaml: field 'steps.classify.with.system': the provider "deepseek" lacks a system channel, which system needs
```

| Error | Fix |
|-------|-----|
| `connection_required: an agent.run step runs its CLI on a model connection` | Set `connection`, or `llm.connection` of the DAG. |
| `connection "anthropic-main" needs a model` | Set `model`, or `llm.model` beside `llm.connection`. |
| `the provider "deepseek" lacks a system channel, which system needs` | Remove the key, or pick a provider that takes it. See [Providers](#providers). |
| `the provider "codex" has no built-in tool "read"` | Name only the tools of the provider. |
| `the provider "codex" turns on the built-in tool "write" only with edit` | Add the other tool. |
| `effort_unsupported: the provider "gemini" accepts the effort levels low, medium, high` | Pick a level the CLI accepts. |
| `output_schema is an object schema and must set additionalProperties: false` | Close every object schema. See [Get a Typed Result](#get-a-typed-result). |
| `shell must be an object with allow and deny` | List the commands in `shell.allow`. |
| `the list form of tools is valid on chat.completion only` | List the DAG tools under `dags`. |
| `step "classify" refers to the secret "API_TOKEN", which it does not get; an agent.run step gets no secret` | Keep secrets out of `prompt` and `system`. |
| `agent.run step "classify" gets no secret, so it cannot have the key secrets` | Remove `secrets` from the step. |
| `the field reaches every step, so in a DAG with an agent.run step it cannot refer to the secret "SLACK_TOKEN"` | Refer to the secret in the step that uses it, not in DAG-level `env`. |
| `an agent.run step does not run in a container`, or `cannot run in the container of the DAG` | Remove `container`. To run an agent CLI in a sandbox, use [`harness.run`](/step-types/harness/sandbox/). |
| `agent.run is not supported in a step of foreach.steps` | Put the agent step in a DAG, and start one run per item with [`parallel`](/writing-workflows/sub-dags#running-children-in-parallel). |
| `agent.run is not supported in a DAG of type: agent` | Put the agent step in another DAG, and call that DAG with a [`dag.run`](/writing-workflows/sub-dags) step. |

## Security

- **The step gets no secret.** `secrets` on the step, and a secret reference in `prompt` or `system`, fail validation. At run time, a prompt, `system`, model, or command pattern that holds the value of a secret of the run fails the step before the CLI starts.
- **The CLI runs as the OS user of the Dagu process**, and can read what that user can read, such as a `.env` file or Dagu's data directory.
- **A later step that runs files the agent changed**, such as `go test`, runs the agent's code with that step's secrets. Run such checks inside the agent step with `shell`, or in a step that gets no secret. See [Run Agent-Written Code Without Secrets](/writing-workflows/secrets#agent-written-code).

## On Workers

`agent.run` steps also run on [workers](/server-admin/distributed/):

- The CLI must be on the worker's `PATH`.
- The coordinator sends the step's model requests to the provider and holds the key. The worker never gets it.
- The worker gets the step's skills from the coordinator when the step starts.
- A tool DAG of `dags` must be in the step's file, or in the worker's own DAGs directory.
- A connection whose base URL is a loopback address, such as the default of the `ollama` preset, cannot serve a run on a worker.
- The coordinator keeps the stream file of the step.
- A run with an `agent.run` step goes only to a worker that runs `agent.run`. When no matching worker does, the coordinator reports `no worker runs agent.run: upgrade the matching workers`. A worker under a coordinator that does not run `agent.run` on workers fails the run with `the coordinator that sent this run does not run agent.run on a worker; upgrade the coordinator`.

## Related

- [Model Connections](/features/connections/models): add the connection the step needs.
- [Tool Calling](/features/chat/tool-calling): DAG tools, fixed inputs, and MCP servers in detail.
- [Skills](/features/skills): write and manage skills.
- [Coding Agents (`harness.run`)](/step-types/harness/): run an agent CLI on its own sign-in, with flags, fallbacks, and sandboxes.
- [LLM Completion](/step-types/llm/): call a model directly.
