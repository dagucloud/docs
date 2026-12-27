---
description: Write prompts and system messages for chat.completion, continue a conversation across steps, and let a person reply.
---

# Messages and Sessions

A `chat.completion` step takes one `prompt`, or a list of `messages`. It can also continue the conversation of earlier steps, or wait for a person to reply.

## Messages and System Prompts

Use `system` for general instructions, and `messages` for a conversation with several messages:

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

- Set `prompt` or `messages`. `prompt` becomes one `user` message. When both are set, only `prompt` counts.
- `role` is `system` for general instructions, `user` for the side that asks, or `assistant` for the model. A `system` message in `messages` replaces `system`.
- A step that sets `system`, or any other field besides `prompt` and `messages`, [ignores the `llm` block](/step-types/llm/providers#dag-level-defaults) of the DAG, except a `connection` there. Without one, it needs its own `provider` and `model`.

## Continue a Conversation in a Later Step {#sessions}

A `chat.completion` step continues the conversation of each `chat.completion` step in its `depends` list. Here, `follow_up` knows the first question and its answer:

```yaml
llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash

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

- With the run, Dagu saves the session of each step: the messages from earlier steps, its own messages, and the answer. It also saves the provider, the model, and the token usage.
- When `depends` lists several steps, their messages come in this order. The model gets only one system message: the one of the step itself, or else the first one of the earlier steps.
- A retry continues the saved session.
- When an [approval push-back](/writing-workflows/human-in-the-loop#push-back-context) or a [human-task change request](/writing-workflows/human-tasks#requesting-changes) reruns a `chat.completion` step, Dagu restores the conversation and adds the feedback as the next user message.

## Let a Person Reply {#chat-steps}

`chat: true` makes the step wait for a person after each answer. Such a step is called a [chat step](/writing-workflows/chat-steps). The person's message is the next user message, and the step succeeds when the person ends the chat. `ask_user: true` instead gives the model the tool `ask_user`, and the step waits only when the model asks.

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

- A later `chat.completion` step that depends on a chat step continues its conversation, as [above](#sessions).
- The model gets the message as the person wrote it. The saved message names its sender in `metadata.sentBy`.
- `chat` and `ask_user` are not valid in the `llm` block of the DAG.
- A step with `chat: true` or `ask_user: true` cannot set `output_schema`.
