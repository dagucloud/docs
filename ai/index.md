---
title: AI
description: Call models and coding agents from workflow steps, give them skills and tools, let a model choose the steps, and connect AI clients and other agents over MCP and A2A.
---

# AI

Use AI inside your workflows and around them. A step can call a model, run a coding agent such as Claude Code, or let a model choose which steps run, with the same retries, logs, and approvals as any other step. AI clients and other agents can write, run, and debug your workflows over MCP and A2A. All of it is built into the server. A workflow is also called a DAG.

```mermaid
flowchart LR
  client["AI client<br/>Claude Code, Cursor"] -->|MCP| server["Server"]
  peer["Other agents"] -->|A2A| server
  server -->|starts| run["Workflow run"]
  run -->|chat.completion| model["Model API"]
  run -->|harness.run| agent["Coding agent CLI"]
  model -.->|tool calls| tools["Your DAGs,<br/>MCP servers"]
```

## Choose an Approach

| You want to | Use |
| --- | --- |
| Summarize, extract, or draft text | [`chat.completion`](#call-a-model) |
| Talk with a model or a coding agent, turn by turn, while a run waits | [Chat steps](/writing-workflows/chat-steps) |
| Classify or score input, then branch on the answer | [`decision.evaluate`](#classify-and-branch) |
| Hand code work, such as a review or a fix, to a coding agent | [`harness.run`](#run-a-coding-agent) |
| Give a coding agent only the tools that the step names | [`agent.run`](#agent-run) |
| State goals, and let a model choose which steps run | [Agent DAG](#let-a-model-choose-the-steps) |
| Work a website or a desktop app from plain-language steps | [`browser.run`, `computer.run`](#automate-browsers-and-desktops) |
| Have an AI client write, run, and debug workflows | [MCP](#write-workflows-with-an-ai-tool) |
| Let other agents run a workflow, or hand work to one | [A2A](#work-with-other-agents) |

[Skills and tools](#give-models-skills-and-tools) add to what some of these steps can do, and [guardrails](#guardrails) limit what a model can do. For a guided first run, follow the [AI Quickstart](/getting-started/quickstart-ai).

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

Built-in providers are `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, and `local`. Add to the step as the job needs:

| To | Set |
| --- | --- |
| Get typed values instead of prose | [`output_schema`](/step-types/llm/output) |
| Send documents and images with the prompt | [`files`](/step-types/llm/files) |
| Continue the conversation of earlier chat steps | [`depends`](/step-types/llm/messages#sessions) on them |
| Try another model when one fails | [`model` as a list](/step-types/llm/reliability#model-fallback) |
| Let the model reason, or search the web | [`thinking`, `web_search`](/step-types/llm/reasoning-web-search) |
| Use a key the server holds, never the step | [`connection`](/features/connections/models) |
| Run on your own hardware, such as Ollama or vLLM | [`provider: local`](/step-types/llm/local-models) |

Rate limits and provider errors are retried. When the retries run out, the step fails and its `retry_policy` applies. See [LLM API](/step-types/llm/) for every field.

## Classify and Branch {#classify-and-branch}

`action: decision.evaluate` asks a model typed questions about some input: a choice from named options, a score on a scale, or a yes/no probability. Later steps route on the answers without parsing text, such as sending a ticket to `billing` or `engineering`. See [Decision Steps](/step-types/decision).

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

Install the CLI on the host, and log in to it under the account that runs the server. `provider` also takes `codex`, `copilot`, `gemini`, `cursor`, `opencode`, `pi`, and [more](/step-types/harness/reference#supported-providers). A non-zero exit from the agent fails the step, and the error shows the end of the agent's output.

| To | Set |
| --- | --- |
| Try another agent when one fails | [`fallback`](/step-types/harness/retries#fallbacks) |
| Get the reply as JSON in your own shape, validated | [`output_schema`](/step-types/harness/output#structured-json-output) |
| Rerun until a check, such as `make test`, passes | [`repeat_policy`](#agent-loops) |
| Use a key the server holds instead of the CLI's login | [`connection`](/step-types/harness/connections) |
| Let the agent run any command without asking, isolated from the host (beta) | [`sandbox`](/writing-workflows/sandbox/agents) |
| Run the CLI in a container of your own image | [`container`](/step-types/harness/container/) |
| Reach an agent over the Agent Client Protocol | [ACP Agents](/step-types/harness/acp) |
| Run an agent that is not built in | [Custom harness](/step-types/harness/custom) |

See [Coding Agents](/step-types/harness/) for every option.

### Limit What the Agent Can Do {#agent-run}

`action: agent.run` runs Claude Code, Codex, and [ten other CLIs](/step-types/harness/agent-run#built-in-tools) with only the tools that the step names, and without the secrets of the workflow. Use it for unattended work on text that others wrote. Claude Code and Codex can use [their login](/step-types/harness/agent-run#login). For the other CLIs and for such text, use a [model connection](/features/connections/models). The agent runs on the host, unless the step has a [sandbox](/step-types/harness/agent-run#where). See [Limit What the Agent Can Do](/step-types/harness/agent-run).

## Give Models Skills and Tools {#give-models-skills-and-tools}

A skill tells a model or an agent how to do a job. A tool lets it act. Both are named in the step, so each step gets only what its job needs.

**Skills** are folders of instructions in the [Agent Skills](https://agentskills.io/specification) format, such as a review checklist or a refund policy. Add them on **Resources** › **Skills**, by hand, from a folder or ZIP file, or from GitHub. A model sees each skill's name and description, and reads the instructions only when the task needs them.

**Tools** come from three places:

| Tool | Steps | Set |
| --- | --- | --- |
| Your DAGs, called as functions | `chat.completion`, `agent.run` | [`dags`](/features/chat/tool-calling) |
| The tools of MCP servers | `chat.completion`, `agent.run`, and `harness.run` with Claude Code or a local [ACP agent](/step-types/harness/acp#mcp-servers) | [`mcp_servers`](/features/chat/tool-calling#call-mcp-tools) |
| Pinned command-line tools, such as `jq` | Steps on the host, agents included | [`tools`](/writing-workflows/tools) |

<!-- dagu-example: no-validate; the skill, the DAG, and both connections must exist -->
```yaml
steps:
  - id: triage
    action: chat.completion
    with:
      connection: openrouter-main
      model: deepseek/deepseek-v4-flash
      prompt: |
        Triage this alert, and page the owning team if needed:
        disk 92% full on db-1
      skills: [incident-triage]
      dags:
        - name: page-oncall
      mcp_servers:
        - connection: runbooks
          tools: [search]
          unattended: [search]
```

- `incident-triage` is a skill on the **Skills** page. A `harness.run` step names skills the same way, and Dagu copies them into the agent's working directory.
- `page-oncall` is a DAG. Its `description` and `params` become the tool's description and arguments, and each call runs it as a child run.
- `runbooks` is an MCP server connection. The step calls only the tools under `unattended`, and the server's credentials never reach the model.
- `openrouter-main` is a [model connection](/features/connections/models), so the API key stays on the server.

The step's **Chat** tab shows every tool call and its result. See [Skills](/features/skills/) and [Tool Calling](/features/chat/tool-calling).

## Let a Model Choose the Steps {#let-a-model-choose-the-steps}

In an Agent DAG, `type: agent`, the steps are a catalog of actions and `tasks` are goals. Each turn, a model picks the next steps to run, reads what happened, and picks again until every task is settled. It can run only the steps you declare.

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
  - name: check_disk
    description: Report how full the data volume is.
    run: df -h /var/lib/app
  - name: prune_logs
    description: Delete application logs older than 7 days.
    run: find /var/log/app -name '*.log' -mtime +7 -delete

tasks:
  - name: disk_ok
    description: Done when the data volume is under 80% full.
```

Use it when the order depends on what earlier steps reveal. When you can draw the graph, a regular DAG is cheaper and repeats exactly. See [Agent DAGs](/writing-workflows/agent).

## Automate Browsers and Apps {#automate-browsers-and-desktops}

`browser.run` drives Chrome on the host, and `computer.run` drives desktop apps on macOS, Windows, and Linux, such as an ERP client. Write each action in plain words, such as `Click the Sign in button`. A model works out each action on the first run. Later runs replay what it did, and ask the model again only when the page or screen has changed. `browser.extract` and `computer.extract` read values off the screen. See [Browser](/step-types/browser) and [Computer](/step-types/computer).

## Loop Until the Work Is Right {#agent-loops}

An agent that runs once produces a draft. Put a loop around it: a command that checks each attempt, and a person who accepts the result.

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    timeout_sec: 1200
    with:
      provider: claude
      args: ["--permission-mode", "acceptEdits",
             "--allowed-tools", "Bash(make test)"]
      prompt: Make `make test` pass without editing the tests.
    repeat_policy:
      repeat: until
      condition: make test
      limit: 5
      on_limit: fail
    approval:
      prompt: Review the change before it is pushed.
      input: [FEEDBACK]

  - id: push
    depends: fix
    run: git commit -am "Fix failing tests" && git push
```

1. The agent may edit files and run only `make test`. Each attempt stops after 20 minutes.
2. When `make test` fails, the agent runs again and is told where to read the failure. After 5 failed attempts, the step fails.
3. When the tests pass, the run waits for a person. **Approve** runs `push`. **Retry** asks for `FEEDBACK` and reruns the agent with it in its prompt. **Reject** ends the run.

[Agent Loops](/ai/loops/) covers each loop: inner loops closed by a command, outer loops closed by a person, and background loops started by a schedule or an event.

## Connect an AI Client {#write-workflows-with-an-ai-tool}

Every server serves the Model Context Protocol at `/mcp`, such as `http://localhost:8080/mcp`. To connect Claude Code, Codex, Cursor, or another client:

1. Select **Configure** › **Integrations**, then **AI agents**.
2. Select your client, choose a **Role**, and select **Create key**.
3. Run the setup the dialog shows. When the client's first call arrives, the dialog shows **Connected**.

Then ask in plain language, such as "Why did the last `etl-daily` run fail?" or "Write a workflow that backs up Postgres every night at 3:00." The client gets five tools:

| Tool | Use it to | Role |
| --- | --- | --- |
| `dagu_read` | Read DAGs, runs, logs, Wiki pages, and skills | Viewer |
| `dagu_change` | Preview, then apply, changes to DAGs, Wiki pages, and skills | Developer |
| `dagu_execute` | Start, retry, and stop runs, and decide waiting steps | Operator |
| `dagu_watch` | Wait until a run or a DAG changes | Viewer |
| `dagu_sync` | Publish, pull, or discard Git Sync changes | Developer |

Each call acts with the key's role and is written to the server's [audit log](/mcp/auditability).

::: warning Developer means shell access
A key with the **Developer** role can write steps that run commands on the host. Give each client the lowest role that covers its job.
:::

- **Claude, ChatGPT, or several servers:** connect through [Remote MCP](/mcp/dagu-cloud), which needs no inbound port.
- **No running server:** install the `dagu` skill, and your coding tool writes and validates workflow files on its own. A tool without skill support can read [`llms.txt`](https://raw.githubusercontent.com/dagucloud/dagu/main/llms.txt) instead. See [Skill for Coding Tools](/ai/skills).

  ```bash
  gh skill install dagucloud/dagu dagu
  ```

See the [MCP Quickstart](/mcp/quickstart) for roles, keys you create yourself, and first prompts.

## Work With Other Agents {#work-with-other-agents}

| You want to | Use |
| --- | --- |
| Let other agents find a workflow, run it, and read its result | [A2A](/ai/a2a/) |
| Hand work to a remote A2A agent, and use its answer | [`a2a.send`](/step-types/a2a) |
| Call one MCP tool whose arguments you already know, with no model | [`mcp.call`](/step-types/mcp) |

## Add Guardrails {#guardrails}

A model can return a different answer on every run. Bound what it can do, and what reaches production:

| Risk | Control |
| --- | --- |
| Bad output reaches production | [`approval`](/writing-workflows/approval) pauses the run until a person approves, sends the work back, or rejects it |
| A decision needs a person, or input from one | [`human.task`](/writing-workflows/human-tasks) waits without holding a process, and `push_back` reruns the work with feedback |
| An agent touches files or networks it should not | A [sandbox](/writing-workflows/sandbox/agents) (beta) or a [container](/step-types/harness/container/) shows the agent only the files and network that the step allows |
| A provider key reaches the agent or the logs | [Model connections](/features/connections/models) keep the key on the server; [`secrets`](/writing-workflows/secrets) mask it in logs |
| A model calls a tool with side effects | MCP tools run only when listed under `unattended` |
| Text that a model passes to a tool DAG runs as shell code | [Read each input as a quoted shell variable](/features/chat/tool-calling#keep-model-text-out-of-commands), such as `"$city"`, in a command that a POSIX shell runs on the host or in a sandbox. Dagu does not check this. For SSH, containers, and other interpreters, see [Model Output in Shell Commands](/writing-workflows/quoting-and-escaping#model-output-in-shell-commands) |
| A step hangs or repeats without end | `timeout_sec`, `retry_policy.limit`, and `repeat_policy.limit` |
| An AI client does more than its job | Give each client its own [API key](/mcp/authentication) with the lowest role |

## Track Tokens and Cost {#usage}

Each step that calls a model records the number of calls, input and output tokens, and the cost the provider reports, as OpenRouter does. The step's **Chat** tab shows the tokens, and the [REST API](/web-ui/api) returns the totals as `modelUsage` on each step and on the run. Coding agents count too when they use a model connection, and so do Claude Code and Codex on the host with their own login. See [Model Usage](/step-types/llm/reference#model-usage).

## Examples

Complete workflows to copy: [Chat & LLM](/writing-workflows/examples/ai), [Agent DAGs](/writing-workflows/examples/agent), and [Coding Agents](/writing-workflows/examples/harness-run).
