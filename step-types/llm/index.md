---
description: Call a model from a workflow step with chat.completion to summarize, classify, extract typed values, or read files, with sessions, fallback, and usage tracking.
---

# LLM Completion

`action: chat.completion` sends a prompt to a model and writes the answer to the step's stdout. Use it to summarize, classify, extract values, or draft text inside a workflow whose order you define.

| You want | Use |
|----------|-----|
| Text or typed values from a model, in a fixed workflow | `chat.completion` (this page) |
| A model that calls your DAGs as functions | `chat.completion` with [`dags`](/features/chat/tool-calling) |
| A model that a person talks with, turn by turn | `chat.completion` with [`chat: true`](#chat-steps) |
| One choice from a fixed list, with a confidence score | [`decision.evaluate`](/step-types/decision) |
| A model that chooses which steps run | [Agent DAG](/writing-workflows/agent) |
| A coding agent CLI, such as Claude Code or Codex, as a step | [`harness.run`](/step-types/harness/) |
| An AI client that operates Dagu | [MCP server](/mcp/) |

## First Completion

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash

steps:
  - id: ask
    action: chat.completion
    with:
      prompt: What is 2+2? Reply with only the number.
    output: ANSWER

  - id: use_answer
    depends: ask
    run: echo "The model said ${ANSWER}"
```

The answer streams to the `ask` step's log as it arrives. Three parts make this work:

- **`secrets`** copies the key from the Dagu process environment into the run and masks it in logs. An exported shell variable alone does not reach the step; see [Making the Key Reachable](/step-types/llm/providers#making-the-key-reachable).
- **`llm`** at the top sets the provider and model for every chat step whose `with` holds only `prompt` or `messages`.
- **`output: ANSWER`** captures the answer for later steps. For a long answer, [stream stdout to an artifact](/writing-workflows/artifacts#stream-output-to-artifacts) instead.

```mermaid
flowchart LR
  P[prompt or messages] --> M[Model]
  F[files] --> M
  H[Session from depends steps] --> M
  M --> O[stdout]
  M --> S[Step outputs<br/>with output_schema]
```

## Messages and System Prompts

Use `messages` for an explicit conversation and `system` for the role:

```yaml
steps:
  - id: diagnose
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      system: Answer as a concise operations runbook author.
      messages:
        - role: user
          content: |
            Explain how to diagnose a saturated connection pool.
            Keep it under 80 words.
```

- Set `prompt` or `messages`. `prompt` becomes one `user` message and wins when both are set.
- Roles are `system`, `user`, and `assistant`. A `system` message in `messages` takes precedence over `system`.

::: warning Any other `with` field replaces the DAG-level `llm` block
When `with` sets any field besides `prompt` and `messages`, even only `system`, the step ignores the whole DAG-level `llm` block and must set its own `provider` and `model`. That is why this example sets them again. `llm.connection` is the exception: such a step still takes `llm.connection`, and `llm.model` with it, unless it sets `provider`, `connection`, or a `model` list. See [A DAG Default](/features/connections/models#a-dag-default).
:::

## Structured Output

Set `output_schema` on the step, next to `with`, when later steps need values instead of prose:

```yaml
steps:
  - id: classify
    action: chat.completion
    with:
      prompt: |
        Classify this customer note and extract the amount:
        I was charged twice, please refund the extra 12.50 EUR.
    output_schema:
      type: object
      properties:
        category:
          type: string
          enum: [refund, complaint, question]
        amount:
          type: number
      required: [category]

  - id: record
    depends: classify
    env:
      - CATEGORY: ${steps.classify.outputs.category}
      - AMOUNT: ${steps.classify.outputs.amount}
    run: echo "$CATEGORY $AMOUNT"
```

The step writes one JSON line, `{"amount":12.5,"category":"refund"}`, and each property becomes `${steps.classify.outputs.<name>}`.

- **How the model answers**: it calls a `respond` tool whose parameters are the schema. A plain-text reply that is a JSON object is accepted too.
- **Validation**: properties the schema does not list are dropped, and the rest is validated. Referencing an unlisted name fails when the DAG loads.
- **Retries**: an answer that does not match gets one correction. If it still fails, the next entry of a [`model` list](/step-types/llm/reliability#model-fallback) is tried. When no model answers, the step fails with `the model gave no answer that matches output_schema`, and stderr shows each rejected answer.
- **Schema rules**: `type: object`, at least one property, and every `required` name listed under `properties`. Not allowed with `web_search` or a tool named `respond`.
- **Tools**: with `dags`, the tool DAGs are offered next to `respond`. Reaching `max_tool_iterations` without an answer counts as that model failing.
- **Streaming**: the answer is never streamed.

Validation checks the shape of the answer, not its truth. For extraction, leave a field out of `required` when the input may not contain it, or the model invents a value.

Claude models refuse a forced tool call while `thinking` is enabled, and Claude 5 models always. For those, Dagu offers `respond` without forcing it and relies on validation and the correction.

## Files

`files` gives the model documents and images with the prompt: one path or glob, a list, one per line, or a list an earlier step published, such as the `messages` of a [`mail.search`](/step-types/mailbox#attachments) step that saved attachments.

```yaml
steps:
  - id: read_invoice
    action: chat.completion
    with:
      provider: anthropic
      model: claude-sonnet-5
      prompt: Read the invoice and give its number, date, and total.
      files: ~/Downloads/invoice-*.pdf
    output_schema:
      type: object
      properties:
        number: {type: string}
        date: {type: string}
        total: {type: number}
      required: [number]
```

| File type | Sent as |
|-----------|---------|
| `.txt`, `.md`, `.csv`, `.tsv`, `.json`, `.jsonl`, `.yaml`, `.yml`, `.xml`, `.html`, `.htm`, `.log` | Text. UTF-8 or Shift_JIS; other encodings fail the step. |
| `.docx`, `.xlsx`, `.xlsm` | Text, one paragraph or row per line |
| `.pdf` | Text page by page. A page without text, such as a scan, becomes an image. |
| PNG, JPEG, GIF, WebP | Image, scaled to a long edge of 1568 pixels when larger |

- A leading `~` is the home directory, and a relative path resolves under the step working directory. Every file is read before the first request.
- The text goes ahead of the last user message, each file in a `<file name="…">` block. Images go with that message, and the text names each one, such as `[Image 1 is receipt.png.]`. Choose a model that accepts images when a file is an image or a scan.
- The files may hold up to `max_file_chars` characters of text (1,000,000 by default, about 250K tokens of English) and 50 images. More fails the step before any request.
- A file over 50 MB, an unsupported type, a missing file, or a pattern that matches nothing fails the step before any request.
- When the provider refuses the request for its length, the error ends with `; the files held N characters of text`, and the step does not retry.
- A later chat step in the same [session](#sessions) still sees the text, but not the images.

A step that sets `files` needs its own `provider` and `model`, as any `with` field does. The DAG-level `llm` block rejects `files` and `max_file_chars`.

## Sessions

A chat step continues the conversation of the chat steps in its `depends` list:

```yaml
steps:
  - id: ask
    action: chat.completion
    with:
      prompt: What is 2+2?

  - id: follow_up
    depends: ask
    action: chat.completion
    with:
      prompt: Multiply that by 3.
```

- Each step saves its inherited messages, its own messages, and the answer with the run, together with the provider, model, and token usage.
- Histories from several dependencies are merged in `depends` order. Only the first system message is kept.
- A retry continues the saved session.
- When an [approval push-back](/writing-workflows/human-in-the-loop#push-back-context) or a [human-task change request](/writing-workflows/human-tasks#requesting-changes) reruns a chat step, Dagu restores the conversation and adds the feedback as the next user message.

## Chat Steps

`chat: true` makes the step wait for a person after each answer. The person's message is the next user message, and the step succeeds when the person ends the chat. `ask_user: true` instead gives the model the tool `ask_user`, and the step waits only when the model asks.

```yaml
steps:
  - id: draft
    action: chat.completion
    output: DRAFT
    with:
      provider: openai
      model: gpt-5
      prompt: Draft the release announcement for version 2.4.
      chat: true
```

A chat step keeps its messages as any `chat.completion` step does, so a later step that depends on it inherits them. A message is sent as written, and the stored message names its sender in `metadata.sentBy`. `chat` and `ask_user` are not valid in the DAG-level `llm` block, and a chat step cannot set `output_schema`. See [Chat Steps](/writing-workflows/chat-steps).

## More Capabilities

| Capability | Field | Page |
|------------|-------|------|
| Call DAGs as tools; offer skills | `dags`, `skills` | [Tool Calling](/features/chat/tool-calling) |
| Call the tools of MCP servers | `mcp_servers` | [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools) |
| Use an API key that Dagu holds | `connection` | [Model Connections](/features/connections/models) |
| Extended reasoning | `thinking` | [Reasoning](/step-types/llm/reasoning-web-search#reasoning) |
| Search the web | `web_search` | [Web Search](/step-types/llm/reasoning-web-search#web-search) |
| Fall back to another model | `model` as a list | [Model Fallback](/step-types/llm/reliability#model-fallback) |
| Choose OpenRouter upstreams | `provider_order` | [OpenRouter Provider Order](/step-types/llm/providers#openrouter-provider-order) |
| Branch on the answer | `router.route` step | [Router](/step-types/router) |
| Run a local model | `provider: local` | [Local Models](/step-types/llm/local-models) |

## Model Usage

Each step that calls a model records, per provider and model and over every attempt: the number of calls, input tokens (cached and cache-write tokens included), output tokens (reasoning tokens included), and the cost the provider reported. The run details of the [REST API](/web-ui/api) return it as `modelUsage` on each step and summed on the run.

- Chat completions, [Agent DAG](/writing-workflows/agent) decisions, [decision steps](/step-types/decision), and the model calls of browser, computer, and xlsx steps count toward their own step.
- A sub-DAG step counts its child run, and a `foreach` step counts its item bodies.
- A managed [OpenCode](/step-types/harness/opencode#managed-sessions) step counts what its session reports. Other coding-agent CLIs and [ACP](/step-types/harness/acp) agents report no usage; the step names such a tool in `notReported`.
- Cost appears only when the provider reports it, as OpenRouter does. The cost is complete only when `costReportedCalls` equals `calls`.

## Configuration

Fields go under `with`, except `output_schema`, which sits on the step. The DAG-level `llm` block takes the same fields except `prompt`, `messages`, `files`, `max_file_chars`, `mcp_servers`, `chat`, and `ask_user`.

| Field | Default | Description |
|-------|---------|-------------|
| `prompt` | - | User prompt. Required unless `messages` is set. |
| `messages` | - | List of `{role, content}` messages. Required unless `prompt` is set. |
| `provider` | - | [Provider name](/step-types/llm/providers#providers-and-credentials). Required with a string `model`, unless `connection` is set. |
| `connection` | - | A [model connection](/features/connections/models) that serves the model, in place of `provider`, `base_url`, and `api_key_name`. A literal name. |
| `model` | - | Model ID, or a list for [fallback](/step-types/llm/reliability#model-fallback). Required. |
| `system` | - | System prompt. |
| `temperature` | provider default | `0.0` to `2.0`. |
| `max_tokens` | provider default | Most tokens to generate. Anthropic stops at 4096 when unset, or 32768 with adaptive thinking. |
| `top_p` | provider default | `0.0` to `1.0`. |
| `base_url` | provider default | API root of a [custom endpoint](/step-types/llm/providers#openai-compatible-endpoints). |
| `api_key_name` | provider default | Environment variable that holds the API key. |
| `provider_order` | - | OpenRouter upstreams to try first. |
| `stream` | `true` | Stream the answer to stdout as it arrives. Off when `model` is a list. |
| `thinking` | off | [Reasoning](/step-types/llm/reasoning-web-search#reasoning) settings. |
| `web_search` | off | [Web search](/step-types/llm/reasoning-web-search#web-search) settings. |
| `files` | - | [Files](#files) to read. |
| `max_file_chars` | `1000000` | Most characters of text from `files`. |
| `dags` | - | DAGs offered as [tools](/features/chat/tool-calling), as `{name: <dag>}` entries. |
| `skills` | - | [Skill](/features/chat/tool-calling#give-the-model-skills) names offered to the model. |
| `mcp_servers` | - | [MCP servers](/features/chat/tool-calling#call-mcp-tools) whose tools the model may call. |
| `max_tool_iterations` | `10` | Most tool-calling rounds. |
| `max_tools` | `64` | Most tools in the step's catalog. |
| `tool_result_max_bytes` | `524288` | Largest tool result sent to the model. `0` means no limit. |
| `tools` | - | Deprecated list of DAG names. Use `dags`. |
| `chat` | `false` | Wait for a person after each answer. See [Chat Steps](#chat-steps). |
| `ask_user` | `false` | Give the model the tool `ask_user`, and wait only when it asks. |
| `output_schema` | - | On the step. JSON Schema of a [structured answer](#structured-output). |

`messages[].content`, `system`, `base_url`, and `files` accept value references such as `${params.TOPIC}` and `${env.LLM_BASE_URL}`.

## Output Contract

| Where | Content |
|-------|---------|
| stdout | The answer text and a newline. With `output_schema`, one JSON object with sorted keys. |
| Step outputs | With `output_schema`, one output per listed property. |
| stderr | Rejected structured answers and the reason for each. |
| Run record | The session messages, tool calls, and `modelUsage`. |

## Errors and Limits

- `dagu validate` rejects a step without `prompt` or `messages`, a provider without a model, and a misspelled field, with a suggestion.
- Each request times out after 5 minutes, or, on a model connection, at the [gateway's limits](/features/connections/models#the-model-gateway). Rate limits, server errors, and network failures are retried; see [Reliability](/step-types/llm/reliability).
- Values registered as Dagu secrets are masked before messages are sent to the provider. The saved session masks them too, with the tokens of the step's connections, in message text and in tool-call arguments. It keeps the rest of the resolved message text, including text read from `files`, so keep unneeded secrets out of prompts and restrict access to run history.

## Related

- [Providers & Endpoints](/step-types/llm/providers)
- [Agent DAGs & Completions](/step-types/llm/agent-completions)
- [Tool Calling](/features/chat/tool-calling)
- [AI Examples](/writing-workflows/examples/ai)
