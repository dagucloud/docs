---
description: Choose a model provider for a chat.completion step, give the step its API key, share the settings between steps, and use a server with an OpenAI-compatible API.
---

# Providers & Endpoints

A provider is the service that runs the model, such as OpenAI or Anthropic, or a server in your own network. A step names it with `provider`, names the model with `model`, and usually needs an API key of the provider.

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

- **Other names:** `google` is the same as `gemini`. `zhipu`, `zhipuai`, and `glm` are the same as `zai`. `ollama`, `vllm`, and `llama` are the same as `local`.
- **Another variable:** To read the key from a variable with a different name, set `api_key_name` to this name. Do not write the key itself there.
- **A provider from a parameter:** `provider` can hold a reference, such as `${params.PROVIDER}`. Dagu checks its value when the step runs.
- **`typesafe`** is a provider of [`decision.evaluate`](/step-types/decision#providers) only. `chat.completion` rejects it.

## Give a Step the API Key {#making-the-key-reachable}

Declare the key as a secret in the DAG:

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY
```

This entry copies the variable `OPENROUTER_API_KEY` from the environment of Dagu into the run. Dagu reads it when the run starts, and masks its value in logs. A secret can also come from [another store](/writing-workflows/secrets).

It is not enough to export the variable in the shell that starts Dagu, because steps do not get the whole environment of Dagu. By default, they get only a fixed list, such as `PATH` and `HOME`, and names that start with `DAGU_`, `DAG_`, `LC_`, or `KUBERNETES_`.

- **`env` instead of `secrets`:** `- OPENROUTER_API_KEY: ${OPENROUTER_API_KEY}` under `env` of the DAG works too, but Dagu does not mask its value in logs.
- **`env_passthrough`:** This [server setting](/writing-workflows/environment-variables#host-variables) forwards variables to commands and to `decision.evaluate`. It is not enough for `chat.completion`, browser and computer steps, `xlsx.extract`, and [Agent DAGs](/writing-workflows/agent), which do not read their key from it.

### Keep the Key on the Server {#model-connections}

With a [model connection](/features/connections/models), the API key stays on the Dagu server, and the step does not get it. The step names the connection in place of `provider`, `base_url`, and `api_key_name`, and needs no `secrets` or `env` entry for the key:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Summarize the incident report.
```

## Share Settings Between Steps {#dag-level-defaults}

Put common settings in the `llm` block at the top of the DAG. A step then needs only its prompt:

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

::: warning A step with any other field ignores the block
The block applies only to a `chat.completion` step that has nothing but `prompt` or `messages` under `with`. With any other field there, even `system`, the step ignores the whole block. It must then set its own `provider` and `model`, or a `model` list with a provider in each entry.
:::

`llm.connection` is an exception. A step that sets no `provider`, `connection`, or `model` list still takes this connection, and `llm.model` with it. See [A DAG Default](/features/connections/models#a-dag-default).

## OpenAI-Compatible Endpoints

Many gateways, proxies, and hosted services have the same API as OpenAI. To use one, set `provider: openai` and the URL of the service in `base_url`:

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

- `base_url` is the root of the API with its version, such as `/v1`. Dagu adds `/chat/completions` to it, and ignores a slash at the end.
- `model` goes to the service unchanged.
- If the service needs no key, leave out `api_key_name`. Dagu then sends a key only if the step has one in the variable of the provider, here `OPENAI_API_KEY`.
- A service can support only a part of the API. Plain answers may work while streaming, tool calls, or token counts do not.

If Dagu has a provider for the service, use that one. It supports the reasoning, the web search, and the usage data of the service, which may be missing here.

For a server that needs no key, such as Ollama or vLLM, use `local`. See [Local Models](/step-types/llm/local-models).

## OpenRouter Provider Order

OpenRouter sends each request to one of several companies that run the model, its upstream providers. `provider_order` lists the ones to try first:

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

- The order applies to every request of the step. It also works for the decisions of an Agent DAG, and for the model of browser, computer, and xlsx steps.
- OpenRouter can still use providers outside the list, within the data policy of your account. If your account allows only endpoints with zero data retention, some models may need the list.
- When a step gives the model tools, Dagu also tells OpenRouter to use only endpoints that support them.
- In a [list of models](/step-types/llm/reliability#model-fallback), an entry can set its own `provider_order`, which replaces the shared one for that entry.
- `provider_order` with any other provider fails validation. This includes an entry of a list that would take over the shared order.

## When the Key Is Missing

A key is missing when its variable is unset or empty, or when it holds only a reference that Dagu could not replace, such as `${OPENROUTER_API_KEY}`. The step then fails before it sends a request:

```text
chat request failed: no API key provided: the variable OPENROUTER_API_KEY is unset or empty for this step; declare it under secrets in the DAG, since exporting it for the Dagu process is not enough
```

If the DAG declares the secret but the step does not list it, the error is `this step does not get the secret OPENROUTER_API_KEY; add it to the secrets of the step`. See [Limit a Secret to Some Steps](/writing-workflows/secrets#step-secrets).

A server that may need no key is different. Dagu sends it the request without a key:

| Server | `api_key_name` | Missing key |
|--------|----------------|-------------|
| The provider's own host | Set or not | Fails before any request |
| `base_url` on another host | Not set | Sends the request without a key |
| `base_url` on another host | Set | Fails before any request. The error adds `if the server needs no key, remove api_key_name`. |
| `local`, any `base_url` | Set or not | Sends the request without a key |

- When such a server answers `401`, the error has its answer and names the variable that would hold the key, if there is one.
- In a [list of models](/step-types/llm/reliability#model-fallback), Dagu tries the next entry.
- `decision.evaluate` always needs a key, whatever its `base_url`.

## Related

- [LLM Steps](/step-types/llm/)
- [Local Models](/step-types/llm/local-models)
- [Reasoning & Web Search](/step-types/llm/reasoning-web-search)
- [Secrets](/writing-workflows/secrets)
