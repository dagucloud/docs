---
description: Copyable chat.completion and decision.evaluate workflows for API-key setup, local models, typed extraction from files, sessions, reasoning, DAGs as tools, model fallback, and routing on confidence.
---

# Chat and LLM Examples

Complete workflows that call a model from a step. [LLM Completion](/step-types/llm/) explains `chat.completion`. For a model that chooses the steps, see [Agent DAG Examples](/writing-workflows/examples/agent). For a coding agent CLI as a step, see [Harness Run Examples](/writing-workflows/examples/harness-run).

::: info Requirements
Every example except [Use a Local Model](#endpoint-and-defaults-at-dag-level) calls OpenRouter and needs `OPENROUTER_API_KEY` in the environment of the Dagu process. Examples without a `secrets` block need the one from [the first example](#provider-setup-with-a-secret). To use another provider, see [Providers & Endpoints](/step-types/llm/providers).
:::

| Example | Field |
| --- | --- |
| [Ask a model and use the answer](#provider-setup-with-a-secret) | `secrets`, `llm`, `output` |
| [Use a local model](#endpoint-and-defaults-at-dag-level) | `provider: ollama` |
| [Extract invoice fields from a PDF](#typed-answer-as-step-outputs) | `files`, `output_schema` |
| [Continue a conversation](#multi-turn-session) | `depends` between chat steps |
| [Reason before answering](#extended-thinking) | `thinking` |
| [Let the model call a workflow](#workflows-as-tools) | `dags` |
| [Fall back to another model](#model-fallback) | `model` list |
| [Route on a typed decision](#route-on-a-typed-decision) | `decision.evaluate` |

## Ask a Model and Use the Answer {#provider-setup-with-a-secret}

Pass the API key to the run, ask a question, and use the answer in a shell step.

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash

steps:
  - id: ask
    action: chat.completion
    with:
      prompt: What is 2+2? Reply with only the number.
    output: ANSWER

  - id: use_answer
    depends: [ask]
    run: echo "The model said ${ANSWER}"
```

`secrets` copies the key from the Dagu process environment into the run and masks it in logs; an exported shell variable alone does not reach the step. The DAG-level `llm` block applies to every chat step whose `with` holds only `prompt` or `messages`. See [First Completion](/step-types/llm/#first-completion).

## Use a Local Model {#endpoint-and-defaults-at-dag-level}

Summarize text with a model served by Ollama on the Dagu host, with no API key. Requires Ollama with `llama3.2` pulled.

```yaml
llm:
  provider: ollama
  model: llama3.2
  system: Answer in plain English, in at most three sentences.
  temperature: 0.2

steps:
  - id: summarize
    action: chat.completion
    with:
      prompt: |
        Summarize this incident note:
        The nightly export failed at 02:10 because the disk was full.
        Old exports were deleted and the job was rerun at 03:00.
```

`ollama` is an alias of the `local` provider, which defaults to `http://localhost:11434/v1`. Set `base_url` for vLLM, llama.cpp, LM Studio, or a model server on another host. See [Local Models](/step-types/llm/local-models).

## Extract Invoice Fields From a PDF {#typed-answer-as-step-outputs}

Read an invoice and pass its number and total to the next step as typed values.

```yaml
working_dir: .

params:
  - name: invoice
    default: invoices/inv-1042.pdf

steps:
  - id: read_invoice
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: Give the invoice number and the total amount due.
      files: ${params.invoice}
    output_schema:
      type: object
      properties:
        number:
          type: string
        total:
          type: number
      required: [number, total]

  - id: record
    depends: [read_invoice]
    env:
      - NUMBER: ${steps.read_invoice.outputs.number}
      - TOTAL: ${steps.read_invoice.outputs.total}
    run: ./record-invoice.sh "$NUMBER" "$TOTAL"
```

The PDF's text goes to the model with the prompt. The answer is checked against `output_schema`, and each property becomes a step output. Passing them through `env` keeps model text out of the command line. `working_dir: .` resolves the invoice path and the script from the DAG file's folder. See [Structured Output](/step-types/llm/output) and [Files](/step-types/llm/files).

## Continue a Conversation {#multi-turn-session}

Draft release notes, then shorten the draft in a second step.

```yaml
steps:
  - id: draft
    action: chat.completion
    with:
      prompt: |
        Write release notes for these changes:
        - Fixed a time zone bug in the scheduler
        - Added CSV export to the reports page

  - id: shorten
    depends: [draft]
    action: chat.completion
    with:
      prompt: Shorten those notes to one sentence for a chat message.
```

A chat step continues the conversation of the chat steps in its `depends`, so "those notes" refers to the draft. See [Continue a Conversation in a Later Step](/step-types/llm/messages#sessions).

## Reason Before Answering {#extended-thinking}

Turn on the model's reasoning for a question that needs a few steps of thought.

```yaml
steps:
  - id: reason
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      thinking:
        enabled: true
        effort: low
      prompt: |
        A bat and a ball cost 1.10 in total. The bat costs 1.00 more
        than the ball. How much does the ball cost? Reply with only the amount.
```

`thinking` maps to each provider's reasoning setting. Raise `effort` for harder problems. See [Reasoning](/step-types/llm/reasoning-web-search#reasoning).

## Let the Model Call a Workflow {#workflows-as-tools}

Offer a DAG as a tool, so the model computes the answer instead of guessing it.

```yaml
steps:
  - id: ask
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: What is 1234 times 5678? Use the multiply tool, then reply with only the number.
      dags:
        - name: multiply

---
name: multiply
description: Multiply two integers.
params:
  - name: a
    type: integer
    required: true
  - name: b
    type: integer
    required: true

steps:
  - id: product
    run: expr "$a" \* "$b"
    output: PRODUCT
```

The DAG's `description` and `params` become the tool's description and argument schema. Each call is a child run, and its `PRODUCT` output goes back to the model. Setting `dags` replaces the DAG-level `llm` block, so the step names its own `provider` and `model`. See [Tool Calling](/features/chat/tool-calling).

In a command that a POSIX shell runs on the host or in a sandbox, [read each input as a quoted shell variable](/features/chat/tool-calling#keep-model-text-out-of-commands), as `"$a"` here. Dagu does not stop a shell from running the model's text as code. For SSH, containers, and other interpreters, see [Model Output in Shell Commands](/writing-workflows/quoting-and-escaping#model-output-in-shell-commands).

## Fall Back to Another Model {#model-fallback}

Try a second model when the first one fails after its retries.

```yaml
steps:
  - id: summarize
    action: chat.completion
    with:
      model:
        - provider: openrouter
          name: deepseek/deepseek-v4
        - provider: openrouter
          name: deepseek/deepseek-v4-flash
      prompt: Summarize the benefits of nightly backups in two sentences.
```

Each entry is tried after the previous one fails its own retries. The step fails only when every entry has failed. An entry can name another provider, whose key must also be reachable. See [Try Another Model](/step-types/llm/reliability#model-fallback).

## Route on a Typed Decision {#route-on-a-typed-decision}

Approve clear refund requests, reject clear non-requests, and send the rest to a person.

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
    depends: [classify]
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
    depends: [classify]
    preconditions:
      - condition: ${classify.output.answers.refund.noul}
        expected: "num:<0.9"
      - condition: ${classify.output.answers.refund.noul}
        expected: "num:>0.1"
    run: echo "Needs a human"
```

```mermaid
flowchart LR
    C["classify"] --> T{"probability of yes"}
    T -->|"0.9 or more"| A["auto_approve"]
    T -->|"0.1 or less"| R["auto_reject"]
    T -->|"between"| H["human_review"]
```

A `noul` answer is the probability that the answer is yes, from 0 to 1. A route takes one pattern, so the middle band is two preconditions on `human_review`. See [Act on Confidence](/step-types/decision#act-on-confidence).
