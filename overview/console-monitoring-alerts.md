---
description: When Dagu Console opens and resolves alerts, who gets the emails, how to route alerts to chat, PagerDuty, and webhooks, and how to acknowledge, snooze, or mute them.
---

# Monitoring Alerts and Email

Dagu Console opens an alert when a report from a [monitored server](/overview/console-monitoring) breaks one of its rules, such as a failed workflow or a server that went silent. It emails the alert recipients when the alert opens and again when it resolves. With a Team or Pro plan, or a trial, it also posts the alert to [chat, PagerDuty, and webhooks](#chat-pagerduty-and-webhooks), and more kinds of alerts are on.

```mermaid
flowchart TB
    R[A report breaks a rule] --> O[Open]
    O -->|Acknowledge| A[Acknowledged]
    A -->|Take back| O
    O -->|Recovers or Resolve| X[Resolved]
    A -->|Recovers or Resolve| X
```

- **Opens**: emails the recipients and posts to each destination that takes the alert.
- **Stays open**: reposted to chat and webhooks as a [reminder](#reminders) until someone acknowledges it, if reminders are on.
- **Resolves**: when the cause goes away, such as a run that succeeds, or when a member [resolves it by hand](#resolve-an-alert-by-hand). The recipients and destinations hear of it too.

The [Alerts page](/overview/console-monitoring-pages#alerts) lists open and resolved alerts.

## Alert Kinds

Defaults are shown. [Alert rules](#alert-rules) change most of them. **Paid** means a Team or Pro plan, or a trial.

| Alert | Opens when | Resolves when | Plan |
| --- | --- | --- | --- |
| [Failed run](#failed-run-alerts) | A run fails | A later run succeeds | All |
| [Missed deadline](#deadline-alerts) | No run succeeded by the deadline | A run succeeds | Paid |
| [Missed schedule](#missed-schedule-alerts) | A scheduled run is 5 minutes late | A later slot's run starts | Paid |
| [Running too long](#running-too-long-alerts) | A run passes twice its usual time | The run ends | Paid |
| [Lost run](#lost-run-alerts) | A [job run](/overview/console-job-runs)'s machine stops reporting it | A later run succeeds | All |
| [Stopped reporting](#stopped-reporting-alerts) | No report for 10 minutes, or 25 on free monitoring | The next report | All |
| [Scheduler stopped](#scheduler-alerts) | No working scheduler for 5 minutes | A scheduler runs | Paid |
| [Disk almost full](#disk-almost-full-alerts) | The data disk is 90% full | 5 points under | Paid |
| [Memory high](#memory-high-alerts) | 90% or more for 10 minutes | 5 points under | Paid |
| [CPU high](#cpu-high-alerts) | Off by default; 90% for 15 minutes once on | 5 points under | Paid |
| [Queue stalled](#queue-stalled-alerts) | The next run waited 10 minutes with room to run | The queue moves | Paid |
| [Too few workers](#too-few-workers-alerts) | No live worker for 5 minutes | Enough workers are live | Paid |

A workflow's failed-run, missed-deadline, missed-schedule, or lost-run alert with no new failure for 7 days resolves on its own, without an email, since a workflow that no longer runs never recovers.

## Workflow Alerts

Each belongs to one workflow on one server. A workflow has at most one open alert of each kind; a repeat adds to its count.

### Failed Runs {#failed-run-alerts}

Needs the `runs` level.

- A failed run opens the alert. When the workflow's [alert rules](#alert-rules) ask for several failures in a row, the last of them opens it, dated from the first.
- A later run that succeeds or partially succeeds resolves it.
- Aborted and rejected runs count as failures in totals, but neither open nor resolve an alert.

### Deadline Alerts

Paid. A workspace owner gives a workflow a deadline in its [alert rules](#alert-rules): **Must succeed by** a time of day, on chosen days, in the workspace's [time zone](#who-gets-alert-emails). A Run Monitoring plan also allows one on a [job](/overview/console-job-runs)'s workflow.

- When the deadline comes and no run succeeded since the previous one, an alert opens, even while the server is silent.
- Each later missed deadline adds to its count. A run that succeeds resolves it.
- A new deadline counts the successes since its last time, so setting one opens nothing for a workflow that already ran.
- A deadline in the hour skipped when daylight saving time starts moves with the clocks.

### Missed-Schedule Alerts

Paid, at the `runs` level. A scheduled run that did not start opens an alert once it is 5 minutes late, or as late as the [alert rules](#alert-rules) allow.

- The alert says when the run was due, why it did not start, and when the next run is. Later slots that do not start add to its count.
- It resolves when a later slot's run starts, or the workflow is no longer scheduled.
- While the server's scheduler alert is open, or when a silent server reports again, these alerts open **Held back**: they send nothing on their own, and the server's alert names their workflows when it resolves.

### Running-Too-Long Alerts

Paid, at the `runs` level. A run still running well past its workflow's usual time opens an alert. A Run Monitoring plan turns them on for [job](/overview/console-job-runs) runs too.

- **Learned limit**: twice how long 95% of the workflow's runs took over the last 14 days, and at least 10 minutes more. With fewer than 10 timed runs in 14 days, the last 90 days count instead; with fewer than 10 in 90 days, there is no limit.
- **Fixed limit**: the [alert rules](#alert-rules) can set one, from 1 minute to 7 days.
- Only running runs count, not queued runs or runs waiting for approval.
- It resolves when the run finishes or the server no longer lists it. A run that then fails also opens a failed-run alert.

### Lost-Run Alerts

All plans. A [job run](/overview/console-job-runs) whose machine stops reporting it for three of its report intervals, about 3 minutes, is recorded as **Machine went away** and opens an alert. This happens when a Pod is evicted or a machine shuts down mid-run.

- Each lost run adds to the count, so a node that takes many runs with it opens one alert.
- A later successful run resolves it, including the lost run's own finish if its machine sends it after all.
- It opens only while the workflow's **Failed runs** rule is on.

### Service DAGs

A [service DAG](/writing-workflows/services), on Dagu v2.28 or later, alerts on outages rather than on each run.

- An outage opens a failed-run alert once its failures reach the workflow's **Failed runs** count.
- It resolves when the service is healthy on every server that runs it, with no failure in the last 10 minutes.
- Deadlines, missed schedules, and running-too-long limits do not apply to it.

## Server Alerts

Each belongs to one server. Turning a server rule off in the [alert rules](#alert-rules) closes its open alerts without an email.

### Stopped-Reporting Alerts

All plans, at any level but `off`. A server that sends no report for 10 minutes, or 25 on [free monitoring](/overview/console-monitoring#free-and-paid), opens an alert. The server's alert rules can wait longer, up to 24 hours. Its next report resolves it, and that email says how long the server was silent.

- Every server that has reported is watched. To stop watching one, an owner sets **Stopped reporting** to **Off** in the server's alert rules. This works on every plan.
- A server whose monitoring is turned off opens no alert: its last report says so, and an open alert closes without an email.
- When many servers stop reporting at the same moment, Dagu Console takes the problem to be on its own side and opens no alerts for them.

### Scheduler Alerts

Paid, at any level but `off`. A server whose scheduler is down for 5 minutes opens an alert, since no scheduled workflow starts meanwhile.

- Down means the report counts no running scheduler, or the scheduler has not ticked for 5 minutes and is not paused. A paused scheduler opens no alert.
- Only a server that has reported a running scheduler is watched, so a server whose runs start on [temporary workers](/overview/deployment-models#temporary-workers) opens none.
- It resolves when a scheduler runs again, and the message names the workflows that did not run on schedule meanwhile.
- Turn it off per server with **Scheduler stopped** in the server's alert rules.

### Disk Almost Full Alerts

Paid, on Dagu v2.25.4 or later. A server whose disk is 90% full or more, or the percent the alert rules set (50 to 99), opens an alert.

- The disk is the one that holds the data directory. Dagu v2.25.7 or later also sends the disk that holds the log directory when it differs, and inode use. The fullest counts, since a disk out of inodes can create no file.
- The message says which disk, and how full by bytes or by inodes.
- It resolves 5 points under the percent, 85% by default, so a disk near the line alerts once.
- A report without disk figures, as from an earlier Dagu or after the workspace stops paying, closes it without an email.

### Memory High Alerts

Paid, on Dagu v2.25.4 or later. A server whose memory use stays at or over 90% for 10 minutes, or the percent and minutes the alert rules set, opens an alert, dated from when use crossed the line.

- A single report over the line opens nothing. Use that drops under it starts the wait over.
- It resolves 5 points under the percent.
- In a container with a memory limit, Dagu v2.25.7 or later measures against that limit.

### CPU High Alerts

Paid. Off by default. Once an owner turns it on, a server whose CPU use stays at or over 90% for 15 minutes, or the percent and minutes the rules set, opens an alert, as for [memory](#memory-high-alerts).

- CPU use is the average since the last report on Dagu v2.25.7 or later, and the latest sample on earlier releases. In a container with a CPU limit, it is measured against that limit.
- It resolves 5 points under the percent.

### Queue Stalled Alerts

Paid, on Dagu v2.25.3 or later at `runs`. A server's [queue](/server-admin/queues) opens an alert once its next run has waited 10 minutes, or the minutes the rules set, while the queue has room to run it or no worker takes it.

- A queue full of running runs is not stalled: its next run waits its turn.
- A run waiting for a [worker](/server-admin/distributed/) says why: no worker matches its selector, every matching worker is busy or unhealthy, or runs cannot be sent to workers.
- It resolves when the next run starts, the queue fills, or it holds no more runs.
- Turning monitoring off or down to `health` closes it without an email.

### Too Few Workers Alerts

Paid, on Dagu v2.25.7 or later. A server opens an alert once fewer [distributed workers](/server-admin/distributed/) are live than its rules want, for as long as they set: by default, none live for 5 minutes.

- A worker is live while its heartbeat reaches the server's coordinator, at most 30 seconds old.
- Only a server that has reported a live worker is watched, so `dagu start-all`, which runs a coordinator with no workers by default, opens none.
- It resolves once enough workers are live. The rule counts workers rather than following each one, since a worker's default ID changes when it restarts.

### Alerts of Workers' Machines

With Dagu v2.25.7 or later at `runs`, the [disk](#disk-almost-full-alerts), [memory](#memory-high-alerts), and [CPU](#cpu-high-alerts) alerts also watch each machine the server's distributed workers run on, with the server's rules.

- The alert names the machine after its server, such as `etl-prod-1 (gpu-1)`. Workers on one machine share its alerts.
- A worker's CPU use is its average over the last minute.
- When no worker runs on a machine any more, its alerts resolve. A report without the worker list, as at `health`, closes them without an email.

## Alert Rules

Paid. Workspace owners choose when workflows, servers, queues, and workers alert. Rules apply to new alerts; open alerts stay until they resolve.

| Rule | Choices | Default |
| --- | --- | --- |
| **Failed runs** | On or off; failures in a row, 1 to 20 | On, after 1 |
| **Runs running too long** | Learned limit, fixed limit (1 minute to 7 days), or off | Learned limit |
| **Scheduled runs that do not start** | On or off; minutes late, 1 to 720 | On, after 5 minutes |
| **Memory high** | On or off; percent, 50 to 99; minutes, 1 to 1440 | On, 90% for 10 minutes |
| **CPU high** | On or off; percent, 50 to 99; minutes, 1 to 1440 | Off; 90% for 15 minutes once on |
| **Disk almost full** | On or off; percent, 50 to 99 | On, 90% |
| **Queue stalled** | On or off; minutes, 1 to 1440 | On, after 10 minutes |
| **Too few workers** | On or off; fewest live workers, 1 to 1000; minutes, 1 to 1440 | On, fewer than 1 for 5 minutes |
| **Stopped reporting** | On or off; minutes, 10 to 1440 | On, after 10 minutes |
| **Scheduler stopped** | On or off | On |

Rules are set at three levels. Each level takes what it leaves empty from the one above, shown as **Inherited** or as a placeholder.

1. **Workspace**: **Alert rules** on the **Notifications** page.
2. **Server**: **Alert rules** on the server's **Settings** tab. Only here: **Stopped reporting** (on every plan) and **Scheduler stopped**.
3. **Workflow**: **Alert rules** on [the workflow's page](/overview/console-monitoring-pages#workflow-pages), including its [deadline](#deadline-alerts).

A Run Monitoring plan lets owners set a [job](/overview/console-job-runs)'s workflow rules: **Failed runs**, **Runs running too long**, and a deadline. Console does not see a job's schedule, so **Scheduled runs that do not start** does not apply.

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
- the workflows that failed most, and those whose p95 duration grew most;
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

**Send test** sends the workspace's last workflow alert as it looked while failing, or an example, marked as a test, at most once a minute. Adding a chat channel sends a test at once. A PagerDuty test opens an incident and resolves it at once, so the page asks before it pages whoever is on call.

A destination's page lists its latest 50 posts as **Sent**, **Retrying**, **Gave up**, **Skipped**, or **In a summary**, with each answer.

- A refused post is retried after 30 seconds, then after waits that double up to an hour, or as a `Retry-After` header asks, for up to a day. Destinations are retried independently.
- An answer of 401, 403, 404, or 410 gives up at once. Three in a row stop the destination: the **Notifications** page says so, and **Turn back on** resumes it once fixed.
- A resolution goes only to the destinations its opening went to.

### Webhook Payload

Each post is JSON with these headers:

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

## Notified Column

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
