---
description: Let an LLM choose which steps to run with type agent. Steps become tools, tasks state the goals, and the run ends when every task is settled.
---

# Agent DAGs

An Agent DAG (`type: agent`) lists steps as a catalog of actions and `tasks` as goals. Each turn an LLM picks one or more actions, reads what happened, and picks again until every task is settled. Use it when the order depends on what earlier steps reveal; if you can draw the graph, use `type: graph`, which is cheaper and reproducible.

```mermaid
sequenceDiagram
    participant M as Model
    participant D as Dagu
    participant S as Steps
    loop Each turn, until no task is open
        D->>M: Tasks, rules, and reports so far
        M->>D: Tool calls: steps, set_task_status, or ask_user
        D->>S: Run the chosen steps
        S-->>D: Status, outputs, log tail
    end
```

## A First Agent DAG {#a-first-agent-dag}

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
  - name: report_time
    description: Report the current server time.
    run: date
  - name: report_user
    description: Report which user this workflow runs as.
    run: whoami

tasks:
  - name: reported
    description: Finished when both the time and the user have been reported.
```

```bash
dagu start hello-agent
```

The model runs both steps, in the order it prefers, and settles the task. The run's **Agent** tab shows the decisions:

```text
1  ▶ report_time   succeeded
2  ▶ report_user   succeeded
3  ✓ reported      task complete
```

- **Credentials.** A run takes only `DAGU_*`, `DAG_*`, `LC_*`, `KUBERNETES_*`, and a few system variables from your shell, so bind the provider key with `secrets`.
- **Providers.** `llm.provider` takes `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, or `local`. `base_url` points a provider at a proxy or an OpenAI-compatible server, and `api_key_name` reads the key from another variable. See [Providers & Endpoints](/step-types/llm/providers) and [Local Models](/step-types/llm/local-models).

### Model Fallback {#model-fallback}

An array in `llm.model` is an ordered fallback chain:

```yaml
llm:
  model:
    - provider: openrouter
      name: deepseek/deepseek-v4-flash
    - provider: anthropic
      name: claude-sonnet-4-5
```

When a model's request fails after its retries, the next entry answers. Failed requests do not use a turn, and each provider needs its own credential. See [Decision Calls](/writing-workflows/agent-internals#decision-calls) for the retry and fallback rules.

## The Loop {#the-loop}

- **Steps are tools.** Each step becomes one tool named after its `id` or `name`. Its `description` is all the model reads when it decides; a `dag.run` step without one uses the target workflow's description.
- **Two built-in tools.** `set_task_status` settles a task with a reason. `ask_user` puts a question to a person.
- **Batches.** A turn can call one action or several distinct, independent actions. A batch runs concurrently up to `max_active_steps` (`1` makes it serial), and the reports come back in the order the model called them.
- **Control calls stand alone.** `set_task_status` and `ask_user` must be the only call of a turn. A batch that mixes them in, repeats an action, or has an invalid call is rejected whole, and nothing starts.
- **No edges.** `depends` and `router` are not allowed. Every finished action counts as upstream of the next, so its outputs are in scope. Steps the agent never chose end `skipped`.

Actions in one batch resolve their variables before any of them starts, so they see outputs of earlier turns only. A failed member does not cancel its siblings.

## Tasks

`tasks` is the goal list and the stop condition. Each task needs a unique `name` and a `description`. Write the description as a completion test: "Finished when the PR URL has been produced" gives the model something to check; "open a PR" does not.

| Status | When | Run outcome |
| --- | --- | --- |
| `completed` | The criteria are met | |
| `skipped` | There turned out to be nothing to do | Still succeeds |
| `failed` | It cannot be achieved | Fails, naming the task |
| `open` | Later work invalidated an earlier decision | Back into the loop |

`skipped` lets the agent settle a moot task honestly. A description such as "Finished when leftover scratch files were deleted. Skip if the check shows there are none." lets it end the run successfully without running the delete.

## Parameterising the Instructions {#parameterising-the-instructions}

`llm.system` and each task `description` resolve variables, so one Agent DAG can take different work per run:

```yaml
type: agent

params:
  - TARGET: staging

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

llm:
  provider: openrouter
  model: deepseek/deepseek-v4-flash
  system: |
    Deploy to ${params.TARGET}. Never touch any other environment.

steps:
  - name: deploy
    description: Deploy to the target environment.
    run: echo "deploying to ${TARGET}"

tasks:
  - name: deployed
    description: Finished when the deploy to ${params.TARGET} succeeded.
```

```bash
dagu start release                      # deploys to staging
dagu start release -- TARGET=production # deploys to production
```

## Actions and Arguments {#actions-and-arguments}

A command step is a tool without arguments: the model chooses when it runs, never what it runs. A `dag.run` step advertises each parameter of the child that the step leaves open as a tool argument. A parameter the step sets in `params` is not advertised, so the model cannot change it.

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
  - name: check_vocabulary
    description: Grade the draft for AI word choice.
    action: dag.run
    with:
      dag: check
      params:
        aspect: vocabulary      # fixed: the model only picks `depth`

  - name: check_structure
    description: Grade the draft for sentence shape.
    action: dag.run
    with:
      dag: check
      params:
        aspect: structure

tasks:
  - name: graded
    description: Finished when the draft was graded for vocabulary and structure.

---
name: check
params:
  - name: aspect
    type: string
  - name: depth
    type: string
    default: normal

steps:
  - id: grade
    run: echo "grading ${params.aspect} at depth ${params.depth}"
```

Fix every value the model should not decide. A guessed or empty value starts a child run that does the wrong work and still succeeds. Each call is a real child run with its own run ID, logs, and history. The [catalog example](/writing-workflows/examples/agent#a-catalog-of-workflows) shows an agent calling one deploy tool twice with different arguments.

## What the Agent Sees {#what-the-agent-sees}

After an action runs, the agent reads a short report and nothing else: never the step's command, its environment, or other steps' state. A report has the step's status, then whichever of these apply:

| Line | When |
| --- | --- |
| `error:` | The step failed |
| `answer:` / `submitted:` | A human task was completed |
| `outputs:` | The step published outputs explicitly |
| `output:` | Nothing was published, but the step set `output:` |
| `child run:` | The step ran a sub-workflow |
| `log:` / `stderr:` | Otherwise: the last 40 lines of each |

```text
status: succeeded
outputs: {"verdict":"VERDICT: ISSUES (4)","aspect":"word choice"}
child run: check (succeeded)
```

Every report is sent again on later turns, so small reports keep a run cheap. [Agent DAG Internals](/writing-workflows/agent-internals#context-window) covers the size cap and how older reports are shortened.

### Reporting from a Sub-Workflow {#reporting-from-a-sub-workflow}

A `dag.run` action is reported from the child run, not from the step's stdout. By default the report lists every output variable the child's steps set, including ones the child uses only internally. To choose what crosses the boundary, end the child with `outputs.write`, or name declared step outputs in the child's [root `outputs`](/writing-workflows/yaml-specification#dag-outputs):

```yaml
# check.yaml
working_dir: .
steps:
  - id: load_standard
    run: cat standard.txt      # internal: never reported to the agent
    output: STANDARD

  - id: grade
    depends: [load_standard]
    action: chat.completion
    with: { prompt: "..." }
    output: FINDINGS

  - id: publish                # the report the agent reads
    depends: [grade]
    action: outputs.write
    with:
      values:
        verdict: ${FINDINGS}
```

Failed steps in the child are reported either way. See [Read Child Results](/writing-workflows/sub-dags#reading-child-results) for the same mechanism in ordinary workflows.

## Failure and Repetition {#failure-and-repetition}

A failed action does not abort the run. The failure is a report, and the agent can retry the action, try another, or settle a task as `failed`. An action can run again after it already ran, up to 5 times per run, which is what makes a review-and-redo cycle work.

The final status follows the steps as they ended. A failed action that later passed leaves the run `succeeded`; an action left failed while every task completed leaves it `partially succeeded`. The [recovery example](/writing-workflows/examples/agent#failure-is-an-observation) plays out a failed check, a fix, and a passing re-run.

## Waiting for a Person {#waiting-for-a-person}

When the agent runs an `action: human.task` step, the run reports `waiting` and the process exits, releasing its slot. Completing the task resumes the same run, and the answer is the agent's next report.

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
  - name: draft
    description: Draft the release notes.
    run: echo "v2.4.1 fixes the timezone bug"
    output: NOTES

  - id: approve
    name: approve
    description: Ask a person to approve the drafted notes.
    action: human.task
    with:
      prompt: Publish these release notes?
      form:
        type: object
        properties:
          approved: { type: boolean }
          feedback: { type: string }
        required: [approved]

  - name: publish
    description: Publish the approved notes.
    run: echo "published ${NOTES}"

tasks:
  - name: published
    description: >
      Finished when the notes were drafted, a person set approved=true, and
      the notes were published.
```

Answer in the UI or with the CLI; a running scheduler resumes the run:

```bash
dagu human-task complete release-notes --run-id <id> --step approve \
  --inputs-json '{"approved":true,"feedback":"ship it"}'
```

Human tasks are allowed only in the root run, so declare them on the Agent DAG, not in a child workflow.

## Asking a Person {#asking-a-person}

For a question nobody wrote down in advance, the agent calls `ask_user` with its own wording. The run waits as for a human task, and the reply is the next report:

```bash
dagu human-task complete <dag-name> --run-id <run-id> --step ask_user \
  --input answer="staging only, never production"
```

The answers so far are restated every turn, an exact repeat gets the earlier answer back, and a run may ask at most 5 questions. An agent running as a child cannot ask. The [asking example](/writing-workflows/examples/agent#asking-a-person) runs the whole cycle.

## Driving a Coding Agent {#driving-a-coding-agent}

An [`action: harness.run`](/step-types/harness/) step runs a coding agent CLI. Declared directly on the Agent DAG, it takes no arguments, so its prompt stays what the author wrote. To let the model write the instruction, put the harness in a child workflow and expose the prompt as a parameter:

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
  - name: write_slogan
    description: Have a coding agent write one slogan line. Tell it exactly what to write.
    action: dag.run
    with:
      dag: write-copy

  - id: review
    name: review
    description: Ask a person to approve the slogan.
    action: human.task
    with:
      prompt: Approve this slogan?
      form:
        type: object
        properties:
          approved: { type: boolean }
          feedback: { type: string }
        required: [approved]

tasks:
  - name: approved
    description: Finished when write_slogan produced a slogan and the reviewer set approved=true.

---
name: write-copy
params:
  - name: INSTRUCTION
    type: string
    description: What the coding agent should write, in full.

harness:
  provider: claude
  model: sonnet

steps:
  - id: work
    action: harness.run
    with:
      prompt: ${INSTRUCTION}
    output: RESULT

  - id: publish
    depends: [work]
    action: outputs.write
    with:
      values:
        slogan: ${RESULT}
```

- A rejected review resumes the run, and the agent calls `write_slogan` again with an instruction written against the feedback.
- `publish` keeps the report to one line; a coding agent writes a lot to stdout.
- Five rejections exhaust `write_slogan`, the per-action limit. Split the work across steps when a longer cycle is expected.
- The child needs its harness CLI installed. `harness.provider` also takes `codex`, `copilot`, `opencode`, and the other [harness providers](/step-types/harness/).

## Watching a Run {#watching-a-run}

The **Agent** tab of a run shows the decision timeline: one row per decision, with repeated actions numbered and durations in wall time.

![Decision timeline: a failed test run, the fix, the passing re-run, two completed tasks, and a sign-off waiting on a person](/agent-decision-timeline.png)

The **Tasks** tab shows each goal, its status, and the agent's reason. The **Chat** tab shows the saved conversation.

## Limits

| Field | Default | When hit |
| --- | --- | --- |
| `llm.max_tool_iterations` | 50 decisions | The run fails, naming the open tasks |
| `max_active_steps` | Unlimited | Extra actions of a batch wait for a slot |

Runs per action (5) and questions per run (5) are fixed. A model that answers without a tool call while tasks are open gets one reminder; a second such turn fails the run. [Agent DAG Internals](/writing-workflows/agent-internals#limits) lists every limit, including observation size and context aging.

## Related {#when-to-reach-for-an-agent-dag}

- [Agent DAG Examples](/writing-workflows/examples/agent): complete scenarios, and [when to reach for one](/writing-workflows/examples/agent#when-to-reach-for-an-agent-dag)
- [Agent DAG Internals](/writing-workflows/agent-internals): cost, limits, retries, and recovery
- [LLM Completion](/step-types/llm/): the `llm` block and providers
- [Human Tasks](/writing-workflows/human-tasks)
