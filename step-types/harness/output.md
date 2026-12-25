---
title: Use the Reply of a Coding Agent
description: Save the reply of a coding agent, validate it as JSON with output_schema, and pass it safely to later steps.
---

# Use the Reply

The reply is the step's stdout. Read it in later steps with `output:`, or save it as a run [artifact](/writing-workflows/artifacts#stream-output-to-artifacts) with `stdout: { artifact: review.md }`.

## Validated JSON {#structured-json-output}

When later steps need fields, put `output_schema` on the step. Dagu adds the schema to the prompt, so the prompt does not repeat it:

```yaml
working_dir: /srv/repos/app

steps:
  - id: analyze
    action: harness.run
    with:
      provider: claude
      prompt: Review the authentication code.
    output_schema:
      type: object
      additionalProperties: false
      required: [summary, risk]
      properties:
        summary: { type: string }
        risk: { type: string, enum: [low, medium, high] }

  - id: report
    depends: [analyze]
    action: log.write
    with:
      message: "Risk: ${analyze.output.risk}. ${analyze.output.summary}"
```

A code fence around the JSON is removed. When the reply does not match, Dagu runs the agent once more to rewrite it. That run gets the reply, the reason, and the schema, but not your prompt, so the agent does not repeat the task. The step's stderr says why the reply was rejected. The step fails when the second reply does not match either.

An agent that writes its own JSON form, for example with `args: ["--output-format", "json"]`, gets no schema and no second try. Its stdout must match `output_schema` as it is.

## Model Output in Shell Commands

A reply can hold any text the agent read. Pass it to a command through `env`, never inside the command text:

```yaml
working_dir: /srv/repos/app

steps:
  - id: summarize
    action: harness.run
    with:
      provider: opencode
      prompt: Summarize the open TODO comments.
    output: SUMMARY

  - id: save
    depends: [summarize]
    env:
      - SUMMARY_TEXT: ${SUMMARY}
    run: printf '%s\n' "$SUMMARY_TEXT" > summary.md
```

`dagu validate` warns when a `run:` command inserts a reply directly.
