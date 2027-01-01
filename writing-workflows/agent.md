---
description: Let an LLM choose which steps to run with type agent. Steps become tools, tasks state the goals, and the run ends when every task is settled.
---

# Agent DAGs

An Agent DAG (`type: agent`) is a workflow in which an LLM decides which step runs next. You list the steps that it can run, which are its **actions**, and the goals that it has to reach, which are its **tasks**. In each turn, the model picks one or more actions and reads what happened. The run ends when the model has decided the outcome of every task.

Use an Agent DAG when the order of the steps depends on what earlier steps find. When you know the order in advance, use an ordinary workflow with `depends`: it runs the same way every time and costs no tokens for the choice.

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

The model runs both steps, in the order it prefers, and then marks the task as completed. The run's **Agent** tab shows the decisions:

```text
1  ▶ report_time   succeeded
2  ▶ report_user   succeeded
3  ✓ reported      task complete
```

- **API key.** A run gets only [a few variables](/writing-workflows/environment-variables#host-variables) from your shell, so name the key of the provider under `secrets`.
- **Providers.** `llm.provider` takes `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, or `local`. `base_url` points a provider at a proxy or an OpenAI-compatible server, and `api_key_name` reads the key from another variable. See [Providers & Endpoints](/step-types/llm/providers) and [Local Models](/step-types/llm/local-models).

## How the Agent Works {#the-loop}

Each step is a tool that the model can call. The model sees the `id` or `name` of the step and its `description`, and never the command. So write a `description` that says what the step does and when to use it. A `dag.run` step without one uses the description of the workflow that it calls.

Dagu adds two tools of its own: `set_task_status` records the outcome of a task with a reason, and `ask_user` [asks a person](#asking-a-person).

- **Order.** The agent chooses the order, so `depends` and `router.route` are not allowed.
- **Outputs.** An action can read the outputs of every action that finished in an earlier turn.
- **Several actions in one turn.** The model can run different actions at the same time when none needs the result of another. `max_active_steps` limits how many run at once; `1` runs them one after another. When one fails, the others go on. The reports come back in the order in which the model called the actions.
- **Rejected turns.** `set_task_status` and `ask_user` must be the only call of their turn. When a turn mixes them with actions, repeats an action, or has an invalid call, Dagu rejects the whole turn, and nothing starts.
- **Unused steps.** A step that the agent never ran ends `skipped`.

## Tasks

`tasks` lists the goals. The run goes on until no task is open. Each task needs a unique `name` and a `description`. Write the description as a test that the model can check, such as "Finished when the PR URL has been produced", and not as an order, such as "open a PR".

The model gives each task one of these statuses:

| Status | When | Effect on the run |
| --- | --- | --- |
| `completed` | The goal is reached | The run can succeed |
| `skipped` | There turned out to be nothing to do | The run can succeed |
| `failed` | The goal cannot be reached | The run fails, and its error names the task |
| `open` | Later work undid an earlier decision | The agent goes on with the task |

Say in the description when a task can be skipped, such as "Finished when leftover scratch files were deleted. Skip if the check shows there are none." The run then succeeds without the delete.

## Let the Model Choose Parameters {#actions-and-arguments}

The model decides when a command step runs, but it cannot change the command. With a `dag.run` step, it can also choose values: it fills in each parameter of the child DAG that the step does not set in `params`. It never sees a parameter that the step sets, and cannot change it.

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
    run: echo "grading $aspect at depth $depth"
```

- Set every parameter that the model should not decide. A guessed or empty value starts a child run that does the wrong work and still succeeds.
- In the child, read a value that the model chose from a quoted variable, such as `"$depth"`. With `${params.depth}` in `run`, the value becomes a part of the command, so the model could run code with it.

Each call is a real child run with its own run ID, logs, and history. The [catalog example](/writing-workflows/examples/agent#a-catalog-of-workflows) shows an agent calling one deploy tool twice with different arguments.

## Use Parameters in the Instructions {#parameterising-the-instructions}

`llm.system`, which holds your instructions for the model, and the `description` of a task can contain references. So one Agent DAG can do different work in each run:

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

## What the Agent Sees {#what-the-agent-sees}

After an action runs, the agent gets a short report. It does not see the command of the step, its environment, or the state of other steps. The report starts with the status of the step. These lines follow when they apply:

| Line | When |
| --- | --- |
| `error:` | The step failed |
| `answer:` / `submitted:`, `answered by:` | A person answered a question or completed a human task |
| `outputs:` | The step published [outputs](/writing-workflows/outputs) |
| `output:` | The step published nothing, but it has the key `output:` |
| `child run:` | The step ran another workflow |
| `log:` / `stderr:` | The step did not run another workflow. Each shows the last 40 lines. |

```text
status: succeeded
outputs: {"verdict":"VERDICT: ISSUES (4)","aspect":"word choice"}
child run: check (succeeded)
```

Every report is sent again on later turns, so small reports keep a run cheap. [Agent DAG Internals](/writing-workflows/agent-internals#context-window) covers the size cap and how older reports are shortened.

### Reporting from a Sub-Workflow {#reporting-from-a-sub-workflow}

The report of a `dag.run` action comes from the child run, not from the stdout of the step. By default, it lists every output variable that a step of the child sets, also those that only the child needs. To choose what the agent gets, end the child with `outputs.write`, or name declared step outputs in the child's [root `outputs`](/writing-workflows/yaml-specification#dag-outputs):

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

The report always names the failed steps of the child. See [Read Child Results](/writing-workflows/sub-dags#reading-child-results) for the same mechanism in ordinary workflows.

## Failure and Repetition {#failure-and-repetition}

A failed action does not end the run. The agent reads the error, and can then run the action again, try another one, or mark a task as `failed`. Each action can run up to 5 times in a run, also after it succeeded, so the agent can redo work after a review.

For the status of the run, only the last run of each action counts. When an action failed first and passed later, the run can still end `succeeded`. When an action ended failed although every task was completed, the run ends `partially_succeeded`. The [recovery example](/writing-workflows/examples/agent#failure-is-an-observation) plays out a failed check, a fix, and a passing re-run.

## Waiting for a Person {#waiting-for-a-person}

When the agent runs an `action: human.task` step, the run gets the status `waiting` and its process ends, so it does not occupy a worker. When a person completes the task, the same run goes on, and the agent gets the answer as its next report.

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

Put human tasks in the Agent DAG itself. A workflow that another one calls cannot contain them.

### Approvals and Chats {#approvals-and-chats}

An action also waits for a person when it has an [`approval`](/writing-workflows/approval), when it is a [chat step](/writing-workflows/chat-steps), or when it called a workflow whose run waits. The agent gets the report only when the action is done:

| What the person does | What happens |
| --- | --- |
| Approves, or ends the chat | The agent gets the report and continues. |
| Pushes back an approval | The action runs again with the feedback and the same inputs from the agent, and then waits again. |
| Sends a message to a chat | The next turn of the chat runs, and the action waits again. |
| Acts on a step of the called workflow | That workflow continues. |
| Rejects an approval | The run ends `rejected`. |

Work that a person sends back does not count toward the 5 runs of an action.

## Asking a Person {#asking-a-person}

The agent can also ask a question of its own, with the tool `ask_user`. The run waits as for a human task, and the agent gets the reply as its next report:

```bash
dagu human-task complete <dag-name> --run-id <run-id> --step ask_user \
  --input answer="staging only, never production"
```

The agent sees all earlier answers in every turn, and gets the earlier answer when it repeats a question word for word. It can ask at most 5 questions in a run. An Agent DAG that another workflow calls cannot ask. The [asking example](/writing-workflows/examples/agent#asking-a-person) runs the whole cycle.

## Driving a Coding Agent {#driving-a-coding-agent}

An [`action: harness.run`](/step-types/harness/) step runs a coding agent CLI. In the Agent DAG itself, its prompt stays as you wrote it. To let the model write the prompt, put the `harness.run` step in a child workflow that takes the prompt as a parameter:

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

- When the reviewer does not approve, the run goes on, and the agent calls `write_slogan` again with an instruction that takes the feedback into account.
- `publish` keeps the report to one line, because a coding agent can print a lot.
- `write_slogan` can run 5 times, like every action. When you expect more rounds, split the work across several steps.
- The coding agent CLI must be installed where the child runs. `harness.provider` also takes `codex`, `copilot`, `opencode`, and the other [harness providers](/step-types/harness/).

## Fallback Models {#model-fallback}

`llm.model` can be a list. When the first model fails, the next one takes over:

```yaml
llm:
  model:
    - provider: openrouter
      name: deepseek/deepseek-v4-flash
    - provider: anthropic
      name: claude-sonnet-4-5
```

Dagu first retries the request. A failed request does not count as a turn. Each provider needs its own API key. See [When a Model Request Fails](/writing-workflows/agent-internals#decision-calls) for the retry and fallback rules.

## Watching a Run {#watching-a-run}

The **Agent** tab of a run shows the decision timeline: one row per decision, with repeated actions numbered and durations in wall time.

![Decision timeline: a failed test run, the fix, the passing re-run, two completed tasks, and a sign-off waiting on a person](/agent-decision-timeline.png)

The **Tasks** tab shows each goal, its status, and the agent's reason. The **Chat** tab shows the saved conversation.

## Limits

A run has at most 50 turns by default. When a task is still open after the last one, the run fails and names the open tasks. Change the limit with `llm.max_tool_iterations`. [Agent DAG Internals](/writing-workflows/agent-internals#limits) lists every other limit.

## Related {#when-to-reach-for-an-agent-dag}

- [Agent DAG Examples](/writing-workflows/examples/agent): complete scenarios, and [when to reach for one](/writing-workflows/examples/agent#when-to-reach-for-an-agent-dag)
- [Agent DAG Internals](/writing-workflows/agent-internals): cost, limits, retries, and recovery
- [LLM Completion](/step-types/llm/): the `llm` block and providers
- [Human Tasks](/writing-workflows/human-tasks)
