---
description: Cockpit is a day-by-day board of workflow runs by status. Open runs over the board, start workflows from a template, and save views of your own.
---

# Cockpit

Cockpit is a board of workflow runs, one row per day and one column per status. Use it to see what runs now, what waits for a person, and what failed. Open it from the **Cockpit** tab of **Overview**, or at `/cockpit`.

![Cockpit board with Queued, Running, Review, Done, and Failed columns for each day](/cockpit.png)

To see runs, failures, and alerts across several servers, connect them to [Dagu Cloud](/overview/console-monitoring).

## Columns

| Column | Run statuses |
| --- | --- |
| **Queued** | Queued, not started |
| **Running** | Running |
| **Review** | Waiting for a person: an [approval](/writing-workflows/approval) or a [human task](/writing-workflows/human-tasks), or a step [on hold](/web-ui/hold-a-step). Open the run to decide it. |
| **Done** | Succeeded, partially succeeded |
| **Failed** | Failed, aborted, rejected |

A card shows the workflow name, status, duration, the scheduled time of a scheduled run, and the first 60 characters of its parameters. A card with artifacts has a **View artifacts** button.

Today's and yesterday's rows update live. Scroll down, or select **Load older day**, to load earlier days.

## Open a Run

A click on a card opens the run's [workflow page](/overview/web-ui#workflow-page) over the board, on the **Artifacts** tab when the run has artifacts. It has the run's steps, logs, outputs, and controls.

| To | Do this |
| --- | --- |
| Return to the board | **Escape**, the browser's Back button, or the close button |
| Keep the workflow page as the page | **Open workflow** |
| Open the run in a new tab | `Cmd` or `Ctrl` + click the card |

On screens narrower than 768 pixels, a click opens the workflow page directly.

## Start a Workflow

1. Select **Select template...** above the board. Search by name, or filter by label.
2. Select a workflow. Its workflow page opens over the board.
3. Select **Start**, fill in the parameters, then select **Start** or **Enqueue**.

The template list follows the workspace selector, and the run gets that workspace.

## Custom Views

Users with write access can add boards of their own. Select **New view** on **Overview** and set:

| Field | Effect |
| --- | --- |
| **Name** | The tab's title |
| **Workspace** | One workspace, or **All workspaces** |
| **Labels**, **DAG name filter** | Which workflows' runs appear |
| **Interval (days per row)** | How many days each row covers |
| **Columns** | Which columns show, and in what order |
| **Pin to sidebar** | Adds the view to the navigation |

Each view opens as its own tab on **Overview**. A view's board includes service DAG runs.

## Workspaces

The board follows the workspace selector at the top of the navigation:

| Selection | Runs shown |
| --- | --- |
| **All workspaces** | Every workspace you can access |
| **Default workspace** | Workflows without a workspace label |
| A named workspace | That workspace only |

See [Workspaces](/web-ui/workspaces).

## Service DAGs

A [service DAG](/writing-workflows/services) is a workflow that Dagu keeps running: a new run starts after each one ends. Its runs stay off the board, except in **Review**. A **Service DAGs** strip above the board has one card per service, with its state, its next restart, and why it keeps failing.

## Related

- [UI Overview](/overview/web-ui)
- [Workspaces](/web-ui/workspaces)
- [Workflow Page](/overview/web-ui#workflow-page)
