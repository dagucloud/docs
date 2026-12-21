---
description: Find runs of every workflow on the Executions page, open them, retry, reschedule, or delete them in bulk, and save filters as shared views.
---

# Executions

The **Executions** page lists the runs of every workflow, newest first. Use it to find a run, open it, and retry, reschedule, or delete several runs at once.

![The Executions page: the View menu and filters at the top, three failed runs selected with Retry selected, Reschedule selected, and Delete selected in the bar, the event-relay service card, and a list of succeeded, running, and failed runs](/executions-page.png)

Open it from **Executions** in the navigation, or at `/dag-runs`.

- **The list updates live** as runs start and finish.
- **It starts with today's runs.** The date filter defaults to **Quick** and **Today**. If a run is missing, widen the date range first.
- **Runs load 100 at a time.** More load as you scroll, or with **Load more**. **All runs are displayed.** marks the end.
- **The page follows the workspace selector** at the top of the navigation. See [Workspaces](/web-ui/workspaces).

## Filter Runs

| Filter | Shows | Applies |
| --- | --- | --- |
| **Filter by workflow name...** | Runs of workflows whose name contains the text, ignoring case. Names are suggested as you type. | On `Enter` or **Search** |
| **Filter by Run ID...** | Runs whose ID contains the text. IDs of the loaded runs are suggested. | On `Enter` or **Search** |
| Status, **All Statuses** by default | Runs in one status: **Not started**, **Running**, **Failed**, **Aborted**, **Succeeded**, **Queued**, **Partially succeeded**, **Waiting**, or **Rejected** | At once |
| Backfill, **All runs** by default | **All runs**, **Without backfills**, or **Backfill runs only**. See [Backfill Runs](#backfill-runs). | At once |
| **Filter by labels...** | Runs whose labels match every term. Pick a label from the list, or type a term such as `env=prod`, `region=us-*`, or `!env=dev` and press `Enter`. See [Label Filters](/writing-workflows/labels#filter-syntax). | At once |

A run's labels are the ones its workflow had when the run started, plus any added at start.

The URL holds the filters, so a copied link opens the same list. The browser tab also remembers them until it is closed.

### Dates

The date range selects runs by the time they were created. A retried run keeps its place under its original time.

| Mode | Choose | Range |
| --- | --- | --- |
| **Quick** | **Today**, **Yesterday**, **Last 7 days**, **Last 30 days**, **This week**, or **This month** | From midnight of the first day until now. **Yesterday** ends at midnight today, and **Last 7 days** starts at midnight seven days ago. |
| **Specific** | **Date**, **Month**, or **Year**, then the value | That whole day, month, or year |
| **Custom** | A start and an end date and time | Between the two. Press `Enter` or **Search** to apply. |

Days start at midnight in the server's time zone. The time columns of the list show its offset, such as `+09:00`.

### Backfill Runs

A [backfill](/writing-workflows/backfill) queues one run per missing slot. **Without backfills** hides those runs, and **Backfill runs only** shows nothing else.

**View runs** on a backfill's page opens this list with a bar that reads **Runs of backfill** and the backfill's ID. It lists that backfill's runs from its start on, and the filters and the **View** menu are hidden. The **X** on the bar returns to the whole list.

### Service DAGs

A [service DAG](/writing-workflows/services) starts a new run each time one ends, so its runs would fill the list. They are left out until a name, run ID, status, or label filter is set. The date and backfill filters do not count.

Meanwhile, **Service DAGs** above the list has a card for each service: its state, how long it has been up or when it restarts, why it keeps failing, and a bar of its recent runs. Select the card to open the service's workflow page, or the arrow on its right to list its latest 20 runs from the last 7 days.

When a filter lists service runs, a running service run with no failed step reads **Healthy**.

## List and Grouped Views

**List** and **Grouped** at the top right switch the layout. The browser remembers the choice.

### List

Each row is one run:

| Column | Shows |
| --- | --- |
| **Select** | The checkbox for [bulk actions](#act-on-several-runs) |
| **Workflow name** | The workflow, with the **View artifacts** button when the run has [artifacts](#view-artifacts) |
| **Run ID** | The run's ID |
| **Status** | The run's status. A failed run of a workflow with automatic retries also shows `1/3 auto retries` or `auto retries exhausted`. Hover to list the running, retrying, and failed steps. |
| **Trigger** | How the run started: **Scheduled**, **Manual**, **Webhook**, **Sub-DAG**, **Retry**, **Catch-up**, **File**, **Restart**, **Backfill**, or **A2A**, and the user who started it, when known |
| **Profile** | The [runtime profile](/web-ui/profiles), when a loaded run has one |
| **Scheduled At** | The schedule slot, when a loaded run has one |
| **Queued At**, **Started At** | Relative times. Hover for the exact time. |
| **Duration** | The run time. It counts up while the run runs or waits. |
| **Worker** | The worker that ran it, or `local` for a run on the server |

On screens narrower than 768 pixels, each run shows as a card.

### Grouped

**Grouped** has one row per workflow, sorted by name, with its number of loaded runs and a status: the status they all share, or **Mixed** with counts of running, failed, aborted, and queued runs. Select a row to list its runs, newest first. Each run has its checkbox, ID, times, duration, status, and artifacts button.

Grouped groups only the runs already loaded. Scroll down, or select **Load more**, to add older runs.

## Open a Run

Select a row to open the run on its [workflow page](/overview/web-ui#workflow-page), over the list. The panel shows the run's steps, logs, outputs, and controls.

| To | Do this |
| --- | --- |
| Show the previous or next run of the list | `Up` or `Down`, or **Previous** and **Next** at the top of the panel |
| Return to the list | `Esc`, the browser's Back button, or **Close** |
| Keep the workflow page as the page | **Open workflow** |
| Open the run in a new tab | `Ctrl` or `Cmd` + click the row |

In **List**, `Up` and `Down` also move the highlight between rows, and `Enter` opens the highlighted run. In **Grouped**, the panel steps through the runs of the groups that are open.

On screens narrower than 768 pixels, a click opens the workflow page directly.

### View Artifacts

A run with [artifacts](/writing-workflows/artifacts#view-and-download) has an archive button next to its workflow name, labeled **View artifacts**. It opens the run on its **Artifacts** tab, where you preview and download the files.

## Act on Several Runs

1. Select the checkbox of each run, or **Select all loaded** to select every run the list has loaded. The bar shows how many are selected, such as `3 of 13 selected`.
2. Select **Retry selected**, **Reschedule selected**, or **Delete selected**.
3. The dialog lists the selected runs. Select **Retry 3 Runs**, **Reschedule 3 Runs**, or **Delete 3 Runs** to confirm, or **Cancel**.
4. The dialog sends one request per run, in order, and shows each result as it arrives. It stays open until every request is done. Select **Close** to return to the list.

- **Select all loaded** selects only the loaded runs. Scroll or select **Load more** first to include older ones.
- **Succeeded** in the results means the server accepted the request. A retried or rescheduled run then runs, and the list shows how it ends.
- **Failed** shows the server's reason, such as `DAG run 035IGIiDTQMMplgw3MruIe is running; stop or dequeue it before deleting`. Runs whose request failed stay selected, so you can fix the cause and try again.
- **Clear selection** clears every checkbox. A run that leaves the list, because it was deleted or no longer matches the filters, leaves the selection too.

| Action | What it does | Runs it refuses |
| --- | --- | --- |
| **Retry selected** | Runs each run again under the same run ID. Steps that failed, were aborted, or were rejected run again with the steps after them, and succeeded steps keep their results. The run keeps its profile and its place in the list, and its trigger becomes **Retry**. | Running, queued, and waiting runs |
| **Reschedule selected** | Queues a new run for each, with a new run ID and the same parameters and profile. The results show each new run ID, and the new runs appear at the top of the list. | Runs of a [service DAG](/writing-workflows/services#one-run-at-a-time) while it has a run in progress. Reschedule also needs queues enabled; see [Queues](/server-admin/queues). |
| **Delete selected** | Removes each run for good: its record, every attempt, its logs, its artifacts, its sub-DAG runs, and related run data. | Running, queued, and waiting runs. Stop or dequeue them first. |

::: warning
A deleted run cannot be restored. The confirmation reads: **This permanently removes run records, logs, artifacts, and related run data.**
:::

### Use Original DAG File

The reschedule dialog has a **Use original DAG file** option. It decides which definition the new runs use:

- **Checked**, the default when every selected run's DAG file still exists: the DAG file as it is now, with any changes saved since the run.
- **Unchecked**: the YAML each run stored when it ran.
- When a selected run's DAG file was renamed or removed, the option is cleared and turned off, and every new run uses its stored YAML.

### Permissions for Bulk Actions

The bulk buttons show for everyone. The server checks each run against your role in the run's workspace. A refused run shows the reason in its result, such as `Insufficient permissions`.

| Action | Needs |
| --- | --- |
| **Retry selected**, **Reschedule selected** | The `operator` role or higher, and `permissions.run_dags` on |
| **Delete selected** | The `developer` role or higher, and `permissions.write_dags` on. A [read-only Git Sync server](/server-admin/git-sync#read-only-servers) refuses deletes. |

See [Roles](/server-admin/authentication/user-management#roles).

## Saved Views

A saved view stores a set of filters under a name. The **View** menu next to the page title lists them on the **Workflows**, **Executions**, and **Artifacts** pages, and each page has its own views. Everyone who can see the workspace scope shares them.

![The View menu open on the Executions page: All runs, three shared views with Failed runs today selected and Edited, Update and Reset changes, Save current filters as view, and Manage views. Two starred views sit at the top of the navigation.](/executions-view-menu.png)

| Page | A view saves |
| --- | --- |
| **Workflows** | The name filter, labels, **Active only**, and the sort order |
| **Executions** | The workflow name, run ID, status, backfill filter, labels, and dates |
| **Artifacts** | The workflow name, file name, and dates |

- **Quick** and **Specific** dates are saved as the choice, not as dates. A view saved with **Today** shows the current day each time it opens. **Custom** saves the exact dates.
- **List** or **Grouped** is not part of a view.

Boards that **New view** adds on **Overview** are a different kind of view. See [Custom Views](/web-ui/cockpit#custom-views).

### Open a View

Open the **View** menu and select a view under **Shared views**. The URL gets `?view=` and the view's ID, so a copied link opens the same view. **All runs** clears the view and resets the filters; on the other pages it reads **All workflows** or **All artifacts**.

The menu button shows:

- **The view's name**, with a star when the view is in the navigation.
- **Default** on the [default view](#set-the-default-view).
- **Edited** after you change a filter of the selected view.
- **Custom view** when the filters differ from the defaults and no view is selected.

Starred views appear at the top of the navigation, under **Search...**, for everyone. Select one to open its page with the view. Drag them to change their order, which your browser keeps.

### Save a View

1. Set the filters.
2. Open **View** and select **Save current filters as view…**. On **Workflows** and **Executions**, the save button next to the menu does the same.
3. Enter a **Name**, up to 80 characters. It must differ from the other views of the page, ignoring case.
4. Optionally select **Star and add to the sidebar for everyone** and **Make this the default view for everyone**.
5. Select **Save view**. The new view is selected.

### Change a View

After you change a filter of the selected view, the menu adds two items:

- **Update “*name*”** saves the current filters into the view. The save button next to the menu does the same.
- **Reset changes** restores the view's saved filters.

On **Workflows** and **Executions**, two more buttons next to the menu act on the selected view:

- **Rename view** gives it a new name. The view keeps its saved filters.
- **Delete view** asks first, then removes the view for everyone with access to its scope. Runs, workflows, and artifacts are not affected. The page then shows **All runs**, or **All workflows** on **Workflows**.

### Manage Views

**Manage views…** in the menu lists the views of the page:

| Control | Effect |
| --- | --- |
| Star | Adds the view to the navigation for everyone, or removes it |
| **Make default** | Makes the view the default for everyone. The button then reads **Default**; select it again to clear the default. |
| Trash | Deletes the view, after a confirmation |

### Set the Default View

Opening the page with no view or filters in the URL, such as from the navigation, applies the default view for everyone. One view per page and scope can be the default; making another view the default replaces it. **All runs** in the menu, or a link with `?view=all`, still shows the unfiltered list.

### Scope

A view belongs to the server it was saved on and to the workspace selection at the time: **All workspaces**, **Default workspace**, or one named workspace. The menu and the navigation show only the views of the current selection. After you switch workspaces, the page opens that scope's default view, or all runs.

A view of a named workspace is visible only to users with access to that workspace.

### Who Can Manage Views

Anyone who can see a view can open it. Saving, updating, renaming, starring, setting the default, and deleting need the `developer` role or higher:

- **For a view of a named workspace**, in that workspace.
- **For a view of All workspaces or Default workspace**, in all workspaces.

Without that role, the menu offers the views and **Reset changes** only, and the buttons next to it are hidden.

## Related

- [UI](/overview/web-ui)
- [Labels](/writing-workflows/labels)
- [Backfill](/writing-workflows/backfill)
- [Services](/writing-workflows/services)
- [Artifacts](/writing-workflows/artifacts)
- [User Management](/server-admin/authentication/user-management)
