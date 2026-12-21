---
description: The dagu:// resource URIs Dagu's MCP server exposes, how to read and subscribe to them, and its built-in guides, skill, prompts, and run inspector.
---

# MCP Resources

Every DAG, run, log, and Wiki page that Dagu's MCP server returns has a `dagu://` URI. A client reads a URI with `resources/read`, or with `dagu_read` and `uri`, and can subscribe to a run to hear when it finishes or starts waiting for a person.

## URI Map

Runs are the deepest family. A child run and a foreach item repeat the same shapes beneath them:

```text
dagu://runs/{name}/{dagRunId}               run details
├── /logs                                   scheduler log
├── /steps/{stepName}/logs                  step log
├── /steps/{stepName}/foreach               foreach items
│   └── /{item}                             one item
│       └── /steps/{bodyStepName}/logs      body step log
└── /sub/{subRunId}                         child run
    └── /steps/...                          same step shapes
```

| URI | Type | Content |
| --- | --- | --- |
| `dagu://dags` | JSON | DAGs visible to the caller |
| `dagu://dags?{query}` | JSON | DAGs filtered with the `dags` [query parameters](/mcp/tools#query-parameters) |
| `dagu://dags/{name}/spec` | YAML | A DAG's current YAML |
| `dagu://runs` | JSON | Runs visible to the caller |
| `dagu://runs?{query}` | JSON | Runs filtered with the `runs` query parameters. `status` may repeat. |
| `dagu://runs/{name}/{dagRunId}` | JSON | Run details under `dagRunDetails`, with the run's `outputs` beside it |
| `dagu://runs/{name}/{dagRunId}/logs` | JSON | Scheduler log, and which steps wrote stdout or stderr |
| `.../steps/{stepName}/logs` | JSON | stdout and stderr of one step |
| `.../steps/{stepName}/foreach` | JSON | Items of a foreach step, with counts per status |
| `.../steps/{stepName}/foreach/{item}` | JSON | One item, with the status of each body step |
| `.../foreach/{item}/steps/{bodyStepName}/logs` | JSON | stdout and stderr of one body step |
| `dagu://runs/{name}/{dagRunId}/sub/{subRunId}` | JSON | A child run's details and outputs |
| `dagu://wiki` | JSON | Wiki page tree of the default namespace |
| `dagu://wiki/{namespace}` | JSON | Wiki page tree of one namespace |
| `dagu://wiki/{namespace}/{path}` | Markdown | One Wiki page |
| `dagu://reference`, `dagu://reference/{topic}` | JSON, Markdown | [Built-in guides](#built-in-references) |
| `skill://dagu/{path}` | Markdown | Files of the [bundled skill](#bundled-skill) |
| `ui://dagu/run-inspector/v12` | HTML app | The [run inspector](#mcp-app-run-inspector) |

`latest` in place of `dagRunId` reads the newest run's details, but not its logs. Read the details first and use the `dagRunId` they return.

DAG and run URIs address the default namespace. Add `?namespace=<name>` for another [namespace](/web-ui/namespaces), and `library=true` for its [library](/web-ui/namespaces#library) DAGs. Every URI a result returns outside the default namespace carries them, so it reads back the same namespace.

## Read a Resource

Pass a URI to `dagu_read`:

```json
{ "uri": "dagu://runs/report-weekly/0358gsLsLlEtvXyEN4vOoX/steps/render/logs?stream=stderr&tail=50" }
```

Lists and logs take the same query parameters as their [`dagu_read` targets](/mcp/tools#query-parameters):

- **Run logs** take `tail` (1 to 10000).
- **Step logs** take `stream`, and one of `tail`, `head`, or `offset`, with `limit`. Without one, the last 1000 lines.
- **Wiki lists** take `page`, `perPage` (1 to 200), `flat`, `sort`, `order`, and `prefix`. In tree mode, paging selects direct children and each directory keeps its descendants; in flat mode it selects pages.
- **Foreach items** take `status`, `parent`, `page`, and `perPage`.

A Wiki page path is one URI segment, so encode its slashes. The same path in two namespaces has two URIs:

```text
dagu://wiki/operations/runbooks%2Frestart
dagu://wiki/operations?prefix=runbooks&flat=true&sort=mtime&order=desc&perPage=20
```

The deprecated `dagu://docs` URIs still resolve through `dagu_read` `uri`, but not through `resources/read`.

## Run Subscriptions

A client that supports resource subscriptions can subscribe to `dagu://runs/{name}/{dagRunId}`, the `runUri` that `dagu_execute` returns. Dagu checks the run every 2 seconds and sends `notifications/resources/updated` when it changes state in a way the client needs to know:

```mermaid
sequenceDiagram
  participant C as Client
  participant D as Dagu
  C->>D: dagu_execute start
  D-->>C: runUri
  C->>D: resources/subscribe runUri
  Note over D: step waits for a person
  D-->>C: resource updated
  C->>D: dagu_execute approve
  Note over D: run finishes
  D-->>C: resource updated
  C->>D: resources/read runUri
```

- **Waiting:** the run stops at a step that waits for a person. Dagu keeps watching.
- **Terminal:** the run ends as `succeeded`, `failed`, `aborted`, `partially_succeeded`, or `rejected`.

A client without subscriptions passes `wait: true` to `dagu_execute`, or reads the run again with `dagu_read`. Calls through Dagu Cloud have no subscriptions.

## Built-in References

The server bundles guides written for agents, so they match the server's version:

| Topic | Content |
| --- | --- |
| `authoring` | How to write and edit DAG YAML through MCP. Agents read it before writing YAML. |
| `tools` | Short reference for the three tools |
| `read-tool`, `change-tool`, `execute-tool` | Full input, output, and error contract of each tool |
| `notifications` | How run subscriptions work |
| `apps` | How the run inspector works in MCP Apps hosts |
| `feedback` | How to draft a Dagu bug report for the user to submit |

Read one with `{ "target": "reference", "name": "authoring" }` or `{ "uri": "dagu://reference/authoring" }`. Every tool result lists `authoring`, `tools`, and `notifications` under `references`.

The `feedback` guide has the agent rule out misuse, search existing issues, and draft a redacted report with the server's Dagu version and a prefilled GitHub issue link. The user reviews and submits it. Dagu files nothing.

## Bundled Skill

The server serves the [Dagu skill](/ai/skills) embedded in its binary through the MCP Skills extension. Clients that support it list the skill with `skills/list` and read its files as `skill://dagu/SKILL.md` and `skill://dagu/references/{file}.md`. The content changes only when the binary does. Clients without the extension use the built-in references instead.

## MCP App Run Inspector

Hosts that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) draw run results from `dagu_read` and `dagu_execute` in an interactive inspector. It shows recent runs, run and step status, the scheduler log, and each step's log, with **Refresh**, **Stop**, and **Retry** controls. Those controls call the same tools, so permissions and audit records are unchanged. Other hosts get the same results as text.

## Built-in Prompts

| Prompt | Arguments | What it asks the agent to do |
| --- | --- | --- |
| `dagu_create_dag` | `goal` | Draft a DAG, preview it, then apply it |
| `dagu_edit_dag` | `name`, `change` | Read the DAG, make a scoped edit, preview, then apply |
| `dagu_create_wiki_page` | `path`, `goal` | Draft a Wiki page, preview, then create it |
| `dagu_edit_wiki_page` | `path`, `change` | Read a Wiki page, make a scoped edit, preview, then apply |
| `dagu_debug_failed_run` | `name`, `dagRunId` | Read the run and its logs, explain the failure, and offer a retry or stop |

Every prompt also takes `namespace`, which defaults to `default`.

Dagu Cloud's endpoint has its own [prompts](/mcp/tools#prompts).
