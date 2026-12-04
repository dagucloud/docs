---
description: Choose between a chat.completion step in a fixed workflow and an Agent DAG whose model picks the steps, and combine both in one run.
---

# Agent DAGs & Completions

A model can do two jobs in a workflow. A `chat.completion` step writes content at a point you chose. An Agent DAG (`type: agent`) lets the model choose which steps run, and in what order, until its tasks are done. This page shows each and how to combine them.

| | `chat.completion` | Agent DAG |
|-|-------------------|-----------|
| Who orders the steps | You, with `depends` | The model, each turn |
| What the model produces | Text or typed values | Decisions: which step to run next |
| A failed step | Fails the run unless `retry_policy` or `continue_on` handles it | Becomes an observation; the model decides what to do |
| `depends` | Allowed | Not allowed |
| Use it when | The order is known | The next step depends on what earlier steps found |

The examples read `OPENROUTER_API_KEY` through `secrets`; see [Making the Key Reachable](/step-types/llm/providers#making-the-key-reachable).

## A Completion in a Fixed Order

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
    depends: ask
    run: echo "The model said ${ANSWER}"
```

The workflow decides the order and the retries. The model only writes the answer. [LLM Completion](/step-types/llm/) covers this shape.

## Let the Model Choose the Steps

Add `type: agent` and `tasks`. The steps become a catalog of tools, and each task states what must be true when the run ends:

```yaml
type: agent

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash

steps:
  - id: disk
    description: Show filesystem usage.
    run: df -h
  - id: load
    description: Show uptime and load average.
    run: uptime

tasks:
  - name: checked
    description: Finished when both disk and load have been checked.
```

- Each step is offered as a tool named after its `id`. The model reads only its `description`.
- Each turn the model runs one step or a batch of independent steps. `max_active_steps` bounds how many run at once.
- The model settles each task with the built-in `set_task_status` tool. The run ends when no task is open.
- The model chooses which commands run, never what they contain.

[Agent DAGs](/writing-workflows/agent) is the full reference.

## Write Text Inside the Loop

A `chat.completion` step can sit in the catalog. Every step that finished earlier counts as upstream, so the completion reads their `output` variables:

```yaml
type: agent

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash

steps:
  - id: disk
    description: Show filesystem usage.
    run: df -h
    output: DISK
  - id: load
    description: Show uptime and load average.
    run: uptime
    output: LOAD
  - id: processes
    description: List processes with CPU and memory usage.
    run: ps aux | head -20
  - id: summarize
    description: Write the health summary. Run last, after the checks.
    action: chat.completion
    with:
      prompt: |
        Summarize this machine's health in three sentences:
        ${DISK}
        ${LOAD}

tasks:
  - name: triage
    description: >
      Finished when the machine has been checked and a health summary
      has been written. Inspect processes only if disk or load looks
      unhealthy.
```

The `summarize` step sets only `prompt`, so it uses the DAG-level `llm` block, as the agent does.

When a task needs a person, the agent calls the built-in `ask_user` tool. It opens a human task, the run waits without holding a process, and the answer becomes the next observation. See [Asking a person](/writing-workflows/examples/agent#asking-a-person).

## A Model at Both Layers

The agent can start a sub-workflow with `dag.run`, and the sub-workflow can run its own completion. The agent fills the parameters the step leaves open from its task text.

```mermaid
flowchart LR
  A[Agent model] -->|"investigate(symptom)"| P
  subgraph C[Child run: investigate]
    P[probe] --> F[findings: chat.completion]
  end
  F -->|FINDINGS| A
```

```yaml
type: agent

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash

steps:
  - id: investigate
    description: Investigate a reported symptom and write findings.
    action: dag.run
    with:
      dag: investigate

tasks:
  - name: reported
    description: >
      Finished when the symptom "disk filling up" has been investigated
      and findings were written.

---
name: investigate
description: Probe the machine and write findings about a symptom.

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash

params:
  - name: symptom
    type: string

steps:
  - id: probe
    run: df -h
    output: EVIDENCE

  - id: findings
    depends: probe
    action: chat.completion
    with:
      prompt: |
        Symptom reported: ${params.symptom}

        Evidence:
        ${EVIDENCE}

        Write findings in two sentences.
    output: FINDINGS
```

- The `investigate` step sets no `symptom`, so `symptom` becomes an argument of the tool. The child run receives `symptom="disk filling up"`.
- Inside the child, the order is fixed again: `probe`, then `findings`.
- The agent observes the child's status and the output variables its steps declared, here `FINDINGS`.

[A catalog of workflows](/writing-workflows/examples/agent#a-catalog-of-workflows) shows this dispatch pattern on its own.

## Configuration

These fields go in the `llm` block at the root of an Agent DAG. The context fields are not valid on a step.

| Field | Default | Description |
|-------|---------|-------------|
| `max_tool_iterations` | `50` | Most decisions in one run. |
| `observation_max_bytes` | `524288` | Largest step result the agent sees. The step's own output and logs stay complete. `0` means no limit. |
| `max_context_tokens` | `200000` | Prompt size at which older observations are compacted. `0` turns compaction off. |
| `observation_keep_recent` | `20` | Recent observations kept whole during compaction. `0` turns compaction and overflow recovery off. |

`max_active_steps` at the DAG root bounds how many steps of a batch run at once. Each observation is resent on every later turn, so keep step output small.

## Errors and Limits

- An Agent DAG needs `llm`, at least one step, and at least one task. Each task needs a unique `name` and a non-empty `description`.
- Steps cannot set `depends` or `router`. The name `__agent__` is reserved.
- A failed step does not fail the run. The model sees the failure and decides what to do.
- `ask_user` works only in a root run, and a run can ask at most 5 questions.
- [Agent DAG Internals](/writing-workflows/agent-internals) covers the decision requests, overflow recovery, and durability.

## Related

- [LLM Completion](/step-types/llm/)
- [Agent DAGs](/writing-workflows/agent)
- [Agent DAG Examples](/writing-workflows/examples/agent)
- [Reliability](/step-types/llm/reliability#agent-decisions)
