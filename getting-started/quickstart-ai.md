---
description: Use AI with Dagu in four ways. Teach a coding tool to write workflows, run a coding agent as a step, let a model pick the next step, or connect an MCP client.
---

# AI Quickstart

AI works with Dagu in two directions: a coding tool or AI client can write and operate workflows, and a workflow step can call a model or run a coding agent. This page tries each one. Only the parts marked **Needs an API key** call a model from Dagu; one OpenRouter key covers them.

```mermaid
flowchart LR
  tool["Coding tool or AI client"] -->|skill| yaml["Workflow file"]
  tool -->|MCP| server["Dagu server"]
  server --> run["Workflow run"]
  run -->|harness.run| agent["Agent CLI"]
  run -->|LLM step| model["Model API"]
```

| Step | What it does | Needs |
| --- | --- | --- |
| [1. Teach Your Coding Tool](#_1-teach-your-coding-tool) | Your coding tool writes and validates workflow YAML | The GitHub CLI |
| [2. Run a Coding Agent](#_2-run-a-coding-agent) | `harness.run` runs an agent CLI as a workflow step | An agent CLI you already use, or an API key |
| [3. Let a Model Pick the Next Step](#_3-let-a-model-pick-the-next-step) | `type: agent` lets a model choose which step runs next | An API key |
| [4. Connect an MCP Client](#_4-connect-an-mcp-client) | An AI client reads runs and starts workflows on a server | A running server |

Install Dagu first with the [Quickstart](/getting-started/quickstart).

## 1. Teach Your Coding Tool

The `dagu` skill teaches an AI coding tool the workflow syntax and the commands that check its work. Install it with the GitHub CLI and pick your tool when asked:

```bash
gh skill install dagucloud/dagu dagu
```

Then ask your tool for a workflow, for example "write a Dagu workflow that backs up `./data` to a dated tar file every night". The skill tells it to look up fields with `dagu schema` and check the file with `dagu validate` instead of guessing. See [Skill for Coding Tools](/ai/skills) for scopes and updates.

## 2. Run a Coding Agent

If Claude Code is installed and signed in under your account, save this as `review.yaml` in a Git repository:

```yaml
working_dir: .

steps:
  - id: review
    action: harness.run
    with:
      provider: claude
      prompt: |
        Review the most recent commit in this repository.
        Do not modify any files.
        Return short Markdown with: summary, risks, and verdict.
    stdout:
      artifact: ai/repository-review.md
```

```bash
dagu start review.yaml
```

Dagu runs `claude -p` in the repository, with the prompt on stdin, and saves the reply as a Markdown artifact. To read it, start the UI with `dagu start-all --dags .`, open **Workflows**, then **review**, and select **Artifacts** in the tab row under **Activity**.

To use another agent you already have, set `provider` to `codex`, `copilot`, `gemini`, `cursor`, `pi`, or another [supported CLI](/step-types/harness/reference#supported-providers). `harness.run` is an ordinary step, so it works with `depends`, retries, approvals, and artifacts. See [Harness Run Examples](/writing-workflows/examples/harness-run).

### Without an Agent CLI

::: info Needs an API key
This version calls a model through [OpenRouter](https://openrouter.ai). Create a key under **Keys** and export it:

```bash
export OPENROUTER_API_KEY=sk-or-...
```
:::

It installs a pinned OpenCode CLI for the run, so nothing else needs to be installed:

```yaml
working_dir: .

tools:
  - anomalyco/opencode@v1.18.11

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: review
    action: harness.run
    with:
      provider: opencode
      managed: false
      model: openrouter/deepseek/deepseek-v4-flash
      prompt: |
        Review the most recent commit in this repository.
        Do not modify any files.
        Return short Markdown with: summary, risks, and verdict.
    stdout:
      artifact: ai/repository-review.md
```

The first run downloads the pinned OpenCode release. `managed: false` makes the step run that CLI. Without it, a run started from the UI goes to the [managed OpenCode server](/step-types/harness/opencode#managed-sessions), which reads neither `tools` nor `secrets`.

## 3. Let a Model Pick the Next Step

::: info Needs an API key
This step uses the same `OPENROUTER_API_KEY`.
:::

With `type: agent` at the top, a workflow becomes an [agent DAG](/writing-workflows/agent). You list the steps the model may use, without `depends`, and state the goal as a task. The model chooses which step runs next until it closes the task. Save this as `triage.yaml`:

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
  - id: disk
    description: Show filesystem usage.
    run: df -h
    output: DISK

  - id: load
    description: Show uptime and load average.
    run: uptime
    output: LOAD

  - id: processes
    description: List processes with CPU and memory usage.
    run: ps aux | head -20

  - id: summarize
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

```bash
dagu start triage.yaml
```

On a healthy machine, the model checks disk and load, skips the process list, runs `summarize`, and closes the task with a reason. Under load it may inspect processes first, so two runs can take different paths to the same goal. In the UI, the **Agent** tab of the run shows each decision, and the **Chat** tab holds the full transcript.

| | `harness.run` | `type: agent` |
| --- | --- | --- |
| The AI's job | Do one scoped task | Choose the next step |
| Step order | Fixed by `depends` | Decided at run time |
| Fits | Coding, review, research, generation | Triage and paths that depend on what earlier steps find |

## 4. Connect an MCP Client

The Model Context Protocol (MCP) is how AI clients use other programs. Here an AI client connects to a running Dagu server and operates it, with the same permissions as over the REST API. Start a server:

```bash
dagu start-all
```

In the client, add an HTTP (Streamable HTTP) MCP server named `dagu` with the URL `http://localhost:8080/mcp`. The client then gets [tools](/mcp/tools) to read workflows and runs, change workflows, and start, stop, and retry runs.

The server uses built-in authentication by default, so create an [API key](/server-admin/authentication/api-keys) and send it as a bearer token. Give the key the smallest role that fits: `viewer` to inspect, `operator` to also start and stop runs. The [MCP Quickstart](/mcp/quickstart) covers remote URLs and authentication, and [Clients](/mcp/clients/) has the setup for each client.

## Next Steps

- [AI](/ai/): every AI feature on one page, including approval gates and sandboxing
- [Coding agents](/step-types/harness/): providers, configuration, fallbacks, and sandboxed runs
- [Agent DAG Examples](/writing-workflows/examples/agent): failure recovery, asking a person, and sub-workflows
- [LLM Steps](/step-types/llm/): `chat.completion`, local models, and providers
- [MCP Tools](/mcp/tools): what a connected client can read and change
