# Examples

Use these examples as copy-paste starting points for common Dagu workflow patterns.

## Workflow Basics

- [Workflow Building Blocks](/writing-workflows/examples/basic) - Commands, graphs, typed values, schedules, containers, AI agents, human tasks, artifacts, and reusable sub-workflows.
- [Control Flow](/writing-workflows/examples/control-flow) - Human tasks, conditions, repetition, routing, nested workflows, and worker placement.
- [Reliability](/writing-workflows/examples/reliability) - Continue-on behavior, retries, backoff, and lifecycle handlers.

## Data & Runtime

- [Data & Variables](/writing-workflows/examples/data-variables) - Environment variables, dotenv files, secrets, parameters, outputs, standard input, runtime context, and artifacts.
- [Scripts & Runtime](/writing-workflows/examples/scripts-runtime) - Shell scripts, sandboxed JavaScript, Python scripts, distributed file dependencies, working directories, shell selection, and reproducible runtimes.

## Integrations & Operations

- [Actions & Integrations](/writing-workflows/examples/actions-integrations) - Custom actions, containers, Kubernetes, SSH, HTTP, jq, sandboxed JavaScript, archive extraction, mail, mailboxes, and Excel workbooks.
- [Scheduling & Queues](/writing-workflows/examples/scheduling-queues) - Schedules, time zones, watched folders, queue assignment, global queues, and notifications.
- [Operations](/writing-workflows/examples/operations) - Retention, logs, timeouts, monitoring, tracing, execution control, and production configuration.

## Testing

- [Testing](/writing-workflows/examples/testing) - Workflow tests for failure handlers, retries, parameters, routing, sub-DAGs, `continue_on`, and schedule dates.

## AI

- [Agent](/writing-workflows/examples/agent) - Goal-driven workflows where an LLM picks each step: judgment, failure recovery, human questions, and dispatching sub-workflows.
- [Chat & LLM](/writing-workflows/examples/ai) - Chat completions with OpenRouter, DAG-level defaults and custom endpoints, response reuse, sessions, extended thinking, workflows as tools, model fallback, and typed decisions that route on confidence.
- [Harness Run](/writing-workflows/examples/harness-run) - Run Codex, OpenCode, and Pi as workflow steps.
