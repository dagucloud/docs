---
description: Run a scheduled DAG once for each past slot that needs a run, oldest first, from the UI, the CLI, or the API, without delaying live runs.
---

# Backfill

A backfill runs a scheduled DAG once for each past slot of its schedule that needs a run, oldest first. Use it to load the history of a new DAG, to redo the days a bug spoiled, or to fill the slots that an outage, a pause, or a suspension let pass.

Open the workflow's **Backfills** tab, pick the missing or failed slots, and select **Backfill N slots**. See [In the UI](#in-the-web-ui).

Each run gets its slot's scheduled time, [window](/writing-workflows/runtime-variables#schedule-window), and [dates](/writing-workflows/schedule-dates), as the scheduled run of that slot did, so the DAG needs no date parameters:

```yaml
working_dir: .
schedule: "0 2 * * *"
dates:
  target_day: -1d
steps:
  - id: load
    run: ./load.sh --date ${dates.target_day}
```

## In the UI {#in-the-web-ui}

![Backfills tab of a workflow: slots of the last 24 hours as missing, failed, or succeeded, the pick buttons, and the list of backfills](/backfill-slots-tab.png)

- **Backfills tab.** A scheduled workflow's **Backfills** tab shows its slots over the last 24 hours, 7, 30, or 90 days as missing, failed, active, or succeeded, and lists its backfills. A user who may run the workflow picks slots one at a time, with Shift for a run of them, or with **Pick missing** and **Pick missing and failed**, then selects **Backfill N slots**. With none picked, **Backfill this range** runs the range shown.
- **Start dialog.** Choose what to run (**Fill gaps**, **Fill gaps and redo failed**, **Redo everything**), the runs at once, and the failure behavior; params and the profile are under **Options**. The dialog shows the plan, and **Start N runs** starts it. If the slots changed meanwhile, it shows the new plan instead.
- **Run menu.** **Backfill** in the Run button's menu opens the same panel with a range to pick: the last 7 or 30 days, since the last slot that succeeded, or typed fire times.
- **Backfill page** (`/backfills/<id>`). One sentence says where the backfill stands, a bar shows slots by state, failures are grouped with a link to each group's run, and the slot grid opens each slot's run. **Cancel**, **Resume**, and **View runs** act on it.
- **Notices.** The workflow page and the workflow list show an open backfill's progress, such as `Backfill 12/28, 1 failed`, and a failed one until its failed slots succeed.
- **Missed slots.** When slots came due while the workflow was suspended, the scheduler was paused, or no scheduler ran, the workflow page says so, such as `12 slots passed from 2026-11-01 09:00 to 2026-11-01 20:00 while this DAG was suspended`, with a **Backfill** button. Only a workflow that reads its slot shows it: one that declares `dates`, refers to `context.run` slot values or `${dates.*}`, or calls a sub-DAG.
- **Filters.** The run list and a queue's page show every run, all but backfill runs, or backfill runs only (`backfill=exclude` or `only` in the URL and the API).

## How a Backfill Runs

```mermaid
flowchart LR
    start[backfill start] --> plan[Plan: run or skip]
    plan -->|confirm| sched[Scheduler queues the oldest slots]
    sched --> runs[Runs in the DAG's queue]
```

The scheduler runs backfills, so `dagu scheduler` or `dagu start-all` must be running, and queues must be enabled. It queues the next slots while fewer than `--max-concurrency` runs of the backfill are queued, running, or waiting.

![Backfill page: failed status with 14 of 16 slots succeeded, the failures grouped by step, and a slot grid](/backfill-page.png)

## Choosing Slots

On the command line, a range selects the slots:

```bash
dagu backfill start etl --from 2026-10-02 --to 2026-11-01
```

The range selects fire times. A job that fires at 02:00 and loads the previous day covers October with the fires of October 2 through November 1.

- `--from` and `--to` take a date, a time without an offset, or an RFC 3339 time. A date means the start of that day for `--from` and its end for `--to`. Times without an offset are read in the schedule's zone.
- `--to` defaults to now, and a later `--to` is clamped to now. A `--from` later than now is refused.
- [Business calendars](/writing-workflows/business-calendars) apply: a weekday schedule has no weekend slots.
- `--slot` names slots instead of a range. Repeat it for slots that are not adjacent. A `--slot` that is not a fire time is refused with the nearest fire times. Named slots run whatever their history, unless they are active.

`--rerun` decides which slots that already ran get a new run:

| `--rerun` | Slots that run |
| --- | --- |
| `none` (default) | Slots with no run |
| `failed` | Also slots whose latest run did not succeed |
| `all` | Every slot |

A slot never runs while it has a queued, running, or waiting run, or while another open backfill of the DAG holds it.

::: details What counts as a slot's run
- A run of the scheduler, catch-up, a manual run started for the slot with `--scheduled-at`, or a backfill. A partially succeeded run counts as succeeded.
- A slot the scheduler skipped under `skip_if_successful` counts as succeeded.
- A run cancelled while queued counts as no run, and so does a run removed with `dagu rm --history` or deleted in the UI.
- A run that history retention removed keeps counting with its final status. Dagu keeps a record of each slot for `slot_retention_days` (730 by default).
- After a schedule moves, for example from 02:00 to 01:00, the scheduler's 02:00 run of a day covers that day's 01:00 slot, when both schedules fire on the same days, once a day or once an hour. A manual run counts only for its own slot.
:::

### Selecting by Date

`--by` names a [`dates`](/writing-workflows/schedule-dates) entry, and `--from` and `--to` are then dates of that entry instead of fire times:

```bash
dagu backfill start etl --by target_day --from 2026-10-01 --to 2026-10-31
```

The backfill runs every slot whose entry falls in the range, in the entry's zone; for a list entry, any of its values. On an hourly DAG with `target_day: -1d`, that is the 744 fires that load October.

## The Plan

`dagu backfill start` prints the plan and asks before starting. `--dry-run` prints it and stops; `--format json` prints every slot.

```text
Backfill etl, Asia/Tokyo, --rerun none

Fires       2026-10-02 02:00 to 2026-11-01 02:00
Windows     2026-10-01 02:00 to 2026-11-01 02:00

31 slots: run 28, skip succeeded 2, skip active 1
Concurrency 1 (queue limit 1), on failure stop
Estimate 56m from recent runs

SLOT              WINDOW START      ACTION
2026-10-02 02:00  2026-10-01 02:00  run
2026-10-03 02:00  2026-10-02 02:00  skip: succeeded
...
2026-11-01 02:00  2026-10-31 02:00  run

Start 28 runs? [y/N]
```

- **Concurrency** is the lower of `--max-concurrency` (default 1) and the limit of the DAG's [queue](/writing-workflows/queues).
- **Estimate** is the median duration of up to 20 recent successful runs, times the rounds the runs take. It is left out when the DAG has no successful run.
- **Dates.** For a DAG with `dates`, the plan adds a column for the `--by` entry, else the first entry, and a `Loads <first> to <last>` line, so an off-by-one shows before the submit.
- **Warnings** cover a missing scheduler, a suspended DAG, a DAG that does not read its slot (every run would do the same work), a queue limit that lowers the concurrency, live runs that may wait, `handler_on` steps that run once per slot, and slots added by a schedule change.

Pass `--yes` to start without asking; without a terminal, the command needs it. Submitting the same backfill while it is open starts nothing and names the open one.

## While It Runs

- **Order.** With `--max-concurrency 1`, a slot is queued after the slot before it finished.
- **Definition.** Every run uses the DAG's definition at submit time, with `--params` and `--profile` if given. An edit during the backfill does not change later slots.
- **Params from dates.** A param with `eval: ${dates.target_day}` takes each slot's date. A value given with `--params` replaces that `eval` for every slot, and the plan warns.
- **Recheck.** A slot that gained a run since the submit, which `--rerun` would skip, is skipped at its turn.
- **Failure.** By default the first failed slot stops the backfill: running runs finish, and the slots not reached are not run. `--on-failure continue` goes on. The DAG's own retry policy applies to each run first, within `scheduler.retry_failure_window`.
- **Retries.** A retry of a backfill run, by hand or by policy, stays a backfill run and opens an ended backfill again until it ends.
- **Pause and suspension.** A paused scheduler queues nothing new and holds the queued runs until it resumes. A suspended DAG's backfill runs still run.
- **Run IDs** are `backfill-<id>-<generation>-<slot>`. A scheduler that restarts finds the runs it queued and queues none of them twice.

A backfill run's `context.trigger.type` is `backfill`. To keep an alert handler from firing once per slot, give it a precondition:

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

## Live Runs Come First

- **Queue order.** Backfill runs wait behind every other run of the queue. A live slot that fires during a backfill is queued ahead of them and waits only for the backfill run executing.
- **No skipped live slots.** A queued or running backfill run does not make the scheduler skip a live slot, and does not count for `skip_if_successful`. Catch-up skips a slot whose latest backfill run is active or succeeded.
- **Status.** A DAG's latest run, in the DAG list, `dagu status`, and the scheduler's checks, is its newest run that is not a backfill run, so a failed old slot does not turn a healthy DAG red.
- **History.** The run timeline leaves backfill runs out unless **Show backfill runs** is on in its **View** menu. `GET /api/v1/dags/{fileName}/dag-runs` lists them with `includeBackfill=true`.
- **Notifications.** `mail_on`, `mail_on_error`, and notification routes do not fire for backfill runs, except for a run waiting for a person. A backfill run neither opens nor resolves an [incident](/web-ui/incidents).

## Following, Cancelling, and Resuming

```bash
dagu backfill ls [<DAG>]
dagu backfill status <id> [--watch] [--format json]
dagu backfill cancel <id> [--stop-running]
dagu backfill resume <id> [--max-concurrency <n>] [--on-failure stop|continue] [--yes]
```

- **`status`** shows each slot as `pending`, `queued`, `running`, `waiting`, `succeeded`, `failed`, `skipped`, `not run`, or `cancelled`. It says why an open backfill makes no progress (`Waiting: queue at limit, 2 runs ahead`), estimates the time left (`About 1h 40m left`), and groups failed slots by step and error.
- **`status --watch`** prints a line each time the progress changes and exits 0 only when the backfill succeeds, so a script can wait for it. With `--format json`, progress goes to stderr and stdout holds the final status.
- **`cancel`** withdraws the queued runs, so their slots count as missing again, and cancels the slots not reached. Running runs finish unless `--stop-running` stops them.
- **`resume`** plans again the slots that have not succeeded, with the DAG's current definition. Use it after fixing the DAG, or to change the concurrency. A slot whose run used an older definition shows as `running (older definition)`.

A backfill whose DAG is renamed or deleted ends cancelled. `dagu status <DAG>` ends with the DAG's open backfill, or its newest failed one until those slots succeed.

### Summary Notification

When a backfill ends succeeded or failed, the scheduler sends one summary to the [notification](/web-ui/notifications#backfill-summaries) targets that a run of the DAG with that outcome would notify. It gives the slot counts and duration, up to 10 groups of failed slots with a link to each group's first run, and a link to the backfill's page:

```text
Backfill gmvtbx8y of etl failed: 28 slots, 25 succeeded, 3 failed, in 1h40m

Failed slots:
- 3 slots at step load: connection refused, first 2026-10-01 17:00 UTC: https://dagu.example.com/dag-runs/etl/backfill-gmvtbx8y-0-20261001T170000Z

https://dagu.example.com/backfills/gmvtbx8y
```

A cancelled backfill sends no summary, and neither do command channels or the DAG's `mail_on`. For the summary by email, notify the DAG through an [email channel](/web-ui/notifications#email-delivery).

## API

| Endpoint | Purpose |
| --- | --- |
| `POST /api/v1/dags/{fileName}/backfills` | Plan and submit. `dryRun: true` returns the plan only. |
| `GET /api/v1/dags/{fileName}/slots?from=&to=` | A DAG's slots in a range with their state |
| `GET /api/v1/dags/{fileName}/missed-slots` | The slots a DAG missed, with `reasons` (`suspended`, `paused`, `down`) |
| `GET /api/v1/backfills` | List backfills, optionally of one `dag` |
| `GET /api/v1/backfills/{id}` | A backfill's status, slot counts, and `waiting` reason |
| `GET /api/v1/backfills/{id}/slots` | A backfill's slots, paged, filtered by `state` |
| `POST /api/v1/backfills/{id}/cancel` | Cancel, with `stopRunning` |
| `POST /api/v1/backfills/{id}/resume` | Resume, with `maxConcurrency` and `onFailure` |
| `GET /api/v1/dag-runs?backfillId={id}` | A backfill's runs |

A plan returns a `revision`. Send it with the submit to start exactly the plan you saw: if the slots' history changed in between, nothing starts and the response is a `409` with the new plan. Every run carries the `backfillId` that started it, which a retry keeps.

## Limits

- `scheduler.backfill_max_slots` (10,000 by default) bounds the slots of one backfill.
- A DAG without a schedule cannot be backfilled.
- A backfill that ended more than `slot_retention_days` ago is removed when its DAG next gets a backfill.
- Runs started before Dagu kept slot records count from their run history; once history retention removed them, their slots plan as missing.
