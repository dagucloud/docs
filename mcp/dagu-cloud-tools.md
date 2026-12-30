---
description: The tools Dagu Cloud's MCP endpoint gives a client, to read what every server reported, choose servers by label, act on alerts, and call one server's own tools.
---

# Dagu Cloud Tools

Dagu Cloud's endpoint, `https://console.dagu.sh/mcp`, gives a client these tools across every server in the workspaces it may reach. The client picks the tool and fills in the fields from your request. To connect a client, see [Connect a Client](/mcp/dagu-cloud-clients).

| Tool | Use it to |
| --- | --- |
| `dagu_read` | Read what servers reported, or one server's DAGs, runs, logs, and skills |
| `dagu_show` | Read as `dagu_read` does, and draw the answer [in the chat](/mcp/dagu-cloud#in-the-chat) |
| `dagu_execute` | Act on alerts, and start, retry, stop, backfill, or decide runs on a server |
| `dagu_change` | Preview and apply changes to a server's DAGs, Wiki pages, and skills |
| `dagu_watch` | Wait until a run or a DAG on a server changes |

A connection gets `dagu_execute` only where it may operate, and `dagu_change` only where it may edit. See [Control What a Client Can Do](/mcp/dagu-cloud-access#what-a-call-may-do).

## Read What Servers Reported {#read-what-servers-reported}

Without `server`, `dagu_read` answers from what the servers reported to Dagu Cloud. These reads work while a server is offline.

| `target` | Answer |
| --- | --- |
| `attention` (default) | What needs a person: runs waiting for a decision, open alerts, and failures, most urgent first |
| `servers` | Every server, its labels, and how it is doing |
| `server` | One server's health and labels |
| `alerts` | Open alerts, or resolved ones with `resolved: true` |
| `alert` | One alert, by the `alert` ref an earlier answer gave, with what people did about it |
| `runs` | Runs in progress, then newest first. Filter with `workflow`, `status`, and `since` (`24h`, `7d`, or `30d`). |
| `workflows` | How each workflow went over `since` (`7d` or `30d`), most failed first |

`workspace` keeps one Dagu Cloud workspace. `server` takes `workspace/server`, a server name, or a `serverRef` from an earlier answer. Every row links to the same item in Dagu Console.

## Choose Servers by Label {#labels}

A workspace owner labels each server, such as `env=prod` or `region=eu-west`, with **Edit labels** on the server's page in Dagu Console. Every member sees the labels on the server page and in the servers list.

To work on a group of servers, the client reads `servers` with a `selector`, then calls each server by the `serverRef` the answer gives:

```json
{ "target": "servers", "selector": "env=prod,region=eu-*" }
```

A selector keeps the servers that match every term. It takes the terms of a [label filter](/writing-workflows/labels#filter-syntax), such as `env=prod`, `region=eu-*`, and `!deprecated`.

## Act on an Alert {#act-on-an-alert}

`dagu_execute` acts on an open alert by its `alert` ref:

| `action` | Effect |
| --- | --- |
| `acknowledge` | Records that a person is on the alert, stops its reminders, and tells PagerDuty |
| `unacknowledge` | Takes the acknowledgement back |
| `snooze` | Pauses the reminders `for` `1h`, `4h`, `24h`, or until `morning`, 09:00 in the workspace's time zone |

## Call a Server {#call-a-server}

With `server`, Dagu Cloud forwards the call to that server through [Remote MCP](/overview/cloud-remote-access), with the inputs of the server's own [tools](/mcp/tools). A read of a run or a DAG, and an action on a run, can leave `server` out: Dagu Cloud finds the server that reported it, and names the candidates when several did.

### Read {#server-reads}

`dagu_read` reads these [targets](/mcp/tools#read-targets) from the server as it is now:

| About | `target` |
| --- | --- |
| Runs | `run`, `diagnose`, `run_logs`, `step_log`, `foreach_items`, `foreach_item` |
| DAGs | `dags`, `dag`, `dag_spec`, `dag_profile`, `dag_search` |
| What a new DAG can use | `connections`, `connection`, `nodes`, `node`, `inventories`, `skills`, `skill`, `skill_file` |
| Pages and files | `wiki`, `wiki_page`, `wiki_search`, `references`, `reference`, `workbook` |

It also reads a `uri` from a server's answer. `workbook` reads any file the server can read, so it needs the same access as a DAG change.

### Act {#server-actions}

`dagu_execute` sends these actions to the server:

| `action` | Effect |
| --- | --- |
| `start`, `enqueue` | Start a DAG now, or put it in its queue |
| `retry`, `stop` | Retry a run, whole or from a step, or stop it |
| `backfill`, `backfill_resume`, `backfill_cancel` | Run a DAG for past times of its schedule, run again the slots that neither succeeded nor were skipped, or cancel the backfill. See [Backfill Past Schedule Times](/mcp/tools#backfilling). |
| `approve`, `reject`, `push_back` | Decide a step that waits for a person |

- **Name the server** for `start`, `enqueue`, and the backfill actions. No report tells Dagu Cloud where a new run or a backfill belongs.
- **Preview first:** with `dryRun: true`, a `retry` from a step returns the steps it would run again, and a `backfill` returns its slots. Nothing starts. The view in the chat shows a retry's plan as a **Retry preview**.
- **Pick a profile:** `profile` gives one `start`, `enqueue`, or `backfill` a [runtime profile](/writing-workflows/runtime-profiles).
- **Follow a run:** pass `wait`. Dagu Cloud follows the run for up to 50 seconds, until it finishes or stops at a step that waits for a person. Follow it further with `dagu_watch`.
- **Decide a waiting step:** pass the run's `attemptId` from your last read. The server must also allow [remote approvals](/overview/cloud-remote-access#approvals).

### Change {#server-changes}

`dagu_change` creates, edits, renames, and deletes the server's DAGs, Wiki pages, and skills, with the server's [change types](/mcp/tools#change-types). The client calls it with `mode: "preview"` first, and with `mode: "apply"` once the preview passes.

A call through Dagu Cloud never gets the `manager` role, so the server refuses `set_dag_profile` and `clear_dag_profile`. Set a DAG's default profile on the server.

### Wait for a Change {#watch}

`dagu_watch` waits until a run, a DAG, or a DAG's YAML changes, so the client does not read it again and again. `target` is `run`, `dag`, or `dag_spec`.

1. The first call answers at once, with the current state and its `version`.
2. The next call passes that `version` as `since`. It answers when the state changes, or after `waitTimeoutSeconds`, at most 50, with `changed: false`.

Servers older than Dagu 2.31 refuse `dagu_watch`, and the client reads with `dagu_read` there.

### Namespaces and Library DAGs {#namespaces}

On a server with [namespaces](/web-ui/workspaces#namespaces-in-v3-0) on, a call goes to the `default` namespace unless it passes `namespace`. `dag_search` and `wiki_search` without `namespace` search every namespace the person can see.

`library: true` addresses the library DAGs, those in `paths.alt_dags_dir`, instead of the namespace's own DAGs of the same name. It works for reads and for `start`, `retry`, and `stop`, not for `dagu_change` or `dagu_watch`.

## Start From a Prompt {#prompts}

| Prompt | Use |
| --- | --- |
| `dagu_triage` | Find what needs a person across the connected servers, and say what to do first. Optional `workspace`. |
| `dagu_debug_failed_run` | Explain why an alert's workflow fails, from its errors and recent runs, and propose a fix. Takes the `alert` ref. |
| `dagu_create_dag` | Write a DAG on a server from what the server's DAGs can use, save it, and run it until it succeeds. Takes `server` and `goal`. |
| `dagu_fix_dag` | Find why a DAG's run failed, fix the DAG, and run it until it succeeds. Takes `server` and `dag`. Optional `run` names the failed run; the latest run otherwise. |

Only connections that may edit get `dagu_create_dag` and `dagu_fix_dag`. Both tell the client to preview each change before it applies it, and to stop after three failed runs and say what blocks the DAG. `dagu_create_dag` also tells it to choose a name no DAG has, unless you ask to replace one. On a server with namespaces on, both take the namespace as `project`.
