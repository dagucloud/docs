---
description: Run a coding agent such as Claude Code, Codex, Copilot, OpenCode, or Pi as a workflow step, choose between harness.run and agent.run, and find the page for each option.
---

# Coding Agents

A workflow step can run a coding agent, such as Claude Code or Codex. Dagu starts the agent's command-line program (CLI) with your prompt and saves the agent's final reply as the step's stdout.

Use it for work you would hand to a coding agent: review a change, fix failing tests, triage an issue, or write a report about a repository.

```mermaid
flowchart LR
  S["Step<br/>provider + prompt"] -->|"starts"| A["Agent CLI<br/>claude, codex, ..."]
  A -->|"reads, edits,<br/>runs commands"| W[("Repository")]
  A -->|"final reply"| O["Step stdout<br/>saved by output:"]
```

## Choose the Action {#choose}

Two actions run the same agents. They differ in who decides what the agent may do:

| The agent should | Action |
| --- | --- |
| Work as in your terminal, with the login, settings, and tools that it has on the host | `harness.run` |
| Use only the tools that the step names, and get no secret of the workflow | [`agent.run`](./agent-run), with [12 of the CLIs](./agent-run#built-in-tools) |

Start with `harness.run`. Choose `agent.run` for unattended work on text that others wrote, such as support tickets. Claude Code and Codex can use [their login](./agent-run#login) there too. For such text, and for most other CLIs, use a [model connection](./connections), an API key that Dagu holds.

The pages about options, replies, fallbacks, connections, and skills are for both actions. Their examples use `harness.run`, and they say where `agent.run` differs. The pages about a single CLI, ACP agents, custom harnesses, and containers are about `harness.run`.

## Where the Agent Runs {#where}

By default, both actions run the agent on the host, as the user that runs Dagu. To isolate the agent from the host, give the step a sandbox or a container:

| Place | Key of the step or the workflow | `harness.run` | `agent.run` |
| --- | --- | --- | --- |
| Host | None, the default | Yes | Yes |
| [Sandbox](/writing-workflows/sandbox/agents) (beta) | `sandbox` | Yes | Yes |
| [Container](./container/) | `container` | Yes, without a model connection, `skills`, `mcp_servers`, or a chat | No |

In the workflow editor, **Where it runs** in the **Settings** of a step picks the host or a sandbox. A new **Harness run** step starts with a sandbox when the host can run one. A new **Agent run** step starts without one.

## Quick Start

This step runs Claude Code on the host with your login. Install the CLI there, and log in to it under the account that runs Dagu. Then, in the UI:

1. On a workflow page, select the **+** under a step, search for `harness`, and pick **Harness run**.

   ![The Add a step panel over the canvas, with harness typed in the search box and Harness run selected. A new Harness run step appears under the post step, and the panel shows the step it adds: action harness.run, with prompt TODO and provider claude.](/harness-add-step.png)

2. The new step starts with `provider: claude` and `prompt: TODO`. Double-click it, and replace `TODO` with the task in its **YAML** or **Form** tab. To use another agent, change `provider`, such as to `codex`. If the step has a `sandbox`, set **Where it runs** to **On the host** in its **Settings**, because an agent in a sandbox does not use your login.
3. Save with `Ctrl`/`Cmd`+`S`, and select **Start**.
4. Double-click the step again. While the agent works, **Log** shows [what it does](#live). When it ends, **Log** shows its reply, and **Output** shows the value that `output:` saved:

   ![The review step opened after its run: its YAML with provider claude, the prompt, and output REVIEW, marked Succeeded, and below it the Output tab with the REVIEW variable holding the agent's three findings about the last commit.](/harness-step-output.png)

The same step in YAML:

::: code-group

```yaml [Claude Code]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

```yaml [Codex]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: codex
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

```yaml [Copilot]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: copilot
      prompt: Review the last commit and list concrete bugs.
      args: ["--allow-all-tools", "--silent"]
    output: REVIEW
```

```yaml [OpenCode]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: opencode
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

```yaml [Pi]
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: pi
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

:::

- **`working_dir`** is the folder the agent works in, such as the repository to review. Without it, `dagu validate` warns.
- **`output: REVIEW`** keeps the reply for later steps.
- **The CLI** must be on `PATH`. To install it per workflow instead, declare it under [`tools`](/writing-workflows/tools).

[Providers](./reference#supported-providers) lists every agent CLI that Dagu runs.

## Watch the Agent Work {#live}

Open the step while it runs, and select **Log**. Claude Code and Codex tell there what they say and do, as it happens:

![The Log tab of a running step: the agent says that it runs the tests, npm test fails, it reads and edits src/total.js, runs npm test again, and says that the tests pass](/harness-live-log.png)

This works with `harness.run` and `agent.run`. Kimi Code does the same in `harness.run`. The progress is the step's **stderr**. Its **stdout**, `output:`, and the next steps get the final reply alone. Other agents print what their CLI prints, which for most is only the reply at the end.

The lines above are those of Claude Code. [Follow Claude Code](./claude#live) explains them.

## What You Can Add

| You want to | See |
| --- | --- |
| Let the agent edit files, or choose its model | [Prompts and Options](./options) |
| Get typed values that later steps can read | [Use the Reply](./output) |
| Try another agent, or rerun until the tests pass | [Fallbacks and Loops](./retries) |
| Use an API key that Dagu holds, not the CLI's login | [Model Connections](./connections) |
| Give the agent instructions for a job | [Skills](./skills) |
| Give the agent the tools of MCP servers | [Claude Code](./claude#mcp-servers), [ACP agents](./acp#mcp-servers), or any CLI of [`agent.run`](./agent-run#dags-and-mcp-servers) |
| Choose the tools that the agent can use | [Limit What the Agent Can Do](./agent-run) |
| Keep the agent away from the rest of the host | [Where the Agent Runs](#where) |
| Run an agent over the Agent Client Protocol | [ACP Agents](./acp) |
| Run a CLI that is not built in | [Custom Harness](./custom) |
| Look up providers, fields, or exit codes | [Reference](./reference) |

## Related

- [Agent Loops](/ai/loops/): loop until a check passes, add a reviewer, or hand work to a person
- [Harness Run Examples](/writing-workflows/examples/harness-run): complete workflows
