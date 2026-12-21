---
description: A tour of the UI, in a browser or in Dagu Desktop. The pages in the navigation, the Overview, the workflow page where you edit, start, and debug workflows, and the server settings for the UI.
---

# UI {#web-ui}

The UI is where you edit workflows, start and follow runs, read logs, answer approvals, and manage the server. `dagu server` and `dagu start-all` serve it to your browser, and [Dagu Desktop](/getting-started/installation/desktop) shows the same UI in its own window.

![The Overview page: run counts, runs that need attention, runs over time, runs in progress, and the runs up next](/dashboard.png)

## Open the UI {#start-the-ui}

- **In a browser:** start the server, then open <http://localhost:8080>. On the first visit, the UI asks you to create the admin account.
- **In Dagu Desktop:** open the app. It starts Dagu in the background and opens the UI signed in. See [Dagu Desktop](/getting-started/installation/desktop).

```bash
dagu start-all
```

The server listens on `127.0.0.1:8080` by default. To reach it from other hosts, bind another address, and serve it over [TLS](/server-admin/authentication/tls):

```bash
dagu start-all --host 0.0.0.0 --port 9000
```

## Navigation {#main-areas}

The table follows the navigation, group by group. The navigation shows only the pages your role allows, and some pages only with a license that includes them. **Administration** is for admins only. **Events**, **Integrations**, and **Administration** lead to the pages grouped under them.

| Group | Page | Use it to |
| --- | --- | --- |
| Main | **Overview** | See what needs attention, what runs now, and what runs next. See [Overview](#overview). |
|  | **Workflows** | Find a workflow and open its [workflow page](#workflow-page). |
|  | **Executions** | Search runs across every workflow, and retry, reschedule, or delete them in bulk. See [Executions](/web-ui/executions). |
|  | **Queues** | See each queue's capacity and the runs waiting in it. See [Queues](/server-admin/queues). |
| Resources | **Artifacts** | Find files that runs produced. See [Artifacts](/writing-workflows/artifacts). |
|  | **Wiki** | Keep Markdown runbooks next to the workflows. See [Wiki](/web-ui/wiki). |
|  | **Skills** | Write, import, and edit the instructions that AI steps load. See [Skills](#skills). |
|  | **Git Sync** | Pull workflows from a repository, and publish edits back. See [Git Sync](/server-admin/git-sync). |
| Monitor | **System Status** | Check the scheduler, coordinator, workers, and host resources. See [System Status](#system-status). |
|  | **Events** | Follow every status change of every run, such as a run that failed or waits for approval. Its **Audit Logs** tab shows who changed or ran what, with a license that includes audit logs. See [Events and Audit Logs](/web-ui/events). |
|  | **Notifications** | Route run events to Slack, Microsoft Teams, email, Telegram, webhooks, or a local command. See [Notifications](/web-ui/notifications). |
| Configure | **Profiles & Secrets** | Manage [runtime profiles](/web-ui/profiles) and [secret refs](/web-ui/secrets) that runs select. |
|  | **Integrations** | Connect an AI agent over MCP with **AI agents** (see [MCP Quickstart](/mcp/quickstart#connect-from-the-ui)). Open **Connections**, **Webhooks** (the tokens that start DAGs over HTTP; see [Webhooks](/server-admin/authentication/webhooks)), and **API Reference** (see [REST API](/web-ui/api)). |
|  | **Base Config** | Edit the defaults every DAG inherits. See [Base Configuration](/server-admin/base-config). |
|  | **Calendars** | Edit the [business calendars](/writing-workflows/business-calendars) that schedules follow. See [Calendars](#calendars). |
|  | **Nodes** | Manage the node inventories that [node targeting](/writing-workflows/node-targeting) runs on. |
|  | **API Keys**, **Service Accounts** | Manage keys, for a non-admin role that may. Admins find them under **Administration**. |
| Administration | **Users**, **API Keys**, **Service Accounts** | Manage accounts and keys, with built-in authentication. See [User Management](/server-admin/authentication/user-management). |
|  | **Settings** | Its **Plan & features** section manages the license, the connection to Dagu Cloud, and [Remote MCP](/overview/cloud-remote-access). The page also lists the [remote nodes](/server-admin/remote-nodes). |
|  | **Terminal** | Open a shell on the server, when [enabled](#server-settings-for-the-ui). |

**Search...** at the top of the navigation, or `Ctrl`/`Cmd`+`K`, opens the command palette. It finds workflows, pages, and actions, and searches inside workflow definitions.

Above it, the workspace selector narrows workspace-aware pages to **All workspaces**, **Default workspace** (items with no workspace), or one named workspace. See [Workspaces](/web-ui/workspaces).

The language menu at the bottom of the navigation switches the UI between English, Chinese (Simplified), Japanese, German, and French. The UI starts in English, and the choice is kept in that browser.

## Overview

**Overview** has two tabs, **Activity** and **Cockpit**, and reopens the last one you used. **Activity** is a live view of the last 24 hours:

- **Needs attention** lists workflows whose latest run failed, service DAGs that keep failing, runs waiting for input, and runs that take more than twice their usual time. Each item has the run's actions and **Open**; a waiting run has **Review**, which opens the run to answer it. The panel also warns when the scheduler is stopped while runs wait, when a queue is blocked, and when the disk of the data directory is 90% full.
- **Runs over time** draws each workflow's runs on a lane. Click a run to open it, or drag across a lane to zoom into that span. **Fit** narrows the time axis to the span that has runs, and **24h** shows the whole day.
- **In progress** lists the running runs, with how long each has run and usually takes, and each queue with runs waiting.
- **Up next** lists the next scheduled runs.

**Filter workflows...** narrows the lanes to matching workflows. The date field shows a past day; **Back to live** returns to the last 24 hours.

**Cockpit** shows the runs as a board, one column per status, and **New view** saves a board with its own filters. See [Cockpit](/web-ui/cockpit).

On a new server, users who can edit workflows see **Getting started**, a checklist of first steps, such as **Run a workflow**, **Put a workflow on a schedule**, and **Connect an AI agent**. It goes away when every step is done, or with **Dismiss**.

## Workflows

The **Workflows** page lists every workflow you can access, with its status, last run, and schedule. The switch next to a schedule suspends or resumes it.

![The Workflows list](/dag-definitions.png)

- **Filter and sort** by name or label, and sort by name, status, or last run. Sorting by status or last run works while 300 or fewer workflows match.
- **Save the filters** as a shared view with the **View** menu next to the title. See [Saved Views](/web-ui/executions#saved-views).
- **Open a workflow** by clicking its row. The workflow page opens over the list, at its own URL. `Up` and `Down` step through the rows, `Esc` returns to the list, and **Open workflow** keeps the workflow page as the page.
- **Open in a new tab** with `Ctrl`/`Cmd`+click. On screens narrower than 768 pixels, a click opens the page directly.
- **Edit** with the pencil on a row, which opens the workflow's **YAML** tab. It shows only to users who can write in the workflow's workspace.

Runs listed on **Executions** and **Overview** open the same way, on the selected run.

When [recursive DAG discovery](/server-admin/configuration#recursive-dag-discovery) finds two files with the same name or DAG name, the page shows the conflicting paths. Those DAGs are hidden and not scheduled until the files are renamed or removed.

## Workflow Page

The workflow page is where you edit a workflow and follow its runs.

![A workflow page: the workflow bar at the top, the step graph on the canvas, and the run panel below](/workflow-page.png)

It has three parts:

1. **Workflow bar** at the top: the name, labels, the selected run and its actions, and **Start**.
2. **Canvas**: the steps as a graph, each marked with its state in the selected run, with **Workflow** and **YAML** tabs in the right column.
3. **Activity** at the bottom: the run timeline, the steps of the selected run, and its logs and results.

The page shows the latest run until you select another one on the run timeline, on the **History** tab, or with the arrows on the run chip. The URL records the selected run and step, so a copied link opens the same view. Links of the form `/dag-runs/<name>/<run-id>`, such as those in notifications, open the run on its workflow page.

### Start and Control Runs

1. Click **Start**.
2. Set the parameters, a runtime profile, and an optional run ID.
3. Start the run now, or enqueue it.

![The start dialog with parameters and a runtime profile](/runtime-profile-start-dialog.png)

For a [build workflow](/writing-workflows/incremental-workflows), the dialog also offers **Disable reuse for this run** to recompute every eligible step.

With unsaved edits, **Start** asks which version to run. **Save & Run** saves first, then opens the start dialog; a failed save starts nothing. **Run anyway** runs the last saved version. The menu next to **Start** also offers **Run unsaved draft**.

The icons next to the run chip act on the selected run: stop, cancel auto-retry, reject, retry, reschedule, or dequeue, as its state allows. **Run details** shows the run's status, progress, timing, parameters, and reused outputs. For a workflow with [`dates`](/writing-workflows/schedule-dates), it also shows the slot and the first date the run loads. For a queued run, it shows why the run has not started yet (see [Queued Runtime Conditions](/server-admin/queues#queued-runtime-conditions)).

A warning dot next to the run chip means the run used a different definition from the saved file. Select it to show that definition, read-only, on the canvas. **Revert to this run's YAML** copies it into the editor without saving.

### Edit the Workflow

Users with write access edit on the canvas or in the **YAML** tab.

![The canvas beside the YAML tab](/workflow-editor.png)

- **Add a step** with `N` or the **+** after a step. Drag from one step to another to add a dependency. Right-click a step or the canvas for more actions.
- **YAML** shows the whole file with validation, schema-aware completion, formatting, and quick fixes.
- **Workflow** shows the description, schedule, parameters, handlers, and runtime profile, with **Wiki**, **Incidents**, and **Notifications** tabs for this workflow's pages and overrides.
- **Manual**, **Cron**, and **Webhook** on the canvas show how the workflow starts. **Cron** builds an expression from a frequency and a time (**Edit with the form**), previews upcoming runs, and can override [parameters per schedule](/writing-workflows/scheduling#parameters-per-schedule). Times are in the scheduler's time zone.
- **Save** shows the changes against the saved version before writing the file. **Undo**, **Redo**, and **Revert to the last save** act on unsaved edits.

The editor warns when a step's command names an executable that the server host does not have, such as `/usr/bin/my-cmd`. The warning does not block saving or running. Steps that run in a container, over SSH, or on a worker are not checked.

### Steps

Click a step to show it in a tab of the right column. The tab shows the step in the selected run: its status, **Retry step** and **Change status** when they apply, and the **Details**, **Log**, **Output**, and **History** tabs.

![A failed step in the right column, with its error and run facts](/workflow-step.png)

Double-click a step, or press `Enter`, to open the node view: the data from upstream steps, the step's form or YAML, and its result. A build step also shows its reuse decision and links to the run that produced a reused result.

**Run step** runs one step now. When it has upstream steps, choose **Step only** to reuse their outputs from an earlier run, **Changed steps** to also rerun the upstream steps that changed since then, or **Run** to run every upstream step first. A step run from unsaved edits is a test run: it is not kept and is removed 10 minutes after it ends.

### Activity Panel

Select **Activity** at the bottom of the page to open the run panel: a timeline of recent runs, the steps of the selected run, and these tabs.

| Tab | Shows |
| --- | --- |
| **Log** | The selected step's log, or the run's scheduler log when no step is selected |
| **Timeline** | When each step ran and for how long |
| **History** | Each step's status across the runs on the timeline |
| **Outputs** | Output values collected from the steps |
| **Definition** | The YAML the run used, and its changes against the saved version |
| **Actions** | Approvals and [human tasks](/writing-workflows/human-tasks) that wait for input |
| **Artifacts** | Files the run produced, with downloads and previews. See [Artifacts](/writing-workflows/artifacts). |
| **Nodes** | Each node's run when steps [fan out over nodes](/writing-workflows/node-targeting) |
| **Agent**, **Tasks** | Agent sessions, and the decisions and tasks of an [agent DAG](/writing-workflows/agent) run |
| **Chat** | Transcripts of chat and agent steps |
| **Continuous** | Samples, availability, and events of a step that repeats without a `limit` |

**Log**, **Timeline**, **History**, **Outputs**, and **Definition** appear once the workflow has run. The other tabs appear only when the run has something to show.

On **History**, select a cell to show that run and step, or a step name for its success rate, usual duration, and recent results.

![The History tab: step status across recent runs](/workflow-history.png)

When a run waits for input, the canvas shows **Open actions**. On the **Actions** tab, complete each form, or select **Request changes** to push the work back when the task declares `with.push_back`. If the input was stored but the run could not be queued again, **Retry queue** resumes it without retyping. **Review** on a waiting run under **Needs attention** on **Overview** opens this tab.

![The Actions tab with a waiting approval](/workflow-actions.png)

### Logs

The **Log** tab opens a failed step on its stderr. The run's scheduler log offers a download of the full log, or of every step log as a ZIP file. `Ctrl`/`Cmd`+click **View stdout** or **View stderr** in a step's details to open that log in a new tab.

![The Log tab of a failed step](/workflow-logs.png)

### Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `[` / `]` | Select the older or newer run |
| `Shift+L` | Follow the latest run |
| `l` | Open the log of the selected step |
| `r` | Refresh the workflow and its runs |
| `N` | Add a step |
| `Enter` | Open the selected step in the node view |
| `F` or `0` | Fit the graph in view |
| `Esc` | Close the open panel or clear the selection |
| `Ctrl/Cmd+S` | Save |
| `Ctrl/Cmd+K` | Open the command palette, including **Go to step** |
| `Shift+?` | Show every canvas shortcut |

### Try the Demo Workflows

The repository has demo workflows for the features on this page: step outputs, a router, reuse of earlier outputs, repeating steps, schedules, and a webhook. Copy them into a new directory and start the server on it:

```bash
git clone --depth 1 https://github.com/dagucloud/dagu.git
./dagu/examples/workspace-demo/setup.sh ~/dagu-demo
DAGU_HOME=~/dagu-demo dagu start-all
```

::: warning
Use a new directory: `setup.sh` overwrites files with the same names. Six of the workflows run on schedules, and `always-running` repeats until you stop it.
:::

The [demo README](https://github.com/dagucloud/dagu/tree/main/examples/workspace-demo) lists what each workflow shows.

## Executions and Queues

**Executions** lists the runs of every workflow, newest first, starting with today's. Filter by workflow name, run ID, status, labels, backfill, and date, open a run on its workflow page, or select runs to retry, reschedule, or delete them in bulk. The **View** menu saves a set of filters as a view that everyone shares. See [Executions](/web-ui/executions).

![The Executions page: three failed runs selected, with Retry selected, Reschedule selected, and Delete selected in the bar, the event-relay service card, and succeeded, running, and failed runs](/executions-page.png)

**Queues** shows each queue's capacity, with how many runs are running and queued. A service DAG without a `queue` is listed under **Service DAGs**. Open a queue to see why each run waits, and to dequeue runs. See [Queues](/server-admin/queues#queues-page).

![The Queues page with four queues, their capacity in use, and running and queued counts](/queues-page.png)

## Skills

**Skills** keeps the instructions that `chat.completion`, `agent.run`, and `harness.run` steps load, such as a refund policy or a review checklist. Each skill is a folder with a `SKILL.md` file.

![The Skills page: six skills with their descriptions and file counts, and a warning under one of them](/skills.png)

- **Add skill** creates a skill, or imports skills from a folder, a ZIP file, or a public GitHub repository.
- Select a skill's name to edit its `SKILL.md` and its files, with a Markdown preview.
- **Refused** marks a skill with an error. Steps cannot use it until it is fixed.

See [Skills](/features/skills) for the format, importing, and how steps use skills.

## System Status

**System Status** shows the scheduler and coordinator, the connected workers with their labels and load, and the host's CPU, memory, disk, and load average.

![Workers section of System Status: three workers that joined with an invite, with labels, load, and a Remove action, the Add worker button, and one pending invite](/workers.png)

- **Workers.** Each worker shows its labels, how it connects, and whether it runs an older Dagu version than the server. See the [Workers page](/server-admin/distributed/workers/#web-ui-workers-page).
- **Add worker.** Administrators invite a worker here and remove one that joined with an invite. See [Add Workers With Invites](/server-admin/distributed/transport-security#add-workers-with-invites).
- **Pause.** Administrators pause the scheduler here. A banner on every page shows who paused it and why. See [Pausing the Scheduler](/writing-workflows/scheduling#pausing-the-scheduler).
- **Paths.** Lists where the server keeps its files, such as the config file, the DAGs directory, the run data, and the logs. Click a path to copy it. **Overview** has the same button.
- **Tunnel Service.** Shows whether the [Tailscale tunnel](/server-admin/tunnel) is connected, whether it is public or private, and its URL.

## Calendars

**Calendars** lists the business calendars, how many DAGs use each one, and which need attention: a file that does not load, or holidays that run out within 30 days. A calendar's page edits its YAML beside a year view, and lists the DAGs that depend on it. A calendar in use cannot be deleted.

![A calendar's YAML beside its year view](/calendars-year-view.png)

## Server Settings for the UI

Set these in the server's `config.yaml`:

```yaml
terminal:
  enabled: true        # adds Terminal for administrators; off by default
  max_sessions: 5      # concurrent shell sessions

ui:
  navbar_title: "Ops Workflows"
  navbar_color: "#00D9FF"

remote_nodes:          # other servers to manage from this UI
  - name: production
    api_base_url: https://prod.example.com/api/v1
    auth_type: token
    auth_token: ${PROD_TOKEN}
```

- **Terminal** gives shell access to the server host as the user that runs Dagu. Enable it only where that access is intended.
- **Remote nodes** appear in a selector in the navigation. A request to a remote node needs both your local role and the role of the stored credential on that node. See [Remote Nodes](/server-admin/authentication/remote-nodes#local-permissions).
- **Update notice.** Administrators see a notice when a new release is available, with the upgrade command or **Update now** when [upgrading from the UI](/server-admin/self-upgrade#upgrade-from-the-web-ui) is on.

## Related

- [Authentication](/server-admin/authentication/): users, roles, and single sign-on
- [Workspaces](/web-ui/workspaces)
- [Cockpit](/web-ui/cockpit)
- [Notifications](/web-ui/notifications)
- [REST API](/web-ui/api)
