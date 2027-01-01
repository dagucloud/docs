---
description: Start runs on cron schedules or at one-off times, set time zones, replay missed slots, rerun a past slot, and pause the scheduler.
---

# Scheduling

`schedule` starts a DAG by itself: at recurring times that a cron expression describes, or once at a given time. This needs a running scheduler. `dagu start-all` includes it, and `dagu scheduler` runs it alone.

```yaml
working_dir: .
schedule: "0 2 * * *"      # every day at 02:00
steps:
  - id: load
    run: ./load.sh
```

`working_dir: .` runs `./load.sh` from the DAG file's folder; without it, steps run in a fresh directory per run. See [Working Directory](/writing-workflows/basics#working-directory). To check a schedule before its first run, open the **Cron** launcher on the workflow page. See [Preview Upcoming Runs](#preview-upcoming-runs).

Each time for which the schedule plans a run is a **slot**. A run can read the time of its slot, and the [window](/writing-workflows/runtime-variables#schedule-window) back to the slot before it.

## Cron Expressions {#basic-scheduling}

A cron expression has five fields: minute, hour, day of month, month, and day of week.

| Expression | Starts a run |
| --- | --- |
| `0 2 * * *` | Every day at 02:00 |
| `*/15 * * * *` | Every 15 minutes |
| `0 9 * * MON-FRI` | Weekdays at 09:00 |
| `*/30 8-17 * * MON-FRI` | Every 30 minutes from 08:00 to 17:30 on weekdays |
| `0 0 1 * *` | Midnight on the first day of each month |

A number after the slash that does not divide its field evenly gives uneven gaps: `*/33` in the minute field starts a run at `:00` and `:33` of each hour. The DAG then loads with a warning that names the numbers that work.

### Schedule Aliases

| Alias | Equivalent cron | Starts a run at |
| --- | --- | --- |
| `@hourly` | `0 * * * *` | The start of each hour |
| `@daily`, `@midnight` | `0 0 * * *` | Midnight each day |
| `@weekly` | `0 0 * * 0` | Midnight on Sunday |
| `@monthly` | `0 0 1 * *` | Midnight on the first day of each month |
| `@yearly`, `@annually` | `0 0 1 1 *` | Midnight on January 1 |

Aliases are case-sensitive and need quotes in YAML. They work wherever a cron expression does, with a zone prefix such as `"CRON_TZ=Asia/Tokyo @daily"`. The API and the schedule badges show the equivalent cron expression; the YAML keeps the alias.

`"@every 90m"` starts a run every 90 minutes. The interval must be a whole number of minutes. Dagu counts the intervals from January 1, 1970, 00:00 UTC, so a restart of the scheduler does not shift them. `@every` takes no zone prefix.

## Time Zones {#timezone-support}

Prefix an expression with `CRON_TZ=` or `TZ=` and a [tz database](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones) name:

```yaml
working_dir: .
schedule: "CRON_TZ=Asia/Tokyo 0 9 * * *"   # 09:00 in Tokyo
steps:
  - id: report
    run: ./report.sh
```

The prefix applies to that expression only and does not set `TZ` for the steps. Without a prefix, schedules use the server's [`tz`](/server-admin/server#timezone), or the local time of the host when `tz` is unset.

## Multiple Schedules

```yaml
working_dir: .
schedule:
  - "0 9 * * MON-FRI"   # weekdays at 09:00
  - "0 14 * * SAT,SUN"  # weekends at 14:00
steps:
  - id: sync
    run: ./sync.sh
```

When several entries are due in the same minute, the DAG gets one run.

## Preview Upcoming Runs

Select the **Cron** launcher on the workflow canvas to list the next runs of the start schedules: five, then up to ten with **Show more**. The list follows the YAML as it changes, shows each run in the time zone of its schedule, and names the holidays a calendar skipped.

![Cron launcher with two schedule entries, a parameter field for each, and the upcoming runs, one noting a skipped bank holiday](/scheduling-cron-launcher.png)

When the DAG is suspended or the scheduler is paused, the launcher says that none of the listed runs will start.

On the command line, `dagu calendar fires <DAG>` lists the next runs, and `dagu ls -n` shows each DAG's next run. The DAG details API and the MCP `dagu_read` result for a DAG have the list as `upcomingRuns`.

## Which Slots Get a Run {#how-a-schedule-fires}

The scheduler checks the schedules on each whole minute and starts a run for each slot that is due. A slot of a recurring schedule passes without a run in these cases:

- **The DAG is busy.** A slot that comes while the DAG has a running or queued run is skipped, such as the 11:00 slot below.
- **The DAG has already succeeded,** and [`skip_if_successful`](#skip-redundant-runs) is set.
- **No scheduler runs.** The slots that pass are not run, unless [`catchup_window`](#catchup-missed-run-replay) replays them. With `catchup_window: 6h`, the 12:00 and 13:00 slots below run when the scheduler is back at 13:30.
- **The DAG is suspended, or the scheduler is [paused](#pausing-the-scheduler).** The slots that pass are not run, also not by `catchup_window`. A [backfill](/writing-workflows/backfill) can run them later.

A one-off run is not lost in these cases. See [One-Off Runs](#one-off-schedules).

```mermaid
flowchart LR
    a["10:00 run<br/>takes 75 min"] --> b["11:00 slot<br/>skipped, busy"]
    b --> c["12:00, 13:00<br/>scheduler down"] --> d["13:30 restart<br/>catch-up runs both"]
    classDef missed stroke-dasharray: 5 5
    class b,c missed
```

## Business Days

Name a [business calendar](/writing-workflows/business-calendars) to skip holidays, and add `business_days` to keep chosen business days of each month:

```yaml
working_dir: .
calendar: weekdays            # built in: Monday to Friday, no holidays
schedule:
  - "0 9 * * *"               # every business day at 09:00
  - expression: "0 18 * * *"
    business_days: [1, -1]    # first and last business day of the month
steps:
  - id: report
    run: ./report.sh
```

A slot on a holiday is dropped. It does not move to another day.

## One-Off Runs {#one-off-schedules}

An `at` entry runs the DAG once at a timestamp:

```yaml
working_dir: .
schedule:
  - "0 9 * * MON-FRI"
  - at: "2026-03-29T09:30:00+09:00"
steps:
  - id: migrate
    run: ./migrate.sh
```

- The timestamp is RFC 3339 with an offset or `Z`, and seconds of `:00`.
- Once the entry has started its run, Dagu marks it as used, so it never starts another one.
- `at` entries go in a top-level `schedule` list or under `schedule.start`, with or without `kind: at`. Stop and restart schedules do not take them.
- If its time passes while the DAG is busy or suspended, or while the scheduler is paused or down, the run starts as soon as it can.
- An entry whose time has already passed when the scheduler first reads it never starts a run. This includes an entry that you add while no scheduler runs, if its time passes before one starts.

## Start, Stop, and Restart {#startstop-schedules}

For a long-running DAG, `stop` stops the active run at set times:

```yaml
working_dir: .
schedule:
  start: "0 8 * * *"      # start at 08:00
  stop: "0 18 * * *"      # stop at 18:00
steps:
  - id: consumer
    run: ./consume-events.sh
```

Each of `start`, `stop`, and `restart` takes one expression or a list. `stop` and `restart` are cron only.

### Restart Schedule

`restart` stops the active run and starts a new one, waiting `restart_wait_sec` in between:

```yaml
working_dir: .
schedule:
  start: "0 8 * * *"
  restart: "0 12 * * *"   # restart at noon
  stop: "0 18 * * *"
restart_wait_sec: 60
steps:
  - id: consumer
    run: ./consume-events.sh
```

To keep a DAG running without a schedule, starting a new run whenever one ends, use [`restart_policy`](/writing-workflows/services).

## Parameters per Schedule

A start entry, recurring or one-off, can set `params` for the runs it starts. Keys it leaves out keep the DAG's defaults:

```yaml
working_dir: .
params:
  mode: full
  region: us
schedule:
  - expression: "0 5 * * *"
    params: {mode: incremental}
  - expression: "0 23 * * SUN"
    params: {mode: full, region: eu}
steps:
  - id: sync
    run: ./sync.sh --mode "${params.mode}" --region "${params.region}"
```

The values are literal and are checked against `params` when the DAG loads, so a value outside an `enum` fails validation.

- **Scheduled and catch-up runs** use the entry that started them. When several entries are due at once, a one-off entry wins, then the first matching recurring entry in YAML order.
- **Backfill runs** use the recurring entry of their slot, unless the backfill passes `--params`.
- **Retries** reuse the run's saved inputs. **Manual starts** use their own inputs and the defaults.

The **Cron** launcher shows a field for each named parameter under each plain entry, with the default in grey. A value is saved to the entry's `params` when the field loses focus; emptying the field or the reset button removes it. Entries with `calendar`, `profile`, or `at` keep their `params` in the YAML only.

## Different Schedules per Environment {#profile-scoped-schedules}

The same DAG file can have one schedule in production and another in development. An entry with `profile` is active only on a server where the DAG's default [runtime profile](/writing-workflows/runtime-profiles) has that name:

```yaml
working_dir: .
schedule:
  - expression: "*/20 * * * *"
    profile: prod
  - expression: "30 */2 * * *"
    profile: dev
steps:
  - id: sync
    run: ./sync-data.sh
```

The default runtime profile is a setting of the DAG, or of its [namespace](/web-ui/namespaces), on the server. An entry without `profile` is always active, and a DAG without a default runtime profile ignores the entries with `profile`. The `profile` of an entry does not choose the profile of the run.

## Skip a Run After a Success {#skip-redundant-runs}

`skip_if_successful` skips a scheduled run when the DAG already succeeded since the previous scheduled time, for example after a manual run:

```yaml
working_dir: .
schedule: "0 * * * *"
skip_if_successful: true
steps:
  - id: sync
    run: ./sync.sh
```

Manual runs always run.

## Run Missed Slots After Downtime {#catchup-missed-run-replay}

With `catchup_window`, a scheduler that starts after downtime runs the slots that it missed within the window, oldest first. This is called **catch-up**:

```yaml
working_dir: .
schedule: "0 * * * *"
catchup_window: "6h"
overlap_policy: all
steps:
  - id: hourly_job
    run: ./hourly-job.sh
```

If the scheduler was down from 10:00 to 14:00, it replays 10:00, 11:00, 12:00, and 13:00, then the 14:00 slot.

- **Queues must be enabled** (`queues.enabled`, `true` by default). Catch-up runs go through the DAG's queue. With queues off, the scheduler logs a warning and replays nothing.
- **One slot per minute.** The scheduler queues one missed slot per minute, and only while the DAG has no running or queued run. In a minute in which it queues a missed slot, a new slot of the DAG does not run.
- **Window.** A duration such as `30m`, `6h`, or `2d12h`. Within it, Dagu starts after the last minute that the scheduler checked, or the last slot of the DAG that it handled. Missed slots that were still waiting for their turn when the scheduler stopped run too. Without `catchup_window`, or with zero, missed slots are not run. The [base configuration](/server-admin/base-config) that Dagu creates on its first start sets `6h` for the DAGs of the namespace `default`, and `catchup_window: ""` turns it off for one DAG.
- **New namespaces.** In a [namespace](/server-admin/namespaces) that you create, slots from before its creation are not run, even for DAG files that were in its folder already, such as from a Git checkout. The namespace `default` and those made from v2 workspaces keep the whole window.
- **At most 1,000** missed slots per DAG, the newest ones.
- **No duplicates.** A slot that already has a scheduled or a catch-up run is not run again, even after a restart of the scheduler.

`overlap_policy` decides what happens to a missed slot when its turn comes while the DAG is still busy:

| `overlap_policy` | Missed slot while the DAG is busy |
| --- | --- |
| `skip` (default) | Dropped. The next slot is tried a minute later. |
| `all` | Kept and tried again a minute later, so every slot runs in order |
| `latest` | Every slot but the newest is dropped, and only that one runs |

A scheduler that takes over after another one has failed runs the slots missed in the last `scheduler.failover_recovery_window` (2 minutes by default), even without `catchup_window`. See [Scheduler High Availability](/server-admin/deployment/high-availability).

## Run a Past Slot Again {#running-a-past-slot}

To run a slot again, for example after fixing a bug, start a run for it:

```bash
dagu start --scheduled-at latest etl.yaml
dagu start --scheduled-at 2026-11-09 etl.yaml               # the only slot of that day
dagu start --scheduled-at 2026-11-09T02:00 etl.yaml         # in the schedule's zone
dagu start --scheduled-at 2026-11-09T02:00:00+09:00 etl.yaml
```

The run gets the scheduled time, window, and [dates](/writing-workflows/schedule-dates) that the scheduled run of that slot got, so the DAG needs no date parameters. `dagu enqueue --scheduled-at`, the `scheduleTime` field of the start and enqueue API and of the MCP execute tool, and **Scheduled at** in the run dialog do the same.

- **A slot later than now is refused.** `dagu dry --scheduled-at` accepts one and prints the slot and its window.
- **A date** names the only slot of that day. If the day has no slot or several, the command fails and lists them.
- **A time without an offset** is read in the schedule's zone. If the schedules use different zones, give an offset.
- **A time that is not a slot** is accepted with a warning that names the nearest slots.
- **The run counts as a manual run.** It does not replace the scheduled run of its slot.
- **Reruns keep the slot.** `dagu restart`, `dagu start --from-run-id`, and **Retry as a new run** use the slot of the earlier run. A [child DAG](/writing-workflows/sub-dags#schedule-slot) takes its parent's slot.

To run every slot of a range, skipping those that already ran, use a [backfill](/writing-workflows/backfill).

## Operate the Scheduler {#scheduler-process}

### Pause All Schedules {#pausing-the-scheduler}

Pause the scheduler to stop the scheduled runs of every DAG at once, for example for maintenance or during an incident. The scheduler process keeps running. An administrator pauses and resumes it with **Pause** and **Resume** on the **System Status** page, or through the API:

```bash
curl -X POST "http://localhost:8080/api/v1/services/scheduler/pause" \
     -H "Authorization: Bearer $DAGU_API_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"paused": true, "reason": "database migration"}'
```

Send `{"paused": false}` to resume. While paused, a banner on every page shows who paused it and why. The state is stored in `scheduler/paused.json` under `data_dir` and survives a restart.

| What starts or handles a run | While paused |
| --- | --- |
| Schedule, catch-up, automatic retry | No runs are created |
| [Service](/writing-workflows/services) | The active run keeps going; no new run is queued |
| [Watched folder](/writing-workflows/watched-folders) | Arrived files wait and run after the resume |
| Manual, webhook, sub-DAG | Unaffected |
| Queues, the check for [runs whose process died](#zombie-detection), notifications | Continue |

A pause discards work, as if you had suspended every DAG:

- **Queued scheduled runs are aborted** with the reason `dag schedule suspended before dispatch`.
- **Slots inside the pause are lost,** also with `catchup_window`. After a two-hour pause, these two hours are not run.
- **Automatic retries are lost** for failed runs that age out of `scheduler.retry_failure_window` (24 hours by default) during the pause.

To stop only some DAGs, suspend those instead. The schedules of all other DAGs then go on. After a resume, the schedules go on from the next whole minute. While paused, `NEXT_RUN` in `dagu ls` reads `-`.

### Runs Whose Process Died {#zombie-detection}

When the process of a run is killed or crashes, the run still says `running`. Such a run is a **zombie**. The scheduler finds it and marks it `failed`, by default within 225 seconds. The run does not go on; a DAG-level [`retry_policy`](/writing-workflows/durable-execution) can run it again.

To find it, each run process writes a heartbeat, a sign that it is alive, every `proc.heartbeat_interval`. The scheduler checks the runs every `scheduler.zombie_detection_interval`. It marks a run `failed` after `scheduler.failure_threshold` checks in a row have found a heartbeat older than `proc.stale_threshold`.

```yaml
# config.yaml (defaults shown)
proc:
  heartbeat_interval: "5s"
  stale_threshold: "90s"
scheduler:
  zombie_detection_interval: "45s"   # "0" disables the scheduler's check
  failure_threshold: 3
```

- **Longest time:** `proc.stale_threshold` plus `scheduler.failure_threshold` checks, with the defaults 90s + 3 × 45s = 225 seconds. If you open the run in the UI or read it with `dagu status`, it is marked as soon as its heartbeat is older than `proc.stale_threshold`.
- **Faster detection:** `heartbeat_interval: 2s`, `stale_threshold: 20s`, and `zombie_detection_interval: 10s` detect a dead process in about 50 seconds, at the cost of more frequent writes.
- `proc.heartbeat_interval` must be less than `proc.stale_threshold`, or Dagu refuses to start. `scheduler.heartbeat_interval` and `scheduler.stale_threshold` are deprecated aliases.
- Runs on a [distributed worker](/server-admin/distributed/) are checked by the coordinator through worker heartbeats instead.

### High Availability

To keep the schedules running when a host fails, run a standby scheduler on a second host. See [Scheduler High Availability](/server-admin/deployment/high-availability).

### Wait After the Host Wakes From Sleep {#wake-hold}

When the host wakes from sleep, the scheduler at once starts the slot of that minute, and every one-off run whose time has passed. With `scheduler.wake_hold`, it waits first, so that the DAG files can be updated before anything runs:

```yaml
# config.yaml
scheduler:
  wake_hold: "5m"   # default "0": never hold
```

When a check comes more than a minute late, the scheduler pauses itself, and the banner names `scheduler` as the one who paused it. The hold ends when someone resumes the scheduler or `wake_hold` has passed. The minutes that were held then run in order. In contrast to a pause by a person, a wake hold aborts no queued run, lets retries go on, and loses no slots that `catchup_window` covers. `DAGU_SCHEDULER_WAKE_HOLD` sets the same value; see the [configuration reference](/server-admin/reference#scheduler).

## Related

- [Business Calendars](/writing-workflows/business-calendars) for holidays and business days
- [Schedule Dates](/writing-workflows/schedule-dates) for the dates a slot loads
- [Backfill](/writing-workflows/backfill) for running a range of past slots
- [Queue Assignment](/writing-workflows/queues) for limiting concurrent runs
- [Watched Folders](/writing-workflows/watched-folders) for starting a run per arriving file
