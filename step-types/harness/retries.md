---
title: Fallbacks and Loops for Coding Agents
description: Try another coding agent when one fails, rerun until a check passes, and send work back with feedback.
---

# Fallbacks and Loops

An agent can fail, or finish with work that is not right yet. A step can try another agent, repeat until a check passes, or take feedback from a person.

## Fall Back to Another Agent {#fallbacks}

`with.fallback` lists agents to try, in order, when the previous attempt fails:

```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: claude
      prompt: Implement the feature described in ISSUE.md and add tests.
      fallback:
        - provider: codex
          args: ["--sandbox", "workspace-write"]
        - provider: gemini
          model: gemini-2.5-pro
```

Only the successful attempt's reply becomes the output. A stop or a timeout skips the remaining fallbacks.

In `agent.run`:

- An entry takes `provider`, `connection`, `model`, `effort`, and `args`, and does not inherit them from the step. `llm` of the workflow can give it the connection and the model.
- The other keys of the step, such as `tools`, apply to every entry, so its CLI must support them.
- After a CLI whose [tools Dagu limits](./agent-run#built-in-tools), only another such CLI can follow.
- A reply that does not match `output_schema` starts no fallback.
- A step with `chat`, `ask_user`, or `conversation` takes no `fallback`.

## Repeat Until a Check Passes {#repeating-until-a-check-passes}

With `repeat_policy`, the step runs the agent again until a check command passes:

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    with:
      provider: codex
      args: ["--sandbox", "workspace-write"]
      prompt: Make `make test` pass without editing the tests.
    repeat_policy:
      repeat: until
      condition: make test
      limit: 5
      on_limit: fail
```

```mermaid
flowchart LR
  A["Agent attempt"] --> C{"make test<br/>passes?"}
  C -->|"yes"| OK["Step succeeds"]
  C -->|"no"| A
  C -->|"no, after limit"| X["Step fails<br/>on_limit: fail"]
```

When the check fails, Dagu saves its output and adds a note to the next prompt with the attempt number and where the output is, so the agent can read what failed. An `agent.run` step may have no tool that reads files, so its note holds the last 8 KiB of the output itself. `on_limit: fail` fails the step when the check still fails after the last attempt. See [Inner Loops](/ai/loops/inner-loop).

## Feedback From a Person {#push-back}

When a [human task](/writing-workflows/human-tasks#requesting-changes) or an approval sends work back to a `harness.run` or `agent.run` step, Dagu runs the step again and adds the reviewer's feedback to its prompt. See [Outer Loops](/ai/loops/outer-loop). A [chat step](/writing-workflows/chat-steps#the-approval-gate) instead continues its conversation with the step's prompt and the feedback.

The prompt of `harness.run` also names the log of the previous attempt. The prompt of `agent.run` holds the last 8 KiB of that output, unless the step runs on a [worker](/server-admin/distributed/) on another host that cannot read the log.

## Chat Steps

`with.chat: true` makes a step wait for a person after each turn and continue the same session on each message. It works with Claude Code and [ACP agents](./acp), and in `agent.run` also with Codex. See [Chat Steps](/writing-workflows/chat-steps).
