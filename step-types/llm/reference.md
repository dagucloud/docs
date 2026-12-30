---
title: LLM Steps Reference
description: Fields, output, model usage records, errors, and limits of chat.completion steps.
---

# LLM Steps Reference

## Configuration

These fields go under `with`, except `output_schema`, which stands next to it. The `llm` block of the DAG takes the same fields, except `prompt`, `messages`, `files`, `max_file_chars`, `mcp_servers`, `chat`, and `ask_user`. [Share Settings Between Steps](/step-types/llm/providers#dag-level-defaults) explains which steps use the block.

| Field | Default | Description |
|-------|---------|-------------|
| `prompt` | - | User prompt. Required unless `messages` is set. |
| `messages` | - | List of `{role, content}` messages. Required unless `prompt` is set. |
| `provider` | - | [Provider name](/step-types/llm/providers#providers-and-credentials). Required with a string `model`, unless `connection` is set. |
| `connection` | - | A [model connection](/features/connections/models) that serves the model, in place of `provider`, `base_url`, and `api_key_name`. A literal name. |
| `model` | - | Model ID, or a list for [fallback](/step-types/llm/reliability#model-fallback). Required. |
| `system` | - | System prompt. |
| `temperature` | provider default | `0.0` to `2.0`. Not sent to models that refuse it, such as `gpt-5` and recent Claude models. |
| `max_tokens` | provider default | Most tokens to generate. Anthropic stops at 4096 when unset, or 32768 with adaptive thinking. |
| `top_p` | provider default | `0.0` to `1.0`. Not sent to the same models. |
| `base_url` | provider default | API root of a [custom endpoint](/step-types/llm/providers#openai-compatible-endpoints). |
| `api_key_name` | provider default | Environment variable that holds the API key. |
| `provider_order` | - | OpenRouter upstreams to try first. |
| `stream` | `true` | Stream the answer to stdout as it arrives. Off when `model` is a list. |
| `thinking` | off | [Reasoning](/step-types/llm/reasoning-web-search#reasoning) settings. |
| `web_search` | off | [Web search](/step-types/llm/reasoning-web-search#web-search) settings. |
| `files` | - | [Files](/step-types/llm/files) to read. |
| `max_file_chars` | `1000000` | Most characters of text from `files`. |
| `dags` | - | DAGs offered as [tools](/features/chat/tool-calling), as `{name: <dag>}` entries. |
| `skills` | - | [Skill](/features/chat/tool-calling#give-the-model-skills) names offered to the model. |
| `mcp_servers` | - | [MCP servers](/features/chat/tool-calling#call-mcp-tools) whose tools the model may call. |
| `max_tool_iterations` | `10` | Most tool-calling rounds. |
| `max_tools` | `64` | Most tools that the step can offer. The server's [`agent_tools`](/server-admin/reference) settings change this default and the next one. |
| `tool_result_max_bytes` | `524288` | Largest tool result sent to the model. `0` means no limit. |
| `tools` | - | Deprecated list of DAG names. Use `dags`. |
| `chat` | `false` | Wait for a person after each answer. See [Chat Steps](/step-types/llm/messages#chat-steps). |
| `ask_user` | `false` | Give the model the tool `ask_user`, and wait only when it asks. |
| `output_schema` | - | On the step. JSON Schema of a [structured answer](/step-types/llm/output). |

`messages[].content`, `system`, `base_url`, and `files` accept value references such as `${params.TOPIC}` and `${env.LLM_BASE_URL}`.

## Output {#output-contract}

| Where | Content |
|-------|---------|
| stdout | The answer text and a newline. With `output_schema`, one JSON object with sorted keys. |
| Step outputs | With `output_schema`, one output per listed property. |
| stderr | Rejected structured answers and the reason for each. |
| Run record | The session messages, tool calls, and `modelUsage`. |

## Model Usage

Dagu records how much each step uses its models. For each provider and model, it adds up all attempts of the step:

- the number of calls
- the input tokens, including cached and cache-write tokens
- the output tokens, including reasoning tokens
- the cost, if the provider reports it, as OpenRouter does. The cost is complete only when `costReportedCalls` equals `calls`.

The run details of the [REST API](/web-ui/api) have these numbers as `modelUsage`, for each step and as a sum for the run.

These rules say which step a call counts for:

- `chat.completion` steps, [Agent DAG](/writing-workflows/agent) decisions, [decision steps](/step-types/decision), and the model calls of browser, computer, and xlsx steps count toward their own step.
- A sub-DAG step counts its child run, and a `foreach` step counts its item bodies.
- A coding agent counts toward its `harness.run` step when it uses a [model connection](/step-types/harness/connections), when Claude Code or Codex runs on the host with its own login, or in a managed [OpenCode](/step-types/harness/opencode#managed-sessions) session. The step names any other CLI or [ACP](/step-types/harness/acp) agent in `notReported`.

## Errors and Limits

- `dagu validate` rejects a step without `prompt` or `messages`, a provider without a model, and a misspelled field, with a suggestion.
- A request times out when its answer does not start within 10 minutes, when no data of the answer comes for 5 minutes, or after 1 hour in all. On a model connection, the [gateway's limits](/features/connections/models#the-model-gateway) apply instead. Rate limits, server errors, and network failures are retried; see [Reliability](/step-types/llm/reliability).

## Secrets in Messages

Dagu masks the values of declared secrets in every message before it sends the message to the provider. It also masks them in the saved session, together with the tokens of the step's connections, in the text of messages and in the arguments of tool calls.

The saved session keeps all other text, including the text of `files`. Keep sensitive data that the model does not need out of prompts, and limit who can open the run history.
