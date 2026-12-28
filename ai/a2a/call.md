---
title: Call an A2A Agent From Another Server
description: Call a published A2A agent from a workflow on another Dagu server with a2a.send, poll the task, and read its outputs.
---

# Call From Another Server

A workflow on another Dagu server calls a [published agent](/ai/a2a/publish) with `a2a.send`, then polls with `a2a.get_task`.

The calling server needs [the caller's key](/ai/a2a/publish#_3-create-a-key-for-the-caller) as `A2A_TOKEN`. Set it in the environment of the calling Dagu process, or read it from another [secret provider](/writing-workflows/secrets).

```yaml
env:
  - A2A_URL: https://dagu.example.com/a2a/agents/default/summarize

secrets:
  - name: A2A_TOKEN
    provider: env
    key: A2A_TOKEN

steps:
  - id: send
    action: a2a.send
    with:
      agent_url: ${A2A_URL}
      message: one two three four
      headers:
        Authorization: Bearer ${A2A_TOKEN}
    output: SEND

  - id: wait
    depends: send
    action: a2a.get_task
    with:
      agent_url: ${A2A_URL}
      task_id: ${SEND.task_id}
      history_length: 0
      headers:
        Authorization: Bearer ${A2A_TOKEN}
    output: TASK
    repeat_policy:
      repeat: until
      condition: ${TASK.state}
      expected: "re:^(completed|failed|canceled|rejected)$"
      interval_sec: 2
      limit: 60
      on_limit: fail

  - id: result
    depends: wait
    action: js.run
    with:
      input: ${TASK}
      script: |
        if (input.state !== "completed") throw new Error("task ended as " + input.state);
        const outputs = (input.artifacts || []).find((a) => a.name === "outputs");
        if (!outputs) throw new Error("the task has no outputs");
        return outputs.parts[0].data;
    output: RESULT
```

- `a2a.send` sends text, so the publishing file needs `text_param`.
- The `wait` step fails if the task has not ended after 60 reads.
- The `result` step fails unless the task completed with an `outputs` artifact. Later steps read `${RESULT.summary}`.

[A2A steps](/step-types/a2a) explains each field, retries, and errors.
