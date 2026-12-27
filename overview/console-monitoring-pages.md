---
description: What each Dagu Console monitoring page shows, from the overview and server tabs to run steps, alerts, Insights trends, and each workflow's charts.
---

# Monitoring Console Pages

The **Monitoring** group in [Dagu Console](https://console.dagu.sh)'s sidebar holds the pages below. They fill in once a server [reports](/overview/console-monitoring).

![Dagu Console Overview: failures today, runs in progress, the 7-day success rate, open alerts, a server that stopped reporting, and the list of servers](/monitoring/overview-light.png)

| Page | Answers |
| --- | --- |
| [Overview](#overview) | What needs a person right now? |
| [Servers](#instances) | Is each server reporting, and how busy is its machine? |
| [Runs](#runs) | What is running, what finished, and why did a run fail? |
| [Alerts](#alerts) | Which alerts are open, and who was told? |
| [Notifications](#notifications) | Where do alerts go? (owners) |
| [Insights](#insights) | How did the workflows do over 7, 30, or 90 days? |
| [Workflow pages](#workflow-pages) | How does one workflow and each of its steps trend? |

Every member of the workspace can view these pages, and any member can acknowledge or resolve an alert. Only owners delete reports, disconnect servers, mute workflows, and change alert recipients, rules, and destinations.

Times show in your browser's time zone; hover one for its date and zone. Days begin at midnight in the workspace's [time zone](/overview/console-monitoring-alerts#who-gets-alert-emails), so **Failed today**, daily totals, and charts follow it. With a plan or trial, the Overview, Servers, Runs, and Alerts pages refresh every 30 seconds while the tab is visible.

## Overview

- **Summary**: **Failed today**, **In progress**, and **Success (7 days)** with a bar per day.
- **Needs attention**: up to 10 rows each of runs **Waiting for a person**, **Open alerts**, and runs **Failed today**, then the servers with a problem. A failure shows its failed steps, the last line of its error when the server [sends errors](/overview/console-monitoring#error-messages), and **Open in Dagu** when the server has a [Dagu URL](#dagu-url). With nothing to show, it reads **All clear**.
- **In progress**: runs queued, running, or waiting, newest first.
- **Servers**: each server by name, those with a problem first.

A server listed under **Needs attention** shows one of: **Not reporting**, **License check overdue**, **Offline**, **Scheduler stopped**, **Disk almost full**, **Events lost**, **Monitoring off**, **Waiting for first report**, or, for owners, **Over capacity**.

## Servers {#instances}

**Dagu servers** lists each server with its status, Dagu version, last report, failures today, success over 7 days, and open alerts. With a plan or trial, **Machine** shows CPU, memory, and disk use from the last report.

| Status | Meaning |
| --- | --- |
| **Reporting** | A report arrived in the last 5 minutes. |
| **Not reporting** | The server reported before, but not in the last 5 minutes. |
| **License check overdue** | No license check-in for more than 26 hours. |
| **Offline** | No license check-in for more than 72 hours. |
| **Waiting for first report** | Connected, and no report has arrived yet. |
| **Monitoring off** | Monitoring was turned off, never turned on, or its reports were deleted. |

**Scheduler stopped** appears beside the status when the last report counts no running scheduler, and **Scheduler paused** when it is paused. Under **Jobs**, the same page lists the [run keys](/overview/console-job-runs) of machines that come and go.

### Server Tabs

Select a server to open its page:

- **Overview**: **Details** (server ID, version, OS and architecture, process start, last report and license check, whether [stopped-reporting alerts](/overview/console-monitoring-alerts#stopped-reporting-alerts) are on), then **Machine**, **Services**, **Queues**, **Workers**, **Open alerts**, and **Recent failures**.
- **Runs**: the server's runs.
- **Workflows**: each workflow's finished runs per day over 14 days, with runs, failures, success, and average and longest duration. **Failing** marks a workflow with an open alert, **Muted** a [muted](/overview/console-monitoring-alerts#mute-a-workflow) one.
- **Settings**, for owners: **Server name**, [Dagu URL](#dagu-url), [Alert rules](/overview/console-monitoring-alerts#alert-rules), and under **Danger zone**, **Delete reports** and **Disconnect server**.

### Machine and Queues

With a plan or trial, **Machine** shows CPU use and count, load averages, memory, and the data directory's disk, with charts of the highest use in each 5 minutes over the last 24 hours. A dashed line, **Alerts at** a percent, marks where each figure alerts under the server's [alert rules](/overview/console-monitoring-alerts#alert-rules); CPU has none by default. In a container with limits, CPU and memory read against the container's limits.

**Queues** lists each queue holding runs, with its queued and running runs, how many may run at once, and a status:

| Status | Meaning |
| --- | --- |
| **Waiting for a worker** | Its next run waits for a worker. Hover for why. |
| **Stalled** | Its next run has waited as long as the [queue alert](/overview/console-monitoring-alerts#queue-stalled-alerts) allows, though the queue has room. |
| None | The queue moves, or is full and its runs wait their turn. |

### Workers

With a plan or trial, **Workers** lists each live [distributed worker](/server-admin/distributed/) while the server runs a coordinator: ID and host, **Labels**, **Running**, **Last heartbeat**, **Connection**, and machine use. A figure at or over its [alert](/overview/console-monitoring-alerts#alerts-of-workers-machines) percent is highlighted.

- **Connection** shows **Certificate**, TLS, or **Plaintext**. A plaintext worker shows why and the change that moves it to TLS, as [System Status](/server-admin/distributed/troubleshooting#plaintext-connections-on-system-status) does.
- At `health`, the server sends only the count, and the page says so.
- A report lists up to 256 workers; a note says when more are live.

### Dagu URL

The address where your browser opens this server's Dagu, such as `https://dagu.example.com`, set on the **Settings** tab. With it, failed runs, alerts, and alert emails link to the run in Dagu, at the failed step, with **Open in Dagu**. Dagu Console never calls it; only your browser opens it.

## Runs

**In progress** comes first, with how long each run has run so far. **Finished** follows, newest first. Filters apply as soon as you change them:

- **Search workflows**: type part of a name and press Enter for every matching workflow, or pick a suggestion for that workflow only.
- **Status**: **All**, **Failed** (including aborted and rejected), **Running**, **Waiting**, **Queued**, or **Succeeded** (including partially succeeded).
- **Server**: a server, or a [run key](/overview/console-job-runs).
- **Range**: **Last hour**, **Last 24 hours** (default), **Last 7 days**, **Last 14 days**, or **Last 30 days**. Free monitoring offers up to 7 days.

### Run Page

Select a run to open its page, a permalink with its status, start, duration, failed steps, and attempts.

- **Why it failed**: each failed step's error in full, with **Copy**, when the server [sends errors](/overview/console-monitoring#error-messages). Otherwise the page says how to turn them on.
- **Act on the run**: with the server's [Remote MCP](/overview/console-manage-runs) on, **View log**, **Retry**, **Stop**, and **Approve** or **Reject** a step waiting for a person, as your server role allows.
- A run in progress on a server silent for 5 minutes shows **Unknown**.

### Steps

The run page lists up to 200 steps as a timeline:

| Column | Shows |
| --- | --- |
| **Step** | Name, retries, and notes such as **Root cause**, **Waits for**, or **Delayed the run by** a time. |
| **Status** | The step's status. |
| **Started** | Offset from the run's start. |
| **Timeline** | A bar per step. ◆ marks the critical path: the steps the run's length waited on. |
| **Duration** | Counts up while running; **<1s** under a second. **N× usual** flags a step past twice its usual time and at least a minute longer. |
| **Usually** | How long 95% of the step's successful runs took, approximately (≈). |

- **Usually** covers the last 14 days, or 90 for a step with fewer than 10 successful runs in 14 days; 7 days on free monitoring. It shows once 10 successful runs are counted, and leaves out the run on the page.
- A run in progress shows **Expected to finish**, estimated from its steps' usual times.

## Alerts

![Open alerts: a run running too long, a muted workflow's failure, a server that stopped reporting, and an acknowledged failure, with when each was notified and where](/monitoring/alerts-light.png)

**Open** and **Resolved** alerts, filtered by server. Each row shows the alert, its host, when it opened, its last failure or what it measured, the failure count, the last run, and **Notified**: when it was emailed and how its posts to each destination went, or [why it was not sent](/overview/console-monitoring-alerts#notified-column).

Select an alert to open its page, with why it failed, a **Timeline**, and **Acknowledge**. See [Acknowledge an Alert](/overview/console-monitoring-alerts#acknowledge-an-alert). Owners see **Alert emails**, which opens the [recipients](/overview/console-monitoring-alerts#who-gets-alert-emails).

## Notifications

For owners. Lists where the workspace's alerts go: the alert emails, and each [chat channel, PagerDuty service, and webhook](/overview/console-monitoring-alerts#chat-pagerduty-and-webhooks) with its status and **Send test**. Selecting one opens its delivery log.

- **Add a destination** opens each kind's setup. Destinations are part of paid plans.
- **Reminders** and **Language of posts** apply to every destination.
- **Alert rules** sets the workspace's [alert rules](/overview/console-monitoring-alerts#alert-rules).

## Insights

![Insights over the last 30 days: runs, failures, and success rate against the previous period, runs per day, success rate, and each workflow with its p95 duration and change](/monitoring/insights-light.png)

How the workspace's workflows did over the last **7**, **30**, or **90** days, today included, against the same number of days before. Free monitoring offers 7. Filter by **Server** and **Workflow**.

- **Runs**, **Failed**, and **Success**, each with its change against the previous period. A change shows only when both periods have at least 10 runs.
- **Runs per day** and **Success rate** charts. **Show as table** lists the same numbers.
- **Workflows**: up to 50, each with a bar per day, runs, failures, success, p95 duration, and p95 change. The p95 duration is the time in which 95% of the runs finished, and p50 is the same for half of them. **Failing** and **Muted** mark workflows as on the server page.
- **AI models**: what each workflow used of each model. See [AI Models](#ai-models).

### AI Models

When steps call AI models, **Insights**, the workflow page, and the run page show an **AI models** table: the model, its provider, calls, input, cached, and output tokens, and **Est. cost**. The run page lists them per step.

- Costs are estimates at the current list prices from [models.dev](https://models.dev). Input includes cached tokens.
- A model without a list price, such as a local one, shows no cost.
- **Usage unknown** marks a step that ran a tool whose usage Dagu could not read.

## Workflow Pages

![A failing workflow's page: its open alert, details, cards with changes against the previous period, and charts of runs per day, success rate, and p50 and p95 duration](/monitoring/workflow-light.png)

A workflow's name in **Insights**, **Runs**, **Alerts**, or a server's **Workflows** tab opens its page:

- **Details**: key, server, last run, open alert, and whether it is muted.
- **Runs**, **Failed**, **Success**, and **p95** over the chosen range, with **Runs per day**, **Success rate**, and **Duration** (p50 and p95) charts.
- **Recent runs**: the last 10 finished runs. **View all** opens the rest on **Runs**.
- **Time by step**: up to 20 steps, most total time first, each with its finished runs, the p50 and p95 of its successful runs, retries, and total time.
- **Failures by step**: failed, aborted, and rejected runs over the run history, by the step they failed at.
- For owners: **Mute** or **Unmute**, and the workflow's [alert rules](/overview/console-monitoring-alerts#alert-rules) and deadline.

Dagu Console stores each day's durations in ranges, from under a second to 8 hours or more, so p50 and p95 are estimates (≈), never longer than the longest run.

### Service Workflows

A [service DAG](/writing-workflows/services) has a **Service** section instead of runs: each server's **State** (such as **Running**, **Failing**, or **Waiting to restart**), its latest run and last failure, uptime and success for the range, **Runs per hour** or per day, and **Outages** with when each started and recovered. Its runs are not listed on **Runs**, Insights, or the Overview.

## Related Pages

- [Monitoring](/overview/console-monitoring)
- [Alerts and Email](/overview/console-monitoring-alerts)
- [Job Runs](/overview/console-job-runs)
- [Manage Runs](/overview/console-manage-runs)
- [Remote MCP](/mcp/dagu-cloud)
