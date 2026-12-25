---
description: Get validated JSON from a chat.completion step with output_schema, and read each property as a step output.
---

# Structured Output

Set `output_schema` on the step, next to `with`, when later steps need values instead of prose:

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

The step writes one JSON line, `{"amount":12.5,"category":"refund"}`, and each property becomes `${steps.classify.outputs.<name>}`.

- **How the model answers**: it calls a `respond` tool whose parameters are the schema. A plain-text reply that is a JSON object is accepted too.
- **Validation**: properties the schema does not list are dropped, and the rest is validated. Referencing an unlisted name fails when the DAG loads.
- **Retries**: an answer that does not match gets one correction. If it still fails, the next entry of a [`model` list](/step-types/llm/reliability#model-fallback) is tried. When no model answers, the step fails with `the model gave no answer that matches output_schema`, and stderr shows each rejected answer.
- **Schema rules**: `type: object`, at least one property, and every `required` name listed under `properties`. Not allowed with `web_search` or a tool named `respond`.
- **Tools**: with `dags`, the tool DAGs are offered next to `respond`. Reaching `max_tool_iterations` without an answer counts as that model failing.
- **Streaming**: the answer is never streamed.

Validation checks the shape of the answer, not its truth. For extraction, leave a field out of `required` when the input may not contain it, or the model invents a value.

Claude models refuse a forced tool call while `thinking` is enabled, and Claude 5 models always. For those, Dagu offers `respond` without forcing it and relies on validation and the correction.
