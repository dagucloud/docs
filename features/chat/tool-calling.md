---
description: Offer DAGs to a chat.completion step as tools and skills as instructions. The model calls them in a loop, and each call runs as a child run.
---

# Tool Calling

A `chat.completion` step can offer the model your DAGs as tools. When the model asks for one, the DAG runs as a child run with the model's arguments as parameters, and its outputs go back to the model. The loop repeats until the model answers without asking for a tool.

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

The run keeps the version of each skill it used, so a retry reads the same instructions. Skills here are for the model in a step. To teach your coding tool to write workflows, see [Skills](/ai/skills).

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
| `max_tool_iterations` | `10` | Most request and tool-call rounds |
| `max_tools` | `64` | Most tools in the step's catalog. A larger catalog fails the step when it starts |
| `tool_result_max_bytes` | `524288` | Most bytes of one tool result sent to the model. A longer result is cut and ends with `[truncated: N bytes omitted]`. `0` means no limit |

The defaults of `max_tools` and `tool_result_max_bytes` come from the `agent_tools` block of the server's `config.yaml`, which only the file sets.

`tools`, a plain list of DAG names, is the deprecated form of `dags`. It still works, `dagu validate` warns about it, and a step cannot set both.

## Providers

Tool calling works with every built-in provider: `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, and `local` when the local model supports function calling. Tool-calling requests are never streamed, whatever `stream` says.

With `thinking` on, or on a model that always reasons, each turn goes back to the provider exactly as it was returned, so reasoning blocks and thought signatures stay valid on the next request.

## Related

- [LLM Steps](/step-types/llm/): prompts, sessions, structured output, and every `chat.completion` field.
- [Agent DAGs](/writing-workflows/agent): a model chooses the order of a whole workflow.
- [Parameters](/writing-workflows/parameters): declaring typed params on a tool DAG.
- [Chat & LLM Examples](/writing-workflows/examples/ai): more complete workflows.
