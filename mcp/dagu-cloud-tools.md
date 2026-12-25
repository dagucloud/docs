---
description: The tools Dagu Cloud's MCP endpoint gives a client, to read what every server reported, act on alerts, and call one server's own tools.
---

# Dagu Cloud Tools

Dagu Cloud's endpoint, `https://console.dagu.sh/mcp`, gives a client these tools across every server in the workspaces it may reach. The client picks the tool and fills in the fields from your request. To connect a client, see [Connect a Client](/mcp/dagu-cloud-clients).

| Tool | Use it to |
| --- | --- |
| `dagu_read` | Read what servers reported, or one server's DAGs, runs, and logs |
| `dagu_show` | Read as `dagu_read` does, and draw the answer [in the chat](/mcp/dagu-cloud#in-the-chat) |
| `dagu_execute` | Act on alerts, and start, retry, stop, or decide runs on a server |
| `dagu_change` | Preview and apply DAG and Wiki changes on a server |

A connection gets `dagu_execute` only where it may operate, and `dagu_change` only where it may edit. See [Control What a Client Can Do](/mcp/dagu-cloud-access#what-a-call-may-do).

## Read What Servers Reported {#read-what-servers-reported}

Without `server`, `dagu_read` answers from what the servers reported to Dagu Cloud. These reads work while a server is offline.

| `target` | Answer |
| --- | --- |
| `attention` (default) | What needs a person: runs waiting for a decision, open alerts, and failures, most urgent first |
| `servers` | Every server and how it is doing |
| `server` | One server's health |
| `alerts` | Open alerts, or resolved ones with `resolved: true` |
| `alert` | One alert, by the `alert` ref an earlier answer gave, with what people did about it |
| `runs` | Runs in progress, then newest first. Filter with `workflow`, `status`, and `since` (`24h`, `7d`, or `30d`). |
| `workflows` | How each workflow went over `since` (`7d` or `30d`), most failed first |

`workspace` keeps one Dagu Cloud workspace. `server` takes `workspace/server`, a server name, or a `serverRef` from an earlier answer. Every row links to the same item in Dagu Console.

## Act on an Alert {#act-on-an-alert}

`dagu_execute` acts on an open alert by its `alert` ref:

| `action` | Effect |
| --- | --- |
| `acknowledge` | Records that a person is on the alert, stops its reminders, and tells PagerDuty |
| `unacknowledge` | Takes the acknowledgement back |
| `snooze` | Pauses the reminders `for` `1h`, `4h`, `24h`, or until `morning`, 09:00 in the workspace's time zone |

## Call a Server {#call-a-server}

With `server`, Dagu Cloud forwards the call to that server through [Remote MCP](/overview/cloud-remote-access), with the inputs of the server's own [tools](/mcp/tools). A read of a run or a DAG, and an action on a run, can leave `server` out: Dagu Cloud finds the server that reported it, and names the candidates when several did.

| Tool | Forwards |
| --- | --- |
| `dagu_read` | `run`, `run_logs`, `step_log`, `foreach_items`, `foreach_item`, `dags`, `dag`, `dag_spec`, `dag_profile`, `dag_search`, `wiki`, `wiki_page`, `wiki_search`, `references`, `reference`, and `uri` from a server's answer |
| `dagu_execute` | `start`, `enqueue`, `retry`, `stop`, `approve`, `reject`, and `push_back` |
| `dagu_change` | DAG and Wiki change types, with `mode: "preview"` before `mode: "apply"` |

- **Follow a run:** pass `wait` to `dagu_execute`. Dagu Cloud follows the run for up to 50 seconds, until it finishes or stops at a step that waits for a person. Read the run again to follow it further.
- **Decide a waiting step:** pass the run's `attemptId` from your last read. The server must also allow [remote approvals](/overview/cloud-remote-access#approvals).

## Start From a Prompt {#prompts}

| Prompt | Use |
| --- | --- |
| `dagu_triage` | Find what needs a person across the connected servers, and say what to do first. Optional `workspace`. |
| `dagu_debug_failed_run` | Explain why an alert's workflow fails, from its errors and recent runs, and propose a fix. Takes the `alert` ref. |
