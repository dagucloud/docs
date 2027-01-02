---
description: Read DAGs, runs, logs, and Wiki pages by their dagu:// address, get notified when a run finishes or waits, and use the prompts, run view, and agent guides of a server's /mcp endpoint.
---

# MCP Resources

Your server's `/mcp` endpoint gives every DAG, run, log, and Wiki page a `dagu://` address. Tool results return these addresses, so an agent reads a run again, opens its logs, or follows it to the end from the address alone.

- `dagu_execute` returns a new run's address as `runUri`.
- `dagu_read` returns the address of what it read as `uri`, and `diagnose` returns each failed step's log address as `logUri`.

## Read a Resource {#read-a-resource}

Pass the address as `uri` to `dagu_read`:

```json
{ "uri": "dagu://runs/etl-daily/035ISBqRCtTcXN38ppUhl4" }
```

The result has what it read under `data`, here the run's status, steps, and outputs, and the address under `uri`. To read a DAG's newest run, write `latest` in place of the run ID.

Add a query to filter a list or bound a log. The first address lists the five newest failed runs of `etl-daily`. The second reads the last 50 lines of the `load` step's output:

```text
dagu://runs?name=etl-daily&status=2&limit=5
dagu://runs/etl-daily/035ISBqRCtTcXN38ppUhl4/steps/load/logs?tail=50
```

- **Query:** each address takes the parameters of its `dagu_read` target, listed in [Query Parameters](/mcp/tools#query-parameters). Without one, a step log returns its last 1000 lines.
- **Namespace:** the address of a DAG or a run reads the `default` [namespace](/web-ui/namespaces). Add `?namespace=<name>` for another one, and `library=true` for the DAGs of the [library](/web-ui/namespaces#library) and their runs. The addresses in a result already have them.
- **Logs:** a log address needs the run's own ID, not `latest`. The run's result gives it as `dagRunId`.
- **Errors:** a malformed address fails with `invalid_resource_uri` or `unsupported_resource`, and a missing run, step, or page with `resource_not_found`.

[Addresses](#uri-map) lists every address.

### Attach a Resource to a Prompt

Clients that support MCP resources read the same addresses with `resources/read`, and list the fixed ones, such as `dagu://runs` and the [agent guides](#built-in-references). Attach one to a prompt to give the model its content. In Claude Code, type `@` and pick it, or write `@dagu:dagu://runs`.

`resources/read` takes the same queries as `dagu_read`.

## Get Notified When a Run Changes {#run-subscriptions}

Subscribe to a run, and the server notifies your client when the run waits for a person or finishes. This needs a client or script that supports resource subscriptions.

1. Start the run with [`dagu_execute`](/mcp/tools#dagu-execute) and keep the `runUri` it returns.
2. Subscribe to that address.
3. When `notifications/resources/updated` arrives for the address, read it to see the run's state.

The server checks the run every 2 seconds and notifies when:

- **A step waits for a person.** You get one notification per wait. [Decide the step](/mcp/tools#deciding-waiting-steps), and the server keeps watching.
- **The run finishes** as `succeeded`, `failed`, `aborted`, `partially_succeeded`, or `rejected`. This is the last notification. The subscription also ends when you unsubscribe or the client disconnects.

::: warning Subscribe to the address as `runUri` gives it
Any other address, such as `dagu://dags` or a child run, is accepted but never notifies. A run that does not exist, or that your key cannot see, is refused.
:::

Without subscriptions, pass `wait: true` to `dagu_execute`, or pass the run's address as `uri` to [`dagu_watch`](/mcp/tools#dagu-watch), which returns at each change of the run.

## Start From a Prompt {#built-in-prompts}

The server offers prompts for common jobs. A prompt tells the agent which tools to call and in what order. Prompts that write preview first and save only when you confirm. The debug prompt retries or stops a run only when you ask.

Your client lists the prompts in its prompt or command menu. In Claude Code, run one as a command, with its arguments in order:

```text
/mcp__dagu__dagu_debug_failed_run etl-daily 035ISBqRCtTcXN38ppUhl4
```

`dagu` is the name you gave the server when you added it.

| Prompt | Arguments | The agent |
| --- | --- | --- |
| `dagu_create_dag` | `goal` | Drafts a DAG and previews it |
| `dagu_edit_dag` | `name`, `change` | Reads the DAG, makes only that change, and previews it |
| `dagu_debug_failed_run` | `name`, `dagRunId` | Reads the run and its logs, explains the failure, and proposes the next step |
| `dagu_create_wiki_page` | `path`, `goal` | Drafts a Wiki page and previews it |
| `dagu_edit_wiki_page` | `path`, `change` | Reads the page, makes only that change, and previews it |

Every prompt also takes an optional `namespace`, which defaults to `default`.

## See a Run in the Chat {#mcp-app-run-inspector}

Clients that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), such as Claude and VS Code, draw the runs that `dagu_read` and `dagu_execute` return as an interactive view:

![The run view shows a failed run of etl-daily with its two steps, and the failed step's log open below them](/mcp-resources-run-inspector.png)

- **Logs** opens the scheduler log, or the log of one step.
- **Retry** appears on a finished run that did not succeed, and **Stop** on a running, queued, or waiting one.
- **Refresh** reads the run again.

The buttons call the same tools with the client's API key, so each one passes the same role check and lands in the same audit log as a tool call. Clients without MCP Apps show the result as text.

## Read the Agent Guides {#built-in-references}

The server serves guides written for agents, matched to its version. Its instructions tell every agent to read `authoring` before it writes YAML, and each tool result lists `authoring`, `tools`, and `notifications` under `references`. To see what an agent was told, read a guide yourself:

```json
{ "target": "reference", "name": "authoring" }
```

| Topic | Covers |
| --- | --- |
| `authoring` | Writing and editing DAG YAML |
| `tools` | The five tools in brief |
| `read-tool`, `change-tool`, `execute-tool`, `watch-tool`, `sync-tool` | One tool's inputs, results, and errors |
| `notifications` | Run subscriptions |
| `apps` | The run view in MCP Apps clients |
| `feedback` | Drafting a bug report about the server |

Each guide is also a resource at `dagu://reference/{topic}`. Clients that support MCP skills, such as Claude Code, also load the [Dagu skill](/ai/skills) from the server, so its version always matches the server's.

### Report a Bug Through Your Agent {#report-a-bug}

Ask your agent to report a bug in the server. The `feedback` guide has it rule out misuse, search existing issues, and draft a report with the server's version and with secrets, hostnames, paths, and names replaced. You get a prefilled GitHub issue link to review and submit. The agent files nothing unless you ask it to.

## Addresses {#uri-map}

In the run rows, `…` stands for a run's address, `dagu://runs/{name}/{dagRunId}`. DAG YAML and Wiki pages come back as text, and everything else as JSON. The addresses of DAGs and runs also take [`namespace` and `library`](#read-a-resource) as a query.

| Address | Returns |
| --- | --- |
| `dagu://dags` | DAGs the key can see. Takes the `dags` query. |
| `dagu://dags/{name}/spec` | The DAG's YAML |
| `dagu://runs` | Runs, newest first. Takes the `runs` query. |
| `dagu://runs/{name}/{dagRunId}` | The run's status, steps, errors, and outputs |
| `…/logs` | The scheduler log, and which steps wrote output |
| `…/steps/{step}/logs` | One step's stdout and stderr |
| `…/steps/{step}/foreach` | A foreach step's items, with counts per status |
| `…/steps/{step}/foreach/{item}` | One item, with the status of each body step |
| `…/foreach/{item}/steps/{step}/logs` | One body step's stdout and stderr |
| `…/sub/{subRunId}` | A child run. It takes the same `/logs`, `/steps`, and `/foreach` paths as a run. |
| `dagu://wiki` | The Wiki page tree of the default namespace |
| `dagu://wiki/{namespace}` | One namespace's page tree |
| `dagu://wiki/{namespace}/{path}` | One page, as Markdown. Encode the slashes in `path`, as in `runbooks%2Frestart`. |
| `dagu://reference/{topic}` | One [agent guide](#built-in-references) |

The server also lists `skill://dagu/` files for the skill and a `ui://dagu/run-inspector/` page for the run view. Clients load these themselves.
