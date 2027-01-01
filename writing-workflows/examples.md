---
description: Copyable workflows grouped by task, from parallel steps and retries to containers, schedules, approvals, workflow tests, and LLM steps.
---

# Examples

Each example is a short workflow you can copy, edit, and run with `dagu start`. Find the task below, or browse the pages by area.

Dagu also fills an empty DAGs folder with six starter workflows. See [Quickstart](/getting-started/quickstart).

## Find an Example

| I want to | Example |
| --- | --- |
| Run steps in parallel, then join | [Building Blocks](/writing-workflows/examples/basic#commands-become-a-graph) |
| Run one step in a container | [Building Blocks](/writing-workflows/examples/basic#run-a-step-in-docker-or-podman) |
| Call a reusable workflow | [Building Blocks](/writing-workflows/examples/basic#compose-reusable-workflows) |
| Retry transient errors, then alert | [Reliability](/writing-workflows/examples/reliability#retry-on-failure) |
| Keep going when an optional step fails | [Reliability](/writing-workflows/examples/reliability#continue-on-failure) |
| Approve before production | [Control Flow](/writing-workflows/examples/control-flow#approve-before-production) |
| Run a child workflow per file | [Control Flow](/writing-workflows/examples/control-flow#parallel-distributed-tasks) |
| Poll until an export finishes | [Control Flow](/writing-workflows/examples/control-flow#repeat-until-condition) |
| Read secrets | [Data & Variables](/writing-workflows/examples/data-variables#secrets) |
| Pass values to later steps | [Data & Variables](/writing-workflows/examples/data-variables#output-variables) |
| Run Python with a pinned version | [Scripts & Runtime](/writing-workflows/examples/scripts-runtime#python-scripts) |
| Run on the last business day | [Scheduling & Queues](/writing-workflows/examples/scheduling-queues#business-days) |
| Process each file that arrives | [Scheduling & Queues](/writing-workflows/examples/scheduling-queues#watched-folder) |
| Cap concurrent runs across workflows | [Scheduling & Queues](/writing-workflows/examples/scheduling-queues#queue-management) |
| Stop a long run and clean up | [Operations](/writing-workflows/examples/operations#timeout-cleanup) |
| Test a failure handler without running commands | [Testing](/writing-workflows/examples/testing) |
| Summarize text with an LLM | [Building Blocks](/writing-workflows/examples/basic#call-an-llm) |
| Run a coding agent as a step | [Harness Run](/writing-workflows/examples/harness-run) |

## Browse by Area

| Page | Covers |
| --- | --- |
| [Building Blocks](/writing-workflows/examples/basic) | Graphs, typed values, schedules, containers, LLM and agent steps, human input, sub-workflows. |
| [Control Flow](/writing-workflows/examples/control-flow) | Conditions, routing, loops, approvals, fan-out, worker placement. |
| [Reliability](/writing-workflows/examples/reliability) | Retries with an alert handler, lost connections, `continue_on`, known exit codes, run-level retry. |
| [Data & Variables](/writing-workflows/examples/data-variables) | `env` and `.env` files, secrets, typed parameters, outputs, stdin, persistent state, artifacts, run context. |
| [Scripts & Runtime](/writing-workflows/examples/scripts-runtime) | Shell, Python, JavaScript, direct exec, Nix, files for workers. |
| [Actions & Integrations](/writing-workflows/examples/actions-integrations) | Containers, Kubernetes, SSH, SFTP, HTTP, readiness waits, PostgreSQL, MCP, A2A, jq, archives, Excel, mail, mailboxes, custom actions. |
| [Scheduling & Queues](/writing-workflows/examples/scheduling-queues) | Time zones, business days, catch-up of missed runs, watched folders, shared queues, always-on services, failure email. |
| [Operations](/writing-workflows/examples/operations) | Fleet patching by node, clean timeouts, step limits, retention, OpenTelemetry tracing, locked run inputs. |
| [Testing](/writing-workflows/examples/testing) | Workflow tests for handlers, retries, routing, sub-DAGs, dates. |
| [Chat & LLM](/writing-workflows/examples/ai) | Chat completions, local models, fields from a PDF, sessions, reasoning, workflows as tools, model fallback, typed routing. |
| [Agent DAG](/writing-workflows/examples/agent) | Workflows where an LLM picks each step. |
| [Harness Run](/writing-workflows/examples/harness-run) | Codex, Claude Code, OpenCode, and Pi as steps, validated JSON, fallback to another agent. |
