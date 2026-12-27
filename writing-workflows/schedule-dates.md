---
description: Derive the dates a scheduled run loads from its schedule slot with the dates block, so every run of a slot, retry, or backfill gets the same dates.
---

# Schedule Dates

A scheduled run often loads the data of a certain date, such as the day before. The `dates` block computes these dates from the time that the run is scheduled for, its [slot](/writing-workflows/runtime-variables#schedule-window). Every run of a slot gets the same dates: the scheduler's run, a run started with `--scheduled-at`, a retry, and a [backfill](/writing-workflows/backfill) run.

```yaml
working_dir: .
schedule: "0 2 * * *"
dates:
  target_day: -1d
steps:
  - id: load
    run: ./load.sh --date ${dates.target_day}
```

The run that is scheduled for 2026-11-10 02:00 loads `2026-11-09`, and so does its retry a week later.

## How Dates Are Derived

Each entry of `dates` starts from a time that belongs to the slot, shifts it, and formats the result:

```mermaid
flowchart LR
    prev["interval_start<br/>Nov 9 02:00"] -->|window| slot["scheduled_at<br/>Nov 10 02:00"]
    slot --> next["next_scheduled_at<br/>Nov 11 02:00"]
    slot -->|"shift -1d"| td["target_day<br/>2026-11-09"]
    slot -->|"shift [-1d, month_start]"| ms["month_start<br/>2026-11-01"]
```

An entry can start from:

| Starting point | Meaning |
| --- | --- |
| `scheduled_at` | The time at which the schedule starts the run. The default. |
| `interval_end` | The same as `scheduled_at` |
| `interval_start` | The previous scheduled time. The time from there to `scheduled_at` is the **window** of the slot. |
| `next_scheduled_at` | The next scheduled time |

## Example

```yaml
working_dir: .
schedule: "CRON_TZ=Asia/Tokyo 0 2 * * *"
calendar: weekdays

dates:
  target_day:     -1d
  target_compact: { from: target_day, format: date_compact }
  month_start:    [-1d, month_start]
  last_open_day:  -1bd
  window_start:   { from: interval_start, format: rfc3339 }
  window_days:    { each: 1d }
  loaded_at:      { format: "%Y/%m/%d %H:%M", timezone: UTC }

steps:
  - id: load
    run: ./load.sh --date ${dates.target_day} --since ${dates.window_start}
```

For the run of Tuesday 2026-11-10 at 02:00 in Tokyo:

| Entry | Value |
| --- | --- |
| `target_day` | `2026-11-09` |
| `target_compact` | `20261109` |
| `month_start` | `2026-11-01` |
| `last_open_day` | `2026-11-09`, the business day before the slot |
| `window_start` | `2026-11-09T02:00:00+09:00` |
| `window_days` | `["2026-11-09"]` |
| `loaded_at` | `2026/11/09 17:00`, the slot in UTC |

## Entries

An entry is a shift written as a string or a list, or an object:

| Field | Meaning | Default |
| --- | --- | --- |
| `from` | `scheduled_at`, `interval_start`, `interval_end`, `next_scheduled_at`, or another entry | `scheduled_at` |
| `shift` | One operation, or a list applied left to right | none |
| `format` | A named format or a strftime pattern | `date` |
| `timezone` | The zone for shifting and formatting | See [Time Zones](#time-zones) |
| `each` | The distance between the values of a [list](#lists), such as `1d`. The entry becomes a list. | none |

`target_day: -1d` means `{ shift: -1d }`. An entry `from` another entry starts from the shifted time of that entry. It also takes the time zone, unless it sets one, but not the format. The name of an entry matches `^[A-Za-z][A-Za-z0-9_]*$` and cannot be one of the four starting points.

## Shifts

| Operation | Meaning |
| --- | --- |
| `+N` or `-N` with `min` or `h` | Elapsed minutes or hours |
| `+N` or `-N` with `d`, `w`, `mo`, `y` | Calendar days, weeks, months, or years in the zone |
| `+N` or `-N` with `bd` | Business days of the slot's [calendar](/writing-workflows/business-calendars) |
| `hour_start`, `day_start`, `week_start`, `month_start`, `year_start` | The start of that unit; weeks start on Monday |
| `bd_or_next`, `bd_or_prev` | The same day when it is a business day, else the next or previous one |

- `N` is a whole number from 0 to 10000 and needs its sign.
- Day, week, and business-day shifts keep the time of day across a daylight saving change. A month shift into a shorter month ends on its last day: March 31 minus one month is the last day of February.
- `m` is rejected, because it could mean minutes or months: write `min` or `mo`.
- `[month_start, +1mo, -1d, bd_or_prev]` is the last business day of the month.

## Formats

| Format | Example |
| --- | --- |
| `date` | `2026-11-09` |
| `date_compact` | `20261109` |
| `datetime` | `2026-11-09 02:00:00` |
| `rfc3339` | `2026-11-09T02:00:00+09:00` |
| `unix` | `1794157200` |
| strftime pattern | `%Y/%m/%d` gives `2026/11/09` |

A pattern supports the common directives (`%Y`, `%m`, `%d`, `%H`, `%M`, `%S`, `%a`, `%b`, `%j`, `%u`, `%V`, `%z`, `%F`, `%T`, and more). An unknown directive fails `dagu validate`.

## Lists

`{ each: 1d }` lists every day of the window, from `interval_start` up to, but not including, `scheduled_at`, as a JSON array. The window of Monday's run of a weekday schedule starts on Friday, so its `window_days` is Friday, Saturday, and Sunday; `{ each: 1bd }` lists only Friday. This DAG starts one child run for each day with `parallel`:

```yaml
schedule: "0 2 * * MON-FRI"
dates:
  window_days: { each: 1d }
steps:
  - id: per_day
    action: dag.run
    with:
      dag: load-day
      params:
        DAY: ${ITEM}
    parallel: ${dates.window_days}
---
name: load-day
working_dir: .
params:
  - DAY: ""
steps:
  - id: load
    run: ./load.sh --date "${params.DAY}"
```

- An `each` under one day, such as `1h`, needs a `format`.
- `each` cannot be combined with `from`.
- A list holds at most 1,000 values, the `parallel` limit.

## Time Zones

Dagu shifts and formats an entry in the first of these time zones that is set:

1. The `timezone` of the entry
2. The time zone of the entry in its `from`
3. The time zone of the schedule that starts the run (`context.run.timezone`)
4. The server's `tz`
5. The local time zone of the host

## Business Days

`bd`, `bd_or_next`, and `bd_or_prev` use the [calendar](/writing-workflows/business-calendars) of the schedule entry that starts the run: the entry's own, or the DAG's. A sub-DAG uses its DAG's `calendar`. `dagu validate` fails when a business-day entry has no calendar to use.

## Use Dates in the DAG {#where-dates-resolve}

- **In fields:** `${dates.NAME}` works wherever `${params.NAME}` does, including `env`. The exceptions are fields that Dagu evaluates before the run has its dates: `consts`, `queue`, and the map form of `worker_selector`. `dagu validate` reports a `${dates.NAME}` that the DAG does not declare.
- **In scripts:** Dates are not environment variables. Pass one to a script through `env`.
- **In params:** A param can follow the slot with `eval: ${dates.target_day}`. That eval, and every `eval` after it, runs when the run starts. A caller's value overrides it, as for any param, without changing the date: `dagu start etl -- date=2026-11-01`.
- **In sub-DAGs:** A sub-DAG computes its own `dates` from the parent's slot.

A run computes its dates once, when it is created, and records them. A retry reads the recorded dates, even after the DAG or its calendar has changed.

## Runs That the Schedule Did Not Start

A run started by hand, from a webhook, or from a [watched folder](/writing-workflows/watched-folders) gets the **default slot**: the latest scheduled time at or before the run was created. A monthly load started on the 15th loads what its run of the 1st loaded.

In a DAG without a recurring schedule, `scheduled_at` is the minute the run was created. A date that needs a window (from `interval_start` or `next_scheduled_at`, or a list) is refused before the run is created, and `dagu validate` warns about it.

## Previewing Dates

| Where | What it shows |
| --- | --- |
| `dagu dry --scheduled-at 2026-11-09 etl.yaml` | The slot, its window, and the dates the real run records. Without `--scheduled-at`, the default slot. |
| `dagu calendar fires etl.yaml` | A `DATES` column beside each upcoming scheduled time |
| `dagu start`, `dagu enqueue` | The slot and dates of the run they create, on stderr |
| Run dialog | The slot, window, and dates, updated as **Scheduled at** or **Profile** changes. While a date cannot be computed, **Start** and **Enqueue** are disabled. |
| Run page | The slot and first date, such as `Nov 10 02:00, loads 2026-11-09`; every date on hover |
| `GET /api/v1/dags/{fileName}/slot-preview?scheduledAt=` | The slot, window, dates, and the value of each param whose `eval` is a single `${dates.NAME}`, without starting a run |
| DAG details API, MCP `dag` read | The dates each upcoming run gets (`upcomingRunDates` in MCP) |
