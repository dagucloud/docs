---
description: Run schedules on business days only, or on chosen business days of each month, using shared calendar files that list holidays once for every DAG.
---

# Business Calendars

A business calendar lists the days on which a schedule may start runs. Name one on a start schedule to run on business days only, or add `business_days` to run on chosen business days of each month, such as the third or the last. One calendar holds the holidays for every DAG that names it.

```mermaid
flowchart LR
    cron[Cron time] --> bd{Business day?}
    bd -->|yes| nth{Kept by<br/>business_days?}
    nth -->|yes| fire[Run starts]
    bd -->|no| drop[Dropped]
    nth -->|no| drop
```

Without `business_days`, every business day is kept. A dropped run is never moved to another day.

## Quick Start {#quick-start}

In the UI, open **Calendars** in the **Configure** section of the sidebar, select **New calendar**, and name it `jp-banking`. You can also create the file `jp-banking.yaml` in the [calendars directory](#calendar-files). Enter the holidays:

```yaml
description: Japanese bank business days
holidays:
  - 2027-01-01
  - date: 2027-01-11
    name: Coming of Age Day
through: 2027-12-31
```

Name it on the schedule of a DAG, here `payroll.yaml`:

<!-- dagu-example: no-validate; this workflow requires the jp-banking calendar file shown above -->
```yaml
working_dir: .
calendar: jp-banking
schedule:
  - "CRON_TZ=Asia/Tokyo 0 18 * * *"          # every business day at 18:00
  - expression: "CRON_TZ=Asia/Tokyo 0 23 * * *"
    business_days: [3, -1]                    # 3rd and last business day
steps:
  - id: close_books
    run: ./close-books.sh
```

Check when the runs will start. In the UI, the **Cron** launcher on the workflow canvas lists them. On the command line:

```bash
dagu calendar fires payroll.yaml --from 2026-12-31T00:00:00+09:00 --count 9
```

```text
TIME                         SCHEDULE                       NOTE
Thu 2026-12-31 18:00 +09:00  CRON_TZ=Asia/Tokyo 0 18 * * *
Thu 2026-12-31 23:00 +09:00  CRON_TZ=Asia/Tokyo 0 23 * * *  last business day
Mon 2027-01-04 18:00 +09:00  CRON_TZ=Asia/Tokyo 0 18 * * *  skips Fri 2027-01-01
Tue 2027-01-05 18:00 +09:00  CRON_TZ=Asia/Tokyo 0 18 * * *
Wed 2027-01-06 18:00 +09:00  CRON_TZ=Asia/Tokyo 0 18 * * *
Wed 2027-01-06 23:00 +09:00  CRON_TZ=Asia/Tokyo 0 23 * * *  3rd business day
Thu 2027-01-07 18:00 +09:00  CRON_TZ=Asia/Tokyo 0 18 * * *
Fri 2027-01-08 18:00 +09:00  CRON_TZ=Asia/Tokyo 0 18 * * *
Tue 2027-01-12 18:00 +09:00  CRON_TZ=Asia/Tokyo 0 18 * * *  skips Mon 2027-01-11 (Coming of Age Day)
```

## Calendar Files {#calendar-files}

A calendar is a YAML file named `<name>.yaml` in `paths.calendars_dir`. The directory defaults to `$DAGU_HOME/calendars` when `DAGU_HOME` is set, and to `~/.config/dagu/calendars` otherwise; `DAGU_CALENDARS_DIR` also sets it. A name uses letters, digits, `-`, and `_`.

```yaml
description: Japanese bank business days
weekdays: [MON, TUE, WED, THU, FRI]
holidays:
  - 2027-01-01
  - date: 2027-01-11
    name: Coming of Age Day
  - from: 2027-12-31
    to: 2028-01-03
    name: Year-end closure
extra_business_days:
  - 2027-10-09
include: [jp-national]
through: 2027-12-31
```

| Key | Meaning |
| --- | --- |
| `description` | Text shown in listings |
| `weekdays` | Weekdays that are business days unless they are holidays. Default `MON` to `FRI`. |
| `holidays` | Dates that are not business days: `YYYY-MM-DD`, `{date, name}`, or an inclusive range `{from, to, name}` of at most 366 days |
| `extra_business_days` | Dates that are business days whatever their weekday, even when they are also holidays |
| `include` | Calendars whose holidays this calendar adds. Only holidays are added. |
| `through` | The last date the holidays are maintained for |

A date is a business day when it is an extra business day, or when it is not a holiday and its weekday is in `weekdays`.

- **Built-in `weekdays`.** Monday to Friday with no holidays, without a file. The names `weekdays` and `none` are reserved.
- **Shared holidays.** `jp-banking` can `include: [jp-national]` and list only the bank holidays on top. A missing include or a cycle makes the calendar invalid.
- **Schema.** Editors that read YAML schemas can use `/assets/calendar.schema.json` for completion. `dagu schema calendar` prints it.

### Keep Holidays Current {#keep-holidays-current}

`through` records how far ahead the holidays are listed, so that Dagu can remind you to add more. It does not limit the calendar: after this date, every one of its `weekdays` is a business day unless you have listed it as a holiday. From 30 days before `through`, loading a DAG that uses the calendar warns with the calendar's name and date, and the Calendars page marks it **Holidays run out**.

## Schedule Keys {#schedule-keys}

A start schedule entry in object form accepts two more keys:

| Key | Meaning |
| --- | --- |
| `calendar` | The calendar whose business days the entry runs on, or `none` |
| `business_days` | Integers from 1 to 23 or -23 to -1: the business days of the month to keep. `1` is the first, `-1` the last. |

A DAG-level `calendar` applies to every start schedule entry that names none, plain strings included. A [base config](/server-admin/base-config) may set it for every DAG of its namespace.

```yaml
calendar: weekdays
schedule:
  - "0 9 * * *"                  # weekdays at 09:00
  - expression: "0 18 * * *"
    business_days: [-1]          # last weekday of the month at 18:00
  - expression: "0 3 * * *"
    calendar: none               # every day at 03:00
steps:
  - id: report
    run: echo scheduled
```

- `business_days` needs a calendar, and the expression's day-of-month and day-of-week fields must be `*`, so `@every` and `@monthly` cannot use it.
- One-off (`at`) entries and stop or restart schedules take neither key.

## Manage Calendars in the UI {#manage-calendars-in-the-web-ui}

![Calendar page: the YAML editor beside a year view with holidays and an extra business day marked in December](/calendars-year-view.png)

The list on the **Calendars** page shows each calendar's description, **Holidays through**, and the workflows that use it, directly or through includes. A calendar that does not load is marked **Invalid**, and one near its `through` date **Holidays run out**.

1. Select a calendar, or **New calendar** to start from a template: Monday to Friday, no holidays, through the end of the year.
2. Edit the YAML. The editor completes keys and calendar names under `include`, and marks each problem on its line.
3. Check the year view beside it. Business days, holidays, and extra business days have their own colors, dates that your edit changes have a ring, and a summary such as `1 date changes · weekdays +Sat · used by 3 DAGs` shows the effect.
4. Select **Save**. Content with problems is not saved.

The page also lists the workflows that use the calendar and the calendars it includes or is included by.

- A calendar cannot be deleted while a start schedule uses it, directly or through an include, or while another calendar includes it.
- The built-in `weekdays` is read-only.
- Creating, saving, and deleting need `permissions.write_dags` and, where roles apply, the developer role or above. Calendars serve every namespace, so the user's server-wide role decides.

## Preview and Check {#preview-and-check}

| Where | What it shows |
| --- | --- |
| **Cron** launcher on the workflow canvas | The next runs as you edit, with why each was placed: `business day 3 of the month`, `last business day of the month`, `extra business day`, or the holidays it skipped |
| `dagu calendar fires <DAG> [--from <time>] [--count <n>]` | The next runs, ten by default, with the same notes. `--from` sets only where the list starts. |
| `dagu calendar check [<file>]` | Problems in every calendar of `paths.calendars_dir`, or in one file with the includes beside it, each with its `[line:column]`. Exits non-zero on any problem. |
| `dagu validate <DAG>` | Whether the DAG's schedules find their calendars |
| DAG details API | The same upcoming runs as `upcomingRuns` |

## How Dagu Applies a Calendar {#how-fire-times-are-chosen}

- **Time zone:** The date of a run is read in the time zone of the expression's `TZ=` or `CRON_TZ=` prefix, or else in `core.tz`.
- **Where it applies:** The scheduler, catch-up, [backfill](/writing-workflows/backfill), `dagu ls -n`, `dagu calendar fires`, and the upcoming runs in the UI all use the calendar in the same way.
- **After an edit:** When a calendar file changes, the scheduler reloads the DAGs that use it, so the next run follows the new holidays.
- **If a calendar cannot be loaded:** The scheduler starts no run of a DAG whose schedule uses it, until the calendar is valid again.
- **If no day matches:** A schedule that cannot start a run within five years, such as a Saturday expression on `weekdays`, warns when the DAG loads.

## REST API {#rest-api}

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/calendars` | List calendars. `includeUsage=true` adds expiry warnings, includes, and DAG counts. |
| `POST /api/v1/calendars` | Create a calendar from the template or given content |
| `GET /api/v1/calendars/{name}` | Content, problems, and dependents |
| `PUT /api/v1/calendars/{name}` | Replace the content. Content with problems is not saved and its problems are returned. |
| `DELETE /api/v1/calendars/{name}` | Delete a calendar nothing uses; `409` otherwise |
| `POST /api/v1/calendars/{name}/preview` | Apply unsaved content to a year and mark the dates that differ |

Writes need the same permissions as in the UI. Usage counts and dependents list only DAGs in namespaces the caller can see.

## Git Sync {#git-sync}

The [Git Sync](/server-admin/git-sync) of the default namespace syncs each `calendars/<name>.yaml` in the repository with `paths.calendars_dir`, so calendars are reviewed and promoted with the DAGs that use them. The Git Sync of any other namespace brings no calendars. With `push_enabled: false`, calendar changes in the UI and API are refused, as DAG changes are.

## Errors {#errors}

Loading a DAG fails when:

- a start schedule names a calendar that is neither built in nor a file; the message lists the available ones
- `business_days` is set without a calendar after the DAG default applies, or with a day-of-month or day-of-week field other than `*`
- a `business_days` value is 0, outside -23 to 23, or listed twice
- a one-off (`at`) entry, or a stop or restart schedule, sets `calendar` or `business_days`

A calendar file fails to load on an unknown key, a malformed or nonexistent date, a range that ends before it starts or exceeds 366 days, an empty `weekdays` list, an unknown weekday, an include cycle, or a missing include.

## Related Pages {#related-pages}

- [Scheduling](/writing-workflows/scheduling)
- [Schedule Dates](/writing-workflows/schedule-dates#business-days)
- [Backfill](/writing-workflows/backfill)
- [CLI Reference](/getting-started/cli#calendar)
