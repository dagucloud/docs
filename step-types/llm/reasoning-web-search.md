---
description: Turn on model reasoning with thinking and provider web search with web_search in chat.completion, and see how each provider maps effort levels and search options.
---

# Reasoning & Web Search

`thinking` lets the model reason before it answers, which helps with hard tasks such as plans and analysis. `web_search` lets it search the web, for questions about current facts. Both are fields of `chat.completion` and of the `llm` block of the DAG. Not every provider supports every option, as the tables below show.

The examples need the provider's API key in the step. See [Give a Step the API Key](/step-types/llm/providers#making-the-key-reachable).

## Reasoning

```yaml
steps:
  - id: plan_migration
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4
      thinking:
        enabled: true
        effort: high
      prompt: |
        Plan a zero-downtime migration from MySQL 5.7 to PostgreSQL 17
        for a 2 TB orders database. List the steps in order.
```

Reasoning tokens count as output tokens in [model usage](/step-types/llm/reference#model-usage), so a higher effort costs more.

| Field | Default | Description |
|-------|---------|-------------|
| `enabled` | `false` | Turn reasoning on. The other fields apply only when it is `true`. |
| `effort` | `medium` | `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, or `max`. |
| `budget_tokens` | - | Fixed reasoning token budget. Replaces `effort` for Anthropic and Gemini. |
| `include_in_output` | `false` | Accepted, but has no effect. |

### Provider Mapping

| Provider | What `thinking` sends |
|----------|-----------------------|
| `anthropic` | Adaptive thinking at the effort level. With `budget_tokens`, a fixed budget instead, for models that predate adaptive thinking. `temperature` and `top_p` are dropped. An unset `max_tokens` becomes 32768 with adaptive thinking. |
| `openai`, `opencode` | Reasoning effort. `max_tokens` is sent as `max_completion_tokens`, and `temperature` and `top_p` are dropped. `budget_tokens` is ignored. |
| `openrouter` | OpenRouter's `reasoning.effort`, plus `reasoning.max_tokens` from `budget_tokens`. |
| `gemini` | A thinking level on Gemini 3 and later; a token budget on Gemini 2.5. `budget_tokens` replaces either. |
| `zai` | Thinking on or off. `budget_tokens` is ignored. |
| `local` | Nothing. Reasoning settings are not sent. |

### Effort Levels

A provider without the requested level uses the nearest one it has, so one `effort` works across a [fallback list](/step-types/llm/reliability#model-fallback) that mixes providers:

| `effort` | Anthropic | OpenAI, OpenCode, OpenRouter | Gemini 3 | Gemini 2.5 budget | Z.AI |
|----------|-----------|------------------------------|----------|-------------------|------|
| `none` | thinking left out | `none` | `minimal` | 1024, or off on Flash | off |
| `minimal` | `low` | `minimal` | `minimal` | 1024 | on |
| `low` | `low` | `low` | `low` | 1024 | on |
| `medium` | `medium` | `medium` | `medium` | 4096 | on |
| `high` | `high` | `high` | `high` | 8192 | on |
| `xhigh` | `xhigh` | `xhigh` | `high` | 16384 | on |
| `max` | `max` | `xhigh` | `high` | 16384 | on |

- Gemini models that accept only some levels use the nearest one. Gemini 3 Pro, for example, takes only `low` and `high`.
- Gemini raises `maxOutputTokens` to the thinking budget plus 4096 when it is not already higher, so reasoning leaves room for the answer.
- Dagu usually forces a model to answer an [`output_schema`](/step-types/llm/output) through a tool. Claude models refuse this while they reason, and Claude 5 models always refuse it. For these models, through `anthropic` or `openrouter`, Dagu offers the tool without forcing it, and relies on the check of the answer.

## Web Search

```yaml
steps:
  - id: kernel_version
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      web_search:
        enabled: true
        max_uses: 3
      prompt: |
        What is the current stable version of the Linux kernel?
        Reply with only the version number.
```

| Provider | Search used | Options applied |
|----------|-------------|-----------------|
| `anthropic` | Anthropic's web search tool | All fields |
| `gemini` | Grounding with Google Search | `enabled` only |
| `openrouter` | OpenRouter's `web` plugin | `max_uses`, as the most results |
| Others | None | `web_search` is ignored |

| Field | Description |
|-------|-------------|
| `enabled` | Turn search on. |
| `max_uses` | Anthropic: most searches per request. OpenRouter: most results. |
| `allowed_domains` | Anthropic only. Search only these domains. |
| `blocked_domains` | Anthropic only. Never search these domains. |
| `user_location` | Anthropic only. Approximate `city`, `region`, `country`, and `timezone`, to localize results. |

Anthropic accepts `allowed_domains` or `blocked_domains`, not both.

## Errors and Limits

- `web_search` cannot be combined with `output_schema`. Search in one step and extract the values in the next.
- When a DAG offered in `dags` has the tool name `web_search`, provider search is off for that request. The model can still call the DAG.
- `effort` outside the listed values fails `dagu validate`.

## Related

- [LLM Steps](/step-types/llm/)
- [Providers & Endpoints](/step-types/llm/providers)
- [Reliability](/step-types/llm/reliability)
