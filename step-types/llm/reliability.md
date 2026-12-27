---
description: How chat.completion retries rate limits and provider errors, falls back to other models, and reruns with a step retry_policy, in the order each layer applies.
---

# Reliability

A request to a model can fail because of a rate limit, an overloaded provider, or a lost connection. A `chat.completion` step repeats such a request by itself. You can add other models that it tries next, and a `retry_policy` that runs the whole step again:

```mermaid
flowchart TD
  A[Request to the model] -- answer --> OK[Step succeeds]
  A -- temporary error --> B[Dagu repeats the request]
  B -- still failing --> D[Next model in the list]
  D -- all models failed --> E[Step retry_policy]
```

## Automatic Retries {#retries-and-availability}

Dagu repeats a failed request when the problem can pass by itself. You do not have to configure this. For each model, it works in two layers:

| Layer | Retries | Waits | Retries on |
|-------|---------|-------|------------|
| HTTP | Up to 3 after the first try | 1 s, 2 s, 4 s | Network errors, `429`, `500`, `502`, `503`, `504`, `529` |
| Request, around the HTTP layer | Up to 3 attempts | 1 s, 2 s | The same, an empty answer, and an OpenRouter error with a rate-limit or server code inside a `200` response |

- **Rate limits:** Dagu does not read `Retry-After` headers. If a rate limit lasts longer than about 25 seconds, the model fails. Dagu then tries the next model, or the step fails.
- **Permanent errors:** Dagu does not repeat a request after a missing or rejected key, an invalid request, an unknown model, or a request that is too long for the model.
- **Streamed answers:** Dagu does not repeat a request when a part of the answer is already in the log.
- **Slow answers:** Each request times out after 5 minutes.

## Try Another Model {#model-fallback}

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
- After any error, and the model's own retries, Dagu tries the next entry. When the last entry fails, the step fails with `all N models exhausted` and the last error.
- With a list, the answer is not streamed, so the log never mixes a partial answer of a failed model with the next answer.
- An entry with `provider` can leave out `api_key_name` and `base_url`. It then uses the ones that are set next to the list, or else the defaults of its provider. The step needs [the API key](/step-types/llm/providers#making-the-key-reachable) of every such provider.
- An entry with `connection` ignores both fields, and its key stays on the server.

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
- The provider bills each attempt again, and a step with [tools](/features/chat/tool-calling) can call them again. Keep `limit` low, or use only tools that are safe to run twice.
- Use `retry_policy`, not `repeat_policy`. `repeat_policy` reruns a step that succeeded.

## Agent DAGs {#agent-decisions}

In an [Agent DAG](/writing-workflows/agent), a model chooses the next step in every turn. Each turn is one request. The [automatic retries](#retries-and-availability) apply to it, and then the next entry of the `llm.model` list gets the request. These points differ from a `chat.completion` step:

- **Model:** The agent stays with the model that answered last. The next turn does not try the first entry again.
- **Request too long:** Dagu shortens the reports in the conversation and sends the request once more. Only then does the next model get it.
- **Empty answer:** Dagu does not retry it. It counts as a turn without an action.
- **All models failed:** The run fails, because the agent has no `retry_policy`. `dagu retry` starts the agent from the beginning, with an empty conversation and all tasks open.

Agent DAG Internals has the details: [When a Model Request Fails](/writing-workflows/agent-internals#decision-calls) and [Waiting and Retrying](/writing-workflows/agent-internals#durability-and-recovery).

## Related

- [LLM Steps](/step-types/llm/)
- [Providers & Endpoints](/step-types/llm/providers)
- [Automatic Retries](/writing-workflows/durable-execution)
