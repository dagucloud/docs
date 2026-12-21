---
title: AI
description: Call a model or run a coding agent such as Claude Code as a workflow step, and connect AI clients that write, run, and debug workflows over MCP.
---

# AI

Use AI in two places. Inside a workflow, a step calls a model or runs a coding agent such as Claude Code, with the same retries, logs, and approvals as any other step. Outside it, an AI client connects to the server over MCP and writes, runs, and debugs your workflows. Both are built into the server.

```mermaid
flowchart LR
  client["AI client<br/>Claude Code, Cursor"] -->|MCP| server["Server"]
  server -->|starts| run["Workflow run"]
  run -->|chat.completion| model["Model API"]
  run -->|harness.run| agent["Coding agent CLI"]
```

## Choose an Approach

| You want to | Use | What runs |
| --- | --- | --- |
| Summarize, extract, or draft text in a workflow | [`chat.completion`](#call-a-model) | One request to a model API |
| Hand code work, such as a review or a fix, to an agent | [`harness.run`](#run-a-coding-agent) | Claude Code, Codex, or another agent CLI on the host |
| Have an AI client write, run, and debug workflows | [MCP](#write-workflows-with-an-ai-tool) | Your client, calling the server's tools |

For a guided first run, follow the [AI Quickstart](/getting-started/quickstart-ai).

## Call a Model {#call-a-model}

`action: chat.completion` sends a prompt to a model. The reply becomes the step's output, so later steps can use it.

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: errors
    run: tail -n 200 /var/log/app/error.log
    output: ERRORS

  - id: summarize
    action: chat.completion
    depends: errors
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: |
        Group these errors by likely root cause.
        Reply with a short Markdown list.

        ${ERRORS}
    output: SUMMARY
```

`secrets` passes `OPENROUTER_API_KEY` from the server's environment to the step and masks it in logs. Without that entry, the step does not see the key.

After the run, double-click the step and select **Chat** to see the prompt, the reply, the model, and the token counts:

![The Chat tab of the summarize step, marked Succeeded. The collapsed USER row holds the prompt. The ASST row holds the reply, which groups the errors into three root causes: database connection refused, S3 access denied, and API request timeout. Beside it are the model, openrouter/deepseek/deepseek-v4-flash, and the token counts in:280 out:83.](/ai-chat-step.png)

- **Providers:** `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, and `local` for an OpenAI-compatible server such as Ollama or vLLM.
- **Failures:** rate limits and provider errors are retried. When the retries run out, the step fails and its `retry_policy` applies. See [Reliability](/step-types/llm/reliability).

Next: [LLM Steps](/step-types/llm/) covers structured output, files, sessions, and model fallback.

## Run a Coding Agent {#run-a-coding-agent}

`action: harness.run` starts a coding agent's CLI in the step's working directory. The agent reads files and runs commands with its own tools and login, and its final reply becomes the step's stdout.

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      prompt: Review the last commit and list concrete bugs.
    output: REVIEW
```

- **Setup:** install the CLI on the host, and log in to it under the account that runs the server.
- **Agents:** `provider` also takes `codex`, `copilot`, `gemini`, `cursor`, `opencode`, `pi`, and [more](/step-types/harness/#supported-providers).
- **Failures:** a non-zero exit from the agent fails the step, and the error shows the end of the agent's output.

Next: [Coding Agents](/step-types/harness/) covers file edits, fallbacks, validated JSON replies, and sandboxes.

## Connect an AI Client {#write-workflows-with-an-ai-tool}

Every server serves the Model Context Protocol at `/mcp`, such as `http://localhost:8080/mcp`. To connect Claude Code, Codex, Cursor, or another client:

1. Select **Configure** › **Integrations**, then **AI agents**.
2. Select your client, choose a **Role**, and select **Create key**.
3. Run the setup the dialog shows. When the client's first call arrives, the dialog shows **Connected**.

Then ask in plain language, such as "Why did the last `etl-daily` run fail?" or "Write a workflow that backs up Postgres every night at 3:00." The client reads logs, previews and validates its edits, and starts runs. Each call acts with the key's role and is written to the server's [audit log](/mcp/auditability).

::: warning Developer means shell access
A key with the **Developer** role can write steps that run commands on the host. Give each client the lowest role that covers its job.
:::

- **Claude, ChatGPT, or several servers:** connect through [Dagu Cloud MCP](/mcp/dagu-cloud), which needs no inbound port.
- **No running server:** install the `dagu` skill, and your coding tool writes and validates workflow files. See [Skill for Coding Tools](/ai/skills).

  ```bash
  gh skill install dagucloud/dagu dagu
  ```

Next: the [MCP Quickstart](/mcp/quickstart) covers roles, keys you create yourself, and first prompts.

## Add Guardrails {#guardrails}

A model can return a different answer on every run. Bound what an agent can do, and what reaches production:

| Risk | Control |
| --- | --- |
| Bad output reaches production | [`approval`](/writing-workflows/approval) pauses the run until a person approves, sends the work back, or rejects it |
| An agent touches files or networks it should not | [Sandboxes](/step-types/harness/sandbox/) run the agent CLI in a container with declared mounts and network |
| A key leaks into logs | [`secrets`](/writing-workflows/secrets) keep keys out of YAML and mask them in logs |
| A step hangs or repeats without end | `timeout_sec`, `retry_policy.limit`, and `repeat_policy.limit` |
| An AI client does more than its job | Give each client its own [API key](/mcp/authentication) with the lowest role |

This agent may edit files and run only `make test`, stops after 30 minutes, and waits for a person before anything is pushed:

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    timeout_sec: 1800
    with:
      provider: claude
      args: ["--permission-mode", "acceptEdits",
             "--allowed-tools", "Bash(make test)"]
      prompt: Make `make test` pass without editing the tests.
    approval:
      prompt: Review the change before it is pushed.
      input: [FEEDBACK]

  - id: push
    depends: fix
    run: git commit -am "Fix failing tests" && git push
```

When `fix` succeeds, the run waits. **Approve** runs `push`. **Retry** asks for `FEEDBACK` and reruns the agent with it in its prompt. **Reject** ends the run.

## Go Further

- [Agent Loops](/ai/loops/): rerun an agent until a check passes or a person accepts the work.
- [Agent DAGs](/writing-workflows/agent): state goals, and a model picks which step runs next.
- [Decision Steps](/step-types/decision): get typed answers to fixed questions, then branch on them.
- [Tool Calling](/features/chat/tool-calling): let a model call your workflows as functions.
- [Skills](/features/skills): give models and agents shared instructions, such as a review checklist.
- [MCP Call](/step-types/mcp) and [A2A](/step-types/a2a): call a remote tool or agent from a step, with no model.
- [Publish as A2A Agents](/ai/a2a-agents): let other AI agents run your workflows.
- Examples: [Chat & LLM](/writing-workflows/examples/ai), [Agent DAGs](/writing-workflows/examples/agent), and [Coding Agents](/writing-workflows/examples/harness-run).
