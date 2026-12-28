---
description: Call a model from a workflow step with chat.completion, and find the page for typed output, files, sessions, tools, and providers.
---

# LLM Steps (`chat.completion`)

`action: chat.completion` sends a prompt to a model and writes the answer to the step's stdout. Use it to summarize, classify, extract values, or draft text inside a workflow whose order you define.

```mermaid
flowchart LR
  P[prompt or messages] --> M[Model]
  F[files] --> M
  H[Conversation of earlier steps] --> M
  M --> O[stdout]
  M --> S[Step outputs<br/>with output_schema]
```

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

- **`secrets`** copies the key from the Dagu process environment into the run and masks it in logs. An exported shell variable alone does not reach the step; see [Give a Step the API Key](/step-types/llm/providers#making-the-key-reachable).
- **`llm`** at the top sets the provider and the model for the `chat.completion` steps of the DAG. It applies only to a step that has nothing but `prompt` or `messages` under `with`. See [Share Settings Between Steps](/step-types/llm/providers#dag-level-defaults).
- **`output: ANSWER`** captures the answer for later steps. For a long answer, [stream stdout to an artifact](/writing-workflows/artifacts#stream-output-to-artifacts) instead.

## What You Can Add

| You want to | See |
| --- | --- |
| Set a role, or continue an earlier conversation | [Messages and Sessions](/step-types/llm/messages) |
| Get typed values that later steps can read | [Structured Output](/step-types/llm/output) |
| Give the model documents or images | [Files](/step-types/llm/files) |
| Let the model call your DAGs or MCP servers | [Tool Calling](/features/chat/tool-calling) |
| Give the model instructions for a job | [Skills](/features/skills/) |
| Choose a provider, or set shared defaults | [Providers & Endpoints](/step-types/llm/providers) |
| Keep the API key on the Dagu server | [Model Connections](/features/connections/models) |
| Run a model on your own hardware | [Local Models](/step-types/llm/local-models) |
| Let the model reason, or search the web | [Reasoning & Web Search](/step-types/llm/reasoning-web-search) |
| Try another model when one fails | [Reliability](/step-types/llm/reliability) |
| Look up fields, usage records, or limits | [Reference](/step-types/llm/reference) |

## Other Ways to Use a Model

| You want | Use |
| --- | --- |
| A coding agent, such as Claude Code or Codex, as a step | [`harness.run`](/step-types/harness/) |
| A choice from a fixed list, with a confidence score | [`decision.evaluate`](/step-types/decision) |
| A model that chooses which steps run | [Agent DAG](/writing-workflows/agent) |
| An AI client that operates Dagu | [MCP server](/mcp/) |

For complete workflows, see [AI Examples](/writing-workflows/examples/ai).
