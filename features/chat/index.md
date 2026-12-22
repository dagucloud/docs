---
description: Choose between chat.completion, tool calling, decision.evaluate, Agent DAGs, and harness.run when a workflow step needs a language model.
---

# Chat & LLM

A workflow step can use a language model in several shapes. This page picks the shape; [AI](/ai/) covers every AI surface, including AI clients that operate the server over MCP.

## Choose a Shape

| Goal | Use | Guide |
|---|---|---|
| Send a prompt or message list to a model and use the reply | `action: chat.completion` | [LLM Steps](/step-types/llm/) |
| Let the model call your DAGs as functions within one step | `with.dags` on `chat.completion` | [Tool Calling](/features/chat/tool-calling) |
| Talk with a model or a coding agent turn by turn inside a run | `with.chat: true` | [Chat Steps](/writing-workflows/chat-steps) |
| Let the model call the tools of MCP servers within one step | `with.mcp_servers` on `chat.completion` | [Call MCP Tools](/features/chat/tool-calling#call-mcp-tools) |
| Get typed answers to several questions about the same material | `action: decision.evaluate` | [Decision Steps](/step-types/decision) |
| Let a model pick which declared step runs next until goals are met | `type: agent` | [Agent DAGs](/writing-workflows/agent) |
| Run a coding agent CLI, such as Claude Code or Codex | `action: harness.run` | [Coding agents](/step-types/harness/) |

`chat.completion` calls the provider's API directly and returns text or a structured answer. `harness.run` starts an agent program that can read and edit files on its own. Use the first for classification, extraction, and summaries, and the second for work on a code base.

## Completion Guides

- [LLM Steps](/step-types/llm/): first completion, messages, structured output, files, sessions, and every field.
- [Providers & Endpoints](/step-types/llm/providers): credentials, shared `llm` defaults, and OpenAI-compatible endpoints.
- [Model Connections](/features/connections/models): a provider API key that Dagu holds and steps name.
- [Local Models](/step-types/llm/local-models): Ollama, vLLM, and LM Studio.
- [Reliability](/step-types/llm/reliability): request retries and model fallback.
- [Reasoning & Web Search](/step-types/llm/reasoning-web-search): provider reasoning and search options.
- [Agent DAGs & Completions](/step-types/llm/agent-completions): from one completion to a model-directed workflow.
