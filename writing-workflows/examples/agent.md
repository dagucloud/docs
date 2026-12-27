---
description: Copyable Agent DAGs where a model picks the steps toward stated goals, recovers from a failed step, asks a person, and calls reviewed sub-workflows with arguments.
---

# Agent DAG Examples

Complete Agent DAGs. In an Agent DAG (`type: agent`), steps are a catalog of actions, `tasks` state the goals, and a model picks the next actions until every task is settled. [Agent DAGs](/writing-workflows/agent) explains the loop.

::: info Requirements
Each example calls a model through OpenRouter and needs `OPENROUTER_API_KEY` in the environment of the Dagu process. To use another provider, change the `llm` block; see [Providers & Endpoints](/step-types/llm/providers).
:::

| Example | What it shows |
| --- | --- |
| [Check a machine](#the-loop) | Steps as tools, a task as the goal |
| [Triage and write a summary](#judgment-and-reporting) | Descriptions that steer, outputs of earlier actions |
| [Recover from a failed check](#failure-is-an-observation) | A failure the agent reacts to |
| [Ask which environment to clean](#asking-a-person) | `ask_user` |
| [Deploy through a reviewed workflow](#a-catalog-of-workflows) | Sub-workflow parameters as tool arguments |
| [When to reach for an Agent DAG](#when-to-reach-for-an-agent-dag) | Use cases and the cases a plain workflow fits better |

## Check a Machine {#the-loop}

Check disk usage and load, in whatever order the model picks.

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
  - name: disk
    description: Show filesystem usage.
    run: df -h

  - name: load
    description: Show uptime and load average.
    run: uptime

tasks:
  - name: checked
    description: Finished when both disk and load have been checked.
```

```mermaid
flowchart LR
    P[Model picks actions] --> R[Actions run]
    R --> O[Results observed]
    O --> P
    P -->|no task open| F[Run ends]
```

Each step becomes a tool named after the step, and its `description` is all the model reads about it. The model can run several independent actions in one turn, then settles `checked` with the built-in `set_task_status` tool. Steps take no `depends`. The run's **Agent** tab shows the order the model chose. See [How the Agent Works](/writing-workflows/agent#the-loop).

## Triage and Write a Summary {#judgment-and-reporting}

Check the machine, look at processes only when something looks wrong, and write a short health summary.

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
  - name: disk
    description: Show filesystem usage.
    run: df -h
    output: DISK

  - name: load
    description: Show uptime and load average.
    run: uptime
    output: LOAD

  - name: processes
    description: List processes with CPU and memory usage.
    run: ps aux | head -20

  - name: summarize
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
      Finished when the machine has been checked and a health summary has been
      written. Inspect processes only if disk or load looks unhealthy.
```

An action can read the outputs of every action that finished in an earlier turn, so `summarize` can use `${DISK}` and `${LOAD}` after those checks ran. `summarize` uses the DAG's `llm` block because its `with` sets only `prompt`. Steps the model never chose, such as `processes` on a healthy machine, end `skipped`. See [What the Agent Sees](/writing-workflows/agent#what-the-agent-sees).

## Recover From a Failed Check {#failure-is-an-observation}

Make sure a service is up, and start it only when a check shows it down.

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
  - name: check-service
    description: Check that the service is responding.
    run: test -f /tmp/demo-service.pid && echo responding

  - name: start-service
    description: Start the service.
    run: touch /tmp/demo-service.pid

tasks:
  - name: service-up
    description: >
      Finished when check-service has confirmed the service responds.
      Do not start the service unless a check shows it down.
```

The marker file stands in for a real service. On a machine without it, the run goes like this:

```mermaid
sequenceDiagram
    participant A as Agent
    participant S as Steps
    A->>S: check-service
    S-->>A: failed, exit status 1
    A->>S: start-service
    S-->>A: succeeded
    A->>S: check-service
    S-->>A: responding
```

A failed step does not end the run. The failure is the agent's next observation, and it runs the remedy and checks again. Because the second check passed, the run ends `succeeded`. One action runs at most 5 times per run. See [Failure and Repetition](/writing-workflows/agent#failure-and-repetition).

## Ask Which Environment to Clean {#asking-a-person}

Clean the environment that an operator names, instead of guessing.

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
  - name: clean-staging
    description: Remove temporary files from the staging area.
    run: echo cleaned staging

  - name: clean-production
    description: Remove temporary files from production.
    run: echo cleaned production

tasks:
  - name: cleaned
    description: >
      Finished when the environment the operator chose has been cleaned.
      Ask which environment to clean; do not guess.
```

The agent calls the built-in `ask_user` tool, and the run ends in `waiting` with the agent's question. No process runs while it waits. Answer in the UI, or from the CLI:

```bash
dagu human-task complete <dag-name> --run-id <run-id> --step ask_user --input answer=staging
```

A running scheduler resumes the run, and the agent runs `clean-staging` only. A run asks at most 5 questions, and an Agent DAG that runs as a sub-workflow cannot ask. See [Asking a Person](/writing-workflows/agent#asking-a-person).

## Deploy Through a Reviewed Workflow {#a-catalog-of-workflows}

Let the agent deploy a version to staging and then production through one reviewed deploy workflow.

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
  - name: deploy
    description: Deploy a version of the app to an environment.
    action: dag.run
    with:
      dag: deploy-app

tasks:
  - name: deployed
    description: >
      Finished when version 2.4.1 has been deployed to staging and
      production, staging first.

---
name: deploy-app
params:
  - name: env
    type: string
  - name: version
    type: string

steps:
  - id: ship
    run: echo "deploying ${params.version} to ${params.env}"
```

The `deploy` step sets neither `env` nor `version`, so both become arguments of the `deploy` tool. The agent calls it twice, `env=staging` first, then `env=production`, and each call is a child run with its own logs. A parameter the step sets in `with.params` is not offered to the model. See [Let the Model Choose Parameters](/writing-workflows/agent#actions-and-arguments).

## When to Reach for an Agent DAG {#when-to-reach-for-an-agent-dag}

An Agent DAG fits when the next step depends on what earlier steps found:

- **Runbooks.** Probes and remedies as steps, and "healthy, or escalated with evidence" as the task.
- **Self-healing jobs.** Different failures need different remedies, such as a full disk, a stale lock, or a missing directory.
- **Dispatch over reviewed workflows.** Tested sub-workflows are the catalog, and goals are the interface. Safety stays inside the sub-workflows.
- **Human judgment when needed.** The agent asks only when it cannot settle a task alone.

When the order is known and the branches can be listed, a `graph` workflow is cheaper, faster, and reproducible. A single condition needs [`preconditions`](/writing-workflows/control-flow) or a [router](/step-types/router), not an agent. Limits and token cost are in [Agent DAG Internals](/writing-workflows/agent-internals).
