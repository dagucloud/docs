---
description: Ask a model typed questions with decision.evaluate, get choice, score, and yes/no probability answers, and route the workflow on them.
---

# Decision

`action: decision.evaluate` asks a model typed questions about some material and returns structured answers: a choice from named options, a score on a scale, or the probability that the answer to a yes/no question is yes. Later steps route on those answers without parsing free text.

Use [`chat.completion`](/step-types/llm/) when you need generated text instead of a classification.

```mermaid
flowchart LR
  S["state + questions"] --> D["decision.evaluate<br/>one request"]
  D --> A["answers<br/>choice, score, noul"]
  A --> R{"router.route or<br/>preconditions"}
  R --> B1["billing step"]
  R --> B2["engineering step"]
```

## Basic Usage

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: classify
    action: decision.evaluate
    with:
      provider: openrouter
      model: typesafe/jev-1.13
      state: I was charged twice for order 1042. Please refund one charge.
      questions:
        department:
          type: choice
          instructions: Which department should handle this request?
          criteria:
            billing: Charges, refunds, and invoices
            engineering: Bugs and outages
            other: Anything else

  - id: announce
    depends: classify
    action: log.write
    with:
      message: "Routing to ${classify.output.answers.department.choice}"
```

All questions go in one request. Dagu captures the response automatically, so `announce` reads the answer by path with no `output` field. In the run, select the step and open **Output** to see `answers`, `model`, and `usage`:

![Run graph with a decision step, a router that took the billing branch, and the step's Output tab showing the answers](/decision-run-output.png)

## Question Types

Each question has a `type`, `instructions` that say what is asked, and `criteria` that depend on the type. The key of a question, such as `department`, is its ID. You read the answer under this name. `noul` is the type of a yes/no question.

```yaml
steps:
  - id: triage
    action: decision.evaluate
    with:
      provider: openrouter
      model: typesafe/jev-1.13
      state: The checkout page returns a 500 after the payment step.
      questions:
        department:
          type: choice
          instructions: Which department should handle this?
          criteria:
            billing: Charges and refunds
            engineering: Bugs and outages
        urgency:
          type: score
          instructions: How urgent is this?
          criteria: [Routine, Soon, Immediate]
        refund:
          type: noul
          instructions: Is the customer asking for a refund?
          criteria:
            "true": A refund is requested
            "false": No refund is requested
```

| Type | `criteria` | Answer fields |
| --- | --- | --- |
| `choice` | 2 to 255 named options, each a description or null | `choice`, `probabilities` for every option, `confidence` |
| `score` | 2 to 10 descriptions, from level 0 upward | `score`, `legend`, `probabilities`, `confidence` |
| `noul` | Optional. Descriptions for both `"true"` and `"false"` | `noul`: probability that the answer is yes |

Every answer also has `type`. Probabilities and confidence are numbers from 0 to 1. A `noul` answer of `0.95` means "very likely yes"; it is never a boolean. Quote the `"true"` and `"false"` keys, or YAML reads them as booleans.

## Read the Answers

A dependent step reads any field by path:

| Reference | Value |
| --- | --- |
| `${classify.output.answers.department.choice}` | `billing` |
| `${classify.output.answers.department.confidence}` | `0.93` |
| `${classify.output.answers.refund.noul}` | `0.97` |
| `${steps.classify.outputs.answers}` | The whole `answers` object as JSON |

`answers`, `model`, and `usage` are also named outputs. `${steps.<id>.outputs.<name>}` reads only a top-level name, so use the `${classify.output....}` form to reach a field inside an answer.

When you set `output`, `output_schema`, or `stdout.outputs` yourself, Dagu follows those fields and does not capture the answers automatically.

## Route on an Answer

Use the option names as [Router](/step-types/router) keys:

```yaml
steps:
  - id: classify
    action: decision.evaluate
    with:
      provider: openrouter
      model: typesafe/jev-1.13
      state: The checkout page returns a 500 after the payment step.
      questions:
        department:
          type: choice
          instructions: Which department should handle this?
          criteria:
            billing: Charges and refunds
            engineering: Bugs and outages

  - id: route
    depends: classify
    action: router.route
    with:
      value: ${classify.output.answers.department.choice}
      routes:
        billing: [handle_billing]
        engineering: [handle_engineering]

  - id: handle_billing
    run: echo "Billing queue"

  - id: handle_engineering
    run: echo "Engineering queue"
```

The `criteria` names and the route keys are the same list. If you rename an option, rename its route too: a value that matches no route runs no target, and that is not an error.

## Act on Confidence

Scores, probabilities, and confidence are numbers, so later steps can compare them with a limit. Handle confident cases automatically and leave the middle to a person:

```yaml
steps:
  - id: classify
    action: decision.evaluate
    with:
      provider: openrouter
      model: typesafe/jev-1.13
      state: Please refund my duplicate charge.
      questions:
        refund:
          type: noul
          instructions: Is the customer asking for a refund?

  - id: triage
    depends: classify
    action: router.route
    with:
      value: ${classify.output.answers.refund.noul}
      routes:
        "num:>=0.9": [auto_approve]
        "num:<=0.1": [auto_reject]

  - id: auto_approve
    run: echo "Refund approved"

  - id: auto_reject
    run: echo "Not a refund request"

  - id: human_review
    depends: classify
    preconditions:
      - condition: ${classify.output.answers.refund.noul}
        expected: "num:<0.9"
      - condition: ${classify.output.answers.refund.noul}
        expected: "num:>0.1"
    run: echo "Needs a human"
```

- One route cannot express "between 0.1 and 0.9", so `human_review` has two preconditions, which must both hold.
- Put the answer in `condition` and the limit in `expected`. After the comparison sign comes a number, or exactly one reference, as in `num:<${params.threshold}`. See [Compare Numbers](/writing-workflows/control-flow#numeric-comparison).
- A step that compares an answer needs `depends` on the decision step. Without it, the reference stays as text, and a numeric comparison on text fails the step.
- A router with `num:` routes fails when the value is not a number; see [Route on Numbers](/step-types/router#numeric-routes).

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `provider` | Yes | | `openrouter` or `typesafe`. |
| `model` | Yes | | Model ID, passed to the endpoint unchanged. |
| `state` | Yes | | The material the questions are about. String, object, or array. |
| `questions` | Yes | | Map of question ID to question. At least one. |
| `base_url` | No | Provider default | API root including its version prefix. HTTPS, or HTTP for localhost. |
| `api_key_name` | No | Provider default | Name of the environment variable that holds the key. |

References such as `${params.ticket}` resolve in `provider`, `model`, `base_url`, and the string values inside `state`, `instructions`, and `criteria`. The DAG-level `llm` block is not used. There is no streaming, model fallback, chat history, or tool calling.

### Providers

| Provider | Default base URL | Request path | Default key variable |
| --- | --- | --- | --- |
| `openrouter` | `https://openrouter.ai/api/alpha` | `/decisions` | `OPENROUTER_API_KEY` |
| `typesafe` | `https://api.typesafe.ai/v1` | `/systemone` | `TYPESAFE_API_KEY` |

The key is read from the workflow environment, including declared `secrets` and variables that [`env_passthrough`](/writing-workflows/environment-variables#host-variables) forwards. A variable exported only in your shell is not enough; see [Give a Step the API Key](/step-types/llm/providers#making-the-key-reachable). A missing key fails the step before any request with `no API key provided`.

## Output

- **Automatic capture**: the response JSON (`model`, `answers`, `usage`) is the step's output, and `answers`, `model`, and `usage` are named outputs.
- **Low confidence** is a successful result. Decide in the workflow what confidence is enough.
- **Size**: the raw response is limited by `max_output_size` (1 MiB by default). A larger response fails the step and publishes nothing.
- A failed attempt publishes no outputs. Each retry captures only its own response.

## Errors

- Missing required fields, an unknown provider, question type, or `with` field, invalid criteria, and invalid literal URLs fail validation. Values with references are checked after they resolve.
- At run time, the step fails on invalid JSON, a missing answer, an answer of the wrong type, invalid answer fields, exhausted HTTP retries, cancellation, or timeout. Validation errors never include the response content.
- An HTTP error fails the step with the status and the provider's reason, such as `decision request failed (HTTP 402): Insufficient credits`, on one line, cut to 200 characters, with declared secrets masked.
- The request has no deadline of its own. Set `timeout_sec` on the step for a bounded run.
