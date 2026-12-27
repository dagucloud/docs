---
description: When Dagu Console opens and resolves alerts, who gets the emails, how to route alerts to chat, PagerDuty, and webhooks, and how to acknowledge, snooze, or mute them.
---

# Monitoring Alerts and Email

Dagu Console opens an alert when a [monitored server](/overview/console-monitoring) or one of its workflows has a problem, such as a failed run or a server that went silent. It emails the alert recipients when the alert opens and again when it resolves. With a Team or Pro plan, or a trial, there are more kinds of alerts, and alerts also go to [chat, PagerDuty, and webhooks](#chat-pagerduty-and-webhooks).

```mermaid
flowchart TB
    R[A run or server has a problem] --> O[Open]
    O -->|Acknowledge| A[Acknowledged]
    A -->|Take back| O
    O -->|Recovers or Resolve| X[Resolved]
    A -->|Recovers or Resolve| X
```

An alert resolves when its cause goes away, such as when a later run succeeds. A member can also [resolve some alerts by hand](#resolve-an-alert-by-hand).

The [Alerts page](/overview/console-monitoring-pages#alerts) lists open and resolved alerts.

## Alert Kinds

The table shows when each alert opens by default. [Alert rules](#alert-rules) change most of these limits. **Paid** means a Team or Pro plan, or a trial.

| Alert | Opens when | Resolves when | Plan |
| --- | --- | --- | --- |
| [Failed run](#failed-run-alerts) | A run fails | A later run succeeds | All |
| [Missed deadline](#deadline-alerts) | No run succeeded by the deadline that you set | A run succeeds | Paid |
| [Missed schedule](#missed-schedule-alerts) | A scheduled run is 5 minutes late | A later scheduled run starts | Paid |
| [Running too long](#running-too-long-alerts) | A run takes more than twice its usual time | The run ends | Paid |
| [Lost run](#lost-run-alerts) | The machine of a [job run](/overview/console-job-runs) stops reporting the run | A later run succeeds | All |
| [Stopped reporting](#stopped-reporting-alerts) | A server sends no report for 10 minutes, or 25 on free monitoring | The server reports again | All |
| [Scheduler stopped](#scheduler-alerts) | A server has no working scheduler for 5 minutes | A scheduler runs again | Paid |
| [Disk almost full](#disk-almost-full-alerts) | A disk with Dagu's data or logs is 90% full | Use is 5 points below the limit | Paid |
| [Memory high](#memory-high-alerts) | Memory use stays at 90% or more for 10 minutes | Use is 5 points below the limit | Paid |
| [CPU high](#cpu-high-alerts) | Off by default. Once on, CPU use stays at 90% or more for 15 minutes | Use is 5 points below the limit | Paid |
| [Queue stalled](#queue-stalled-alerts) | The next run of a queue waits 10 minutes although the queue has room | The queue moves again | Paid |
| [Too few workers](#too-few-workers-alerts) | A server has no live worker for 5 minutes | Enough workers are live | Paid |

## Acknowledge an Alert

Each alert has a page: select it on the **Alerts** page, or follow **View alert** in a chat post or **Alert:** in an email. It shows what the alert is about, why the run failed, and a **Timeline** of the alert's emails, posts, acknowledgements, and resolution.

Any member selects **Acknowledge** to say they are on it. The **Alerts** page then marks it **Acknowledged**, naming who on hover, and its [PagerDuty](#chat-pagerduty-and-webhooks) incident is acknowledged too. **Take back** undoes it.

An alert email's **Acknowledge:** link does the same without signing in, as the address the email went to, for 7 days after the alert opened.

### Resolve an Alert by Hand

When a workflow will not recover on its own, for example because it no longer runs, any member selects **Resolve** on the alert's page.

- The resolution is emailed and posted, naming who resolved it, and its PagerDuty incident resolves.
- The workflow's next failure, missed deadline, or missed schedule opens a new alert.
- Server alerts have no **Resolve**. They resolve when the server reports again, its scheduler runs, or its figures, queue, or workers are back to normal.

### Reminders

Paid. On the **Notifications** page, an owner sets **Reminders** to **Every hour**, **Every 4 hours**, or **Every day**. An open alert nobody acknowledged is then posted again to its chat destinations and webhooks at that interval, up to 6 times. Webhooks get an `alert.reminder` event. PagerDuty is not reminded, since it escalates on its own.

Acknowledging an alert stops its reminders. To pause them without acknowledging, select **Snooze reminders** on the alert's page for 1 hour, 4 hours, 1 day, or until 9:00 in your browser's time zone; **Resume reminders** ends the snooze. A muted workflow's alerts get no reminders.

## Mute a Workflow

A workspace owner mutes a noisy workflow from [its page](/overview/console-monitoring-pages#workflow-pages): **Mute**, then **For 1 hour**, **For 1 day**, **For 7 days**, or **Until unmuted**. **Unmute** ends it early.

While muted, the workflow's alerts still open and resolve, marked **Muted**, but nobody is emailed. Server alerts are not affected.

## Who Gets Alert Emails

A workspace owner chooses recipients in **Settings**, under **Alert emails**. Emails come from `no-reply@dagu.sh` when an alert opens and when it resolves; alerts that change together arrive in one email.

| Recipient | How it is added |
| --- | --- |
| **Owners and admins** | Always listed, on by default. |
| A member | At once, by entering their address in **Add a recipient**. |
| An outside address | After verification. Entering it sends a link, valid 7 days, to a page with **Verify address**. **Resend link** works once every 10 minutes. |

- A row gets alerts while its **Dagu servers** box is checked. Clear it and select **Save changes** to stop them.
- On [free monitoring](/overview/console-monitoring#free-and-paid), only **Owners and admins** get alerts. Other rows keep their setting for when the workspace has a plan or trial.
- **Send test** emails the row a test alert. **Remove** takes it off the list.
- Up to 20 members and addresses besides owners and admins, of which 5 may wait for verification. Verification and test emails are capped per workspace per day.
- **Email language**: English (default), Français, 日本語, 简体中文, العربية, or 한국어.
- **Time zone**: when the workspace's days begin, and the zone of times in emails and posts. Daily counts, charts, the daily run limit, deadlines, and the weekly summary follow it. Until an owner saves one, it is the browser zone of the first owner who opens Dagu Console.

An address the email service refuses is skipped; the others still get the email.

## Weekly Summary

Paid. Each owner gets a summary of the past week (Monday to Sunday) every Monday from 8:00 in the workspace's time zone:

- finished runs and success rate, against the week before;
- alerts opened and resolved, with the median and longest time to acknowledge and to resolve;
- the workflows that failed most, and those whose [p95 duration](/overview/console-monitoring-pages#insights) grew most;
- servers that stopped reporting, and for how long;
- destinations that stopped taking alerts.

A week with no runs and no alerts sends nothing. To stop it for the workspace, an owner clears **Weekly summary** under **Alert emails**. **Send me last week's summary** emails it to you at once. Each summary's own link stops it for that address only.

## Unsubscribe

Every alert email ends with an unsubscribe link, and mail clients with one-click unsubscribe can use it. The link opens a page with **Unsubscribe**; nothing changes until it is selected.

An unsubscribed address gets no alert emails from the workspace, even when added again, and shows as **Unsubscribed** under **Alert emails**. Only the person at that address can undo it, with **Subscribe again** on the same page.

## Chat, PagerDuty, and Webhooks

Paid. A workspace owner adds up to 10 destinations under **Add a destination** on the **Notifications** page. Each kind opens a short setup that says where to find what it needs.

| Destination | What it takes | What it gets |
| --- | --- | --- |
| **Slack** | An incoming webhook URL (`https://hooks.slack.com/services/...`) from a Slack app with **Incoming Webhooks** on. | One message per alert, with buttons to the run. |
| **Microsoft Teams** | The URL of a Teams workflow: **More options** (⋯), **Workflows**, **Post to a channel when a webhook request is received**. Retired Office 365 connector URLs are refused. | One card per alert. |
| **Google Chat** | A space's webhook URL (`https://chat.googleapis.com/v1/spaces/...`), from **Apps & integrations**, **Add webhooks**. | One card per alert; the recovery replies in its thread. |
| **Discord** | A channel's webhook URL (`https://discord.com/api/webhooks/...`), from **Integrations**, **Webhooks**, **New Webhook**. | One embed per alert, mentioning no one. |
| **PagerDuty** | The **Integration Key** of an **Events API V2** integration, and the service region, US or EU. | An incident per alert, resolved with it. |
| **Webhook** | Any public `https://` URL. Its signing secret is shown once. | One signed JSON post per alert. |

- **Chat posts** name what failed and where, quote the end of its error when the server [sends errors](/overview/console-monitoring#error-messages), and link **View run** and, with a [Dagu URL](/overview/console-monitoring-pages#dagu-url), **Open in Dagu**. One pass posts at most 20 alerts to a channel or webhook and sums up the rest in one more message.
- **PagerDuty incidents** carry the host, workflow, run, failed steps, and error, with links. Acknowledging the alert acknowledges the incident. Each alert is its own incident, keyed `dagu:<workspace>:<alert>`, so a repeated event opens no second incident.
- **Language of posts** on the **Notifications** page sets the language of posts. Until set, posts follow the alert emails' language.
- URLs, signing secrets, and integration keys are stored encrypted.

| PagerDuty severity | Alerts |
| --- | --- |
| `critical` | Stopped reporting, scheduler stopped |
| `error` | Failed run, missed deadline, missed schedule, lost run, queue stalled, too few workers |
| `warning` | Running too long, disk almost full, memory high, CPU high |

### Which Alerts a Destination Gets

A destination gets every alert until an owner narrows it under **Which alerts** on its page:

- **Kinds of alerts**: any of the [alert kinds](#alert-kinds). Choosing all of them also takes kinds added later.
- **Dagu servers and workflows**: all of them, or only those chosen. A chosen server includes its workflows.

The **Notifications** page marks a narrowed destination **Some alerts**. Email recipients are not affected.

### Test and Delivery

**Send test** sends the workspace's last workflow alert as it looked while it was failing, or an example. The post is marked as a test. You can send one a minute. A new chat channel gets a test at once. A test to PagerDuty opens an incident and resolves it at once, so the page asks you first: it can page whoever is on call.

The page of a destination lists its latest 50 posts, each with its answer and its state: **Sent**, **Retrying**, **Gave up**, **Skipped**, or **In a summary**.

- **Retries.** When a destination refuses a post, Dagu Console tries again after 30 seconds, and then after longer waits of up to an hour, for up to a day. A `Retry-After` header in the answer sets the wait. A problem at one destination does not delay the others.
- **Stopped destinations.** An answer of 401, 403, 404, or 410 is not tried again. After three of them in a row, Dagu Console stops sending to the destination, and the **Notifications** page says so. Fix the problem, then select **Turn back on**.
- **Resolutions.** A destination hears that an alert resolved only if it got the alert when it opened.

## Check Whether an Alert Was Sent {#notified-column}

On the **Alerts** page, **Notified** shows when an alert was sent, or why it was not:

| Shown | Meaning |
| --- | --- |
| A time | When the alert was emailed and its posts were planned. |
| **Pending** | The email is waiting to go out. |
| **Not sent** | The alert resolved before its email went out. |
| **No recipients** | No [recipient](#who-gets-alert-emails) gets Dagu server alerts. |
| **Muted** | The alert opened while its workflow was [muted](#mute-a-workflow). |
| **Held back** | Its server's scheduler or stopped-reporting alert told of it. See [Missed-Schedule Alerts](#missed-schedule-alerts). |

Beside the time, each destination shows a mark: green once sent, amber while retrying, red when given up. A faded mark was skipped or folded into a summary. Hover for the destination's name and status.

## Alert Rules

Paid. Workspace owners choose when alerts open. [Alert Kinds](#alert-kinds) has the defaults. A changed rule applies to new alerts, and open alerts stay until they resolve.

Every rule can be turned on or off. Most have limits that you can set:

| Rule | Limits |
| --- | --- |
| **Failed runs** | 1 to 20 failures in a row |
| **Runs running too long** | A limit [learned from past runs](#running-too-long-alerts), or a fixed one from 1 minute to 7 days |
| **Scheduled runs that do not start** | 1 to 720 minutes late |
| **Memory high** | 50 to 99 percent, for 1 to 1440 minutes |
| **CPU high** | 50 to 99 percent, for 1 to 1440 minutes |
| **Disk almost full** | 50 to 99 percent |
| **Queue stalled** | 1 to 1440 minutes |
| **Too few workers** | A minimum of 1 to 1000 live workers, for 1 to 1440 minutes |
| **Stopped reporting** | 10 to 1440 minutes |
| **Scheduler stopped** | None |

You can set rules at three levels. A level uses the rule of the level above for each rule that it does not set, shown as **Inherited** or as a placeholder.

1. **Workspace**: **Alert rules** on the **Notifications** page.
2. **Server**: **Alert rules** on the server's **Settings** tab. **Stopped reporting** and **Scheduler stopped** are only here. **Stopped reporting** can be set on every plan.
3. **Workflow**: **Alert rules** on [the workflow's page](/overview/console-monitoring-pages#workflow-pages), including its [deadline](#deadline-alerts).

A Run Monitoring plan lets owners set these rules for the workflow of a [job](/overview/console-job-runs): **Failed runs**, **Runs running too long**, and a deadline. Dagu Console does not know the schedule of a job, so **Scheduled runs that do not start** does not apply.

## Workflow Alerts

Each of these alerts belongs to one workflow on one server. A workflow has at most one open alert of each kind, and a repeat adds to its count. [Alert Kinds](#alert-kinds) has the default limits.

Failed-run, missed-schedule, and running-too-long alerts need a server that sends [run status](/overview/console-monitoring#turn-it-on).

A failed-run, missed-deadline, missed-schedule, or lost-run alert resolves without an email when nothing new fails for 7 days. This ends the alerts of workflows that no longer run.

### Failed Runs {#failed-run-alerts}

A failed run opens the alert, and a later run that succeeds or partially succeeds resolves it.

- When the [alert rules](#alert-rules) ask for several failures in a row, the last of them opens the alert. The alert is dated from the first.
- Aborted and rejected runs count as failures in totals, but they do not open or resolve an alert.

### Deadline Alerts

A deadline is a time by which a workflow must have succeeded. A workspace owner sets it in the workflow's [alert rules](#alert-rules), under **Must succeed by**: a time of day, on chosen days, in the workspace's [time zone](#who-gets-alert-emails).

- At each deadline, the alert opens if no run succeeded since the previous one, even when the server has stopped reporting. Each further missed deadline adds to its count.
- A new deadline also counts successes from before you set it. If the workflow succeeded since the deadline's last time of day, setting it opens no alert.
- When daylight saving time starts, a deadline in the skipped hour moves with the clocks.

### Missed-Schedule Alerts

The alert opens when a scheduled run does not start in time. It says when the run was due, why it did not start, and when the next run is. Later scheduled runs that do not start add to its count. The alert resolves when a later scheduled run starts, or when the workflow is no longer scheduled.

While the server's scheduler alert is open, or when a silent server reports again, missed-schedule alerts open as **Held back** and send nothing on their own. The server's alert names their workflows when it resolves.

### Running-Too-Long Alerts

Dagu Console learns the usual time of a workflow from its runs of the last 14 days: 95% of them took this long or less. The limit is twice that time, and at least 10 minutes more than it. An owner can set a [fixed limit](#alert-rules) instead.

- With fewer than 10 timed runs in 14 days, Dagu Console uses the last 90 days. With fewer than 10 in 90 days, there is no learned limit.
- Only running runs count, not runs that are queued or wait for approval.
- The alert also resolves when the server no longer lists the run. A run that then fails opens a failed-run alert as well.
- A Run Monitoring plan turns these alerts on for [job](/overview/console-job-runs) runs too.

### Lost-Run Alerts

A [job run](/overview/console-job-runs) reports from the machine that it runs on, and that machine can disappear, such as when a Pod is evicted. When the machine misses three reports in a row, which takes about 3 minutes, Dagu Console records the run as **Machine went away** and opens an alert.

- Each lost run adds to the count of its workflow, so a node that takes many runs with it opens one alert.
- If the machine still sends the end of the lost run and the run succeeded, the alert resolves.
- The alert opens only while the workflow's **Failed runs** rule is on.

### Service DAGs

A [service DAG](/writing-workflows/services) alerts on outages rather than on each run.

- An outage opens a failed-run alert once its failures reach the workflow's **Failed runs** count.
- It resolves when the service is healthy on every server that runs it, with no failure in the last 10 minutes.
- Deadlines, missed schedules, and running-too-long limits do not apply to it.

## Server Alerts

Each of these alerts belongs to one server. [Alert Kinds](#alert-kinds) has the default limits. The alerts of queues and of workers' machines need a server that sends [run status](/overview/console-monitoring#turn-it-on). The others work at every monitoring level except `off`.

When you turn a rule off in the [alert rules](#alert-rules), its open alerts close without an email.

### Stopped-Reporting Alerts

The alert opens when a server sends no report for some time. Dagu Console watches every server that has reported at least once. The next report resolves the alert, and the email about it says how long the server was silent.

- An owner can set a longer wait for **Stopped reporting** in the server's [alert rules](#alert-rules). To stop watching the server, set it to **Off**.
- A server whose monitoring you turn off opens no alert. If one is open, it closes without an email.
- When many servers stop reporting at the same moment, Dagu Console opens no alerts for them, because it assumes that the problem is on its own side.

### Scheduler Alerts

Without a scheduler, a server starts no scheduled workflows. The alert opens when no scheduler is running, or when the running one no longer works and is not paused. A paused scheduler opens no alert.

- When the alert resolves, its message names the workflows that did not run on schedule.
- Dagu Console watches only servers that have reported a running scheduler. A server whose runs start on [temporary workers](/overview/deployment-models#temporary-workers) therefore opens no alert.

### Disk Almost Full Alerts

The rule covers the disk of the data directory and, when it is another one, the disk of the log directory. It counts both bytes and inodes, because Dagu can create no files on a disk without free inodes. The fullest of these figures opens the alert. The message says which disk it is, and how full it is by bytes or by inodes.

A report without disk figures, such as after the workspace stops paying, closes an open alert without an email.

### Memory High Alerts

The alert opens when the memory use of a server stays at or over the limit for the whole wait.

- One report over the limit opens no alert. When use falls below the limit, the wait starts over.
- The alert is dated from the moment when use reached the limit.
- In a container with a memory limit, use is measured against that limit.

### CPU High Alerts

The alert works like the one for [memory](#memory-high-alerts). An owner has to turn it on. CPU use is the average since the last report. In a container with a CPU limit, it is measured against that limit.

### Queue Stalled Alerts

The alert opens when the next run of a [queue](/server-admin/queues) keeps waiting although the queue has room for it, or because no worker takes it.

- A queue full of running runs opens no alert, because its next run only waits its turn.
- When the run waits for a [worker](/server-admin/distributed/), the alert says why: no worker matches its selector, every matching worker is busy or unhealthy, or runs cannot be sent to workers.
- The alert resolves when the next run starts, when running runs fill the queue, or when the queue holds no more runs. It closes without an email when you turn monitoring off or down to `health`.

### Too Few Workers Alerts

The alert opens when a server has fewer live [distributed workers](/server-admin/distributed/) than its rule asks for, for as long as the rule sets. A worker is live when its heartbeat reached the server's coordinator in the last 30 seconds.

- Dagu Console watches only servers that have reported a live worker. `dagu start-all` runs a coordinator but no workers by default, so it opens no alert.
- The rule counts workers and does not follow each one, because the default ID of a worker changes when it restarts.

### Alerts of Workers' Machines

The [disk](#disk-almost-full-alerts), [memory](#memory-high-alerts), and [CPU](#cpu-high-alerts) alerts also watch each machine that the server's distributed workers run on. The rules of the server apply.

- The alert names the server and the machine, such as `etl-prod-1 (gpu-1)`. Workers on one machine share its alerts.
- The CPU use of a worker is its average over the last minute.
- The alerts of a machine resolve when no worker runs on it any more. A report without the worker list, such as at `health`, closes them without an email.

## Webhook Payload

Each post to a [webhook](#chat-pagerduty-and-webhooks) is JSON with these headers:

| Header | Value |
| --- | --- |
| `X-Dagu-Event` | `alert.opened`, `alert.reminder`, `alert.resolved`, `alerts.more`, or `test` |
| `X-Dagu-Delivery` | The delivery ID, the same on every retry, to drop duplicates |
| `X-Dagu-Signature` | `t=<unix seconds>,v1=<hex>`: HMAC-SHA256 of `t`, a `.`, and the body, keyed by the signing secret |

::: details Example `alert.opened` body
```json
{
  "type": "alert.opened",
  "sent_at": "2026-10-12T05:41:30Z",
  "workspace_id": "<workspace>",
  "language": "en",
  "title": "nightly-etl failed on etl-prod-1",
  "text": "Run 0193f1c2a7d84e6b, failed at load\nconnection refused",
  "alert": {
    "id": 42,
    "rule": "workflow_failed",
    "workflow": "nightly-etl",
    "host": { "kind": "dagu_server", "id": 7, "name": "etl-prod-1" },
    "failures": 1,
    "failed_steps": ["load"],
    "errors": [{ "step": "load", "message": "exit status 1\nrecent stderr (tail):\nconnection refused" }],
    "last_run_id": "0193f1c2a7d84e6b",
    "opened_at": "2026-10-12T05:41:00Z",
    "last_failed_at": "2026-10-12T05:41:00Z",
    "resolved_at": null
  },
  "links": {
    "alerts": "https://console.dagu.sh/alerts?ws=<workspace>",
    "alert": "https://console.dagu.sh/alerts/42?ws=<workspace>",
    "run": "https://console.dagu.sh/runs?run=0193f1c2a7d84e6b&server=7&ws=<workspace>",
    "dagu": "https://dagu.example.com/dag-runs/nightly-etl/0193f1c2a7d84e6b?step=load"
  }
}
```
:::

`alert.rule` names the [alert kind](#alert-kinds): `workflow_failed`, `deadline_missed`, `schedule_missed`, `run_too_long`, `run_lost`, `runner_offline`, `scheduler_stopped`, `disk_almost_full`, `memory_high`, `cpu_high`, `queue_stalled`, or `workers_low`. `errors` is present only when the server sends errors.

::: details Rule-specific `detail` fields
| `rule` | `detail` |
| --- | --- |
| `run_too_long` | `attempt_id`, `started_at`, `limit_ms`, `typical_ms` (the usual time), `samples` (timed runs measured). Once resolved, `resolution` is `finished`, `gone`, or `unreported`. |
| `disk_almost_full` | `disk` (`used_percent`, `used_bytes`, `total_bytes`, and `inodes_used_percent` when known), `disk_kind` (`data` or `logs`), `inodes` (`true` when inodes were fuller), `threshold`, `host`. |
| `memory_high`, `cpu_high` | `percent` (use when it opened, then when it resolved), `threshold`, `since`, `host` (left out for the server's own machine), and `gone: true` when no worker on that machine reports any more. |
| `workers_low` | `workers` (live when it opened, then when it resolved), `minimum`. |
| `queue_stalled` | `queue`, `queued`, `running`, `max_active`, `waiting_since`, and `blocked_reason` (`NoMatchingWorker`, `NoAvailableWorker`, or `WorkerDispatchUnavailable`) when the run waits for a worker. |
| `runner_offline` | No run fields. |
| Any, resolved by hand | `resolution: "manual"` and `resolved_by`, the email of whoever resolved it. |
:::

## Example Email

Alert emails are plain text. A failure quotes the last lines of its error when the server sends errors, and **Open in Dagu** appears when the server has a Dagu URL.

::: details A failure and a recovery in one email
```text
Subject: [DaguCloud] nightly-etl failed on etl-prod-1 (1 more alert)

Failed

- nightly-etl on etl-prod-1 at 2026-10-12 05:41 UTC
  Run 0193f1c2a7d84e6b, failed at load
    connection refused
  View run: https://console.dagu.sh/runs?run=0193f1c2a7d84e6b&server=7&ws=<workspace>
  Open in Dagu: https://dagu.example.com/dag-runs/nightly-etl/0193f1c2a7d84e6b?step=load
  Workflow: https://console.dagu.sh/workflows/12?ws=<workspace>
  Alert: https://console.dagu.sh/alerts/42?ws=<workspace>
  Acknowledge: https://console.dagu.sh/alert-emails/acknowledge?a=42&t=<token>&w=<workspace>&x=<expiry>

Reporting again

- backup-01 (Dagu server) reported at 2026-10-12 05:48 UTC, after 12 minutes without a report

Alerts: https://console.dagu.sh/alerts?ws=<workspace>

You get this email as an owner of the workspace Acme Operations on Dagu Console.
Unsubscribe: https://console.dagu.sh/alert-emails/unsubscribe?r=<token>&w=<workspace>
```
:::

## Related Pages

- [Monitoring](/overview/console-monitoring)
- [Console Pages](/overview/console-monitoring-pages)
- [Job Runs](/overview/console-job-runs)
- [Notifications in Dagu](/web-ui/notifications)
