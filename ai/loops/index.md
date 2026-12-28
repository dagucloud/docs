---
title: Agent Loops
description: Run coding agents in open, closed, inner, and outer loops. What each term means, which Dagu fields build each loop, and how to choose between them.
---

# Agent Loops

A coding agent that runs once produces a draft. In an agent loop, something checks the draft and sends what is wrong back to the agent, which tries again until the work passes or a limit is reached.

This step is the most common loop. Codex changes the code, `make test` checks it, and a failure goes back to Codex, for at most five attempts:

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    with:
      provider: codex
      args: ["--sandbox", "workspace-write"]
      prompt: Make `make test` pass. Do not edit files under tests/.
    repeat_policy:
      repeat: until
      condition: make test
      limit: 5
      on_limit: fail
```

The loop belongs to the workflow, so the agent does not decide when the work is done. When the decision needs a person, a [`human.task`](/writing-workflows/human-tasks) step asks one. The run survives restarts, waits for people without holding a process, and records every attempt.

<picture>
  <source media="(max-width: 640px)" srcset="/loops/loops-nested-portrait.svg" width="480" height="670">
  <img src="/loops/loops-nested.svg" width="720" height="420" alt="A coding agent runs its own tool loop inside a harness.run step. Around it, an inner loop sends the agent's changes to a check, such as tests, and sends failures back until the check passes. Around that, an outer loop sends work that passed to a person in a human.task step, who completes it or pushes it back with feedback. Completed work moves on." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

## Kinds of Loops

| Loop | What happens | Built with | One turn takes |
|---|---|---|---|
| [Open loop](./open-loop) | The agent runs, and its result is used as it is | [`harness.run`](/step-types/harness/), artifacts, an optional [gate](#gates-and-loops) | One run |
| [Inner loop](./inner-loop) | A command checks each attempt, and a failure goes back to the agent | `repeat_policy` on `harness.run` or `dag.run` | Minutes |
| [Outer loop](./outer-loop) | A person accepts the work, or sends it back with feedback | `human.task` with `push_back` | Hours to days |
| [Background loop](./background-loop) | A schedule or an event starts the runs, and each run has its own loops | `schedule`, webhooks, `watch`, `parallel` | Days |

Inner and outer loops are **closed loops**, because the result of the check goes back to the agent. [Closed Loops](./closed-loop) explains what every closed loop needs. A common setup puts an inner loop inside an outer loop, as in the picture above. A person then sees only work that passed the command.

An agent that runs every night, or runs again after a crash, is still in an open loop, unless something tells it what was wrong with the earlier result.

The agent also has a loop of its own: Claude Code or Codex calls tools until it decides to stop. Dagu starts the agent and controls the loops around it.

## Gates and Loops

A gate is a check that can stop bad work but does not send it back to the agent.

- A step that runs the tests after the agent is a gate. The same tests as the condition of a `repeat_policy` close a loop.
- A `human.task` without `with.push_back` is a gate: the person completes it or stops the run. With `push_back`, the person can send feedback that runs the agent again.

A gate is enough when a person reads the result anyway, and fixing it by hand is cheaper than explaining the fix.

## Choosing a Loop

```mermaid
flowchart LR
    Q1{"Can a command judge it?"} -->|yes| IN["Inner loop"]
    IN --> Q2{"Must a person judge it too?"}
    Q2 -->|yes| NEST["Nest in an outer loop"]
    Q2 -->|no| SHIP["Ship on pass"]
    Q1 -->|no| Q3{"Will a person judge it?"}
    Q3 -->|"yes, with feedback"| OUT["Outer loop"]
    Q3 -->|"yes, accept or stop"| GATE["Open loop with a gate"]
    Q3 -->|no| OPEN["Open loop"]

    style IN stroke:#22c55e,stroke-width:1.6px
    style NEST stroke:#3b82f6,stroke-width:1.6px
    style OUT stroke:#3b82f6,stroke-width:1.6px
    style GATE stroke:#f59e0b,stroke-width:1.6px
    style OPEN stroke:#f59e0b,stroke-width:1.6px
```

When the order of steps itself depends on what the agent finds, rather than a fixed check-and-retry shape, use an [Agent DAG](/writing-workflows/agent) instead: a model chooses the next action until declared goals are met.

## Design Rules

1. **End the loop on a command, not on the agent's claim.** Models that review their own work without outside feedback do not reliably improve it, and often make it worse ([Huang et al.](https://arxiv.org/abs/2310.01798)).
2. **Keep the check out of the agent's reach.** An agent that keeps failing a test may edit the test. Run the check in the workflow, and [fail when test files change](./inner-loop#keep-the-check-honest).
3. **Send back what failed.** A repeating `harness.run` step gives the output of the failed check to the next attempt. In a child workflow, [pass it on yourself](./inner-loop#say-that-the-check-decides).
4. **Allow three to five attempts, then ask a person.** Most of the gain comes in the first two or three rounds ([Gou et al.](https://arxiv.org/abs/2305.11738)). [Hand the work over](./outer-loop#hand-over-when-the-agent-gives-up) instead of raising the limit.
5. **Keep state in files.** Each repeat of a `harness.run` step starts a new agent process. Put the plan and the progress notes in files that the next attempt reads.
6. **Review with a different model.** Models prefer the output of their own model ([Panickssery et al.](https://arxiv.org/abs/2404.13076)). Give the reviewer agent another provider, and the results of the check.
7. **Ask people to review the plan and the final change, not every attempt.** Passing tests do not show that a change is ready to merge ([METR](https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/)).
8. **Let the agent ask for help.** In one study, a frontier model that could ask for a person cheated on tests in 9% of the cases instead of 54% ([Zhong et al.](https://arxiv.org/abs/2510.20270)).

## Further Reading

- [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents), Anthropic: workflows, agents, and the evaluator-optimizer pattern.
- [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents), Anthropic: progress files and one feature per session.
- [Humans and Agents in Software Engineering Loops](https://www.martinfowler.com/articles/exploring-gen-ai/humans-and-agents.html), Kief Morris: humans in, on, and out of the loop.
- [Designing agentic loops](https://simonwillison.net/2025/Sep/30/designing-agentic-loops/), Simon Willison: success criteria and budgets.
- [Ralph](https://ghuntley.com/ralph/), Geoffrey Huntley: a fresh agent per iteration, with tests as back pressure.
- [Advanced context engineering for coding agents](https://github.com/humanlayer/advanced-context-engineering-for-coding-agents/blob/main/ace-fca.md), HumanLayer: research, plan, implement, and reviewing plans instead of code.
