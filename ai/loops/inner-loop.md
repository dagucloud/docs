---
title: Inner Loops
description: Run a coding agent until a command passes. Each failure goes back to the next attempt, the check stays out of the agent's reach, and a limit bounds the loop.
---

# Inner Loops

An inner loop runs a coding agent until a command says the work is right. The agent makes an attempt, a check such as the test suite runs, and a failure goes back to the agent with the check's output. A machine [closes](./closed-loop) the loop, so it runs while nobody watches and ends on evidence instead of on the agent's claim that it has finished.

Use it when a command can tell good work from bad. When that takes judgment, [a reviewer agent](#when-the-check-needs-judgment) can give the verdict. One turn takes seconds to minutes.

<picture>
  <source media="(max-width: 640px)" srcset="/loops/loops-inner-portrait.svg" width="480" height="452">
  <img src="/loops/loops-inner.svg" width="720" height="272" alt="A harness.run step makes an attempt, then its repeat_policy condition runs a check. A failing check writes its output to a feedback file and the step runs again with the next repeat_index, reading that file. A passing check lets dependent steps run. When the limit is reached first, the workflow fails or hands the work to a person." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

## Run Until a Check Passes

Put a `repeat_policy` on the `harness.run` step and make the check its condition:

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    with:
      provider: codex
      args: ["--sandbox", "workspace-write"]
      prompt: Make `make test` pass. Do not edit files under tests/.
    timeout_sec: 1200
    repeat_policy:
      repeat: until
      condition: make test
      limit: 5
      on_limit: fail
```

What happens:

1. Codex makes an attempt. `--sandbox workspace-write` lets it edit the repository and run commands, including `make test`.
2. Dagu runs the condition. A condition without `expected` is a command, and exit code `0` means met. `repeat: until` stops at the first met check.
3. When the check fails, Dagu keeps the end of its output, at most 64 KiB with secrets masked, in a file beside the step's logs. The next attempt's prompt ends with a block that names the file:

   ```text
   ## Repeat Context

   Attempt: 2 of 5
   The check `make test` failed. Last output: <path to saved output>
   The work is done only when this check passes. Read the output and fix what it reports, even if the task above does not mention it.
   ```

   For an [`agent.run`](/step-types/harness/agent-run) step, which may have no tool that reads files, the block holds the last 8 KiB of the output instead of the path.

4. `limit: 5` allows at most five attempts. With `on_limit: fail`, Dagu checks once more after the fifth, and the step fails with `repeat limit 5 reached; condition not met` if the tests still fail.

| How the loop ends | `fix` | Run |
|---|---|---|
| The check passes on some attempt | Succeeded | Continues |
| Five attempts and the check still fails | Failed | Failed |
| An attempt hits `timeout_sec` | Failed, without running the check | Failed |

Without `on_limit: fail`, the step keeps the result of its last attempt: `Succeeded` when the agent CLI exited `0`, even though the tests still fail. The limit stops the loop; it does not judge the work.

`dagu status` shows how many times a repeating step ran, so a step that used up its limit stands out: `fix (2m 11s) [failed] ×5`.

Write the condition as a plain command. A pipeline exits with the status of its last command, so `make test | tail` always passes, and Dagu keeps the output anyway.

## Where the Check Runs {#where-the-check-runs}

Dagu runs the condition on the host, also when the step has a [`sandbox`](/writing-workflows/sandbox/agents). Code that the agent changed, such as a test, then runs there with the rights of Dagu. To keep the check in the sandbox too, make it a step of a [child workflow](#a-loop-body-with-several-steps) whose steps have a `sandbox`. The sandbox does not see the folders of the parent run, so let the check write its output to a file in the working directory that Git ignores.

Codex also has a sandbox of its own, `workspace-write` in the example above. The condition runs outside it, so this sandbox cannot change the verdict. It can stop the agent from running the check itself, though: it blocks writes outside the working directory and the temp directories, so `go test` fails with `operation not permitted` on Go's build cache. Point the cache at a temp directory with `env` on the step, such as `GOCACHE: /tmp/go-cache`.

## What Each Attempt Sees

Each repeat starts a new agent process. Nothing carries over in the agent's memory, so each attempt starts with a fresh context window, the core of the [Ralph](https://ghuntley.com/ralph/) technique. What carries over is on disk:

- **The working tree.** The previous attempt's edits are still there. The next attempt continues from them.
- **The failed check's output.** In the `## Repeat Context` block, or in the file that it names. The first attempt gets no block.
- **The prompt, resolved again.** Dagu resolves `with`, `stdin`, and step `env` again for every repeat, so `${context.step.repeat_index}` counts up. The condition sees the index of the attempt that has finished.
- **The account's agent config.** Agent CLIs load user-level instructions and hooks, such as a global `CLAUDE.md`, so a personal rule like "keep diffs minimal" steers the workflow's agents too. Run workflows under a dedicated account when that matters.

For work that spans many attempts, ask the agent to keep notes:

```yaml
    with:
      prompt: |
        Work through PLAN.md one item at a time.
        Before you stop, append what you did and what is left to
        ${context.paths.artifacts_dir}/progress.md. Read it first if it exists.
```

Short notes in a file are cheaper and more reliable than a long session that has to remember everything.

## Say That the Check Decides

Sending the failure back is not enough. The prompt also has to say what to do with it. Given "Implement the change described in TASK.md" and a test failure that TASK.md does not mention, an agent can read the failure, decide it is out of scope, and leave it, attempt after attempt, until the limit runs out.

On a repeating `harness.run` or `agent.run` step, the `## Repeat Context` block says it for you. When the loop body is a child workflow, which gets no such block, state the goal as the check in the prompt, and tell the agent to act on what it reports:

```text
Implement the change described in TASK.md. The work is done only when
`make test` passes. If /…/check.log exists, it holds the output of the last
failed `make test`. Read it first and fix what it reports, even if TASK.md
does not mention it.
```

If a failure can be out of scope for a good reason, give the agent a way to say so: [hand the work to a person](./outer-loop#hand-over-when-the-agent-gives-up).

## Keep the Check Honest

The agent cannot change the condition, which lives in the workflow file. It can change what the condition runs. Agents that keep failing a test sometimes edit the test or special-case it, so do not rely on the prompt alone.

Record where the work started, and fail the run when test files changed:

```yaml
working_dir: /srv/repos/app

steps:
  - id: base
    run: git rev-parse HEAD
    output: BASE

  - id: fix
    depends: [base]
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

  - id: tests_untouched
    depends: [fix]
    run: git diff --exit-code --stat ${BASE} -- tests/
```

`git diff --exit-code` fails when anything under `tests/` differs from where the run started, committed or not. Stronger options, in order of effort:

- Run the agent in a [container](/step-types/harness/container/), and mount the test directory read-only.
- Keep acceptance tests outside the repository the agent works in, and run them only in the step after the loop.

## A Loop Body with Several Steps

When one attempt is several steps, such as implement, check, and commit, put them in a child workflow and repeat the `dag.run` step:

```yaml
params:
  - name: repo
    default: /srv/repos/app

steps:
  - id: attempts
    action: dag.run
    with:
      dag: attempt
      params:
        repo: ${params.repo}
        round: ${context.step.repeat_index}
        state: ${context.paths.artifacts_dir}
    repeat_policy:
      repeat: until
      limit: 4

---
name: attempt
working_dir: ${params.repo}
params:
  - name: repo
    type: string
  - name: round
    default: "0"
  - name: state
    type: string

steps:
  - id: implement
    action: harness.run
    with:
      provider: codex
      args: ["--sandbox", "workspace-write"]
      prompt: |
        Implement the change described in TASK.md. This is round ${params.round}.
        The work is done only when `make lint test` passes.
        If ${params.state}/check.log exists, it holds the last failure. Read it
        first and fix what it reports, even if TASK.md does not mention it.

  - id: check
    depends: [implement]
    run: make lint test > "${params.state}/check.log" 2>&1

  - id: commit
    depends: [check]
    run: git add -A && git commit -m "Implement TASK.md (round ${params.round})"
```

`repeat: until` without a condition repeats until an attempt succeeds. Here an attempt is a whole child run: it succeeds only when `implement`, `check`, and `commit` all succeed.

This form differs from the single step in three ways:

- **Running out fails the step.** When the last allowed attempt fails, the `dag.run` step fails, and so does the run.
- **Each attempt is its own run.** Every round has its own child run, logs, and status, so a reviewer can open round 2 and see what the agent did and what failed.
- **The feedback is yours to wire.** The child's agent gets no `## Repeat Context` block. The parent passes `round` and its own artifact directory as `state`, and `check` writes its output there for the next round. A child does not inherit the parent's working directory, so it declares `working_dir` from a parameter.

## When the Check Needs Judgment

Some criteria have no command: readable naming, a sound design, a complete migration. For those, let a second agent review and make its verdict the check. This is the evaluator-optimizer pattern: one agent writes, another grades.

```yaml
params:
  - name: repo
    default: /srv/repos/app

steps:
  - id: rounds
    action: dag.run
    with:
      dag: round
      params:
        repo: ${params.repo}
        round: ${context.step.repeat_index}
        state: ${context.paths.artifacts_dir}
    repeat_policy:
      repeat: until
      limit: 3

---
name: round
working_dir: ${params.repo}
params:
  - name: repo
    type: string
  - name: round
    default: "0"
  - name: state
    type: string

steps:
  - id: implement
    action: harness.run
    with:
      provider: codex
      args: ["--sandbox", "workspace-write"]
      prompt: |
        Implement TASK.md. This is round ${params.round}.
        The work is done only when `make test` passes.
        If ${params.state}/test.log exists, it holds the last failed `make test`.
        Fix what it reports, even if TASK.md does not mention it.
        If ${params.state}/review.json exists, fix every issue it lists.

  - id: test
    depends: [implement]
    run: make test > "${params.state}/test.log" 2>&1 && rm "${params.state}/test.log"

  - id: review
    depends: [test]
    action: harness.run
    with:
      provider: claude
      model: opus
      args: ["--disallowed-tools", "Edit Write", "--add-dir", "${params.state}"]
      prompt: |
        Review the uncommitted changes against TASK.md. The tests pass, and
        any change that `make test` requires is in scope.
        If ${params.state}/review.json exists, it holds your last review.
        Do not reverse it.
        List only issues that must be fixed before merge.
    stdout: ${params.state}/review-${params.round}.json
    output_schema:
      type: object
      required: [approved, issues]
      properties:
        approved: { type: boolean }
        issues: { type: array, items: { type: string } }

  - id: verdict
    depends: [review]
    run: |
      cp "${params.state}/review-${params.round}.json" "${params.state}/review.json"
      test "${review.output.approved}" = "true"
```

- **Tests run before the review.** A command is cheaper and more reliable than a reviewer, so the reviewer sees only work that already passes.
- **A failed test goes back too.** `test` leaves its output in `test.log` and removes the file on success, so the next round sees only a failure that still stands.
- **The reviewer uses a different provider and cannot edit.** Models favour output from their own model, so Codex writes and Claude Code reviews here; any two [supported providers](/step-types/harness/reference#supported-providers) work. `--disallowed-tools "Edit Write"` is a Claude Code option that keeps it a reviewer.
- **The verdict is validated.** `output_schema` rejects anything but the declared JSON, so `verdict` reads a real boolean.
- **Only blocking issues count.** A reviewer asked for every possible improvement never approves.
- **The reviewer sees its last verdict, and what the tests require.** Each round starts a new reviewer with no memory. Without `review.json`, one can order back what the last one asked for. Told only to compare against TASK.md, it can order the removal of a change the tests need, and the two agents undo each other until the limit runs out.
- **Every review is kept** as `review-<round>.json` in the parent's artifact directory.

A reviewer agent is still a model judging work, and it can be wrong. Keep tests first, and keep a person on the outer loop for anything that ships: [Outer Loops](./outer-loop).

## Limits and Budgets

| Bound | Field | Notes |
|---|---|---|
| Attempts | `repeat_policy.limit` | 3 to 5 is a sound default. Most of the gain comes in the first few rounds |
| Outcome at the limit | `repeat_policy.on_limit` | `fail` fails a step whose check still fails. The default keeps the last attempt's result |
| Time per attempt | `timeout_sec` on the step | A timed-out attempt ends the loop and fails the step |
| Spend per attempt | Provider flags, such as Claude Code's `--max-budget-usd` | Worst case for the loop is the limit times the per-attempt cap |
| Pause between attempts | `repeat_policy.interval_sec`, `backoff` | Spreads attempts out under rate limits |
| Provider outages | `with.fallback` | Moves the attempt to another provider; see [Fallbacks](/step-types/harness/retries#fallbacks) |

The step records the tokens of every attempt when the agent uses a model connection, or when Claude Code or Codex runs on the host with its own login. See [Model Usage](/step-types/llm/reference#model-usage). Cap spend with the provider's own flags, and keep `limit` small.

## Choosing a Form

| | Single `harness.run` step | Repeated `dag.run` step |
|---|---|---|
| Check | One command | Several steps, a reviewer agent, a commit |
| Feedback to the agent | The `## Repeat Context` block, automatic | A file the check writes and the prompt names |
| Running out of attempts | `on_limit: fail` | The step fails by itself |
| Inspecting an attempt | One step log with every attempt | One child run per attempt |

## Related

- [Outer Loops](./outer-loop): send passing work to a person, and let them push it back.
- [Repetition](/writing-workflows/control-flow#repetition): every `repeat_policy` field.
- [Coding agents](/step-types/harness/): providers, flags, structured output, and fallbacks.
- [Sub-DAGs](/writing-workflows/sub-dags): parameters, working directories, and child results.
