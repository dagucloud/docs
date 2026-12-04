---
description: Copyable workflows for cron schedules with time zones, business-day schedules, missed-run replay, watched folders, shared queues, always-on services, and failure email.
---

# Scheduling and Queues Examples

Complete workflows that decide when runs start and how many run at once. [Scheduling](/writing-workflows/scheduling) explains how a schedule fires. Schedules, watched folders, and services need the scheduler process, which `dagu start-all` includes. Examples that run a script such as `./load.sh` set `working_dir: .`, so the script sits beside the DAG file; without it, steps start in an empty [per-run directory](/writing-workflows/basics#working-directory).

| Example | Field |
| --- | --- |
| [Run at local times in two time zones](#timezone) | `schedule`, `CRON_TZ` |
| [Run on the last business day](#business-days) | `calendar`, `business_days` |
| [Skip a slot after a manual run](#skip-redundant-runs) | `skip_if_successful` |
| [Replay every missed hour](#replay-every-missed-hour) | `catchup_window`, `overlap_policy` |
| [Process each file that arrives](#watched-folder) | `watch` |
| [Share a concurrency limit](#queue-management) | `queue` |
| [Run only during business hours](#start-stop-restart-windows) | `schedule.start`, `schedule.stop` |
| [Keep a consumer running](#keep-a-worker-running) | `restart_policy` |
| [Email the team when a run fails](#email-notifications) | `mail_on`, `error_mail` |

## Run at Local Times in Two Time Zones {#timezone}

Send the morning report at 08:00 in New York and at 08:00 in Tokyo.

```yaml
working_dir: .

schedule:
  - "CRON_TZ=America/New_York 0 8 * * MON-FRI"
  - "CRON_TZ=Asia/Tokyo 0 8 * * MON-FRI"

steps:
  - id: report
    run: ./send-morning-report.sh
```

Each entry fires in its own zone and follows that zone's daylight saving time. Without a prefix, a schedule uses the server's time zone. See [Time Zones](/writing-workflows/scheduling#timezone-support).

## Run on the Last Business Day {#business-days}

Close the books at 18:00 London time on the last weekday of each month.

```yaml
working_dir: .

calendar: weekdays
schedule:
  - expression: "CRON_TZ=Europe/London 0 18 * * *"
    business_days: [-1]

steps:
  - id: close_books
    run: ./close-books.sh
```

`dagu calendar fires month-end-close.yaml --count 4` lists the next fires:

```text
TIME                         SCHEDULE                          NOTE
Thu 2026-12-31 18:00 +00:00  CRON_TZ=Europe/London 0 18 * * *  last business day
Fri 2027-01-29 18:00 +00:00  CRON_TZ=Europe/London 0 18 * * *  last business day
Fri 2027-02-26 18:00 +00:00  CRON_TZ=Europe/London 0 18 * * *  last business day
Wed 2027-03-31 18:00 +01:00  CRON_TZ=Europe/London 0 18 * * *  last business day
```

`weekdays` is built in. A calendar of your own adds public holidays. See [Business Calendars](/writing-workflows/business-calendars).

## Skip a Slot After a Manual Run {#skip-redundant-runs}

Sync every hour, but skip the next scheduled run when someone already ran the sync by hand.

```yaml
working_dir: .

schedule: "0 * * * *"
skip_if_successful: true

steps:
  - id: sync
    run: ./sync-crm.sh
```

A scheduled run is skipped when the DAG already succeeded since the previous scheduled time. Manual runs always run. See [Skip Redundant Runs](/writing-workflows/scheduling#skip-redundant-runs).

## Replay Every Missed Hour {#replay-every-missed-hour}

Build hourly aggregates and fill in the hours missed while the scheduler was down, oldest first.

```yaml
working_dir: .

schedule: "0 * * * *"
catchup_window: 12h
overlap_policy: all

steps:
  - id: aggregate
    run: ./aggregate-hour.sh --hour "${context.run.scheduled_at}"
```

After a restart, the scheduler replays each missed slot within the last 12 hours, one at a time, and each run reads its own slot time. `overlap_policy: all` keeps a slot that comes due while the previous run is still going. See [Catchup](/writing-workflows/scheduling#catchup-missed-run-replay).

## Process Each File That Arrives {#watched-folder}

Import every CSV dropped into an inbox folder, then move it to an archive.

```yaml
working_dir: .

watch:
  path: /data/inbox
  pattern: "*.csv"
  interval: 30s

steps:
  - id: import
    run: ./import-orders.sh "${WATCH_FILE}"

  - id: archive
    depends: [import]
    action: file.move
    with:
      source: ${WATCH_FILE}
      destination: /data/archive/${WATCH_NAME}
      create_dirs: true
```

Each file starts one run once its size stops changing, so a file still being copied waits. Files already in the folder when the watch starts are not processed. See [Watched Folders](/writing-workflows/watched-folders).

## Share a Concurrency Limit {#queue-management}

Let at most two warehouse loads run at once, across every DAG that uses the warehouse.

Define the queue in the server's `config.yaml`:

```yaml
queues:
  enabled: true
  config:
    - name: warehouse
      max_concurrency: 2
```

Assign each DAG to it:

```yaml
working_dir: .

queue: warehouse
schedule: "*/15 * * * *"

steps:
  - id: load
    run: ./load-warehouse.sh
```

Scheduled runs, catch-up runs, retries, and runs added with `dagu enqueue` wait for a free slot. A DAG without `queue` runs one instance at a time. See [Queue Assignment](/writing-workflows/queues) and [Queue Configuration](/server-admin/queues).

## Run Only During Business Hours {#start-stop-restart-windows}

Consume events from 08:00 to 18:00, with a fresh run at noon.

```yaml
working_dir: .

schedule:
  start: "0 8 * * *"
  restart: "0 12 * * *"
  stop: "0 18 * * *"
restart_wait_sec: 60

steps:
  - id: consumer
    run: ./consume-events.sh
```

`stop` stops the active run. `restart` stops it and starts a new one after `restart_wait_sec`. See [Start, Stop, and Restart](/writing-workflows/scheduling#startstop-schedules).

## Keep a Consumer Running {#keep-a-worker-running}

Start a new run whenever the previous one ends, like a service manager.

```yaml
restart_policy: always
restart_wait_sec: 5
hist_retention_runs: 100

steps:
  - id: worker
    run: python3 worker.py
```

A run that keeps failing within 10 seconds doubles the wait, up to 5 minutes. `hist_retention_runs` keeps the run history from growing without bound. See [Services](/writing-workflows/services).

## Email the Team When a Run Fails {#email-notifications}

Mail the on-call address, with the logs attached, when the nightly backup fails.

```yaml
working_dir: .

secrets:
  - name: SMTP_PASSWORD
    provider: env
    key: SMTP_PASSWORD

smtp:
  host: smtp.example.com
  port: 587
  username: alerts@example.com
  password: ${SMTP_PASSWORD}

error_mail:
  from: alerts@example.com
  to: oncall@example.com
  prefix: "[backup-db]"
  attach_logs: true

mail_on:
  failure: true

schedule: "0 2 * * *"

steps:
  - id: backup
    run: ./backup-db.sh
```

Put `smtp` and `error_mail` in the [base configuration](/server-admin/base-config) to share them across DAGs. To route alerts to Slack, Teams, or webhooks from the Web UI, use [Notifications](/web-ui/notifications). See [Email Notifications](/writing-workflows/email-notifications).
