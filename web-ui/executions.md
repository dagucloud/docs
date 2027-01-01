---
description: Find runs of every workflow on the Executions page, open them, retry, reschedule, or delete them in bulk, and save filters as shared views.
---

# Executions

The **Executions** page lists the runs of every workflow, newest first. Use it to find a run, open it, and retry, reschedule, or delete several runs at once.

![The Executions page: the View menu and filters at the top, three failed runs selected with Retry selected, Reschedule selected, and Delete selected in the bar, the event-relay service card, and a list of succeeded, running, and failed runs](/executions-page.png)

The list updates live, and shows the runs of the [namespace](/web-ui/namespaces#select-a-namespace) selected at the top of the navigation. It starts with **today's runs**: if a run is missing, widen the date range first.

## Find a Run

Type part of a workflow name or a run ID and press `Enter`. Status, labels, and dates apply at once.

- **Dates.** Pick a range such as **Last 7 days**, a specific day, month, or year, or a custom range. Runs are placed by the time they were created.
- **Labels.** Pick a label, or type a term such as `env=prod` or `!env=dev`. See [Label Filters](/writing-workflows/labels#filter-syntax).
- **Status.** Show only failed, running, waiting, or other runs.

The URL holds the filters, so a copied link opens the same list. **List** and **Grouped** at the top right switch between one row per run and one row per workflow.

Runs of a [service DAG](/writing-workflows/services) are hidden until you filter by name, run ID, status, or label, since a service restarts often. Instead, a card above the list shows each service's state and recent runs.

::: details Columns of the list
| Column | Shows |
| --- | --- |
| **Status** | The run's status. A failed run of a workflow with automatic retries also shows `1/3 auto retries` or `auto retries exhausted`. Hover to list the running, retrying, and failed steps. |
| **Trigger** | How the run started, such as **Scheduled**, **Manual**, **Webhook**, **Retry**, or **Backfill**, and the user who started it, when known |
| **Profile** | The [runtime profile](/web-ui/profiles), when the run has one |
| **Scheduled At** | The schedule slot, when the run has one |
| **Queued At**, **Started At**, **Duration** | Times of the run. Hover a time for the exact value. |
| **Worker** | The worker that ran it, or `local` for a run on the server |

The backfill filter hides or shows only the runs of a [backfill](/writing-workflows/backfill). **View runs** on a backfill's page opens this list with that backfill's runs only.
:::

## Open a Run

Select a row to open the run over the list, with its steps, logs, outputs, and controls. `Up` and `Down` show the previous or next run, and `Esc` returns to the list. `Ctrl` or `Cmd` + click opens the run in a new tab.

The **View logs** button next to the workflow name opens the **Log** tab of the run. A run with [artifacts](/writing-workflows/artifacts#view-and-download) also has a **View artifacts** button.

## Retry, Reschedule, or Delete Several Runs

1. Select the checkbox of each run, or **Select all loaded**.
2. Select **Retry selected**, **Reschedule selected**, or **Delete selected**, and confirm.
3. The dialog shows the result of each run. Runs that failed stay selected, so you can fix the cause and try again.

| Action | What it does | Refuses |
| --- | --- | --- |
| **Retry selected** | Runs each run again under the same run ID. Failed steps and the steps after them run again; succeeded steps keep their results. | Running, queued, and waiting runs |
| **Reschedule selected** | Queues a new run of each, with the same parameters. By default the new run uses the DAG file as it is now; clear **Use original DAG file** to use the YAML of the old run. | A [service DAG](/writing-workflows/services#one-run-at-a-time) with a run in progress |
| **Delete selected** | Removes each run for good, with its logs, artifacts, and sub-DAG runs | Running, queued, and waiting runs |

::: warning
A deleted run cannot be restored.
:::

Retry and Reschedule need the `operator` role, and Delete the `developer` role, in the run's namespace. See [Roles](/server-admin/authentication/user-management#roles).

## Saved Views

A saved view stores the filters under a name, for everyone who can see the namespace. The **Workflows** and **Artifacts** pages have their own views.

![The View menu open on the Executions page: All runs, three shared views with Failed runs today selected and Edited, Update and Reset changes, Save current filters as view, and Manage views. Two starred views sit at the top of the navigation.](/executions-view-menu.png)

- **Save one.** Set the filters, open **View**, and select **Save current filters as view…**.
- **Star it** to add it to the top of the navigation for everyone.
- **Make it the default** to apply it when anyone opens the page.
- **Change it.** After you change a filter, the menu offers **Update** to save the change, or **Reset changes**.

A view saved with **Today** shows the current day each time it opens. Saving, starring, and deleting views need the `developer` role. **Manage views…** in the menu lists, stars, and deletes the views of the page.

## Related

- [Labels](/writing-workflows/labels)
- [Backfill](/writing-workflows/backfill)
- [Services](/writing-workflows/services)
- [Artifacts](/writing-workflows/artifacts)
