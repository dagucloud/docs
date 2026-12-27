---
description: Get validated JSON from a chat.completion step with output_schema, and read each property as a step output.
---

# Structured Output

With `output_schema`, the model answers with a JSON object in a shape that you define, and each field becomes an output of the step. Use it when later steps need values, such as a category or an amount, instead of text.

`output_schema` is a JSON Schema. It stands next to `with`:

```yaml
steps:
  - id: classify
    action: chat.completion
    with:
      prompt: |
        Classify this customer note and extract the amount:
        I was charged twice, please refund the extra 12.50 EUR.
    output_schema:
      type: object
      properties:
        category:
          type: string
          enum: [refund, complaint, question]
        amount:
          type: number
      required: [category]

  - id: record
    depends: classify
    env:
      - CATEGORY: ${steps.classify.outputs.category}
      - AMOUNT: ${steps.classify.outputs.amount}
    run: echo "$CATEGORY $AMOUNT"
```

The step writes one line of JSON to its stdout, such as `{"amount":12.5,"category":"refund"}`. The answer is never streamed.

Dagu checks the shape of the answer, but cannot check whether it is true. When the text may not contain a value, leave its field out of `required`. Otherwise, the model can invent one.

## Rules for the Schema

- The top level has `type: object` and at least one entry in `properties`.
- Every name in `required` is also in `properties`.
- The step cannot use `web_search`, and none of its [tools](/features/chat/tool-calling) can have the name `respond`.

Dagu removes every field that `properties` does not list from the answer. When a later step refers to such a field, `dagu validate` prints a warning.

## When the Answer Does Not Match

1. Dagu tells the model what is wrong, and asks it once more.
2. If the second answer does not match either, Dagu asks the next model of the [`model` list](/step-types/llm/reliability#model-fallback).
3. If no model gives a usable answer, the step fails with `the model gave no answer that matches output_schema`.

The stderr of the step shows each rejected answer.

## Use It With Tools

The model answers by calling a tool with the name `respond`, which Dagu adds to the request. Dagu also accepts an answer in text, if it is a JSON object. When the step has other [tools](/features/chat/tool-calling), the model can call them first. If it reaches `max_tool_iterations` without an answer, this model has failed, and Dagu asks the next one.
