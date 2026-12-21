---
title: AI
description: Run models and coding agents as workflow steps, or let AI clients such as Claude Code and Cursor read, write, and run workflows over MCP.
---

# AI

AI meets your workflows in two directions:

- **AI inside a workflow.** A step sends a prompt to a model, or runs a coding agent such as Claude Code or Codex. The step gets dependencies, retries, approvals, logs, and artifacts like any other step.
- **AI clients operating the server.** An AI client connects to the server's MCP endpoint and reads runs and logs, writes and validates workflows, starts runs, and answers steps that wait for a person.

Both are built into the single binary. Nothing extra needs to be installed on the server.

```mermaid
flowchart LR
    subgraph OUT["Clients operate the server"]
        CL["AI client"] -->|MCP| SV["Server"]
    end
    subgraph IN["AI inside a workflow"]
        RUN["Workflow run"] -->|chat.completion| API["Model API"]
        RUN -->|harness.run| CLI["Agent CLI"]
    end
    SV -->|starts| RUN

    style CL stroke:#3b82f6,stroke-width:1.6px
    style SV stroke:#f59e0b,stroke-width:1.6px
    style RUN stroke:#f59e0b,stroke-width:1.6px
    style API stroke:#22c55e,stroke-width:1.6px
    style CLI stroke:#22c55e,stroke-width:1.6px
```

## Pick a Starting Point

| You want to | Use | Guide |
|---|---|---|
| Send a prompt to a model and use the reply | `action: chat.completion` | [LLM Steps](/step-types/llm/) |
| Let a model call your workflows as functions | `with.dags` on `chat.completion` | [Tool Calling](/features/chat/tool-calling) |
| Get typed answers to fixed questions, then branch | `action: decision.evaluate` | [Decision Steps](/step-types/decision) |
| Run Claude Code, Codex, Copilot, or another agent CLI | `action: harness.run` | [Coding agents](/step-types/harness/) |
| Rerun an agent until tests pass, or until a person accepts | `repeat_policy`, `human.task` | [Agent Loops](/ai/loops/) |
| Let a model decide which step runs next | `type: agent` | [Agent DAGs](/writing-workflows/agent) |
| Call a remote MCP tool or A2A agent with no model | `action: mcp.call`, `action: a2a.send` | [MCP Call](/step-types/mcp), [A2A](/step-types/a2a) |
| Let an AI client write, run, and debug workflows | The server's `/mcp` endpoint | [MCP Quickstart](/mcp/quickstart) |
| Let other AI agents run a workflow over A2A | A publishing file and `a2a.enabled` | [Publish DAGs as A2A Agents](/ai/a2a-agents) |
| Give a model or agent shared instructions, such as a policy or a checklist | The **Skills** page and `with.skills` | [Skills](/features/skills) |
| Teach a coding tool to write workflow YAML with no server | The `dagu` skill | [Skill for Coding Tools](/ai/skills) |

New to this? The [AI Quickstart](/getting-started/quickstart-ai) runs a coding agent and an Agent DAG with one OpenRouter key.

## AI Inside a Workflow

### Call a Model

`action: chat.completion` sends a prompt to a provider. The reply becomes the step's output, so the next step can use it.

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: collect
    run: ./collect-errors.sh
    output: ERRORS

  - id: classify
    action: chat.completion
    depends: collect
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: |
        Group these errors by root cause. Reply with a Markdown list.
        ${ERRORS}
    output: SUMMARY
```

The `secrets` entry reads the key at run time and masks it in logs. The run's **Chat** tab shows the prompt and the reply.

Built-in providers are `openai`, `anthropic`, `gemini`, `openrouter`, `zai`, `opencode`, and `local`. `local` targets any OpenAI-compatible server, such as Ollama or vLLM, so prompts never leave your machine. See [Providers & Endpoints](/step-types/llm/providers) and [Local Models](/step-types/llm/local-models).

### Run a Coding Agent

`action: harness.run` starts an agent CLI as a step. The agent works in the step's working directory, and its reply is the step's stdout.

```yaml
steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      prompt: |
        Review the most recent commit. Do not modify any files.
        Return short Markdown with: summary, risks, and verdict.
    stdout:
      artifact: review.md
    retry_policy:
      limit: 2
      interval_sec: 30
```

The reply is saved as `review.md` on the run's **Artifacts** tab. Built-in providers include `claude`, `codex`, `copilot`, `gemini`, `cursor`, `opencode`, `aider`, and `goose`; see [Supported Providers](/step-types/harness/#supported-providers). The CLI must be on the worker's `PATH`, installed with [`tools`](/writing-workflows/tools), or supplied by a [sandbox container](/step-types/harness/sandbox/).

### Loop Until the Work Is Right

An agent that runs once produces a draft. Add `repeat_policy` to rerun it until a command such as `make test` passes, and a `human.task` with `push_back` to let a person send the work back with feedback. [Agent Loops](/ai/loops/) shows each loop with complete workflows.

### Let a Model Choose the Order

In a `type: agent` workflow, steps are a catalog of actions instead of a plan. You state goals under `tasks`, and a model picks one action per turn, observes the result, and picks again until every goal is settled. The run's **Agent** tab shows the order it chose. See [Agent DAGs](/writing-workflows/agent).

## AI Clients Operating the Server {#write-workflows-with-an-ai-tool}

Every server serves the Model Context Protocol at `/mcp`, behind the same authentication as the REST API:

```text
http://localhost:8080/mcp
```

Connect an MCP client such as Claude Code, Codex, Cursor, or VS Code, then describe what you want in chat. The client can:

- **Write workflows.** It reads the server's authoring reference, previews each edit, and saves only YAML that builds.
- **Run and debug.** It starts runs, reads their logs, and explains why a step failed.
- **Act on waiting steps.** It lists steps waiting for a person and approves, rejects, or pushes them back.

Each call is recorded in the server's audit log under the client's credential. Start with the [MCP Quickstart](/mcp/quickstart), then pick your client in [Clients](/mcp/clients/). To reach every server in a workspace through one endpoint, use [Dagu Cloud MCP](/mcp/dagu-cloud).

When the tool edits files and no server is running, install the `dagu` skill instead:

```bash
gh skill install dagucloud/dagu dagu
```

[Skill for Coding Tools](/ai/skills) covers the skill, `llms.txt`, and the validation commands to give the tool.

## Guardrails

A model in the path makes results non-deterministic. These workflow features bound what an agent can do and what reaches production:

- **Approval gates.** [`approval`](/writing-workflows/approval) pauses a step after it runs until a person approves. `rewind_to` sends rejected work back to an earlier step instead of failing the run.
- **Human tasks.** A [`human.task`](/writing-workflows/human-tasks) step waits for a person without holding a process, and `push_back` reruns the agent with their feedback.
- **Sandboxes.** [Sandboxed Execution](/step-types/harness/sandbox/) runs an agent CLI in a container with declared mounts, network mode, and credentials.
- **Secrets.** [Secrets](/writing-workflows/secrets) keep provider keys out of YAML and mask them in logs.
- **Limits.** `timeout_sec`, `retry_policy.limit`, and `repeat_policy.limit` bound time and attempts.

## Next Steps

<div class="overview-card-grid">
  <div class="overview-card">
    <h3><a href="/getting-started/quickstart-ai">AI Quickstart</a></h3>
    <p>Run a coding agent and an Agent DAG in five minutes with one OpenRouter key.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/step-types/llm/">LLM Steps</a></h3>
    <p><code>chat.completion</code>: providers, sessions, structured output, files, and model fallback.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/step-types/harness/">Harness</a></h3>
    <p>Agent CLIs as steps, custom harnesses, structured results, and sandboxes.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/ai/loops/">Agent Loops</a></h3>
    <p>Rerun an agent until a check passes, and let a person push work back.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/writing-workflows/agent">Agent DAGs</a></h3>
    <p>Declare goals instead of order, and let a model pick the next action.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/mcp/quickstart">MCP Quickstart</a></h3>
    <p>Connect an AI client to a running server with a scoped API key.</p>
  </div>
</div>

More complete workflows: [Chat & LLM Examples](/writing-workflows/examples/ai), [Agent DAG Examples](/writing-workflows/examples/agent), and [Harness Run Examples](/writing-workflows/examples/harness-run).
