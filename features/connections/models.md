---
description: Keep a model provider's API key in a model connection, and name it from chat.completion, agent.run, and harness.run steps. Covers presets, shared keys, the model list, the gateway, and the ai block.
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
| [`agent.run`](/step-types/agent-run#choose-the-model) with a CLI that has protocols in the [support table](/step-types/harness/#cli-support) | `with.connection`, or `llm.connection` of the DAG. The step requires one. |
| [`harness.run`](/step-types/harness/connections) with a CLI that has protocols in the [support table](/step-types/harness/#cli-support) | `connection` of the step or of a `fallback` entry |

A model connection serves no other consumer. `http.request`, `mcp.call`, mail, and a `secrets` entry with `provider: connection` refuse one, and token export is always off.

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

A preset can serve several protocols, the API forms a step speaks. One connection serves all of them with one key, and each step uses the one it needs:

| Protocol | API |
|---|---|
| `anthropic-messages` | Anthropic Messages |
| `openai-chat` | OpenAI Chat Completions |
| `openai-responses` | OpenAI Responses |
| `gemini-generate-content` | Google Gemini API |

[Presets](#presets) lists the defaults of each preset.

## Add a Model Connection

### From the UI {#from-the-web-ui}

1. Open **Connections** in the workspace that will own the connection, and click **New connection**.
2. Pick **Model API**.
3. Enter the name, and pick the **Preset**. It fills each protocol's base URL and auth form. Edit them, or clear a protocol the connection should not serve.
4. Under **Key**, pick **Own key** and paste the API key, or **No key** for a local model. An admin also sees **Shared key**; see [Shared Keys](#shared-keys).
5. Create the connection. It is **Connected** at once: the create does not check the key. It starts a read of the [model list](#the-model-list), and **Test** shows whether the key works.

The key field is a password field. The page clears it after each request and never shows the key again. With an own key, an `http` base URL shows a warning, since the key then crosses the network unencrypted.

A model field of the step editor offers the same dialog.

### From the CLI

```bash
dagu connection add model anthropic-main --workspace ops --preset anthropic --key-stdin < key.txt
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
| `--workspace` | The workspace that owns the connection. The default is `global` |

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
- The connection must exist in the run's workspace, as for every [connection](/features/connections/steps#checks-before-the-run). A run checks that before its first step.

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
- `llm.connection` in the [base config](/server-admin/base-config) gives every DAG a default connection. A DAG's own `llm` with `provider` or a `model` list replaces the inherited connection and its model, and one with `connection` replaces an inherited `provider`.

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

An entry with `connection` sets `name`, and no `provider`, `base_url`, or `api_key_name`. A step-level `base_url` or `api_key_name` applies only to the entries with `provider`. A failed entry moves to the next one, as [Model Fallback](/step-types/llm/reliability#model-fallback) describes.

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

13 of the 17 built-in CLIs take a connection. [Model Connections in `harness.run`](/step-types/harness/connections) covers which CLIs, `effort`, and the limits.

## Which Protocol a Step Uses

A step uses the first protocol, in this order, that its connection serves:

| Step | Protocols, in order |
|---|---|
| `chat.completion` | `anthropic-messages`, `openai-chat` |
| `agent.run`, `harness.run` | The CLI's protocols in the [support table](/step-types/harness/#cli-support), such as `openai-responses` for `codex` and `gemini-generate-content` for `gemini` |

A connection that serves none of the step's protocols fails the run before its first step with `protocol_mismatch`:

```text
chat.completion cannot use connection "codex-key": it serves openai-responses, and chat.completion needs anthropic-messages or openai-chat
```

The Connections page shows **Works with** for each model connection: the steps that can use it.

## Shared Keys

A shared key is one API key that connections in several workspaces use. Only an admin creates, rotates, shares, or deletes one.

1. On **Connections**, click **New connection**, pick **Model API**, and pick **Shared key**.
2. Set the preset, protocols, and key, as for an own key.
3. Under **Share with**, pick the workspaces, then click **Create and share**.

Share creates, in each picked workspace, a connection with the shared key's name. That connection holds no key: it takes the preset, protocols, and models URL from the shared key, and is **Connected** at once. A workspace that already has a connection of that name refuses the share, and the error names it. The key stays created, and the dialog offers **Share** again with another pick.

The **Shared keys** table of the Connections page lists each shared key, for admins only. A key's dialog shows where it is shared, and offers **Share**, **Rotate key**, and **Delete**. Delete refuses a key that connections still use, and names them.

- A rotation reaches every connection on the key from its next request.
- A connection on a shared key shows the key's name in place of its own key, and has no **Rotate key**. A manager of its workspace may set its allowed models, or remove it. The key and its other connections stay.
- A provider's 401 to the shared key marks every connection on it **Key rejected**, until an admin rotates the key.

## The Model List

Dagu keeps a list of the provider's models for each connection with a models URL, and one per shared key, which its connections share. It holds each model's ID, and, for `anthropic-messages`, its display name and effort levels. The step editor suggests these models and warns about a model the list lacks. The list never blocks a save or a run.

| Read | When |
|---|---|
| Create, rotation, or a change of a base URL or models URL | Starts a read and answers without waiting |
| **Reload** on the connection page | Reads now and waits for the result |
| **Test**, or `dagu connection test` | Reads now and reports the result |
| A reader finds the list older than `ai.models_refresh_hours` | Starts one read in the background and uses the list it has |

- No timer reads lists. A failed read keeps the last good list and records the error, with the provider's status and never its response body.
- A read follows no redirect, reads at most 4 MiB, and keeps the first 5,000 IDs. A list cut there is marked truncated.
- `ai.models_timeout_sec` limits one read. **Reload** and **Test** answer within that time plus 5 seconds. A value above 20 can make `dagu connection test` exceed its 30-second timeout.
- A connection without a model list has no **Reload** or **Test**, and `dagu connection test` refuses it.

`GET /api/v1/connections/{name}/models` returns the list, and `POST /api/v1/connections/{name}/models/reload` reads it now.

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

The gateway runs in the process of a local run, and in the coordinator for a step on a worker. For each request of a step, it:

- forwards only the model API operations of the step's protocol, to the connection's base URL, and follows no redirect
- drops the step's own `x-api-key`, `x-goog-api-key`, `authorization`, and `proxy-authorization` headers and `key` query parameter, and adds the key in the connection's auth form
- refuses a request whose `model` is not in a non-empty allowed models list, and, with such a list, a request with OpenRouter's `models` or `fallbacks` field, which can select another model
- replaces the key, and the parts of the base URLs past their origin, with `*` in every answer, streamed answers included

A refusal, or a provider's answer that gives a reason, writes one line to the step's stderr. The step's error starts with the connection and the reason:

```text
connection "anthropic-main": key_rejected: the provider rejected the key; a manager can rotate it on the Connections page
```

| Reason | Cause |
|---|---|
| `key_rejected` | The provider answered 401, or the Gemini API answered `API_KEY_INVALID`. See [Key Rejected](#key-rejected) |
| `reconnect_required` | The connection is **Key rejected**, or its shared key is |
| `model_not_allowed` | The request's model is not in the connection's allowed models |
| `model_unknown` | The provider answered 404 to a request that names a model |
| `rate_limited` | The provider answered 429 |
| `key_missing` | The connection has the `api_key` grant and no key |
| `connection_unavailable` | The process cannot read the connection or decrypt its key |
| `request_too_large`, `response_too_large` | A request or an answer is over its limit |
| `too_many_streams` | A run or the process has its most open requests |
| `provider_error` | The provider answered another status of 400 or more |
| `upstream_error`, `upstream_timeout` | The connection to the provider failed, the provider redirected, or a timeout ended the request |

The gateway's limits are fixed in this release:

| Limit | Value |
|---|---|
| Request body | 16 MiB |
| Answer | 256 MiB |
| Request headers | 32 KiB |
| Open requests | 8 per run, 128 per process or coordinator |
| Connect to the provider | 10 seconds |
| Wait for the answer's first byte | 600 seconds |
| No byte moves | 300 seconds |
| One request | 3,600 seconds |

A chat step on a connection has no 5-minute request timeout: these limits apply instead.

A local run reads the allowed models when it starts, so a change applies from the next run. Each request writes one line to the process log with the message `model relay request`: the run, DAG, step, connection, route, status or reason, bytes, and times. It never holds the key, a body, a header value, or a model name.

### On Workers

A step on a worker sends each model request to the coordinator, which holds the key and calls the provider. The worker never gets the key or a base URL.

- The coordinator dispatches a DAG that uses a model connection only to a worker of v2.29.0 or later. A worker under an older coordinator fails such a run before its first step with `relay_unavailable`.
- A loopback base URL, such as the `ollama` default, names the Dagu host. A run on a worker fails admission with such a connection.

A step that runs on the server as Dagu's OS user can read the encryption key, so a connection hides its key from DAG authors only on a worker set up as [Local Mode](/features/connections/security#local-mode) describes.

## Require Connections

`ai.require_connections: true` in `config.yaml` makes model steps use a model connection:

```yaml
ai:
  require_connections: true
```

With it, these fail with `connection_required`, in `dagu validate`, in the editor's warnings, and at the start of a run:

- a `chat.completion` step, or a `model` list entry, on `provider` and its API key
- a `harness.run` attempt on the CLI's own sign-in, or of a custom harness
- an `agent.run` step of a CLI that runs on its own sign-in, such as `amp`

```text
step "summarize": field 'llm.connection': connection_required: ai.require_connections is on, and the step would use the provider keys; set connection
```

A run uses the configuration of the process that runs it, so set the key on each worker too.

## Reference

### Presets {#presets}

A preset fills the defaults of one provider. One connection serves every protocol of its preset with one key.

| Preset | Protocol | Base URL | Auth | Model list |
|---|---|---|---|---|
| `anthropic` | `anthropic-messages` | `https://api.anthropic.com` | `x-api-key` | Yes |
| `openai` | `openai-responses` | `https://api.openai.com/v1` | `bearer` | Yes |
| | `openai-chat` | `https://api.openai.com/v1` | `bearer` | |
| `google-gemini` | `gemini-generate-content` | `https://generativelanguage.googleapis.com` | `x-goog-api-key` | |
| | `openai-chat` | `https://generativelanguage.googleapis.com/v1beta/openai` | `bearer` | Yes |
| `mistral` | `openai-chat` | `https://api.mistral.ai/v1` | `bearer` | Yes |
| `deepseek` | `openai-chat` | `https://api.deepseek.com` | `bearer` | No |
| | `anthropic-messages` | `https://api.deepseek.com/anthropic` | `x-api-key` | |
| `xai` | `openai-chat` | `https://api.x.ai/v1` | `bearer` | Yes |
| | `openai-responses` | `https://api.x.ai/v1` | `bearer` | |
| `groq` | `openai-chat` | `https://api.groq.com/openai/v1` | `bearer` | Yes |
| `openrouter` | `openai-chat` | `https://openrouter.ai/api/v1` | `bearer` | Yes |
| | `anthropic-messages` | `https://openrouter.ai/api` | `bearer` | |
| | `openai-responses` | `https://openrouter.ai/api/v1` | `bearer` | |
| `zai` | `openai-chat` | `https://api.z.ai/api/paas/v4` | `bearer` | No |
| | `anthropic-messages` | `https://api.z.ai/api/anthropic` | `bearer` | |
| `together` | `openai-chat` | `https://api.together.ai/v1` | `bearer` | Yes |
| `ollama` | `openai-chat` | `http://localhost:11434/v1` | `bearer` | Yes |
| | `anthropic-messages` | `http://localhost:11434` | `bearer` | |
| | `openai-responses` | `http://localhost:11434/v1` | `bearer` | |
| `vllm` | `openai-chat` | Set by you, such as `http://<host>:8000/v1` | `bearer` | Yes |
| | `anthropic-messages` | Set by you | `x-api-key` | |
| `litellm` | `openai-chat` | Set by you, such as `http://<host>:4000/v1` | `bearer` | Yes |
| | `anthropic-messages` | Set by you | `x-api-key` | |
| `custom` | Any you set | Set by you | Set by you | With a models URL |

- You may change a base URL or an auth form, and remove a protocol. You cannot add a protocol the preset lacks. Use `custom` for any other provider.
- `ollama`, `vllm`, and `litellm` are local-model presets. They accept `http` and no key. `custom` accepts `http` too. Any other base URL is HTTPS. No base URL holds a user name, query, or fragment.
- A `custom` connection reads its model list from the models URL you give it, with the protocol whose auth the read uses. In the UI, it is **Models URL** in the dialog. Without one, it has no model list.
- A preset reads its model list through the protocol of its model list row, below that protocol's base URL, such as `<base URL>/models`. A connection that removes that protocol has no model list.

### Configuration {#configuration}

The `ai` block is read from `config.yaml` only. No environment variable sets it.

| Key | Type | Default | Description |
|---|---|---|---|
| `ai.models_refresh_hours` | int | `24` | Age of a model list after which a reader starts a new read in the background, `0` to `720`. `0` reads a list only on a create, a change, or a Reload |
| `ai.models_timeout_sec` | int | `20` | Time limit of one model list read, all pages together, `1` to `300` |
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

## Related

- [Connections](/features/connections/): names, workspaces, roles, and notifications.
- [LLM Completion](/step-types/llm/): every `chat.completion` field.
- [Model Connections in `harness.run`](/step-types/harness/connections): which agent CLIs take a connection, and how.
- [Security and Workers](/features/connections/security): what connections protect, and runs on workers.
