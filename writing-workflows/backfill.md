---
description: Run a scheduled DAG once for each past slot that needs a run, oldest first, from the UI, the CLI, or the API, without delaying live runs.
---

# Backfill

A backfill runs a scheduled DAG for past times of its schedule. Use it to load the history of a new DAG, to repeat the days that a bug spoiled, or to make up for the runs that an outage or a pause prevented.

Each time at which the schedule fires is a **slot**. A backfill starts one run for each past slot that needs one, from the oldest to the newest. The run gets the scheduled time, the [window](/writing-workflows/runtime-variables#schedule-window), and the [dates](/writing-workflows/schedule-dates) of its slot, as a scheduled run would. The DAG therefore needs no parameter for the date:

```yaml
working_dir: .
schedule: "0 2 * * *"
dates:
  target_day: -1d
steps:
  - id: load
    run: ./load.sh --date ${dates.target_day}
```

The scheduler starts the runs through the [queue](/writing-workflows/queues) of the DAG. A backfill therefore needs a running scheduler (`dagu scheduler` or `dagu start-all`) and enabled queues. In the UI and the API, you also need permission to run the DAG.

## Which Slots Run

For a range of time, you choose which of its slots run:

| In the UI | In the CLI | Slots that run |
| --- | --- | --- |
| **Fill gaps** (default) | `--rerun none` (default) | Slots without a run |
| **Fill gaps and redo failed** | `--rerun failed` | Also slots whose latest run did not succeed |
| **Redo everything** | `--rerun all` | Every slot |

You can also pick single slots. These run whether or not they ran before.

The backfill always skips a slot that has a queued, running, or waiting run, or that belongs to another open backfill of the DAG. A slot therefore never runs twice at the same time.

::: details Which runs count for a slot
- Runs of the schedule, catch-up runs, and backfill runs count. A manual run counts when it was started for the slot with `--scheduled-at`.
- A partially succeeded run counts as succeeded. So does a slot that the scheduler skipped because of `skip_if_successful`.
- A run that was cancelled in the queue does not count. A run that someone deleted, in the UI or with `dagu rm --history`, does not count either.
- A run that history retention deleted still counts with its final status. Dagu remembers it for `slot_retention_days`, 730 by default.
- When you move a daily or an hourly schedule to another time, its earlier scheduled runs still count. After a move from 02:00 to 01:00, a run at 02:00 counts for the slot at 01:00 of the same day. Both schedules must fire on the same days.
:::

## Start a Backfill in the UI {#in-the-web-ui}

1. Open the workflow and select its **Backfills** tab. It shows the slots of the last 24 hours, 7, 30, or 90 days as missing, failed, active, or succeeded.
2. Pick the slots. Hold Shift to pick several in a row, or select **Pick missing** or **Pick missing and failed**.
3. Select **Backfill N slots**. If you picked none, **Backfill this range** takes the whole range that is shown.
4. In the dialog, choose how many runs may go on at once and whether to continue after a failure. For a range, also choose which slots run. Params and the profile are under **Options**.
5. Check the plan and select **Start N runs**. If the slots have changed in the meantime, the dialog shows the new plan first.

![Backfills tab of a workflow: slots of the last 24 hours as missing, failed, or succeeded, the pick buttons, and the list of backfills](/backfill-slots-tab.png)

For another range, select **Backfill** in the menu of the **Run** button. You can choose the last 7 or 30 days, the time since the last success, or enter the times.

### Missed Slots

The page of a workflow tells you when slots passed because the workflow was suspended, the scheduler was paused, no scheduler was running, or a run of the workflow [waited](/writing-workflows/wait-for#schedules) for the internet, a service, or a file. Its **Backfill** button opens the dialog for these slots.

A slot counts for a wait when the scheduler skips it while every step of the run that works waits for its `wait_for`. A slot skipped while a step works does not count. The slots count once the wait is over, and the notice ends with `while a run of this DAG was waiting`.

The notice appears only when the runs of the workflow depend on their slot: the workflow declares `dates`, uses `${dates.*}` or the scheduled time and window in `${context.run.*}`, or calls a sub-DAG.

## Start a Backfill in the CLI

```bash
dagu backfill start etl --from 2026-10-02 --to 2026-11-01
```

`--from` and `--to` select the times at which the schedule fires, not the dates that a run loads. A job that fires at 02:00 and loads the day before covers October with the slots of October 2 through November 1. To select by the date that a run loads, use [`--by`](#selecting-by-date).

- **Times:** Both flags take a date, a time without an offset, or an RFC 3339 time. A date means the start of the day for `--from` and its end for `--to`. Times without an offset are in the time zone of the schedule.
- **End of the range:** Without `--to`, or with a time in the future, the range ends now. A `--from` in the future is refused.
- **Calendars:** [Business calendars](/writing-workflows/business-calendars) apply. A schedule for weekdays has no slots on weekends.
- **Single slots:** `--slot 2026-10-05T02:00` picks one slot instead of a range. You can repeat it. If the schedule does not fire at that time, the command fails and names the nearest slots.

### Selecting by Date

`--by` names an entry of the [`dates`](/writing-workflows/schedule-dates) of the DAG. `--from` and `--to` are then dates of that entry:

```bash
dagu backfill start etl --by target_day --from 2026-10-01 --to 2026-10-31
```

This runs every slot whose `target_day` is in October, in the time zone of the entry. For an hourly DAG with `target_day: -1d`, that is 744 slots. When the entry is a list, one date in the range is enough.

### The Plan

The command prints its plan and asks before it starts:

```text
Backfill etl, Asia/Tokyo, --rerun none

Fires       2026-10-02 02:00 to 2026-11-01 02:00
Windows     2026-10-01 02:00 to 2026-11-01 02:00
Loads       2026-10-01 to 2026-10-31 (target_day)

31 slots: run 28, skip succeeded 2, skip active 1
Concurrency 1 (queue limit 1), on failure stop
Estimate 56m from recent runs

SLOT              WINDOW START      TARGET_DAY  ACTION
2026-10-02 02:00  2026-10-01 02:00  2026-10-01  run
2026-10-03 02:00  2026-10-02 02:00  2026-10-02  skip: succeeded
2026-10-04 02:00  2026-10-03 02:00  2026-10-03  skip: succeeded
...
2026-10-30 02:00  2026-10-29 02:00  2026-10-29  run
2026-10-31 02:00  2026-10-30 02:00  2026-10-30  run
2026-11-01 02:00  2026-10-31 02:00  2026-10-31  run

Start 28 runs? [y/N]
```

- **Dates:** For a DAG with `dates`, the plan shows the date that each run loads. Check them to find a range that is off by one day.
- **Concurrency** is the lower of `--max-concurrency`, 1 by default, and the limit of the DAG's queue.
- **Estimate** comes from the usual duration of recent successful runs. It is missing when there are none.
- **Warnings** do not stop the backfill. They tell you, for example, that no scheduler runs, that the DAG is suspended, that every run would do the same work because the DAG does not use its slot, that the limit of the queue is lower than `--max-concurrency`, that live runs may have to wait, that `handler_on` steps run once per slot, or that slots count as missing because the schedule has changed.

`--dry-run` prints the plan and stops. `--format json` prints every slot. `--yes` starts without asking, and is required when there is no terminal. If the same backfill is already open, the command starts nothing and names it.

## How the Runs Go

- **Order:** The oldest slot runs first. At most `--max-concurrency` runs of the backfill are queued, running, or waiting at once. With 1, each run starts after the one before it has ended.
- **Failure:** A failed run is first retried by the [retry policy](/writing-workflows/durable-execution#root-retry-policy) of the DAG, within `scheduler.retry_failure_window`. If the slot still fails, the active runs finish and the remaining slots do not run. With `--on-failure continue`, the backfill goes on instead.
- **Definition:** Every run uses the DAG as it was when you started the backfill. Later edits do not apply.
- **Params:** `--params` and `--profile` apply to every run. A param with `eval: ${dates.target_day}` gets the date of each slot, unless `--params` sets it. The plan warns about that.
- **New runs of a slot:** If a slot has got another run since the start, and `--rerun` would skip it, the backfill skips it too.
- **Pause and suspension:** While the scheduler is paused, no run of a backfill starts. A suspended DAG still runs its backfills.

## Follow, Cancel, and Resume

To open a backfill, select it on the **Backfills** tab. Its page shows the progress, the slots by state, and the failures by step and error. Select a slot to open its run. **Cancel**, **Resume**, and **View runs** are on the same page. The page of the workflow, the workflow list, and `dagu status <DAG>` also show an open backfill, and a failed one until its failed slots succeed.

![Backfill page: failed status with 14 of 16 slots succeeded, the failures grouped by step, and a slot grid](/backfill-page.png)

```bash
dagu backfill ls [<DAG>]
dagu backfill status <id> [--watch] [--format json]
dagu backfill cancel <id> [--stop-running]
dagu backfill resume <id> [--max-concurrency <n>] [--on-failure stop|continue] [--yes]
```

- **`status`** shows the state of each slot, the failures by step and error, about how much time is left, and why a backfill makes no progress, such as `Waiting: queue at limit, 2 runs ahead`. With `--watch`, it prints each change and exits with 0 only when the backfill succeeds, so a script can wait for it. With `--format json`, stdout has only the final status, and the changes go to stderr.
- **`cancel`** removes the queued runs, and their slots count as missing again. Slots that were not queued yet do not run. Runs that have started finish, unless you add `--stop-running`.
- **`resume`** runs the slots that have not succeeded, with the current definition of the DAG. Use it after you have fixed the DAG, or to change the concurrency. A run that still uses the earlier definition shows `running (older definition)`.

A retry of a backfill run is still a backfill run. When you retry a run of a backfill that succeeded or failed, the backfill opens again until the retry ends. When a DAG is renamed or deleted, its open backfills are cancelled.

### Summary Notification

When a backfill ends succeeded or failed, the scheduler sends one summary to the [notification](/web-ui/notifications#backfill-summaries) targets that a run of the DAG with that outcome would notify. It gives the slot counts and duration, up to 10 groups of failed slots with a link to each group's first run, and a link to the backfill's page:

```text
Backfill gmvtbx8y of etl failed: 28 slots, 25 succeeded, 3 failed, in 1h40m

Failed slots:
- 3 slots at step load: connection refused, first 2026-10-01 17:00 UTC: https://dagu.example.com/dag-runs/etl/backfill-gmvtbx8y-0-20261001T170000Z

https://dagu.example.com/backfills/gmvtbx8y
```

A cancelled backfill sends no summary, and neither do command channels or the DAG's `mail_on`. For the summary by email, notify the DAG through an [email channel](/web-ui/notifications#email-delivery).

## Effect on Live Runs

A **live run** is every run that is not part of a backfill. While a backfill is open, the normal schedule goes on:

- **Queue:** Live runs go ahead of queued backfill runs. A live run waits at most for backfill runs that have already started.
- **Schedule:** A backfill run does not make the scheduler skip a slot, and does not count for `skip_if_successful`. Catch-up skips a slot whose latest backfill run is active or succeeded.
- **Status:** The latest run of a DAG, as in the DAG list and in `dagu status`, is its newest live run. A failed backfill run therefore does not mark the DAG as failed.
- **Notifications:** Backfill runs send no `mail_on` or `mail_on_error` mail and no notifications, except when a run waits for a person. They neither open nor resolve an [incident](/web-ui/incidents).
- **Lists:** The run list and the page of a queue have a filter for backfill runs. The run timeline shows them after you turn on **Show backfill runs** in its **View** menu.

`handler_on` steps run for each backfill run. To skip one, check `context.trigger.type`, which is `backfill` for these runs:

```yaml
working_dir: .
schedule: "0 2 * * *"
handler_on:
  failure:
    run: ./page-oncall.sh
    preconditions:
      - condition: "${context.trigger.type}"
        expected: backfill
        negate: true
steps:
  - id: load
    run: ./load.sh
```

## API

| Endpoint | Purpose |
| --- | --- |
| `POST /api/v1/dags/{fileName}/backfills` | Start a backfill. `dryRun: true` returns the plan only. |
| `GET /api/v1/dags/{fileName}/slots?from=&to=` | A DAG's slots in a range with their state |
| `GET /api/v1/dags/{fileName}/missed-slots` | The slots a DAG missed, with `reasons` (`suspended`, `paused`, `down`, `waiting`) |
| `GET /api/v1/backfills` | List backfills, optionally of one `dag` |
| `GET /api/v1/backfills/{id}` | A backfill's status, slot counts, and `waiting` reason |
| `GET /api/v1/backfills/{id}/slots` | A backfill's slots, paged, filtered by `state` |
| `POST /api/v1/backfills/{id}/cancel` | Cancel, with `stopRunning` |
| `POST /api/v1/backfills/{id}/resume` | Resume, with `maxConcurrency` and `onFailure` |
| `GET /api/v1/dag-runs?backfillId={id}` | A backfill's runs |
| `GET /api/v1/dag-runs?backfill=exclude` | All runs except backfill runs. `only` returns only these. `GET /api/v1/queues/{name}/items` takes the same parameter. |
| `GET /api/v1/dags/{fileName}/dag-runs?includeBackfill=true` | A DAG's run history with its backfill runs, which it leaves out by default |

A plan returns a `revision`. Send it with the request that starts the backfill, to start exactly the plan that you saw. If the plan has changed since, nothing starts, and the response is a `409` with the new plan. Every run carries the `backfillId` that started it, which a retry keeps.

## Limits

- One backfill can have up to 10,000 slots. `scheduler.backfill_max_slots` changes this.
- A DAG without a schedule cannot be backfilled.
- An ended backfill leaves the list after `slot_retention_days`, when its DAG gets the next backfill.
- For runs from before Dagu kept slot records, only the run history counts. If history retention has deleted such a run, its slot shows as missing.
