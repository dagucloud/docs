---
description: The five tools your server's /mcp endpoint gives an agent, the role each needs, and the call for each job, from reading a failed run to publishing a change to Git.
---

# MCP Tools

Your server's `/mcp` endpoint gives an agent five tools, each taking one JSON object. The agent picks the tool and fills in the fields from your request, so you rarely write a call yourself. Use this page to choose a key's role, see what an agent can do, and script or debug calls. For the tools of Dagu Cloud's endpoint, see [Dagu Cloud Tools](/mcp/dagu-cloud-tools).

| Tool | Use it to | Role |
| --- | --- | --- |
| [`dagu_read`](#dagu-read) | Read DAGs, runs, logs, Wiki pages, skills, files, and Git Sync status | `viewer` |
| [`dagu_change`](#dagu-change) | Preview, then apply, changes to DAGs, Wiki pages, and skills | `developer` |
| [`dagu_execute`](#dagu-execute) | Start, retry, and stop runs, decide steps that wait for a person, and hold steps or set their status | `operator` |
| [`dagu_watch`](#dagu-watch) | Wait until a run or a DAG changes | `viewer` |
| [`dagu_sync`](#dagu-sync) | Publish, pull, or discard Git Sync changes | `developer` |

**Role** is the lowest [role](/mcp/authentication#roles) the client's API key needs for the tool, in the [namespace](#namespaces) of the call. A change or an action beyond the key's role fails with `unauthorized`, and a read with `resource_unavailable`. A few calls need more:

- `developer` to profile a workbook, or to run YAML that is not saved as a DAG
- `manager` to set or clear a DAG's default runtime profile, or `admin` to set a protected one
- `admin` to change a [library](/web-ui/namespaces#library) DAG, add a worker, upgrade the server, or delete a sandbox

A call works in the `default` namespace unless it names another one in [`namespace`](#namespaces).

## Write, Run, and Fix a Workflow {#main-path}

Most sessions follow one path. The server tells every agent to read the authoring guide before it writes YAML, and to preview before it applies.

```mermaid
flowchart LR
  preview["dagu_change<br/>preview"] -->|valid| apply
  apply["dagu_change<br/>apply"] --> start
  start["dagu_execute<br/>start"] -->|failed| diagnose
  diagnose["dagu_read<br/>diagnose"] -->|fix| preview
  start -->|waiting| approve["dagu_execute<br/>approve"]
```

1. Read the authoring guide with `dagu_read` and `{"target": "reference"}`.
2. [Preview the DAG](#dagu-change) with `dagu_change`, and fix what `errors` lists.
3. Send the same call with `"mode": "apply"` to save it.
4. [Start a run](#dagu-execute) with `dagu_execute` and `"wait": true`.
5. If it fails, [find the cause](#debug-a-failed-run), fix the DAG, and [retry](#retry-or-stop-a-run).
6. With Git Sync on, [publish the change](#dagu-sync) with `dagu_sync`.

## Read DAGs, Runs, and Logs {#dagu-read}

`dagu_read` reads and never changes anything. Name a `target` and the fields it needs. This call lists the last five failed runs of `etl-daily`:

```json
{ "target": "runs", "query": "name=etl-daily&status=2&limit=5" }
```

- **Result:** every read returns `target` and `data`, and `uri` when what it read has a `dagu://` address. To read it again, pass that `uri` alone instead of `target`. See [Resources](/mcp/resources).
- **`query`** filters lists and bounds logs, as a URL query string without the `?`. See [Query Parameters](#query-parameters).
- **`latest`** works as the `dagRunId` of `run` and `diagnose`. Log targets need the run's own ID, which a `run` result gives.

[Read Targets](#read-targets) lists every target.

## Debug a Failed Run {#debug-a-failed-run}

1. Read `diagnose`. It follows the run into its child runs and reports where each failed branch ended:

   ```json
   { "target": "diagnose", "name": "etl-daily", "dagRunId": "latest" }
   ```

   ```json
   {
     "root": { "name": "etl-daily", "statusLabel": "failed" },
     "failures": [
       {
         "path": [{ "name": "etl-daily", "step": "load" }],
         "statusLabel": "failed",
         "error": "exit status 1\nrecent stderr (tail):\n..."
       }
     ],
     "aborts": []
   }
   ```

   Each failure has the `path` of steps from this run, through its child runs, down to the failed step, the `error` with the end of stderr, and `logUri`, the address of the step's log. `aborts` lists aborted branches the same way.

2. Read the step's log. Pass its `logUri` as `uri`, or name the step:

   ```json
   {
     "target": "step_log",
     "name": "etl-daily",
     "dagRunId": "035IRkNm68DRtg1074Lwj6",
     "stepName": "load",
     "query": "stream=stderr&tail=50"
   }
   ```

   Without `query`, it returns the last 1000 lines of stdout and stderr.

3. Fix the DAG with [`dagu_change`](#dagu-change), then [retry from the failed step](#retry-or-stop-a-run).

For a step in a child run, add `subRunId`. For a foreach step, `foreach_items` lists its items failed first, and `step_log` with `item` and `bodyStepName` reads one item's step.

## Write a Workflow {#dagu-change}

`dagu_change` creates and edits DAGs, Wiki pages, skills, and the scripts and other files beside the DAGs. `mode` decides whether it writes:

- **`preview`**, the default, validates the change and writes nothing.
- **`apply`** validates again and writes, through the same permission checks, Git Sync write policy, and audit log as the UI.

1. Preview the DAG. `spec` is the whole YAML document as one string:

   ```json
   {
     "type": "upsert_dag",
     "name": "backup-db",
     "spec": "schedule: \"0 3 * * *\"\nsteps:\n  - run: ./backup.sh\n"
   }
   ```

2. Check the result. An invalid spec is not a tool error: the call returns `valid: false` with the reasons in `errors`, such as `step upload depends on non-existent step dump`. Fix the YAML and preview again. A valid preview also returns the DAG as the server reads it, with its next runs under `dag.upcomingRuns`.

3. Send the same call with `"mode": "apply"`. The result has `applied: true`, and `created` or `updated`. With Git Sync on, it also lists the files it changed under `git.items`, ready to [publish](#dagu-sync).

Leave a top-level `name` out of `spec`: the file name names the DAG. For a stored DAG that already has one, see [DAGs That Already Have a `name`](#dags-with-a-name).

Wiki pages and skills take the same two steps with another `type`, such as `upsert_wiki_page` with `path` and `content`. [Change Types](#change-types) lists every type and the fields it needs.

### Change a Script {#change-a-script}

A DAG often runs a script beside it, such as `sh "$DAG_DIR/scripts/load.sh"`. An agent creates that file with `upsert_file`:

```json
{
  "mode": "apply",
  "type": "upsert_file",
  "path": "scripts/load.sh",
  "content": "#!/bin/sh\npsql -f sql/load.sql\n"
}
```

To change or delete a file that exists, read it first and send its `hash` back:

1. Read it with `dagu_read` and `{"target": "file", "path": "scripts/load.sh"}`. The result has `content` and `hash`.
2. Send `upsert_file` with the new `content`, or `delete_file`, and the `hash`.

When someone else changed the file since, the call fails with `conflict` and writes nothing, also in a preview. Read the file again and repeat the change.

- `path` starts at the [DAG directory](/web-ui/files) of the namespace. [Hidden files](/web-ui/files#hidden), such as `.env`, are refused.
- A file that Dagu loads as a DAG gets the same checks as in `upsert_dag`.
- With Git Sync on, the result lists the file under `git.items`, unless a `.gitignore` ignores it.

## Run a Workflow {#dagu-execute}

`dagu_execute` starts and controls runs, and `action` picks what it does. This call starts `etl-daily` with a parameter and waits up to 2 minutes for the result:

```json
{
  "action": "start",
  "name": "etl-daily",
  "params": { "date": "2026-12-01" },
  "wait": true,
  "waitTimeoutSeconds": 120
}
```

- **Without `wait`**, the call returns once the run starts, with its `dagRunId` and `runUri`.
- **With `wait`**, it returns when the run finishes, stops at a step that waits for a person, or `waitTimeoutSeconds` passes: 1 to 300 seconds, default 60. `completed: false` means the run is still going or waiting. A run that outlasts the wait keeps running; [follow it](#dagu-watch).
- **A finished run** comes back under `run`, with each step's status and `error`, and the run's [`outputs`](/writing-workflows/outputs#return-values): up to 50 values, each up to 4 KiB, 32 KiB in all. A value that does not fit is left out and counted in `outputsOmitted`.

`enqueue` puts the run on a queue instead. `spec` runs inline YAML without saving a DAG. [Run Options](#run-options) lists every field.

### Retry or Stop a Run {#retry-or-stop-a-run}

Preview a retry from the failed step with `dryRun`:

```json
{
  "action": "retry",
  "name": "etl-daily",
  "dagRunId": "035IRkNm68DRtg1074Lwj6",
  "stepName": "load",
  "dryRun": true
}
```

The `retryPlan` lists the steps that would run again under `rerunSteps`, and the steps that keep their results under `preservedSteps`. Send the call without `dryRun` to retry.

- Add `includeDownstream: true` to also run every step that depends on `stepName`.
- Leave out `stepName` to retry the whole run.
- While the run goes on, `stepName` retries a [failed step](/web-ui/fix-a-failed-run#retry-step) and the steps that its failure blocked. Pass its `failureId` from `dagu_read`, so that a repeated call runs the step once.
- To stop a run, send `"action": "stop"` with its `name` and `dagRunId`.

### Backfill Past Schedule Times {#backfilling}

`backfill` runs a scheduled DAG for past times of its schedule, as [`dagu backfill start`](/writing-workflows/backfill) does. Each such time is called a slot.

1. Plan the backfill with `dryRun`:

   ```json
   {
     "action": "backfill",
     "name": "etl-daily",
     "from": "2026-11-01",
     "to": "2026-11-30",
     "dryRun": true
   }
   ```

2. Show the `plan` to the user. Then send the same call with `revision` set to the plan's `revision`, in place of `dryRun`. The result has the `backfillId`.

If the slots' history changed since the plan, the call fails with `conflict`, starts nothing, and returns the new plan in `details.plan`.

::: details Backfill fields
| Field | Use |
| --- | --- |
| `from`, `to` | First and last slot, inclusive. `to` defaults to now. |
| `slots` | A list of slots instead of a range |
| `by` | A `dates` entry of the DAG. `from` and `to` are then dates of that entry. |
| `rerun` | Slots that already have a run: `none` (default), `failed`, or `all` |
| `maxConcurrency` | Runs at once |
| `onFailure` | After a failed slot: `stop` (default) or `continue` |
| `dryRun`, `revision` | Return the plan only, or submit the plan with this revision |
| `backfillId` | The backfill that `backfill_resume` and `backfill_cancel` act on |
| `stopRunning` | For `backfill_cancel`: also stop its running runs |

`backfill_resume` runs again the slots that have neither succeeded nor been skipped. `backfill_cancel` cancels the backfill.
:::

## Follow a Run {#dagu-watch}

`dagu_watch` returns when a run changes, so an agent waits instead of reading the run over and over.

1. Call it with the run's `name` and `dagRunId`, and no `since`. It returns the run at once, with a `version`.
2. Call it again with `since` set to that `version`:

   ```json
   {
     "target": "run",
     "name": "etl-daily",
     "dagRunId": "035IRkNm68DRtg1074Lwj6",
     "since": "47991453f0f593be",
     "waitTimeoutSeconds": 120
   }
   ```

   It returns as soon as the run or one of its steps changes, with `changed: true` and a new `version`. If nothing changes within `waitTimeoutSeconds`, 1 to 300 seconds, default 60, it returns `changed: false`.
3. Repeat with each new `version` until the run ends.

- `dagRunId` must be the run's own ID. `latest` is refused.
- A step that calls a child run changes only when that child run ends or waits for a person. To follow the child run's own steps, add `subRunId`.
- `"target": "dag"` waits for a DAG to change, and `"target": "dag_spec"` for its YAML.

Clients that support resource subscriptions can [subscribe to the run](/mcp/resources#run-subscriptions) instead.

## Decide a Waiting Step {#deciding-waiting-steps}

In a `run` result, a step that waits for a person has `statusLabel: "waiting"` and an `approval` or `humanTask` object with its prompt. Decide it with `approve`, `reject`, or `push_back`.

To have a decision refused when the run has moved on since you read it, pass two values from the same read:

- `attemptId` is the run's current attempt. Retrying the run starts a new attempt, and so does a run that goes on after it waited.
- `expectedIteration` is the `iteration` of the `approval` or `humanTask` object. It counts how often a push-back ran the step again.

This call approves a step, and returns when the run ends or waits again:

```json
{
  "action": "approve",
  "name": "deploy-api",
  "dagRunId": "035IRklJHNp1ic9MTr2z89",
  "stepName": "deploy_staging",
  "attemptId": "ddf54d",
  "expectedIteration": 0,
  "wait": true
}
```

| Action | [Approval gate](/writing-workflows/approval) | [Human task](/writing-workflows/human-tasks) |
| --- | --- | --- |
| `approve` | The step succeeds. `inputs` holds its input values, each a string. | Completes the task with `inputs` as its form values, typed as the form declares. Omit `inputs` for an acknowledgement-only task. |
| `reject` | Rejects the step and the run, recording `reason` | Refused: a human task cannot be rejected |
| `push_back` | Runs the step again, with `inputs` as feedback strings | Sends the task back, with `inputs` as its feedback |

- Deciding needs `operator` in the run's namespace, as in the UI.
- For a step inside a sub-DAG run, add that run's ID as `subDAGRunId`.

| Error | Cause and fix |
| --- | --- |
| `conflict` | The step is not waiting, a push-back ran it again, or the run moved to another attempt, which `details.attemptId` holds. Read the run again. |
| `invalid_tool_input` | `reject` on a human task, a missing or non-string approval input, or form values the task refuses |
| `resource_not_found` | The run has no such step |

### Reply to a Chat Step {#chat-steps}

Answer a waiting [chat or ask_user step](/writing-workflows/chat-steps) with `send_message`, and end a chat with `end_chat`:

```json
{
  "action": "send_message",
  "name": "plan",
  "dagRunId": "0358h8yQH2XNcagQeahnpW",
  "stepName": "plan",
  "message": "Take plan B.",
  "wait": true
}
```

When [no matching worker is up](/writing-workflows/chat-steps#no-worker), the reply is stored and the result has `workerWait`, with the labels of the worker the run waits for. Do not send the reply again.

## Hold a Step or Set Its Status {#step-control}

An agent does these only when you ask for it.

| You ask | Action |
| --- | --- |
| "Stop before `deploy`, I want to check the tests." | `hold` keeps the step from starting. The rest of the run goes on. |
| "The tests are fine, go on." | `release` lets the step start |
| "I uploaded the package by hand, go on with the rest." | `set_status` gives the failed step a status |

`hold` and `release` need only the run and the step:

```json
{
  "action": "hold",
  "name": "release-app",
  "dagRunId": "035IRklJHNp1ic9MTr2z89",
  "stepName": "deploy"
}
```

`set_status` also takes the `status`, the outputs that the step would have published, and the step's `failureId` from `dagu_read`:

```json
{
  "action": "set_status",
  "name": "release-app",
  "dagRunId": "035IRklJHNp1ic9MTr2z89",
  "stepName": "upload",
  "failureId": "ddf54d.1",
  "status": "succeeded",
  "outputs": { "url": "https://example.com/pkg-1.4.2.tgz" }
}
```

- **Status:** `succeeded`, `partially_succeeded`, `skipped`, or, once the run has ended, `failed`.
- **While the run goes on,** the steps that the failure blocked start at once. Once it has ended, `retry` the run to run them.
- **Outputs** are strings and are stored as plain text, so do not send secrets.
- **While the run waits,** `set_status` is refused. Release the held step or decide the waiting one first.
- For a step inside a sub-DAG run, add that run's ID as `subDAGRunId`.

| Error | Cause and fix |
| --- | --- |
| `invalid_tool_input` with `field: "outputs"` | Later steps read an output that has no value. `details.outputs` names each one and the steps that read it. Send its value. If it is not needed, send an empty string, or `"null"` when its `json` is true. |
| `conflict` | The step to hold has started, `failureId` is not the step's latest failure, or a later step already used the result. `message` says which. |

See [Hold a Step](/web-ui/hold-a-step) and [Mark a Step as Done](/web-ui/fix-a-failed-run#set-status) for the rules and the same actions in the UI.

## Publish Changes to Git {#dagu-sync}

Each [namespace](#namespaces) has its own [Git Sync](/server-admin/git-sync). With it on, `dagu_change` writes to the server's copy of the repository. `dagu_sync` commits those changes to the branch, pulls the branch, or discards local changes. Like `dagu_change`, it only previews until you send `"mode": "apply"`.

1. Apply a change with `dagu_change`. Its result lists each file it changed under `git.items`, with the file's `id` and `revision`.
2. Preview the commit. Pass the items as `dagu_change` returned them:

   ```json
   {
     "action": "publish",
     "items": [
       { "id": "etl-daily", "revision": "<git.items revision>" }
     ],
     "message": "Run etl-daily at 02:00"
   }
   ```

   The preview shows the commit message with the `Dagu-Actor` and `Dagu-Via` trailers the server adds, a unified diff, and `remote.behind`, which is `true` when the branch has commits the server has not pulled.
3. Send the same call with `"mode": "apply"`. The server commits the listed items in one commit, pushes it, and returns the `commit`. Items you did not list stay unpublished.

::: warning A push reaches every server on the branch
Each server that pulls the branch, production included, gets the commit at its next pull. Review the preview's diff before you apply.
:::

The other calls for Git Sync:

- **Pull:** `{"action": "pull"}` lists the items the branch would change and which of them would conflict. Add `"mode": "apply"` to pull. The result lists renamed DAGs that are not suspended under `notSuspended`, and webhooks left with an old name under `leftWebhooks`.
- **Discard:** `"action": "discard"` with `items` restores those files from the branch.
- **Status:** `dagu_read` with `{"target": "sync"}` lists the items that are not synced, with their revisions.

| Error | Cause and fix |
| --- | --- |
| `stale_revision` | A listed file changed after its revision was read, so nothing was committed. `details.items` has the current revisions. Check what changed, then send them. |
| `remote_ahead` | The branch has commits the server lacks. Pull with `{"action": "pull", "mode": "apply"}`, then send the call again. |
| `conflict` | The file changed on both sides. Read it with `dagu_read` `sync_item`, write the merge with `dagu_change`, and publish the new revision with `resolves` set to the item's `remoteCommit`. |
| `pull_pending` | The server has not pulled the branch yet. Pull, then send the call again. |
| `push_rejected` | The remote refused the push, such as to a protected branch |
| `sync_off`, `push_off` | Git Sync, or publishing, is off for the namespace |

Each action needs the same [permissions](/server-admin/git-sync#permissions) as on the **Files** page.

## Profile a Spreadsheet {#inspect-a-workbook}

Read the `workbook` target before you write [xlsx steps](/step-types/xlsx) for an Excel file on the server:

```json
{ "target": "workbook", "path": "/srv/data/orders.xlsx" }
```

For each sheet, it returns the header row, column types, row count, and five typed sample rows. It also flags cells that do not match their column's type, such as `TBD` in a number column. Use it to choose `where`, `types`, and `on_type_error` for `xlsx.read`.

`path` is any `.xlsx` or `.xlsm` file the server process can read, so the target needs `developer`. `password` opens a protected workbook and is not written to the audit log.

## Manage Sandboxes {#sandboxes}

An agent can see and clean up the named [sandboxes](/writing-workflows/sandbox/) that steps run in, as a person does on the [Sandboxes page](/writing-workflows/sandbox/manage#web-ui). Sandboxes are in beta.

1. Read them with `dagu_read` and `{"target": "sandboxes"}`:

   ```json
   {
     "hosts": [
       {
         "name": "dagu-server",
         "server": true,
         "connected": true,
         "workers": [],
         "canRun": true,
         "missing": [],
         "sandboxes": [
           {
             "name": "dev",
             "namespace": "default",
             "state": "stopped",
             "image": "node:22",
             "digest": "sha256:<digest>",
             "size": 4833280,
             "cpus": 2,
             "memory": 4294967296,
             "disk": 21474836480,
             "lastUsed": "2026-12-26T00:17:31+09:00",
             "uses": []
           }
         ]
       }
     ]
   }
   ```

   `canRun` says whether the host can run a sandbox, so an agent can check before it starts a run. When it cannot, `missing` lists what the host lacks, with the commands that add it.

2. Stop or delete one with `dagu_execute`:

   ```json
   { "action": "delete_sandbox", "name": "dev" }
   ```

| Action | Effect | Role |
| --- | --- | --- |
| `stop_sandbox` | Ends its processes and keeps its files. The next step that names it starts it again. | `operator` |
| `delete_sandbox` | Deletes its files, installed tools, and sign-ins. The next step that names it makes it anew. | `admin`, on the server's own endpoint |

- **Namespaces:** the list covers every namespace you can see. For a sandbox of another namespace than `default`, pass its `namespace` to the action.
- **Workers:** the same name on two hosts is two sandboxes. For one on the host of a worker, pass the `id` of that host as `host`. Without `host`, the action is on the server's host.
- **In use:** both actions fail with `conflict` while a step or a terminal uses the sandbox. `uses` names the steps.
- **Still ending:** a sandbox saves its files before it stops. When the output has `"ended": false`, that goes on after the call, and the sandbox has the `state` `stopping` meanwhile. A stopped sandbox with `unsaved` may lack changes of steps, and the field says why.
- **No answer:** a worker host that does not answer has an `error`, and the other hosts are still listed. If it has no `sandboxes` field, its sandboxes are unknown, not none.
- **Create and open:** a step makes the sandbox that it names, and an agent runs commands in it through a step. MCP opens no terminal.

::: details Sandbox host fields
| Field | Meaning |
| --- | --- |
| `name`, `id` | The host's name, and the `host` value for actions on it. The server's host has no `id`. |
| `server`, `connected` | Whether it is the server's host, and whether it can be reached now |
| `workers` | The workers that share its sandboxes |
| `canRun`, `missing` | Whether it can run a sandbox, and what it lacks, each with a `fix` when there is one. Both are absent when the host did not say. |
| `settings` | The [limits](/writing-workflows/sandbox/resources#host) of its sandboxes together, with what they use now, the defaults for new ones, and what sets each value |
| `sandboxes` | Its named sandboxes. `size` is what the files of one take in bytes, and `cpus`, `memory`, and `disk` are the sizes with which it last started, in CPUs and bytes |
| `error` | Why the host did not answer in full |

`workersError` beside `hosts` says that the hosts of some workers are missing from the list.
:::

## Add a Worker {#adding-a-worker}

`add_worker` does what [**Add worker**](/server-admin/distributed/workers/add-and-remove) does on the **System Status** page. It needs `admin`, and works only on the server's own endpoint.

1. Send `{"action": "add_worker"}`. While `ready` is `false`, a coordinator does not yet accept workers from other hosts, and its entry under `coordinators` lists the `changes` to make. Make them, restart that coordinator, and call again. No invite is created until every coordinator is ready.
2. Choose the address workers dial. `addressOptions` offers candidates.
3. Call again with that address:

   ```json
   {
     "action": "add_worker",
     "address": "dagu.example.com:50055",
     "reusable": true,
     "labels": ["gpu=true"]
   }
   ```

The result holds the `invite`, and `commands` that join a worker: `linux`, `docker`, and for a reusable invite, `kubernetes`. No later call returns the invite again. A single-use invite expires after 24 hours; set `expiresIn`, such as `2h`, to change that.

An address that breaks [the address rule](/server-admin/distributed/workers/add-and-remove#the-address-rule), or a label a worker would refuse, fails with `invalid_tool_input` before any coordinator is asked.

## Upgrade the Server {#upgrading-dagu}

`upgrade` does what **Update now** does in the UI: it installs the latest stable release and restarts the server. It needs `admin` and the server's own endpoint, and the server must meet the conditions in [Upgrade From the UI](/server-admin/self-upgrade#upgrade-from-the-web-ui), which include `allow_web_upgrade: true`.

1. Read the state with `dagu_read` and `{"target": "upgrade"}`:

   ```json
   {
     "available": true,
     "currentVersion": "3.0.0",
     "latestVersion": "v3.0.1",
     "restartStopsRuns": false,
     "state": "idle"
   }
   ```

   When `available` is `false`, `unavailableReason` says why, and how to update the server instead.

2. Send `dagu_execute` with `{"action": "upgrade"}`. The server downloads and installs the release, then exits so that its service starts the new binary. That ends the MCP session.
3. Once the server answers again, read `upgrade` again. `currentVersion` shows the new version, and `state` is `idle`.

::: warning The restart can end runs
When `restartStopsRuns` is `true`, the restart also ends runs in progress. Tell the user before you upgrade, or [keep runs across restarts](/server-admin/upgrades#keep-runs-across-restarts).
:::

A failed upgrade has `state: "failed"` and an `error`, and leaves the previous binary in place. If `error` says that restoring it failed, repair the install on the host.

::: details Upgrade state fields
| Field | Meaning |
| --- | --- |
| `available` | The server can upgrade itself |
| `unavailableReason` | Why it cannot, and how to update it instead. See [the reasons](/server-admin/self-upgrade#upgrade-from-the-web-ui). |
| `currentVersion` | The running version |
| `latestVersion` | The latest release the last [update check](/server-admin/self-upgrade#update-notifications) found |
| `restartStopsRuns` | The restart also ends runs in progress |
| `state` | `idle`, `downloading`, `installing`, `restarting`, or `failed` |
| `targetVersion`, `downloadedBytes`, `totalBytes` | The release being installed, and the download's progress |
| `error` | Why the upgrade failed |

A call while the server cannot upgrade itself, or while an upgrade runs, fails with `conflict`.
:::

## Handle Errors {#errors}

A failed call returns an MCP tool error. Its structured content has a `code`, a `message`, and the inputs it concerns. Branch on `code`; the `message` is written for people.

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
| `invalid_tool_input` | A field is missing, unknown, or not allowed here. `field` names it when one field is at fault. |
| `unsupported_read_target` | `dagu_read` or `dagu_watch` got a `target` it does not know |
| `invalid_resource_uri`, `unsupported_resource` | `uri` is malformed, or names no resource |
| `unauthorized` | The key's role in the namespace does not allow the change or action |
| `resource_not_found` | The namespace has no such DAG, run, step, page, or item, or the key has no role in the namespace. A close DAG name comes back in `details.didYouMean`, and `message` names other namespaces that have a DAG of this name. |
| `conflict` | The call collides with current state, such as a rename to an existing name, a second singleton run, or an outdated decision |
| `resource_unavailable` | The resource cannot be read now, or the key's role does not allow the read |
| `internal_error` | The server failed unexpectedly |

`dagu_sync` has codes of its own, listed in [Publish Changes to Git](#dagu-sync).

## Reference {#reference}

The server gives agents the full contract of each tool, matched to its version. Read it with `dagu_read` and `{"target": "reference", "name": "read-tool"}`, or `change-tool`, `execute-tool`, `watch-tool`, or `sync-tool`.

### Choose a Namespace {#namespaces}

DAGs, runs, Wiki pages, skills, connections, and Git Sync belong to a [namespace](/web-ui/namespaces). Every tool takes the field `namespace`, and works in `default` without it. Upper and lower case make no difference.

- **Without a namespace:** the read targets `references`, `reference`, `workbook`, `sandboxes`, and `upgrade`, and the actions `add_worker` and `upgrade`, refuse the field.
- **Search:** without `namespace`, `dag_search` and `wiki_search` cover every namespace in which the key has a role. Each result names its namespace.
- **New runs** belong to the namespace of the call.
- **Library DAGs:** `"library": true` selects the DAGs of the [library](/web-ui/namespaces#library) and their runs in the namespace. The read targets `dags`, `dag`, `dag_spec`, and `dag_search` and all targets for runs and logs take it, and so do `start` of a stored DAG, `retry`, and `stop`. `dagu_watch` cannot watch a library DAG or its runs.

### Read Targets {#read-targets}

| Target | Returns | Required fields |
| --- | --- | --- |
| `dags` | DAGs, each with its spec URI | none |
| `dag` | One DAG: schedule, next runs, latest run, and steps | `name` |
| `dag_spec` | The DAG's YAML and its validation errors | `name` |
| `dag_profile` | The DAG's default [runtime profile](/writing-workflows/runtime-profiles) | `name` |
| `dag_search` | DAGs whose YAML contains the text, with the matching lines | `search` |
| `runs` | Runs, newest first | none |
| `run` | One run: status, `attemptId`, steps, errors, and outputs | `name`, `dagRunId` |
| `diagnose` | Where a run and its child runs failed, with errors and log URIs | `name`, `dagRunId` |
| `run_logs` | The scheduler log, and which steps wrote stdout or stderr | `name`, `dagRunId` |
| `step_log` | stdout and stderr of one step | `name`, `dagRunId`, `stepName` |
| `foreach_items` | Items of a foreach step, failed first, with counts per status | `name`, `dagRunId`, `stepName` |
| `foreach_item` | One foreach item and its body steps | `name`, `dagRunId`, `stepName`, `item` |
| `wiki` | The Wiki page tree, or a flat list | none |
| `wiki_page` | The Markdown of one Wiki page | `path` |
| `wiki_search` | Wiki pages that contain the text, with snippets | `search` |
| `skills` | The [skills](/features/skills/), each with its errors and warnings | none |
| `skill` | One skill: its `SKILL.md`, files, errors, warnings, and hash | `name` |
| `skill_file` | The text of one file of a skill | `name`, `path` |
| `file` | The text, up to 1 MiB, and the hash of a [file of the DAG directory](#change-a-script), such as a script. Needs `developer`. | `path` |
| `sync` | Git Sync status, and the items that are not synced | none |
| `sync_item` | One Git Sync item: its status, revision, and local and remote text | `item` |
| `nodes` | [Nodes](/writing-workflows/node-inventory): inventory nodes and workers | none |
| `node` | One node, matched by name without case | `name` |
| `inventories` | Node inventories, with node counts | none |
| `sandboxes` | Hosts, whether each can run a sandbox, and their named [sandboxes](#sandboxes) | none |
| `workbook` | A [profile of an `.xlsx` file](#inspect-a-workbook) on the server. Needs `developer`. | `path` |
| `upgrade` | Whether the server [can upgrade itself](#upgrading-dagu), and an upgrade's progress. Needs `admin`. | none |
| `connections`, `connection` | The [connections](/features/connections/) of the namespace, while connections are on | `name` for `connection` |
| `references`, `reference` | The list of built-in guides, or one guide, `authoring` by default | none |

- **`subRunId`** reads a child run with `run`, `run_logs`, `step_log`, and the foreach targets. `name` and `dagRunId` stay those of the root run.
- **`item`** is a foreach item's index, such as `3`. For a nested foreach, it is the body step's `foreachParent`, a dot, and the index, such as `2.inner.0`. For `sync_item`, it is the Git Sync item ID.
- **`cursor`** continues `dag_search`, `wiki_search`, and `sync`. While a result has `hasMore: true`, pass its `nextCursor` and keep the other fields. `limit` is 1 to 50, default 20, or 50 for `sync`.

### Query Parameters {#query-parameters}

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

### Change Types {#change-types}

| `type` | Effect | Required fields |
| --- | --- | --- |
| `upsert_dag` (default) | Create or replace a DAG from full YAML | `name`, `spec` |
| `rename_dag` | Rename a DAG. It keeps its settings, webhook, pin, and suspension. Its YAML and past runs keep the old name. A name that another DAG has is a `conflict`. | `name`, `newName` |
| `delete_dag` | Delete a DAG definition | `name` |
| `set_dag_profile` | Set the DAG's default [runtime profile](/writing-workflows/runtime-profiles), a server setting outside the YAML. Needs `manager`, or `admin` for a protected profile. | `name`, `profile` |
| `clear_dag_profile` | Remove that setting, so the namespace's default applies. Needs `manager`. | `name` |
| `upsert_wiki_page` | Create or replace a Wiki page. Empty content is allowed. | `path`, `content` |
| `rename_wiki_page` | Move a Wiki page or directory | `path`, `newPath` |
| `delete_wiki_page` | Delete a Wiki page or directory | `path` |
| `upsert_skill` | Create a skill, or replace its `SKILL.md` | `name`, `content` |
| `upsert_skill_file` | Create or replace a text file of a skill under `references/`, `assets/`, or `scripts/` | `name`, `path`, `content` |
| `delete_skill_file` | Delete one file of a skill | `name`, `path` |
| `delete_skill` | Delete a skill and all its files | `name` |
| `upsert_file` | Create or replace a [file of the DAG directory](#change-a-script), such as a script | `path`, `content`, and `hash` for a file that exists |
| `delete_file` | Delete a file of the DAG directory | `path`, `hash` |

- Skill changes check `SKILL.md` against the Agent Skills format, as the **Skills** page does. An apply fails with `conflict` if someone changed the skill since the call read it.
- A DAG whose schedules name a profile gets the warning `profile_scoped_schedule_requires_default`. Those schedules stay inactive until the DAG's default profile matches; set it with `set_dag_profile`.

#### DAGs That Already Have a `name` {#dags-with-a-name}

`dagu_change` refuses a spec that adds or changes a top-level `name`, as `dagu validate` does. Two cases of a stored DAG return a warning instead, and the edit is saved:

- **The file already has a `name`:** keep the line. Without it, the DAG gets the file's name, while its run history, DAG-scoped state, and default queue stay under the old one. Only the web editor can put the line back.
- **The file already breaks another rule of `dagu validate`,** such as an empty document.

### Run Options {#run-options}

Fields of `start` and `enqueue`:

| Field | Use |
| --- | --- |
| `params` | Run parameters, as a JSON object or a JSON-encoded string |
| `spec` | Inline DAG YAML to run instead of a stored DAG. `name` names the run. Needs `developer`. |
| `dagRunId` | A run ID to use instead of a generated one |
| `queue` | For `enqueue`: the queue to put the run on |
| `profile` | A [runtime profile](/writing-workflows/runtime-profiles) for this run only |
| `scheduleTime` | Run for a schedule slot: `latest`, a date, a time in the schedule's zone, or RFC 3339. The run gets that slot's time and window. A future slot is refused. |
| `labels` | Extra labels, each `key=value` or a key alone |
| `targetNodes` | Narrow the run to these [nodes](/writing-workflows/node-targeting#narrow-a-run-to-listed-nodes) |
| `singleton` | Refuse the run with `conflict` while another run of the DAG is running. `enqueue` also refuses it while one is queued. A DAG with a `restart_policy` always runs [one at a time](/writing-workflows/services#one-run-at-a-time). |
| `noReuse` | Run build steps again instead of reusing earlier results |
| `wait`, `waitTimeoutSeconds` | Return when the run finishes or waits for a person, within 1 to 300 seconds, default 60 |
