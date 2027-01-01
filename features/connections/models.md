---
description: Keep a model provider's API key in a model connection, and name it from chat.completion, harness.run, and agent.run steps. Covers presets, shared keys, the model list, the model gateway, and the ai block.
---

# Model Connections

A model connection holds one model provider's API key. A step names the connection and a model, and the DAG, its files, and the step's environment hold no key:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Summarize the release notes.
```

Dagu adds the key to each model request in its model gateway, and removes it from every answer:

```mermaid
flowchart LR
    S["Step names the connection"] --> G["Model gateway"]
    K["Key, stored encrypted"] --> G
    G -->|"request with the key"| P["Provider"]
    P -->|"answer, key removed"| G
    G --> S

    style G stroke:#f59e0b,stroke-width:1.6px
    style P stroke:#22c55e,stroke-width:1.6px
```

| Step | Takes a model connection |
|---|---|
| [`chat.completion`](#use-in-chat-completion) | `with.connection`, a `model` list entry's `connection`, or `llm.connection` of the DAG |
| [`harness.run`](/step-types/harness/connections) with a CLI that has protocols in the [support table](/step-types/harness/reference#cli-support) | `connection` of the step or of a `fallback` entry |
| [`agent.run`](/step-types/harness/connections#agent-run) with such a CLI | The same, or `llm.connection` of the DAG |

::: warning Trust your DAG authors
A DAG author can run a step on the server that reads the encryption key, and with it the API key of every connection. Workers do not prevent this. To separate authors, use [separate Dagu servers](/features/connections/security#local-mode).
:::

Nothing else can use a model connection. `http.request`, `mcp.call`, mail, and a `secrets` entry with `provider: connection` refuse one, and token export is always off.

## Pick a Preset {#pick-a-preset}

A preset fills in one provider's API addresses and auth forms. Pick the provider whose key you have:

| Your key | Preset |
|---|---|
| Anthropic | `anthropic` |
| OpenAI | `openai` |
| Google Gemini API | `google-gemini` |
| Mistral, DeepSeek, xAI, Groq, OpenRouter, Z.ai, or Together AI | `mistral`, `deepseek`, `xai`, `groq`, `openrouter`, `zai`, or `together` |
| A local Ollama, vLLM, or LiteLLM server | `ollama`, `vllm`, or `litellm` |
| Any other provider | `custom` |

Providers offer their models through different APIs, which Dagu calls *protocols*. A preset can serve several of them. One connection then serves all of them with one key, and each step uses the one it needs:

| Protocol | API |
|---|---|
| `anthropic-messages` | Anthropic Messages |
| `openai-chat` | OpenAI Chat Completions |
| `openai-responses` | OpenAI Responses |
| `gemini-generate-content` | Google Gemini API |

[Presets](#presets) lists the defaults of each preset.

## Add a Model Connection

### From the UI {#from-the-web-ui}

1. Open **Connections** in the namespace that will own the connection, and click **New connection**.
2. Pick **Model API**.
3. Enter the name, and pick the **Preset**. It fills each protocol's base URL and auth form. Edit them, or clear a protocol the connection should not serve.
4. Under **Key**, pick **Own key** and paste the API key, or **No key** for a local model. An admin also sees **Shared key**; see [Shared Keys](#shared-keys).
5. Create the connection. It is **Connected** at once: the create does not check the key. It starts a read of the [model list](#the-model-list), and **Test** shows whether the key works.

The key field is a password field. The page clears it after each request and never shows the key again. With an own key, an `http` base URL shows a warning, since the key then crosses the network unencrypted.

A model field of the step editor offers the same dialog.

### From the CLI

```bash
dagu connection add model anthropic-main --namespace ops --preset anthropic --key-stdin < key.txt
```

Without `--key-stdin`, the command asks for the key without echo on a terminal. No flag takes the key as a value.

| Flag | Meaning |
|---|---|
| `--preset` | The provider's [preset](#presets), or `custom` |
| `--key-stdin` | Read the key from the first line of stdin |
| `--no-key` | Hold no key. Only for a local-model preset |
| `--base-url` | `PROTOCOL=URL`. Repeat it for each protocol |
| `--auth` | `PROTOCOL=x-api-key`, `PROTOCOL=x-goog-api-key`, or `PROTOCOL=bearer`. Repeat it for each protocol |
| `--allowed-model` | A model ID that requests may name. Repeat it for each. Without it, every model is allowed |
| `--namespace` | The [namespace](/web-ui/namespaces) that owns the connection. The default is `default` |

Once `--base-url` or `--auth` names a protocol, the connection serves only the protocols they name, each with the preset's default for what is not set.

```bash
dagu connection add model local --preset ollama --no-key
dagu connection add model gateway --preset custom \
  --base-url openai-chat=https://llm.example.com/v1 --auth openai-chat=bearer \
  --allowed-model gpt-5 --key-stdin < key.txt
```

`dagu connection providers` prints every preset with its protocols, base URLs, auth forms, and whether it has a models URL.

## Use in `chat.completion` {#use-in-chat-completion}

Name the connection in `with.connection`, with a `model` the provider knows:

```yaml
steps:
  - id: classify
    action: chat.completion
    with:
      connection: openai-team
      model: gpt-5
      prompt: Classify this ticket as bug, feature, or question.
```

- `connection` is a literal name. A reference such as `${CONN}` fails validation.
- A step with `connection` sets no `provider`, `base_url`, or `api_key_name`. The connection decides the request.
- `connection` names one model. With a `model` list, name the connection in each entry instead.
- The connection must exist in the run's namespace, as for every [connection](/features/connections/steps#checks-before-the-run). A run checks that before its first step.

### A DAG Default

`llm.connection` and `llm.model` give every chat step a default:

```yaml
llm:
  connection: anthropic-main
  model: claude-sonnet-4-6

steps:
  - id: summarize
    action: chat.completion
    with:
      prompt: Summarize today's run failures.

  - id: draft
    action: chat.completion
    with:
      system: Answer as the on-call engineer.
      prompt: Draft a status update.
```

- A chat step that sets no `provider`, `connection`, or `model` list takes `llm.connection`, even when its `with` sets other fields such as `system`.
- A step on a connection that sets no `model` takes `llm.model` when `llm.connection` names the same connection.
- `llm.connection` in the [base config](/server-admin/base-config) gives every DAG of its namespace a default connection. A DAG's own `llm` with `provider` or a `model` list replaces the inherited connection and its model, and one with `connection` replaces an inherited `provider`.

### Model Fallback

Entries of a `model` list may mix connections and providers:

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: summarize
    action: chat.completion
    with:
      model:
        - connection: anthropic-main
          name: claude-sonnet-4-6
        - provider: openrouter
          name: deepseek/deepseek-v4-flash
      prompt: Summarize the incident report.
```

An entry with `connection` sets `name`, and no `provider`, `base_url`, or `api_key_name`. A step-level `base_url` or `api_key_name` applies only to the entries with `provider`. A failed entry moves to the next one. See [Try Another Model](/step-types/llm/reliability#model-fallback).

## Use in `harness.run` {#use-in-harness-run}

Name the connection in `with.connection`, with a `model` the provider knows. The agent CLI uses the connection's key instead of its own login:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: codex
      connection: openai-team
      model: gpt-5.5
      effort: high
      prompt: Review the last commit and list concrete bugs.
```

Most built-in agent CLIs take a connection. [Model Connections for Coding Agents](/step-types/harness/connections) covers which CLIs, `effort`, and the limits.

## Which Protocol a Step Uses

A step uses the first protocol, in this order, that its connection serves:

| Step | Protocols, in order |
|---|---|
| `chat.completion` | `anthropic-messages`, `openai-chat` |
| `harness.run` | The CLI's protocols in the [support table](/step-types/harness/reference#cli-support), such as `openai-responses` for `codex` and `gemini-generate-content` for `gemini` |

A connection that serves none of the step's protocols fails the run before its first step with `protocol_mismatch`:

```text
chat.completion cannot use connection "codex-key": it serves openai-responses, and chat.completion needs anthropic-messages or openai-chat
```

The Connections page shows **Works with** for each model connection: the steps that can use it.

## Shared Keys

A shared key is one API key that connections in several namespaces use. Only an admin creates, rotates, shares, or deletes one.

1. On **Connections**, click **New connection**, pick **Model API**, and pick **Shared key**.
2. Set the preset, protocols, and key, as for an own key.
3. Under **Share with**, pick the namespaces, or **All namespaces, and each namespace created later**. Then click **Create and share**.

Share creates, in each picked namespace, a connection with the shared key's name. That connection holds no key: it takes the preset, protocols, and models URL from the shared key, and is **Connected** at once. A namespace that already has a connection of that name refuses the share, and the error names it. The key stays created, and the dialog offers **Share** again with another pick.

The **Shared keys** table of the Connections page lists each shared key, for admins only. A key's dialog shows where it is shared, and offers **Share**, **Rotate key**, and **Delete**. Delete refuses a key that connections still use, and names them.

- A rotation reaches every connection on the key from its next request.
- A connection on a shared key shows the key's name in place of its own key, and has no **Rotate key**. A manager of its namespace may set its allowed models, or remove it. The key and its other connections stay.
- A provider's 401 to the shared key marks every connection on it **Key rejected**, until an admin rotates the key.

## The Model List

Dagu reads the list of models from the provider. The editor suggests these models, and warns about a model that is not in the list. The list never blocks a save or a run.

Dagu updates the list:

- when you create the connection, rotate its key, or change one of its URLs
- when you click **Reload** or **Test** on the page of the connection, or run `dagu connection test`
- in the background, when someone uses a list that is older than 24 hours. [`ai.models_refresh_hours`](#configuration) changes this time

If an update fails, Dagu keeps the last list, and the page of the connection shows the error. A list holds up to 5,000 models. The page shows when a longer list was cut. A redirect, or an answer over 4 MiB, counts as a failed update. Connections on a [shared key](#shared-keys) share one list.

Connections of the presets `deepseek` and `zai` have no model list, and a `custom` connection has one only if you set its models URL. Without a model list, a connection has no **Reload** or **Test**, and `dagu connection test` refuses it.

`GET /api/v1/connections/{name}/models` returns the list, and `POST /api/v1/connections/{name}/models/reload` updates it.

## Rotate, Test, and Remove

A model connection's page shows its preset, when its key was set, each protocol's origin and auth, the allowed models, **Works with**, and the model list's count, read time, and last error. It offers:

| Action | CLI | Does |
|---|---|---|
| **Rotate key** | `dagu connection rotate NAME [--key-stdin]` | Replaces the key. The base URLs and auth forms stay. A connection marked **Key rejected** is connected again |
| **Reload**, **Test** | `dagu connection test NAME` | Reads the model list. Test fails without calling the provider while the key is rejected |
| **Remove** | `dagu connection remove NAME` | Deletes the connection, its key, and its model list |

`dagu connection reconnect` refuses a model connection, which signs in no account. A change of a base URL or the models URL needs the key again in the same request, so no one can send a stored key to a URL of their choosing. In the REST API, `PATCH /api/v1/connections/{name}` takes `protocols`, `modelsUrl`, `allowedModels`, and `key`.

### Key Rejected

When the provider answers 401 to a step's request with the stored key, or the Gemini API answers `API_KEY_INVALID`, the connection becomes `needs_reconnect`, which the UI shows as **Key rejected**. Every later request of a step fails at once with `reconnect_required`, without calling the provider. **Connection needs attention** is sent once, and points to **Rotate key**. A 401 to a model list read records an error and changes no status. A 403 changes no status.

## The Model Gateway

Dagu sends the model requests of a step through its model gateway, which adds the key. The gateway:

- sends requests only to the model API of the provider, and follows no redirect
- replaces the key with `*` in every answer, and also the path of a base URL, unless the path comes from the preset. It does not find a key in another form, such as base64
- refuses a model that is not in the allowed models of the connection. If the connection has allowed models, it also refuses the OpenRouter fields `models` and `fallbacks`, which can select another model

A change of the allowed models applies to a run on a worker from its next request, and to a run on the server from the next run.

### Failed Requests

When a request fails, the error of the step names the connection and the reason:

```text
connection "anthropic-main": key_rejected: the provider rejected the key; a manager can rotate it on the Connections page
```

| Reason | Cause | What to do |
|---|---|---|
| `key_rejected` | The provider did not accept the key | [Rotate the key](#rotate-test-and-remove) |
| `reconnect_required` | The provider rejected the key in an earlier request. Dagu does not send it again | [Rotate the key](#rotate-test-and-remove). An admin rotates a shared key |
| `model_not_allowed` | The model is not in the allowed models of the connection | Use an allowed model, or ask a manager to allow this one |
| `model_unknown` | The provider answered 404 for this model | Check the model ID |
| `rate_limited` | The provider answered 429 | Retry later, or run fewer steps at once |
| `key_missing` | The connection needs a key and has none | [Rotate the key](#rotate-test-and-remove) to set one |
| `connection_unavailable` | Dagu cannot read the connection or decrypt its key | Check that the server uses the encryption key that it had when you added the connection |
| `request_too_large`, `response_too_large` | The request or the answer exceeds a [limit](#gateway-limits) | Send or request less |
| `too_many_streams` | Too many requests are open at the same time | Run fewer steps at once |
| `provider_error` | The provider answered with another error status | See the message of the provider |
| `upstream_error`, `upstream_timeout` | Dagu could not reach the provider, the connection was lost, the provider sent a redirect, or the request took too long | Check the base URL, and the network of the Dagu host |

The log of the Dagu process also has a line `model relay request` for each request. It contains the result and the times, but no key, content, or model name.

### Gateway Limits

No setting changes these limits:

| Limit | Value |
|---|---|
| Size of a request | 16 MiB |
| Size of the headers of a request | 32 KiB |
| Size of an answer | 256 MiB |
| Open requests | 8 for each run, 128 for each Dagu process |
| Time to connect to the provider | 10 seconds |
| Pause of a step or its CLI in sending a request or reading an answer | 5 minutes |
| Time for one request | 1 hour |

Silence of the provider does not count: a model can think for many minutes before its answer starts, and within it. Dagu pings a silent HTTP/2 connection to the provider, and a lost connection fails the request with `upstream_error` or `upstream_timeout`. A provider that keeps its connection alive but never answers holds the request for the hour. A model request without a connection has the same hour. See [Reliability](/step-types/llm/reliability).

### On Workers

The key stays on the coordinator. A step on a worker sends its model requests to the coordinator, and the coordinator calls the provider.

- **Local models:** A base URL with `localhost`, such as the default of `ollama`, means the Dagu host. A run on a worker cannot use it and fails before its first step. Use a host name that the coordinator can reach.
- **Namespaces:** As on the server, a step uses the connections of the namespace of its run. A run of a [library](/server-admin/namespaces#library) DAG uses those of the namespace that calls it.
- **Old versions:** See [Errors on Workers](/features/connections/security#errors-on-workers).

## Require Connections

`ai.require_connections: true` in `config.yaml` makes model steps use a model connection:

```yaml
ai:
  require_connections: true
```

With it, these fail with `connection_required`, in `dagu validate`, in the editor's warnings, and at the start of a run:

- a `chat.completion` step, or a `model` list entry, on `provider` and its API key
- a `harness.run` step, or an entry of its `fallback`, that would use the CLI's own sign-in or a custom harness

```text
step "summarize": field 'llm.connection': connection_required: ai.require_connections is on, and the step would use the provider keys; set connection
```

A run uses the configuration of the process that runs it, so set the key on each worker too.

## Reference

### Presets {#presets}

| Preset | Protocol | Base URL | Auth | Reads the model list |
|---|---|---|---|---|
| `anthropic` | `anthropic-messages` | `https://api.anthropic.com` | `x-api-key` | Yes |
| `openai` | `openai-responses` | `https://api.openai.com/v1` | `bearer` | Yes |
| `openai` | `openai-chat` | `https://api.openai.com/v1` | `bearer` | No |
| `google-gemini` | `gemini-generate-content` | `https://generativelanguage.googleapis.com` | `x-goog-api-key` | No |
| `google-gemini` | `openai-chat` | `https://generativelanguage.googleapis.com/v1beta/openai` | `bearer` | Yes |
| `mistral` | `openai-chat` | `https://api.mistral.ai/v1` | `bearer` | Yes |
| `deepseek` | `openai-chat` | `https://api.deepseek.com` | `bearer` | No |
| `deepseek` | `anthropic-messages` | `https://api.deepseek.com/anthropic` | `x-api-key` | No |
| `xai` | `openai-chat` | `https://api.x.ai/v1` | `bearer` | Yes |
| `xai` | `openai-responses` | `https://api.x.ai/v1` | `bearer` | No |
| `groq` | `openai-chat` | `https://api.groq.com/openai/v1` | `bearer` | Yes |
| `openrouter` | `openai-chat` | `https://openrouter.ai/api/v1` | `bearer` | Yes |
| `openrouter` | `anthropic-messages` | `https://openrouter.ai/api` | `bearer` | No |
| `openrouter` | `openai-responses` | `https://openrouter.ai/api/v1` | `bearer` | No |
| `zai` | `openai-chat` | `https://api.z.ai/api/paas/v4` | `bearer` | No |
| `zai` | `anthropic-messages` | `https://api.z.ai/api/anthropic` | `bearer` | No |
| `together` | `openai-chat` | `https://api.together.ai/v1` | `bearer` | Yes |
| `ollama` | `openai-chat` | `http://localhost:11434/v1` | `bearer` | Yes |
| `ollama` | `anthropic-messages` | `http://localhost:11434` | `bearer` | No |
| `ollama` | `openai-responses` | `http://localhost:11434/v1` | `bearer` | No |
| `vllm` | `openai-chat` | Set by you, such as `http://<host>:8000/v1` | `bearer` | Yes |
| `vllm` | `anthropic-messages` | Set by you | `x-api-key` | No |
| `litellm` | `openai-chat` | Set by you, such as `http://<host>:4000/v1` | `bearer` | Yes |
| `litellm` | `anthropic-messages` | Set by you | `x-api-key` | No |
| `custom` | Any you set | Set by you | Set by you | With a models URL |

- You may change a base URL or an auth form, and remove a protocol. You cannot add a protocol the preset lacks. Use `custom` for any other provider.
- `ollama`, `vllm`, and `litellm` are local-model presets. They accept `http` and no key. `custom` accepts `http` too. Any other base URL is HTTPS. No base URL holds a user name, query, or fragment.
- A `custom` connection reads its model list from the models URL you give it, with the protocol whose auth the read uses. In the UI, it is **Models URL** in the dialog. Without one, it has no model list.
- Dagu reads the model list below the base URL of the protocol with **Yes**, such as `<base URL>/models`. If you remove that protocol, the connection has no model list.

### Configuration {#configuration}

The `ai` block is read from `config.yaml` only. No environment variable sets it.

| Key | Type | Default | Description |
|---|---|---|---|
| `ai.models_refresh_hours` | int | `24` | Age of a model list after which a reader starts a new read in the background, `0` to `720`. `0` reads a list only on a create, a change, or a Reload |
| `ai.models_timeout_sec` | int | `20` | Time limit of one model list read, all pages together, `1` to `300`. Above `20`, `dagu connection test` can exceed its own limit of 30 seconds |
| `ai.require_connections` | bool | `false` | See [Require Connections](#require-connections) |

- A wrong type or a value out of range stops the process at start, and the error names the key, the range, and the value.
- An unknown key in the block is logged as a warning and ignored.
- `dagu config --values` prints each key with its value and source, `file` or `default`.

### Errors {#errors}

| Error | When |
|---|---|
| `a model on connection "x" takes no provider, base_url, or api_key_name; the connection decides the request` | `dagu validate`: `connection` beside one of those keys |
| `connection "x" cannot be combined with a model list; set one model, or name a connection in each model entry` | `dagu validate`: `connection` beside a `model` list, own or from `llm` |
| `connection "x" needs a model: set model, or set llm.model in the DAG beside llm.connection: x` | `dagu validate`: no model for the connection |
| `connection works only on a chat.completion step` | `dagu validate`: `connection` in the `llm` block of another step type |
| `protocol_mismatch` | Before the first step: the connection serves none of the step's protocols |
| `connection_required` | `ai.require_connections` is on, and the step would use a provider key or a CLI's own sign-in |
| A reason of [The Model Gateway](#the-model-gateway) | At run time |

## Related Pages

- [Connections](/features/connections/): names, namespaces, roles, and notifications.
- [LLM Completion](/step-types/llm/): every `chat.completion` field.
- [Model Connections for Coding Agents](/step-types/harness/connections): which agent CLIs take a connection, and how.
- [Security and Workers](/features/connections/security): what connections protect, and runs on workers.
