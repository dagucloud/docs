---
description: Provider names, API key variables, and default endpoints for chat.completion, plus how the key reaches a step, custom endpoints, OpenRouter routing, and shared defaults.
---

# Providers & Endpoints

Pick a provider with `provider`, give the step its API key, and point it at another endpoint with `base_url` when needed. [`decision.evaluate`](/step-types/decision) needs its key in the step too; [Making the Key Reachable](#making-the-key-reachable) lists the differences.

## Providers and Credentials

| Provider | API key variable | Default `base_url` |
|----------|------------------|--------------------|
| `openai` | `OPENAI_API_KEY` | `https://api.openai.com/v1` |
| `anthropic` | `ANTHROPIC_API_KEY` | `https://api.anthropic.com` |
| `gemini` | `GOOGLE_API_KEY` | `https://generativelanguage.googleapis.com/v1beta` |
| `openrouter` | `OPENROUTER_API_KEY` | `https://openrouter.ai/api/v1` |
| `zai` | `ZAI_API_KEY` | `https://api.z.ai/api/paas/v4` |
| `opencode` | `OPENCODE_API_KEY` | `https://opencode.ai/zen/go/v1` |
| `local` | none | `http://localhost:11434/v1` |

- Aliases: `google` for `gemini`; `zhipu`, `zhipuai`, and `glm` for `zai`; `ollama`, `vllm`, and `llama` for `local`.
- `api_key_name` names a different environment variable to read the key from. It holds the variable's name, not the key.
- `provider` accepts a value reference, such as `${params.PROVIDER}`, checked when the step runs.
- `typesafe` is a [`decision.evaluate`](/step-types/decision#providers) provider only. `chat.completion` rejects it.

## Model Connections

A [model connection](/features/connections/models) keeps the API key on the Dagu server instead of in the step's environment. A `chat.completion` step names it with `connection`, in place of `provider`, `base_url`, and `api_key_name`:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Summarize the incident report.
```

The step then needs no `secrets` or `env` entry for the key. `llm.connection` sets a connection for every chat step of the DAG that sets no `provider`, `connection`, or `model` list; see [A DAG Default](/features/connections/models#a-dag-default).

## Making the Key Reachable

Steps do not inherit the whole environment of the Dagu process. By default they get a fixed list, such as `PATH` and `HOME`, and names that start with `DAGU_`, `DAG_`, `LC_`, or `KUBERNETES_`. An `OPENROUTER_API_KEY` exported in the shell that started Dagu does not reach the step, which then [fails before any request](#when-the-key-is-missing).

```mermaid
flowchart LR
  P[Dagu process environment] --> S[secrets]
  P --> E[env]
  S --> R[Step environment]
  E --> R
  R --> K[API key lookup]
```

Use a `secrets` entry. It reads the key when the run starts and masks it in logs:

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY
```

An `env` entry in the DAG, `- OPENROUTER_API_KEY: ${OPENROUTER_API_KEY}`, works too, but its value is not masked in logs.

[`env_passthrough`](/server-admin/operations#environment-variable-filtering) in the server configuration is not enough for `chat.completion`. It forwards a variable to commands and to `decision.evaluate`, but `chat.completion`, browser and computer steps, `xlsx.extract`, and [Agent DAGs](/writing-workflows/agent) do not read their key from it.

### When the Key Is Missing

A key is missing when its variable is unset or empty, or holds only a reference that nothing resolved, such as `${OPENROUTER_API_KEY}`. The step then fails before any request:

```text
chat request failed: no API key provided: the variable OPENROUTER_API_KEY is unset or empty for this step; declare it under secrets in the DAG, since exporting it for the Dagu process is not enough
```

A server that may need no key gets the request without one instead:

| Server | `api_key_name` | Missing key |
|--------|----------------|-------------|
| The provider's own host | Set or not | Fails before any request |
| `base_url` on another host | Not set | Sends the request without a key |
| `base_url` on another host | Set | Fails before any request. The error adds `if the server needs no key, remove api_key_name`. |
| `local`, any `base_url` | Set or not | Sends the request without a key |

- When a server answers `401` to a request without a key, the error has the server's answer and names the variable that would hold the key, if there is one.
- When the DAG declares the secret but the step does not list it, the error is `this step does not get the secret OPENROUTER_API_KEY; add it to the secrets of the step`. See [Limit a Secret to Some Steps](/writing-workflows/secrets#step-secrets).
- In a [`model` fallback list](/step-types/llm/reliability#model-fallback), the next entry is tried.
- `decision.evaluate` always needs a key, whatever its `base_url`.

In v2.31.1 and earlier, `chat.completion` sent the request anyway, and the provider answered `401`.

## OpenAI-Compatible Endpoints

Use a native provider when one exists. It knows the provider's reasoning, web search, and usage fields, which a generic endpoint may not return.

For a gateway, proxy, or hosted service that implements the OpenAI Chat Completions API, use `openai` with `base_url`:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      provider: openai
      model: vendor/model-name
      base_url: https://gateway.example.com/v1
      api_key_name: GATEWAY_API_KEY
      prompt: Summarize the incident report.
```

- `base_url` is the API root. Include the version prefix, such as `/v1`. Dagu drops a trailing slash and appends `/chat/completions`.
- `model` is passed to the endpoint unchanged.
- Compatibility varies. Plain completions may work while streaming, tool calls, or usage data do not.
- For an endpoint that needs no key, leave out `api_key_name`. The request then has no key, unless the step has one in the provider's own variable, here `OPENAI_API_KEY`.

For a server that needs no key, such as Ollama or vLLM, use `local`. See [Local Models](/step-types/llm/local-models).

## OpenRouter Provider Order

OpenRouter routes each request to one of the upstream providers that serve the model. `provider_order` lists the upstreams to try first:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      provider: openrouter
      model: openai/gpt-5
      provider_order: [azure/eu]
      prompt: Summarize the incident report.
```

- Dagu sends the list as OpenRouter's `provider.order` on every request of the step, including Agent DAG decisions and the model calls of browser, computer, and xlsx steps.
- OpenRouter may still fall back to upstreams outside the list, within the account's data policy. An account limited to zero-data-retention endpoints may need the list to reach some models.
- A request with tools, or a forced tool call, also sets `provider.require_parameters`, so OpenRouter picks only endpoints that support `tools` and `tool_choice`.
- An entry of a [`model` fallback list](/step-types/llm/reliability#model-fallback) can set its own `provider_order`, which replaces the shared one for that entry.
- Validation rejects `provider_order` for any provider other than `openrouter`, including a fallback entry that would inherit a shared list.

## DAG-Level Defaults

Put shared settings in the top-level `llm` block:

```yaml
llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash
  temperature: 0.2

steps:
  - id: summarize
    action: chat.completion
    with:
      prompt: Summarize today's run failures.
```

The block applies to every chat step whose `with` holds only `prompt` or `messages`. Any other `with` field replaces the whole block, so that step needs its own `provider` and `model`, or a `model` list with a provider on each entry. `llm.connection` is the exception: a step that sets no `provider`, `connection`, or `model` list still takes it, and `llm.model` with it. See [A DAG Default](/features/connections/models#a-dag-default).

## Related

- [LLM Completion](/step-types/llm/)
- [Local Models](/step-types/llm/local-models)
- [Reasoning & Web Search](/step-types/llm/reasoning-web-search)
- [Secrets](/writing-workflows/secrets)
