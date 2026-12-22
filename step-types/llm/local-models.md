---
description: Run chat.completion against Ollama, llama.cpp, vLLM, or LM Studio through their OpenAI-compatible API with the local provider, and fix common base URL errors.
---

# Local Models

`provider: local` sends `chat.completion` requests to a model server on your own hardware, such as Ollama, llama.cpp, vLLM, or LM Studio, through its OpenAI-compatible API. It needs no API key.

Use it to keep prompts on your network or to avoid per-token costs. For a hosted gateway that requires a key, use `openai` with `base_url`; see [OpenAI-Compatible Endpoints](/step-types/llm/providers#openai-compatible-endpoints).

## Basic Usage

With Ollama on the same machine as Dagu, `base_url` can be left out:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      provider: ollama
      model: llama3.2
      prompt: Summarize this repository in one paragraph.
    output: SUMMARY
```

`ollama`, `vllm`, and `llama` are aliases for `local`. The default `base_url` is `http://localhost:11434/v1`, Ollama's OpenAI-compatible root. `model` must match a model the server has, such as a tag from `ollama list`.

## Set the Base URL

`base_url` is the API root that ends in `/v1`. Dagu appends `/chat/completions`.

| `base_url` | Result |
|------------|--------|
| empty | Ollama on the Dagu host |
| `http://localhost:11434/v1` | Ollama |
| `http://localhost:8080/v1` | llama.cpp `llama-server` on its default port |
| `http://localhost:11434/api/generate` | Wrong: an Ollama native endpoint |
| `http://localhost:11434/v1/chat/completions` | Wrong: a full endpoint; the path is doubled |

`localhost` is the machine or container that runs the step, not the browser. When Dagu runs in Docker, in Kubernetes, or on a [distributed worker](/server-admin/distributed/), the model server must be reachable from there.

## llama.cpp

`llama-server` serves the model it was started with:

```sh
llama-server -m ./model.gguf --port 8080
```

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      provider: llama
      model: model
      base_url: http://localhost:8080/v1
      prompt: Summarize this repository in one paragraph.
```

The server lists the model name it serves at `/v1/models`; use that as `model`.

## Servers That Need a Key

The provider sends an `Authorization: Bearer` header only when it has a key. Name the variable that holds it with `api_key_name`:

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      provider: vllm
      model: meta-llama/Llama-3.1-8B-Instruct
      base_url: http://gpu-box.internal:8000/v1
      api_key_name: VLLM_API_KEY
      prompt: Summarize this repository in one paragraph.
```

The variable must reach the step; see [Making the Key Reachable](/step-types/llm/providers#making-the-key-reachable). If it does not, the request goes out without a key, and when the server answers `401`, the error names the variable.

## What the Local Provider Sends

| Feature | Behavior |
|---------|----------|
| Messages, `temperature`, `max_tokens`, `top_p` | Sent in OpenAI form |
| Streaming | Sent with `stream_options.include_usage`, so the server reports token usage |
| [Tool calling](/features/chat/tool-calling), `output_schema` | Sent as OpenAI tools. Works when the server and model support function calling. |
| Images from `files` | Sent as `image_url` parts. Works when the model accepts images. |
| `thinking`, `web_search` | Not sent |

## Errors and Limits

- **`404`**: `base_url` is wrong. Use the `/v1` root, not `/api/generate` or a full `/chat/completions` URL.
- **`model not found`**: `model` does not match a model the server has. Names must match exactly.
- **Connection refused**: no server listens at `base_url` from where the step runs. Check the host, port, and network of the step.
- Provider-specific options, such as Ollama's native `think` setting, cannot be set.

## Related

- [Providers & Endpoints](/step-types/llm/providers)
- [LLM Completion](/step-types/llm/)
- [Ollama OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility)
- [llama.cpp server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server)
