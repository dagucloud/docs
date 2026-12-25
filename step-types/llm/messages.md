---
description: Write prompts and system messages for chat.completion, continue a conversation across steps, and let a person reply.
---

# Messages and Sessions

A `chat.completion` step takes one `prompt`, or a list of `messages`. It can also continue the conversation of earlier steps, or wait for a person to reply.

## Messages and System Prompts

Use `messages` for an explicit conversation and `system` for the role:

```yaml
steps:
  - id: diagnose
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      system: Answer as a concise operations runbook author.
      messages:
        - role: user
          content: |
            Explain how to diagnose a saturated connection pool.
            Keep it under 80 words.
```

- Set `prompt` or `messages`. `prompt` becomes one `user` message and wins when both are set.
- Roles are `system`, `user`, and `assistant`. A `system` message in `messages` takes precedence over `system`.

::: warning Any other `with` field replaces the DAG-level `llm` block
When `with` sets any field besides `prompt` and `messages`, even only `system`, the step ignores the whole DAG-level `llm` block and must set its own `provider` and `model`. That is why this example sets them again. `llm.connection` is the exception: such a step still takes `llm.connection`, and `llm.model` with it, unless it sets `provider`, `connection`, or a `model` list. See [A DAG Default](/features/connections/models#a-dag-default).
:::

## Sessions

A chat step continues the conversation of the chat steps in its `depends` list:

```yaml
steps:
  - id: ask
    action: chat.completion
    with:
      prompt: What is 2+2?

  - id: follow_up
    depends: ask
    action: chat.completion
    with:
      prompt: Multiply that by 3.
```

- Each step saves its inherited messages, its own messages, and the answer with the run, together with the provider, model, and token usage.
- Histories from several dependencies are merged in `depends` order. Only the first system message is kept.
- A retry continues the saved session.
- When an [approval push-back](/writing-workflows/human-in-the-loop#push-back-context) or a [human-task change request](/writing-workflows/human-tasks#requesting-changes) reruns a chat step, Dagu restores the conversation and adds the feedback as the next user message.

## Chat Steps

`chat: true` makes the step wait for a person after each answer. The person's message is the next user message, and the step succeeds when the person ends the chat. `ask_user: true` instead gives the model the tool `ask_user`, and the step waits only when the model asks.

```yaml
steps:
  - id: draft
    action: chat.completion
    output: DRAFT
    with:
      provider: openai
      model: gpt-5
      prompt: Draft the release announcement for version 2.4.
      chat: true
```

A chat step keeps its messages as any `chat.completion` step does, so a later step that depends on it inherits them. A message is sent as written, and the stored message names its sender in `metadata.sentBy`. `chat` and `ask_user` are not valid in the DAG-level `llm` block, and a chat step cannot set `output_schema`. See [Chat Steps](/writing-workflows/chat-steps).
