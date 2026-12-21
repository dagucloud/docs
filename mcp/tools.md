---
description: The four Dagu MCP tools, dagu_read, dagu_change, dagu_execute, and dagu_watch, with their targets, actions, inputs, results, and example calls.
---

# MCP Tools

Dagu's MCP server has four tools: `dagu_read` looks at state, `dagu_change` edits definitions, `dagu_execute` runs work and decides waiting steps, and `dagu_watch` waits for a run or a DAG to change. Each takes one JSON object, and one field in it picks the operation.

| Tool | Use it to | Operation field | Minimum role |
| --- | --- | --- | --- |
| [`dagu_read`](#dagu-read) | Read DAGs, runs, logs, Wiki pages, skills, nodes, the upgrade state, and built-in guides | `target`, or `uri` | `viewer`, or `admin` for `upgrade` |
| [`dagu_change`](#dagu-change) | Create, rename, or delete DAGs, set a DAG's default profile, and edit Wiki pages and skills | `type`, with `mode` | `developer` |
| [`dagu_execute`](#dagu-execute) | Start, enqueue, retry, and stop runs, decide waiting steps, backfill, add a worker, and upgrade Dagu | `action` | `operator`, or `admin` for `add_worker` and `upgrade` |
| [`dagu_watch`](#dagu-watch) | Wait until a run, a DAG, or a DAG's YAML changes, instead of reading it again and again | `target`, or `uri` | `viewer` |

The role is the caller's [role](/mcp/authentication#roles), from its API key or user.

```mermaid
sequenceDiagram
  participant A as Agent
  participant D as Dagu
  A->>D: dagu_read: reference authoring
  A->>D: dagu_change: mode preview
  D-->>A: valid, or errors to fix
  A->>D: dagu_change: mode apply
  A->>D: dagu_execute: start, wait
  D-->>A: run status and outputs
  A->>D: dagu_read: run, step_log
```

This is a typical agent session. The instructions the server sends each client ask for the same order: read the authoring guide before writing YAML, and preview before applying.

## dagu_read {#dagu-read}

`dagu_read` reads current state and never changes it. Address a read in one of two ways, never both:

- **Target mode:** `target` plus the fields that target needs.
- **URI mode:** `uri` alone, with a `dagu://` URI from an earlier result. See [Resources](/mcp/resources).

### Read Targets

| Target | Returns | Required | Optional |
| --- | --- | --- | --- |
| `dags` | DAG list, each with its spec URI | | `query` |
| `dag` | One DAG: schedule, next and upcoming runs, latest run, steps | `name` | |
| `dag_spec` | The DAG's YAML and its validation errors | `name` | |
| `dag_profile` | The DAG's default [runtime profile](/writing-workflows/runtime-profiles) | `name` | |
| `dag_search` | DAGs whose YAML contains the text, with matching lines | `search` | `workspace`, `cursor`, `limit` |
| `runs` | Runs, newest first | | `query` |
| `run` | One run: status, `attemptId`, steps, errors, outputs | `name`, `dagRunId` | `subRunId` |
| `run_logs` | Scheduler log, and which steps wrote stdout or stderr | `name`, `dagRunId` | `query` |
| `step_log` | stdout and stderr of one step | `name`, `dagRunId`, `stepName` | `subRunId`, `item`, `bodyStepName`, `query` |
| `foreach_items` | Items of a foreach step, failed first, with counts per status | `name`, `dagRunId`, `stepName` | `subRunId`, `query` |
| `foreach_item` | One foreach item and its body steps | `name`, `dagRunId`, `stepName`, `item` | `subRunId` |
| `wiki` | Wiki page tree, or a flat list | | `workspace`, `prefix`, `query` |
| `wiki_page` | Markdown of one Wiki page | `workspace`, `path` | |
| `wiki_search` | Wiki pages that contain the text, with snippets | `search` | `workspace`, `prefix`, `cursor`, `limit` |
| `skills` | The [skills](/features/skills) of the **Skills** page, each with its errors and warnings | | |
| `skill` | One skill: its `SKILL.md`, files, errors, warnings, and hash | `name` | |
| `skill_file` | The text of one file of a skill | `name`, `path` | |
| `nodes` | [Nodes](/writing-workflows/node-inventory): inventory nodes and workers | | `query` |
| `node` | One node, matched by name without case | `name` | |
| `inventories` | Node inventories, with node counts | | |
| `upgrade` | Whether Dagu can [upgrade itself](#upgrading-dagu), its running and latest versions, and an upgrade's progress. Admin only. | | |
| `workbook` | A profile of an `.xlsx` file on the server | `path` | `password` |
| `references` | The list of built-in guides | | |
| `reference` | One built-in guide, `authoring` by default | | `name` |

What the fields hold:

- **`name`** is a DAG name, except for `node` (a node name), `reference` (a guide topic), and `skill` and `skill_file` (a skill name). For `run`, `dagRunId` may be `latest`, the newest run. Log targets need the real ID.
- **`subRunId`** reads a child run under its root run. A step's `subRuns` in a `run` result lists the child IDs.
- **`item`** is a foreach item's index, such as `3`. For an item of a nested foreach, it is the body step's `foreachParent`, a dot, and the index, such as `2.inner.0`.
- **`workspace`** is `all`, `default`, or a workspace name. Lists and searches default to `all`. `wiki_page` needs one workspace.
- **`path`** is a Wiki page path without `.md`, for `workbook` a file path the server process can read, or for `skill_file` the path of a file of the skill, such as `references/guide.md`.
- **`cursor`** continues a search. When a result has `hasMore: true`, pass its `nextCursor` and keep the other fields the same. `limit` is 1 to 50, default 20.

### Query Parameters

`query` is a URL query string without the leading `?`.

| Target | Parameters |
| --- | --- |
| `dags` | `name`, `labels`, `active` (`true` or `false`), `sort` (`name` or `nextRun`), `order` (`asc` or `desc`), `page`, `perPage` (1 to 200) |
| `runs` | `name`, `dagRunId`, `status` (a number, repeatable), `fromDate` and `toDate` (Unix seconds), `labels`, `limit` (1 to 500), `cursor` |
| `run_logs` | `tail` (1 to 10000) |
| `step_log` | `stream` (`stdout` or `stderr`), and at most one of `tail`, `head`, or `offset`. `limit` caps lines after `offset`, or alone from the start. Line counts are 1 to 10000. Without any, the last 1000 lines. |
| `foreach_items` | `status` (`not_started`, `running`, `succeeded`, `failed`, or `aborted`), `parent` (a nested foreach's `foreachParent`), `page`, `perPage` (1 to 500, default 50) |
| `wiki` | `flat` (`true` lists pages instead of a tree), `prefix`, `sort` (`name`, `type`, or `mtime`), `order`, `page`, `perPage` (1 to 200) |
| `nodes` | `labels` (a [node selector](/writing-workflows/node-targeting#selectors)), `inventory`, `name`, `page`, `perPage` (1 to 200) |

Run status numbers: `0` not started, `1` running, `2` failed, `3` aborted, `4` succeeded, `5` queued, `6` partially succeeded, `7` waiting, `8` rejected.

### Read Examples

Find the last failed runs of a DAG:

```json
{ "target": "runs", "query": "name=report-weekly&status=2&limit=5" }
```

Open the latest run of a DAG:

```json
{ "target": "run", "name": "etl-daily", "dagRunId": "latest" }
```

Read the last 50 lines a step wrote to stderr:

```json
{
  "target": "step_log",
  "name": "report-weekly",
  "dagRunId": "0358gsLsLlEtvXyEN4vOoX",
  "stepName": "render",
  "query": "stream=stderr&tail=50"
}
```

Find every DAG that mentions a host:

```json
{ "target": "dag_search", "search": "warehouse.internal" }
```

List the failed items of a foreach step:

```json
{
  "target": "foreach_items",
  "name": "import-files",
  "dagRunId": "0358h9Qm2LxVb7TfK1aPzR",
  "stepName": "process-file",
  "query": "status=failed"
}
```

### Read Results

Every successful read returns the same envelope: `target`, `data`, `references` (URIs of the built-in guides), and `uri` when the result has a `dagu://` address. A `run` result looks like this:

::: details Example `run` result
```json
{
  "target": "run",
  "uri": "dagu://runs/etl-daily/0358gsMF9tHZKWI1kaujBQ",
  "data": {
    "name": "etl-daily",
    "dagRunId": "0358gsMF9tHZKWI1kaujBQ",
    "attemptId": "abeba2",
    "status": 4,
    "statusLabel": "succeeded",
    "startedAt": "2026-12-04T06:07:33.692Z",
    "finishedAt": "2026-12-04T06:07:36.938Z",
    "logsUri": "dagu://runs/etl-daily/0358gsMF9tHZKWI1kaujBQ/logs",
    "steps": [
      {
        "name": "extract",
        "status": 4,
        "statusLabel": "succeeded",
        "logUri": "dagu://runs/etl-daily/0358gsMF9tHZKWI1kaujBQ/steps/extract/logs"
      }
    ]
  },
  "references": [
    "dagu://reference/authoring",
    "dagu://reference/tools",
    "dagu://reference/notifications"
  ]
}
```
:::

What a `run` result can also carry:

- **`error`** on the run, such as the reason it failed before any step started, and on each failed step.
- **`approval` or `humanTask`** on a step that waits for a person, with its prompt and inputs. Decide it with [`dagu_execute`](#deciding-waiting-steps).
- **`outputs`** of a finished run, the values `GET /dag-runs/{name}/{dagRunId}/outputs` returns. At most 50 values, none over 4 KiB, 32 KiB in total; a value that does not fit is left out whole and counted in `outputsOmitted`. When the outputs cannot be read, `outputsError` replaces them.
- **`dates`** the run recorded, for a DAG with [schedule dates](/writing-workflows/schedule-dates#previewing-dates), and `defaultSlot: true` when it took the default slot. A `dag` read lists the dates of upcoming runs as `upcomingRunDates`.

### Inspect a Workbook

`workbook` profiles an `.xlsx` or `.xlsm` file before you write [xlsx steps](/step-types/xlsx) for it:

```json
{ "target": "workbook", "path": "/srv/data/orders.xlsx" }
```

For each sheet it returns the used range, the detected header row and headers, column types, row count, tables, and five typed sample rows, plus the workbook's named ranges and date system. Each column has a profile over up to 5000 rows: filled and blank cells, distinct values, the minimum and maximum, and odd cells that do not read as the column's type, such as `TBD` in a number column. Use it to choose `where`, `types`, and `on_type_error` for `xlsx.read`.

`path` can be any file the server process can read, and the audit log records it as `workbook_path`. `password` opens a protected workbook and is not recorded.

::: details Deprecated and experimental targets
- `docs`, `doc`, and `doc_search` still work as aliases of `wiki`, `wiki_page`, and `wiki_search`.
- `connections` and `connection` read [connections](/features/connections/) and exist only while the server runs with connections enabled.
:::

## dagu_change {#dagu-change}

`dagu_change` edits DAG definitions, DAG default profiles, Wiki pages, and skills. Every call runs in one of two modes:

- **`preview`** (the default) validates the change and writes nothing.
- **`apply`** validates again and writes. It goes through the same permission checks, Git Sync write policy, and audit log as the REST API.

Call with `preview` first, then repeat the same call with `mode: "apply"`.

### Change Types

| `type` | Effect | Required fields |
| --- | --- | --- |
| `upsert_dag` (default) | Create or replace a DAG from full YAML | `name`, `spec` |
| `rename_dag` | Rename a stored DAG. The YAML and past runs are not rewritten. | `name`, `newName` |
| `delete_dag` | Delete a DAG definition | `name` |
| `set_dag_profile` | Set the DAG's default [runtime profile](/writing-workflows/runtime-profiles), a server-side setting outside the YAML | `name`, `profile` |
| `clear_dag_profile` | Remove that setting, so the workspace default applies | `name` |
| `upsert_wiki_page` | Create or replace a Wiki page. Empty content is allowed. | `workspace`, `path`, `content` |
| `rename_wiki_page` | Move a Wiki page or directory | `workspace`, `path`, `newPath` |
| `delete_wiki_page` | Delete a Wiki page or directory | `workspace`, `path` |
| `upsert_skill` | Create a skill, or replace its `SKILL.md` | `name`, `content` |
| `upsert_skill_file` | Create or replace one text file of a skill under `references/`, `assets/`, or `scripts/` | `name`, `path`, `content` |
| `delete_skill_file` | Delete one file of a skill | `name`, `path` |
| `delete_skill` | Delete a skill with all its files | `name` |

Wiki changes take `default` or a workspace name, never `all`. A field that the type does not use is refused.

Skill changes check `SKILL.md` against the Agent Skills format, as the **Skills** page does. An apply writes only while the skill is as the call read it, so a skill that someone changed meanwhile gives `conflict`.

### Change Examples

Preview a new DAG. `spec` is the whole YAML document as one string:

```json
{
  "mode": "preview",
  "type": "upsert_dag",
  "name": "backup-db",
  "spec": "schedule: \"0 3 * * *\"\nsteps:\n  - id: dump\n    run: pg_dump app > /backups/app.sql\n"
}
```

When the preview is valid, send the same call with `"mode": "apply"`.

Rename a DAG:

```json
{ "mode": "apply", "type": "rename_dag", "name": "backup-db", "newName": "backup-postgres" }
```

Write a runbook page in the `operations` workspace:

```json
{
  "mode": "apply",
  "type": "upsert_wiki_page",
  "workspace": "operations",
  "path": "runbooks/restart",
  "content": "# Restart the API\n\n1. Drain traffic.\n2. Restart the service.\n"
}
```

Create a skill that `chat.completion` and `harness.run` steps can name:

```json
{
  "mode": "apply",
  "type": "upsert_skill",
  "name": "refund-policy",
  "content": "---\nname: refund-policy\ndescription: Decide refunds by the refund policy.\n---\nRefund within 30 days of purchase.\n"
}
```

### Change Results

A DAG change returns `valid`, `errors`, `applied`, and `dagUri`. An apply also returns `created` or `updated`. A spec that fails validation is not a tool error: the call succeeds with `valid: false`, the reasons in `errors`, and nothing written.

```json
{
  "mode": "preview",
  "type": "upsert_dag",
  "dagName": "backup-db",
  "valid": false,
  "applied": false,
  "errors": [
    "field 'depends': step done depends on non-existent step missing (value: missing)"
  ],
  "dagUri": "dagu://dags/backup-db/spec"
}
```

A Wiki change returns `workspace`, `path`, `valid`, `applied`, and `wikiPageUri` for a page. A skill change returns `skillName`, `valid`, and `applied`. An upsert also returns `created` or `updated` and the `errors` and `warnings` of the content, and after an apply, `skill` holds the skill's new `hash` and whether a step can load it (`valid`). A profile change returns `profile`, which is `null` after `clear_dag_profile`. A valid DAG with profile-scoped schedules gets the warning `profile_scoped_schedule_requires_default`: those schedules stay inactive until the DAG's effective default profile matches, which `set_dag_profile` sets.

## dagu_execute {#dagu-execute}

`dagu_execute` acts on runs, and with `add_worker` and `upgrade` on the server itself. `action` picks what it does.

| `action` | Effect | Required fields |
| --- | --- | --- |
| `start` | Run a stored DAG, or inline YAML, now | `name` |
| `enqueue` | Put a stored DAG, or inline YAML, on a queue | `name` |
| `retry` | Retry a run, or one step of it | `name`, `dagRunId` |
| `stop` | Stop a run | `name`, `dagRunId` |
| `approve`, `reject`, `push_back` | [Decide a step that waits for a person](#deciding-waiting-steps) | `name`, `dagRunId`, `stepName` |
| `backfill`, `backfill_resume`, `backfill_cancel` | [Run past schedule slots](#backfilling) | `name` |
| `add_worker` | [Invite a worker on another host](#adding-a-worker) | none |
| `upgrade` | [Upgrade Dagu to the latest release](#upgrading-dagu) | none |

### Start and Enqueue

| Field | Use |
| --- | --- |
| `params` | Run parameters, as a JSON object or a JSON-encoded string |
| `spec` | Inline DAG YAML to run instead of a stored DAG. `name` names the run. |
| `dagRunId` | Use this run ID instead of a generated one |
| `queue` | Queue for `enqueue` |
| `profile` | [Runtime profile](/writing-workflows/runtime-profiles) for this run only |
| `scheduleTime` | Run for a schedule slot: `latest`, a date, a time in the schedule's zone, or RFC 3339. The run gets that slot's time and window. A future slot is refused. |
| `labels` | Extra labels, each `key=value` or a key alone |
| `targetNodes` | Narrow the run to these [nodes](/writing-workflows/node-targeting#narrow-a-run-to-listed-nodes) |
| `singleton` | Refuse the run while another run of the DAG is running or queued. A DAG with a `restart_policy` always runs [one at a time](/writing-workflows/services#one-run-at-a-time). |
| `noReuse` | Run build steps again instead of reusing earlier results |
| `wait` | Return when the run finishes or stops at a waiting step |
| `waitTimeoutSeconds` | How long `wait` waits, 1 to 300 seconds, default 60. On timeout the run keeps going. |

`retry` takes `stepName` to retry from one step, and `includeDownstream: true` to retry every step after it too.

### Execute Examples

Start a DAG with parameters and wait up to 2 minutes for the result:

```json
{
  "action": "start",
  "name": "etl-daily",
  "params": { "date": "2026-12-01" },
  "wait": true,
  "waitTimeoutSeconds": 120
}
```

Retry a failed run from its `load` step, including every step after it:

```json
{
  "action": "retry",
  "name": "etl-daily",
  "dagRunId": "0358gsMF9tHZKWI1kaujBQ",
  "stepName": "load",
  "includeDownstream": true
}
```

Stop a run:

```json
{ "action": "stop", "name": "etl-daily", "dagRunId": "0358gsMF9tHZKWI1kaujBQ" }
```

### Execute Results

The result names the run (`dagName`, `dagRunId`) and links its `runUri` and `logsUri`. Without `wait`, it explains how to [subscribe](/mcp/resources#run-subscriptions) to the run. With `wait`, it has `completed`, the last `status` and `statusLabel`, and once the run finished, its steps and `outputs` as a `run` read returns them.

### Deciding Waiting Steps

When a `run` read shows a step with `approval` or `humanTask`, the step waits for a person:

```json
{
  "name": "approve",
  "status": 7,
  "statusLabel": "waiting",
  "approval": { "prompt": "Approve the production deploy?" }
}
```

`approve`, `reject`, and `push_back` decide it. Pass the run's `attemptId` from the same read, so a decision based on an outdated read is refused:

```json
{
  "action": "approve",
  "name": "deploy-approval",
  "dagRunId": "0358gsM3qxzE2MA637GoJl",
  "stepName": "approve",
  "attemptId": "6529ee",
  "wait": true
}
```

| Action | [Approval gate](/writing-workflows/approval) | [Human task](/writing-workflows/human-tasks) |
| --- | --- | --- |
| `approve` | The step succeeds. `inputs` holds its input values, each a string. | Completes the task with `inputs` as its form values. Omit `inputs` for an acknowledgement-only task. |
| `reject` | Rejects the step and the run, recording `reason` | Not allowed: a human task cannot be rejected |
| `push_back` | Sends the step back to run again, with `inputs` as feedback strings | Sends the task back, with `inputs` as its feedback |

- Deciding needs `operator` or above in the run's workspace, as in the UI. A decision resumes the run the same way.
- Human-task `inputs` are typed JSON values, as with `dagu human-task complete --inputs-json`.
- `subDAGRunId` names the sub-DAG run that owns the step, when the step is inside one.
- `attemptId` is optional on the server's own endpoint. Calls through Dagu Cloud must pass it and need [remote approvals](/overview/cloud-remote-access#approvals) on.

| Error | When |
| --- | --- |
| `conflict` | The step is not waiting, or `attemptId` is not the current attempt. `details.attemptId` holds the current one; read the run again. |
| `invalid_tool_input` | `reject` on a human task, a non-string or missing approval input, or form input the task refuses |
| `resource_not_found` | The step does not exist |

### Backfilling

`backfill` runs a scheduled DAG for past slots, as [`dagu backfill start`](/writing-workflows/backfill) does. Call it with `dryRun: true` first, show the plan, then submit with the plan's `revision`:

```json
{ "action": "backfill", "name": "etl-daily", "from": "2026-11-01", "to": "2026-11-30", "dryRun": true }
```

```json
{ "action": "backfill", "name": "etl-daily", "from": "2026-11-01", "to": "2026-11-30", "revision": "<plan.revision>" }
```

| Field | Use |
| --- | --- |
| `from`, `to` | First and last slot, inclusive. `to` defaults to now. |
| `slots` | A list of slots instead of a range |
| `by` | A `dates` entry of the DAG. `from` and `to` are then dates of that entry. |
| `rerun` | Slots that already have a run: `none` (default), `failed`, or `all` |
| `maxConcurrency`, `onFailure` | Runs at once, and `stop` (default) or `continue` after a failed slot |
| `dryRun`, `revision` | Return the plan only; refuse a plan that changed since `revision` |
| `backfillId` | The backfill for `backfill_resume` and `backfill_cancel` |
| `stopRunning` | For `backfill_cancel`: also stop its running runs |

- The result holds the `plan` and, once submitted, `backfillId`. `existing: true` means a backfill with the same options was already open.
- If the slots' history changed since the dry run, the call fails with `conflict`, starts nothing, and returns the new plan in `details.plan`.
- `backfill_resume` runs again the slots that have neither succeeded nor been skipped. `backfill_cancel` cancels the backfill.

### Adding a Worker

`add_worker` does what [**Add worker**](/server-admin/distributed/transport-security#add-workers-with-invites) does on the System Status page. Only an admin can call it, and only on the server's own endpoint.

1. Call it with no fields: `{"action": "add_worker"}`. `ready` says whether every coordinator accepts workers from other hosts. While one does not, its `changes` list what to change, each followed by a restart of that coordinator, and no invite is created.
2. Pick the address workers dial. `addressOptions.initial` and `addressOptions.suggestions` offer candidates.
3. Call it again with that address:

```json
{ "action": "add_worker", "address": "192.168.1.20:50055", "reusable": true, "labels": ["gpu=true"] }
```

The result holds `inviteId`, `invite`, and `commands` to join a worker: `linux`, `docker`, and for a reusable invite, `kubernetes`. No later result shows the invite again. `expiresIn` sets how long a single-use invite lasts, default `24h`.

- An address that breaks [the address rule](/server-admin/distributed/transport-security#the-address-rule), or a label a worker would refuse, fails with `invalid_tool_input` before any coordinator is asked.
- A server built without a published image, such as a development build, gets only `linux`, and `imageUnavailable` says why.

### Upgrading Dagu {#upgrading-dagu}

`upgrade` does what **Update now** does in the UI's update notice: it installs the latest stable release and restarts Dagu. A server offers it under the conditions in [Upgrade From the UI](/server-admin/self-upgrade#upgrade-from-the-web-ui), which include `allow_web_upgrade: true`. Only an admin can call it, and only on the server's own endpoint. It takes no other field.

1. Read the state with `dagu_read`:

```json
{ "target": "upgrade" }
```

```json
{
  "available": true,
  "currentVersion": "2.29.4",
  "latestVersion": "v2.30.1",
  "restartStopsRuns": false,
  "state": "idle"
}
```

2. When `restartStopsRuns` is `true`, the restart also ends runs in progress. Tell the user first, or [keep runs across restarts](/server-admin/upgrades#keep-runs-across-restarts).
3. Start the upgrade with `dagu_execute`:

```json
{ "action": "upgrade" }
```

The result holds the state under `upgrade`, usually with `state` `downloading`. Dagu then downloads and installs the release and exits, so that its service starts the new binary. That ends the MCP session.

4. Once Dagu answers again, read `upgrade` again. `currentVersion` is then the new version, and `state` is `idle`.

| Field | Meaning |
| --- | --- |
| `available` | This server can upgrade itself |
| `unavailableReason` | Why it cannot, and how to update it instead. Set when `available` is `false`. See [the reasons](/server-admin/self-upgrade#upgrade-from-the-web-ui). |
| `currentVersion` | The running version |
| `latestVersion` | The latest release that the last [update check](/server-admin/self-upgrade#update-notifications) found, when one is known |
| `restartStopsRuns` | The restart also ends runs in progress, as the service is set up now |
| `state` | `idle`, `downloading`, `installing`, `restarting`, or `failed` |
| `targetVersion`, `downloadedBytes`, `totalBytes` | The release being installed, and the download's progress |
| `error` | Why the upgrade failed, with `state` `failed` |

- A server that cannot upgrade itself fails the call with `conflict`, and `message` gives the same reason as `unavailableReason`. So does a server that is already upgrading.
- A failed upgrade leaves the previous binary in place, unless `error` says restoring it failed, which needs repair on the host.

## dagu_watch {#dagu-watch}

`dagu_watch` reads a run, a DAG, or a DAG's YAML as `dagu_read` does, and returns when the result changes. An agent follows a run with it instead of calling `dagu_read` in a loop. It only reads, and it needs the same access as `dagu_read`.

| Field | Use |
| --- | --- |
| `target` | `run`, `dag`, or `dag_spec`. Omit it when you pass `uri`. |
| `name` | The DAG name. Required with `target`. |
| `dagRunId` | For `run`, the run ID. `latest` is refused: read the latest run with `dagu_read`, then watch the ID it returns. |
| `subRunId` | For `run`, a child run of the run that `name` and `dagRunId` name |
| `uri` | Instead of `target` and its fields: `dagu://runs/{name}/{dagRunId}`, `dagu://runs/{name}/{dagRunId}/sub/{subRunId}`, or `dagu://dags/{name}/spec` |
| `since` | The `version` of an earlier result. Without it, the call returns at once. |
| `waitTimeoutSeconds` | How long to wait, 1 to 300 seconds, default 60 |

Each result carries a `version`, a short hash of its content: equal results have equal versions. Pass the last `version` as `since`, and the call returns as soon as the result differs from it.

### Follow a Run

1. Call without `since` to get the current state and its version:

   ```json
   { "target": "run", "name": "etl-daily", "dagRunId": "035IGHQjMcXIalgcyKmV0Y" }
   ```

2. Call again with that version. The call waits until a step or the run's status changes, up to `waitTimeoutSeconds`:

   ```json
   {
     "target": "run",
     "name": "etl-daily",
     "dagRunId": "035IGHQjMcXIalgcyKmV0Y",
     "since": "9f2c41d07ab3e655",
     "waitTimeoutSeconds": 120
   }
   ```

3. Repeat with each new `version` until the run ends or waits for a person.

### Watch Results

- **When the result changed,** the output is the `dagu_read` output, with `target`, `data`, `references`, and `uri`, plus `changed: true` and the new `version`. A call without `since` also returns `changed: true`.
- **At the timeout,** the output has `changed: false` and the same `version`, without `data`. Call again with the same `since` to keep waiting.
- **A run's result holds its own steps**, not the steps of its child runs. A step that calls a child run changes when that child run ends or waits for a person. To follow a child run's steps, watch it with `subRunId`.

`dagu_watch` waits on the same live updates as the UI, so an open watch costs about as much as a browser tab that shows the same run. A watch that cannot follow its target, as while the server shuts down, fails with `resource_unavailable`.

## Errors

A failed call returns an MCP tool error whose structured content has a `code` and a `message`, plus the inputs it concerns. Branch on `code`, not on `message`.

```json
{
  "code": "resource_not_found",
  "message": "DAG etl-daly not found",
  "action": "start",
  "dagName": "etl-daly",
  "details": { "didYouMean": ["etl-daily"] }
}
```

| Code | Meaning |
| --- | --- |
| `invalid_tool_input` | A field is missing, unknown, or not allowed for this target, type, or action |
| `unsupported_read_target` | `dagu_read` got a `target` it does not know |
| `invalid_resource_uri`, `unsupported_resource` | `uri` is malformed, or names a resource family that does not exist |
| `unauthorized` | The caller's role cannot do this |
| `resource_not_found` | The DAG, run, step, page, or profile does not exist. A close DAG name comes back in `details.didYouMean`. |
| `conflict` | The change collides with current state: a rename target exists, a singleton run is active, a decision is outdated, or the server cannot upgrade itself or is upgrading |
| `resource_unavailable` | The resource exists but cannot be read now |
| `internal_error` | The server failed unexpectedly |

## Through Dagu Cloud

[Dagu Cloud's MCP endpoint](/mcp/) offers the same tool names across every server a connection reaches. It adds `dagu_show`, which reads as `dagu_read` does and draws the answer in clients that support [MCP Apps](/mcp/#in-the-chat). A connection gets `dagu_execute` only where it may operate, and `dagu_change` only where it may edit.

### Read What Servers Reported

Without `server`, `dagu_read` answers from what servers reported to Dagu Cloud, including while a server is offline.

| `target` | Answer |
| --- | --- |
| `attention` (default) | What needs a person across the workspaces: runs waiting for a decision, open alerts, and failures, most urgent first |
| `servers` | Every server and how it is doing |
| `server` | One server's health |
| `alerts` | Open alerts, or resolved ones with `resolved: true` |
| `alert` | One alert, by the `alert` ref an earlier answer gave, with what people did about it |
| `runs` | Runs, in progress first, then newest first. Filter with `workflow`, `status`, and `since` (`24h`, `7d`, or `30d`). |
| `workflows` | How each workflow went over `since` (`7d` or `30d`), most failed first |

`workspace` keeps one Dagu Cloud workspace. `server` takes `workspace/server`, a server name, or the `serverRef` an answer gave. Every row links to the same item in Dagu Console.

`dagu_execute` acts on an open alert, by its `alert` ref:

| `action` | Effect |
| --- | --- |
| `acknowledge` | Records that a person is on the alert, stops its reminders, and tells PagerDuty |
| `unacknowledge` | Takes the acknowledgement back |
| `snooze` | Pauses the alert's reminders `for` `1h`, `4h`, `24h`, or until `morning`, 09:00 in the workspace's time zone |

### Call a Server

With `server`, the tools call that server's own tools through [remote access](/overview/cloud-remote-access), with the inputs described above. A read of a run or DAG, and an action on a run, may leave `server` out: Dagu Cloud finds the server that reported it, and names the candidates when several did.

| Tool | Available |
| --- | --- |
| `dagu_read` | `run`, `run_logs`, `step_log`, `foreach_items`, `foreach_item`, `dags`, `dag`, `dag_spec`, `dag_profile`, `dag_search`, `wiki`, `wiki_page`, `wiki_search`, `references`, `reference`, and `uri` from a server's answer. `workspace` names the workspace on that server. |
| `dagu_execute` | `start`, `enqueue`, `retry`, `stop`, `approve`, `reject`, and `push_back`. `wait` follows a run for up to 50 seconds. Decisions need `attemptId` and [remote approvals](/overview/cloud-remote-access#approvals). |
| `dagu_change` | Every change type, with `mode: "preview"` before `mode: "apply"` |

Calls through Dagu Cloud have no resource subscriptions. Read the run again, or pass `wait`.

### Prompts

| Prompt | Use |
| --- | --- |
| `dagu_triage` | Find what needs a person across the connected servers and say what to do first. Optional `workspace`. |
| `dagu_debug_failed_run` | Explain why an alert's workflow fails, from its errors and recent runs, and propose a fix. Takes the `alert` ref. |

The server's own endpoint has its own prompts, listed in [Resources](/mcp/resources#built-in-prompts).
