---
description: Connect self-hosted Dagu servers to Dagu Console to see their health, runs, and trends in one place and get alerts. Free for up to 3 servers; logs stay on them.
---

# Monitoring

[Dagu Console](https://console.dagu.sh) shows the health, runs, and trends of every connected Dagu server on one set of pages, and alerts you when a workflow fails or a server stops reporting. Each server reports to it over outbound HTTPS. Reports never carry full logs, outputs, or secrets, and up to 3 servers are monitored for free.

<picture>
  <source media="(max-width: 640px)" srcset="/deployment-models/console-monitoring-portrait.svg">
  <img src="/deployment-models/console-monitoring.svg" width="720" height="450" alt="Three Dagu servers, each in its own topology, report metadata to Dagu Console over outbound HTTPS. Dagu Console shows them together and emails you when a workflow fails or a server goes silent. Logs, outputs, and secrets stay on each server." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

- **Every server on one page**: which servers report, what failed today, open alerts, runs in progress, and runs waiting for a person. See [Console Pages](/overview/console-monitoring-pages).
- **Alerts**: an email when a workflow fails or a server goes silent. With a plan or trial, also missed deadlines, late or slow runs, stopped schedulers, full disks, stalled queues, and missing workers, to chat, PagerDuty, or a webhook. See [Alerts and Email](/overview/console-monitoring-alerts).
- **Trends**: runs, success rate, and duration for each workflow and step.
- **You choose what is sent**: health only, run status, or error messages as well. Full logs, outputs, parameters, and secrets are [never sent](#never-sent).

Workflows run only on your servers. Dagu Console never runs them, and a server keeps running them while the console is out of reach.

## Requirements

- A Dagu Console workspace. Sign up at [console.dagu.sh](https://console.dagu.sh).
- The server connected to the workspace with a license that checks in. See [Connect a Server](/overview/console-connect). Servers with offline licenses do not report.
- Outbound HTTPS from the server to `https://console.dagu.sh`.

## Get Your First Alert

![The Connect to Dagu Cloud card on Plan & features: three reporting levels with Health, run status, and error messages selected, Remote MCP through Dagu Cloud unchecked, Start free trial checked, and the Connect and start trial button](/console-connect-card.png)

1. In Dagu, open **Administration** › **Plan & features** as an administrator. The **Connect to Dagu Cloud** card starts on **Health, run status, and error messages**, with **Start free trial** checked. Select **Connect and start trial**.
   - For free monitoring alone, uncheck **Start free trial**. The button becomes **Connect for free**.
   - To send no error messages, choose **Health and run status**.
   - A server that already has a license is connected already. Select **Turn on** in its **Monitoring** section instead.
2. Dagu Console opens in a new tab. Sign in or sign up, check that the code matches the one Dagu shows, and approve the server with **Connect for free monitoring**, or **Start 14-day trial and connect** when you asked for the trial.
3. The page shows **Your Dagu server is connected**, and reporting starts at once. Select **Send a test alert** to check that the email arrives.

Owners and admins of the workspace get alert emails by default. To add other members or addresses, see [Who Gets Alert Emails](/overview/console-monitoring-alerts#who-gets-alert-emails).

The server shows **Waiting for first report** on the console's **Servers** page until its first report arrives, then **Reporting**. From then on, a failed workflow, or a server silent for 10 minutes (25 on free monitoring), emails the recipients.

::: tip Approval window
Dagu waits up to an hour for the approval, so there is time to sign up or choose a plan first. If the request expires, the approval page says **Your Dagu server stopped waiting**. Connect again from Dagu.
:::

## Choose What a Server Reports {#turn-it-on}

The steps above turn monitoring on when they connect the server. This section turns it on for a server that is already connected, and changes what a server sends.

Monitoring is off until an administrator of the server chooses a level. Until then, a connected server sends only its hourly license check-in.

| Level | Shown in Dagu as | Sends |
| --- | --- | --- |
| `off` | Off | Nothing beyond the license check-in |
| `health` | **Health only** | [Health](#health) |
| `runs` | **Health and run status** | [Health](#health) and [run status](#run-status) |
| `errors` | **Health, run status, and error messages** | [Health](#health), [run status](#run-status), and [error messages](#error-messages) |

Set the level in one of three places. A level in configuration wins over the other two.

### From the UI {#from-the-web-ui}

1. As an administrator, open **Administration** › **Plan & features**, and select **Turn on** in the **Monitoring** section.
2. Choose a level. The dialog lists what each level sends and what is never sent.
3. Select **Turn on**.

The choice applies at once, without a restart. Dagu keeps it in `cloud/report-settings.json` under `paths.data_dir`, so persist that directory in containers, as for the [license](/overview/console-servers-manage#keep-the-server-s-identity).

The **Monitoring** section then shows:

- **Reports**: the level, with **Change** and **Turn off**.
- **Last report**: when Dagu Console last accepted a report. After 10 minutes without one, it reads **Not reporting since** and the time.
- **View last report**: the exact JSON of the last report, with the heartbeat secret hidden.

A server connected without a level, such as one started with a server key, shows administrators a **Monitor this server from Dagu Console** notice until they choose a level or dismiss it.

### From the Command Line

`dagu license activate` without a key connects the server from a shell. `--report` sets the level; without it, the command asks. The level is saved once the server is approved.

```bash
dagu license activate --report runs
```

### In Configuration

For servers managed as code, set `cloud.report` in the [configuration file](/server-admin/reference#configuration-file), or `DAGU_CLOUD_REPORT`:

```yaml
cloud:
  report: runs   # off, health, runs, or errors
```

A configured value, `off` included, wins over the UI. The **Monitoring** section shows **Set in configuration** and offers no **Turn on**, **Change**, or **Turn off**. To change the level, edit the configuration and restart Dagu.

## What Is Sent

Each level adds to the one before it. Every report also carries what authenticates the server, as its license check-in does: the protocol version, license ID, server ID, and heartbeat secret.

### Health

Sent at `health`, `runs`, and `errors`:

- Dagu version, operating system, architecture, and when the process started.
- The schedulers holding the scheduler lock, the registered coordinators, the scheduler's last tick, and whether it is paused.
- The [Remote MCP](/overview/cloud-remote-access) role, and whether remote approvals are on.
- With a plan or trial: CPU use and CPU count, the 1, 5, and 15 minute load averages, memory use, and how full the disks of the data and log directories are, in bytes and inodes. Dagu samples them every `monitoring.interval` (5 seconds by default).
- With a plan or trial: how many [distributed workers](/server-admin/distributed/) are live, meaning their heartbeat reached a registered coordinator in the last 30 seconds.

### Run Status

Sent at `runs` and `errors`:

- **Each top-level run that finishes**, once: DAG name, run ID, attempt ID, status, trigger (scheduler, manual, webhook, retry, or catchup), the queued, start, and finish times, and up to 50 failed step names.
- **Each run's steps**: name, status, start and finish, retries, and the steps it waits for, up to 200 per run. A run in progress sends them at most once a minute.
- **AI model usage** of each finished run and its steps: provider, model name, calls, and token counts. It carries no prompts or replies.
- **Runs in progress**: queued, running, or waiting runs with the same fields, up to 200, newest first, with the total count.
- **Queues that hold runs**: name, queued and running counts, how many may run at once, when the next run was queued, and why it cannot start when no worker can take it. Up to 256 queues.
- **Distributed workers**, with a plan or trial: ID, host, labels, running and maximum runs, last heartbeat, and machine use. Up to 256 workers.
- **Scheduled DAGs**: each one's next run and the outcome of its latest schedule slot, up to 500.
- **[Service DAGs](/writing-workflows/services)**: each one's state, open outage, failed and recovered events, and runs per hour, instead of its individual runs.

DAG, queue, step, and worker names are sent only at `runs` and `errors`. Choose `health` if you consider them sensitive.

::: details Schedule slot outcomes
| Outcome | Meaning |
| --- | --- |
| `dispatched` | A run was started or enqueued for the slot. |
| `running` | Skipped because a run of the DAG was in progress. |
| `queued` | Skipped because a run of the DAG was queued. |
| `done` | Skipped because a run had already started at or after the slot. |
| `succeeded` | Skipped by [`skip_if_successful`](/writing-workflows/scheduling#skip-redundant-runs) after a successful run. |
| `overlap` | A catchup slot dropped by `overlap_policy`. |
| `failed` | Checking or dispatching the run failed. |
| `planned` | Chosen to run, with its dispatch not yet settled. |
| `missed` | Came due while no scheduler ran, and was not caught up. |
:::

Dagu reads the runs to report from the server's [event store](/server-admin/reference#event-store), which is on by default. Runs on temporary workers or under a standalone coordinator are reported only when they write to that event store. See [Dagu Cloud With Each Model](/overview/deployment-models#monitoring-across-topologies).

### Error Messages

Sent at `errors` only. With them, the run page in Console shows why a run failed, and alert emails and chat posts quote the end of the error.

- For each run that failed, was aborted, or was rejected: the error messages of up to 5 failed steps and handlers, in run order, or the run's own error when no step has one.
- Each is cut to its last 2048 bytes, without terminal escapes. A command step's error ends with the last lines of its stderr.
- The values of workflow secrets are masked, as in logs, and so are GitHub, AWS, and Slack token formats.

::: warning
Error messages can contain hosts, paths, or data a step printed. Masking does not cover these. Choose `runs` if you would not send them.
:::

### Never Sent

Full logs, outputs, parameters, environment, step commands, DAG YAML, schedule expressions, and the values of workflow secrets are never sent, at any level.

[RFC 002: Dagu Cloud Connector](https://github.com/dagucloud/dagu/blob/main/rfcs/002-dagu-cloud-connector.md) specifies every field of a report.

## When Reports Are Sent {#cadence-and-network}

- **Interval**: every 60 seconds, or every 5 minutes on free monitoring. Dagu Console sets the interval in each response.
- **Early reports**: within about 5 seconds when a run fails, is aborted, or is rejected, and when the runs in progress change. On free monitoring, at most once every 30 seconds; a report sent sooner is refused with a time to retry, and nothing is lost.
- **First report**: after a random 0 to 60 second delay, so servers started together do not report at once.
- **Direction**: HTTPS requests from the server to `https://console.dagu.sh/api/v1/servers/report`. Nothing connects into the server.
- **Sender**: the process that holds the license, `dagu server` or `dagu start-all`. When several processes share a data directory, each sends its health and one of them sends runs.

If Dagu Console cannot be reached, workflows are not affected. The server keeps its place in the event store, waits up to 5 minutes between tries, and sends the runs it missed once the console is back. Each finished run is stored once, so a resent report creates no duplicates.

The event store keeps one day of events by default (`event_store.retention_days`). A server cut off for longer loses the runs that finished in between, and Dagu Console shows **Events lost** for it.

## Retention and Limits

| Data | Kept for |
| --- | --- |
| Finished runs | 30 days, shown for 7 on free monitoring |
| Daily totals per workflow | 13 months |
| Resolved alerts | 90 days after they resolve |
| Open alerts | Until they resolve |
| Health and runs in progress | Until the next report replaces them |

A server that sends no report for 30 days is removed from monitoring, with its daily totals and alerts.

Each workspace stores up to 2,000 finished runs per day, or 100 on free monitoring. A day begins at midnight in the workspace's [time zone](/overview/console-monitoring-alerts#who-gets-alert-emails). Past the limit, runs still count in daily totals and still open and resolve alerts, but they are not stored and never appear in run lists. Until the next midnight:

- the console's **Overview** and **Runs** pages show **Daily run limit reached** with the time;
- workspace owners get one email that day;
- the server's **Monitoring** section in Dagu shows **Run history paused until** that midnight.

On free monitoring, the same pages show **Near the daily run limit** once 80 runs are stored that day.

The **Usage** page, under **Account** in the console's sidebar, shows today's stored runs against the limit and the finished runs of each of the last 14 days. To raise a plan's limit, use the [contact form](https://dagu.sh/contact).

## Free and Paid

A workspace without a plan or trial monitors up to 3 servers for free. Free monitoring turns on no paid Dagu feature: the servers stay on Community, without single sign-on, RBAC, audit logs, or incident routing. Prices are on [Plans and Licenses](/overview/self-host-license).

| | Free | Trial, Team, or Pro |
| --- | --- | --- |
| Servers | 3 | 3 in a trial or on Team, 15 on Pro |
| Reports | Every 5 minutes; early reports at most every 30 seconds | Every 60 seconds; early reports within about 5 seconds |
| Stopped-reporting alert | After 25 minutes without a report | After 10 minutes without a report |
| Finished runs stored | 100 per day | 2,000 per day |
| Run history shown | 7 days | 30 days |
| Insights and workflow pages | 7 days | 7, 30, or 90 days |
| Alert emails | Owners and admins | Owners, admins, and the members and addresses you add |
| Chat, PagerDuty, and webhook destinations | None | Up to 10 per workspace |
| [Alert rules](/overview/console-monitoring-alerts#alert-rules) and deadlines | Defaults | Per workspace, server, and workflow |
| Machine CPU, memory, disk, and workers | None | Last 24 hours, with alerts |
| [MCP clients](/mcp/dagu-cloud) | Read what the server reports | Also read logs and act on runs |
| Weekly summary | None | Mondays at 8:00 in the workspace's time zone, to each owner |
| [Members](/overview/console-members) | Owner only | Up to 10 on Team or Pro; none invited in a trial |

A trial gives up to 3 servers everything a plan's monitoring does for 14 days, with no card, except inviting people. Owners get an email three days before it ends and another when it has ended.

Starting a trial or plan moves the free servers onto it. Dagu picks up the new license when you return to **Plan & features** from Dagu Console, at its next report, or at its hourly check-in; **Check now** picks it up at any time. When the plan or trial ends, each server returns to free monitoring at its next check-in while one of the 3 free slots is open.

## Turn It Off

- **Stop reporting**: select **Turn off** in the **Monitoring** section of **Plan & features**, or set `cloud.report: off` and restart Dagu. A last report tells Dagu Console, which shows **Monitoring off** and opens no [stopped-reporting alert](/overview/console-monitoring-alerts#stopped-reporting-alerts). Runs that finish while it is off are not sent later.
- **Delete what was sent**: a workspace owner selects **Delete reports** on the server's **Settings** tab in Console. This deletes its health reports, run history, and alerts. Turn reporting off on the server first, or it reports again.
- **Disconnect**: disconnecting the server, from **Plan & features** or with **Disconnect server** in Console, also stops reporting. See [Check-ins and Disconnecting](/overview/console-servers-manage#check-ins-and-disconnecting).

## Related Pages

- [Alerts and Email](/overview/console-monitoring-alerts)
- [Console Pages](/overview/console-monitoring-pages)
- [Job Runs](/overview/console-job-runs): report runs from Kubernetes Jobs and CI steps with a run key
- [Plans and Licenses](/overview/self-host-license)
- [Security and Data Flow](/overview/security)
