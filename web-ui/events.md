---
description: Follow every run's status changes on the Events page, and see who changed or ran what on its Audit Logs tab.
---

# Events and Audit Logs

The **Events** page lists every status change of every run on the server, such as a run that failed or a run that waits for approval. Its **Audit Logs** tab lists who did what: sign-ins, changes, started runs, MCP tool calls, and terminal commands.

Open **Monitor** > **Events** in the navigation:

![The Events page: filters for outcome, workflow name, run ID, attempt ID, and date range above the event feed. The newest rows show payout-release Rejected, search-reindex Aborted, payout-release Waiting, invoice-sync Failed, weekly-report Partially succeeded, and nightly-etl Succeeded.](/events-page.png)

## Permissions

| Page | Needs |
| --- | --- |
| **Events** | The `manager` or `admin` role for all workspaces |
| **Audit Logs** | The same role, and a license that includes audit logs |

A role granted only in selected workspaces is not enough. See [Roles](/server-admin/authentication/#roles) and [Workspace Access](/server-admin/authentication/user-management#workspace-access). In `basic` and `none` auth modes, everyone who can open the UI can open both pages.

## Events

### What Each Event Means

Each row is one change in a run's status. A run writes at least two: **Running** when it starts, then its outcome.

| Outcome | Written when |
| --- | --- |
| **Queued** | The run enters a queue, for example when it is enqueued or resumes after approval |
| **Running** | An attempt of the run starts |
| **Waiting** | A step waits for a person, through an [approval](/writing-workflows/approval) or a [human task](/writing-workflows/human-tasks) |
| **Succeeded** | The run finished successfully |
| **Partially succeeded** | A step failed, [`continue_on`](/writing-workflows/continue-on) let the run go on, and the run finished |
| **Failed** | The run failed |
| **Aborted** | The run was stopped |
| **Rejected** | A reviewer rejected a waiting step |

A run keeps its run ID for its whole life. Each start of it is an attempt with its own attempt ID: the first start, each retry, and each resume after approval. Filter by **Run ID** to see every attempt of a run.

### Filter Events

1. Set any of the filters below.
2. Select **Search**, or press Enter in a text field. A filter takes effect only then.
3. To reset every filter, select **Clear**. The feed then shows all events of the last 7 days.

| Filter | Shows |
| --- | --- |
| **Outcome** | One outcome, or **All outcomes** |
| **Filter by workflow name** | One workflow. Enter its exact name, such as `invoice-sync`; part of a name matches nothing. |
| **Run ID** | Every event of one run, across its attempts |
| **Attempt ID** | The events of one attempt |
| Date range | Events that occurred in the range. **Last 7 days** by default. |

The date range has three modes:

| Mode | Choose |
| --- | --- |
| **Quick** | **Today**, **Yesterday**, **Last 7 days**, **Last 30 days**, **This week**, or **This month** |
| **Specific** | **Date**, **Month**, or **Year**, then the day, month, or year |
| **Custom** | A **From** and a **To** date and time |

Dates and times are in the server's [time zone](/server-admin/server#timezone). The **From** and **To** labels show its UTC offset, such as `From (+09:00)`.

The URL holds the filters you searched with, so a copied link opens the same view. The browser tab also keeps them while you visit other pages.

### Follow New Events

- **Live** reloads the newest 50 events every 5 seconds, and the line under the title says **Refreshing every 5 seconds**. Select **Live** to pause; the button then shows **Paused**. Select it again to resume.
- **Load more**, at the bottom of the feed, adds the next 50 older events. It shows while **More events available** is at the top right of the feed; **End of feed** means every matching event is loaded.
- **Loading older events pauses Live.** It stays paused until you select the refresh button next to **Live**, or search with other filters. Both reload the newest 50 events and turn **Live** back on.

The feed lists events in the order the event store committed them, newest first. A run's events reach the store within a second or two, so two rows close in time can appear out of order.

### Inspect an Event

| Column | Shows |
| --- | --- |
| **Occurred** | When the status changed |
| **Outcome** | The new status |
| **Workflow** | The workflow name |
| **Run ID**, **Attempt** | The run and its attempt |
| **Source** | The Dagu process that wrote the event, and below it the host name and process ID. `cli` is a `dagu` command process, such as the one that runs the workflow. Others are `server`, `scheduler`, and `coordinator`. |

- **Open run**, the workflow name, or the run ID opens the workflow's page with that run selected.
- **View raw** opens **Raw Event**, the full JSON of the event. Its `data.dag_run_status` holds the run's status at that moment, including each step's status, error, and log file paths.

### Where Events Come From

The event store, on by default, keeps the events. Its settings are in [Event Store](/server-admin/server#event-store).

- **It keeps events for a short time.** By default it keeps today and the previous day, so **Last 7 days** usually shows less than a week. Raise `event_store.retention_days` to keep more.
- **When it is off,** the page shows **Event logging is not configured**.
- **This page lists only run events.** The store also records when a connection needs attention or is restored. Those events are not listed here.
- **With a remote node selected** in the navigation, the page lists that node's events. See [Remote Nodes](/server-admin/remote-nodes).

The same events are available from `GET /api/v1/event-logs`. See [REST API](/web-ui/api).

## Audit Logs

Open **Events**, then the **Audit Logs** tab. The page lists audit entries newest first, 50 per page.

| Column | Shows |
| --- | --- |
| **Timestamp** | When it happened, in the server's time zone |
| **Event** | The category, such as `dag`, and the action, such as `dag_update` |
| **Actor** | The username, and below it the workspace when the action was in one |
| **Source** | Where the request came from, and below it the surface that accepted it when the two differ |
| **Result** | `succeeded`, `failed`, `denied`, `started`, or `received`. Most changes made in the UI or the REST API have no result. |
| **Summary** | A short form of the details, such as the command for a terminal entry, or the tool and result for an MCP entry |

When more than 50 entries match, **Previous** and **Next** at the bottom move between pages. The page does not reload on its own: select the refresh button at the top right to load new entries.

### What Is Recorded

| Category | Category value | Records |
| --- | --- | --- |
| **User** | `user` | Sign-ins, failed sign-ins, sign-outs, password changes, and changes to users |
| **DAG** | `dag` | Workflows created, edited, renamed, or deleted; runs started, enqueued, retried, stopped, or deleted; approvals, human tasks, and backfills |
| **API Key** | `api_key` | API keys and service accounts, and requests refused for an API key |
| **Webhook** | `webhook` | Webhooks, their tokens, HMAC settings, and public URLs |
| **Notification** | `notification` | Notification channels, routes, and settings, and test messages |
| **Git Sync** | `git_sync` | Pulls, publishes, deletes, and setting changes |
| **Wiki** | `doc` | Wiki pages created, updated, renamed, or deleted |
| **MCP** | `mcp` | MCP tool calls, resource reads, subscriptions, and refused MCP requests |
| **Secret** | `secret` | Secret refs and profiles: created, rotated, enabled, disabled, or deleted, and values read with `dagu secret resolve` |
| **Connection** | `connection` | Connections and OAuth apps. The filter offers it only while connections are on. |
| **Workspace** | `workspace` | Workspaces created, changed, or deleted |
| **Terminal** | `terminal` | Terminal sessions, and each command entered |
| **System** | `system` | Server and license settings, remote access, nodes, workers, skills, saved views, upgrades, requests refused for missing or invalid credentials, and audit cleanup |

Entries for incident routing (`incident`) and remote nodes (`remote_node`) appear under **All Categories**; the filter does not list them.

Actions in the UI go through the REST API, so their source is `rest` and their surface `rest_api`, the same as a script that calls the API.

The server records UI, REST API, MCP, and terminal activity only while its license includes audit logs. Activity from before the license is not in the log.

### Find an Entry

The quick filters above the table cover the common searches:

| Quick filter | Shows |
| --- | --- |
| **All** | Every entry |
| **MCP** | MCP activity: category, source, and surface **MCP** |
| **REST** | Activity in the UI and the REST API: source **REST** and surface **REST API** |
| **Failed** | Entries with result **Failed**, such as failed sign-ins and failed MCP calls |
| **Denied** | Entries with result **Denied**: requests refused for missing or invalid credentials or an API key's surface, and MCP calls refused by role or workspace access |

Select **Filters** for more. The button shows how many filters are set beyond the quick filter.

| Filter | Matches |
| --- | --- |
| **Category** | One category from [What Is Recorded](#what-is-recorded) |
| **Source** | **REST** or **MCP** |
| **Surface** | **REST API** or **MCP** |
| **Result** | **Succeeded**, **Failed**, **Denied**, **Started**, or **Received** |
| **Action** | One action, such as `dag_update` or `login_failed` |
| **Workspace** | One workspace name |
| **Credential ID** | One credential, such as an API key, by its ID |
| **Correlation ID** | One request and everything it caused |
| **Resource ID** | One resource, such as a workflow name |
| **MCP tool** | One MCP tool, such as `dagu_execute` |

- **Text filters match exact values.** `dag` in **Action** matches nothing; enter `dag_update`. They apply when you stop typing.
- **Choosing a quick filter replaces the filters** in **Filters**, and **Clear all** resets them.
- **The date range** has the same **Quick**, **Specific**, and **Custom** modes as **Events**, and starts at **Last 7 days**. **Quick** and **Specific** apply at once; **Custom** applies with **Apply** or Enter.
- **To filter by user or IP address,** use the API: `GET /api/v1/audit` takes `userId` and `ipAddress`. [MCP Auditability](/mcp/auditability#find-mcp-activity) lists all its parameters.

### Read an Entry

Select a row to open the **Audit entry** panel. Its header shows the result and the action.

- **Details** groups the fields: **Event** (audit ID, timestamp, category, action, result, source, surface), **Identity & Access** (username, user ID, workspace, IP address, credential type, credential ID), and **Resource & Trace** (resource type, resource ID, MCP tool, correlation ID). The **Details** section below them holds everything else the entry recorded, such as the request ID and the API key's name.
- **Raw JSON** shows the whole entry as JSON.
- **Copy JSON** copies the whole entry. The button shows **Copied** for a moment.

To see everything one request did, such as an agent's MCP call and the run it started, copy its correlation ID into the **Correlation ID** filter. See [MCP Auditability](/mcp/auditability).

### Without a License

Audit logs need a Team or Pro license, or a [trial](/overview/self-host-license#trial). See [Self-Host License](/overview/self-host-license).

Without one, a lock marks the **Audit Logs** tab, and the tab shows **Audit logs** with a short description instead of entries. Admins see buttons to start a trial or view plans, and **Activate a key**, which opens **License key** in **Settings**. Managers see **Ask your administrator to manage the license and available features.**

### Retention and Storage

Entries are kept for 7 days by default. To change how long, or to turn audit logging off, see [Audit Logging](/server-admin/server#audit-logging), which also covers where the files live and how secrets are masked. To keep a copy off the server, see [Audit Logs in Dagu Console](/overview/console-audit-logs).

## Related

- [Event Store](/server-admin/server#event-store) and [Audit Logging](/server-admin/server#audit-logging): settings
- [MCP Auditability](/mcp/auditability): MCP entries and their fields
- [Notifications](/web-ui/notifications): alerts on run outcomes
- [Roles](/server-admin/authentication/#roles)
