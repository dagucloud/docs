---
description: How chat.completion retries rate limits and provider errors, falls back to other models, and reruns with a step retry_policy, in the order each layer applies.
---

# Reliability

A model call can fail on a rate limit, an overloaded provider, or a dropped connection. `chat.completion` retries those failures itself, then tries the next model of a fallback list, then leaves the step to its `retry_policy`.

```mermaid
flowchart TD
  A[Request to the model] -- answer --> OK[Step succeeds]
  A -- transient error --> B[HTTP retries]
  B -- still failing --> C[Request retries]
  C -- still failing --> D[Next model in the list]
  D -- all models failed --> E[Step retry_policy]
```

## Model Fallback

Set `model` to a list to try another model or provider when one fails:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      model:
        - provider: openrouter
          name: deepseek/deepseek-v4
        - provider: anthropic
          name: claude-sonnet-5
      prompt: Summarize the incident report.
```

- Each entry needs `name`, and `provider` or a [model connection](/features/connections/models#model-fallback) in `connection`. It can set its own `temperature`, `max_tokens`, and `top_p`. An entry with `provider` can also set `base_url`, `api_key_name`, and, for `openrouter`, [`provider_order`](/step-types/llm/providers#openrouter-provider-order).
- Any error moves to the next entry, after that model's own retries. The step fails when the last entry fails, with `all N models exhausted` and the last error.
- Streaming is off when `model` is a list, so a partial answer from a failed model never mixes with the next one.
- An entry with `provider` and without its own `api_key_name` or `base_url` uses the shared one, or else its provider's default. Every such provider needs its key [reachable](/step-types/llm/providers#making-the-key-reachable). An entry with `connection` ignores both, and its key stays on the server.

## Retries and Availability

Two retry layers run for each model before fallback:

| Layer | Retries | Waits | Retries on |
|-------|---------|-------|------------|
| HTTP | Up to 3 after the first try | 1 s, 2 s, 4 s | Network errors, `429`, `500`, `502`, `503`, `504`, `529` |
| Request | Up to 3 attempts | 1 s, 2 s | The same, plus an empty answer and an OpenRouter error with a rate-limit or server code inside a `200` response |

- No layer retries a missing or rejected key, an invalid request, an unknown model, or a request too long for the model's context.
- `Retry-After` headers are not read. A rate limit that lasts longer than about 25 seconds reaches fallback or fails the step.
- A streamed answer that already printed text is not retried.
- Each request times out after 5 minutes.

## Rerun the Whole Step

Add a step-level [`retry_policy`](/writing-workflows/durable-execution#step-retry-policy) to run the step again after every model has failed:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      stream: false
      prompt: Summarize the incident report.
    retry_policy:
      limit: 2
      interval_sec: 30
      backoff: true
      max_interval_sec: 300
```

- `limit: 2` allows two retries after the first attempt.
- Leave out `exit_code`. HTTP status codes do not become step exit codes, so any failure is retried.
- `stream: false` keeps a failed attempt's partial text out of the log.
- Each attempt is billed again, and a step with [`dags`](/features/chat/tool-calling) may call its tools again. Make side-effecting tools idempotent or keep `limit` low.
- Use `retry_policy`, not `repeat_policy`. `repeat_policy` reruns a step that succeeded.

## Agent Decisions

An [Agent DAG](/writing-workflows/agent) sends one request to its model in every turn. The [retries](#retries-and-availability) of this page apply to it, and then the next entry of the `llm.model` list gets the request. These points differ from a `chat.completion` step:

- **Model:** The agent stays with the model that answered last. The next turn does not try the first entry again.
- **Request too long:** Dagu shortens the reports in the conversation and sends the request once more. Only then does the next model get it.
- **Empty answer:** Dagu does not retry it. It counts as a turn without an action.
- **All models failed:** The run fails, because the agent has no `retry_policy`. `dagu retry` starts the agent from the beginning, with an empty conversation and all tasks open.

Agent DAG Internals has the details: [When a Model Request Fails](/writing-workflows/agent-internals#decision-calls) and [Waiting and Retrying](/writing-workflows/agent-internals#durability-and-recovery).

## Related

- [LLM Steps](/step-types/llm/)
- [Providers & Endpoints](/step-types/llm/providers)
- [Durable Execution](/writing-workflows/durable-execution)
