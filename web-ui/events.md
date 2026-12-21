---
description: Follow every run's status changes on the Events page, and see who changed or ran what on its Audit Logs tab.
---

# Events and Audit Logs

**Monitor** > **Events** answers two questions:

- **Events:** what happened to runs, such as which runs failed today or which wait for approval.
- **Audit Logs:** who did what, such as who edited a workflow, who started a run, or which MCP tools an agent called.

Both need the `manager` or `admin` role for all workspaces. Audit logs also need a Team or Pro license, or a [trial](/overview/self-host-license#trial).

## Events

Each row is one status change of a run, newest first, from every workflow on the server:

![The Events page: filters for outcome, workflow name, run ID, attempt ID, and date range above the event feed. The newest rows show payout-release Rejected, search-reindex Aborted, payout-release Waiting, invoice-sync Failed, weekly-report Partially succeeded, and nightly-etl Succeeded.](/events-page.png)

- **To find failures,** set **Outcome** to **Failed** and select **Search**. Other outcomes include **Waiting** for a step that waits for a person, and **Aborted** for a stopped run.
- **To see one run's history,** enter its run ID. Each retry or resume of the run is a new attempt under the same run ID.
- **To open a run,** select **Open run**. **View raw** shows the event's JSON, with each step's status at that moment.

The feed refreshes every 5 seconds while **Live** is on. The workflow name filter matches exact names only.

The event store keeps today and the previous day by default, so **Last 7 days** usually shows less. Raise `event_store.retention_days` to keep more; see [Event Store](/server-admin/server#event-store).

## Audit Logs

Open **Events**, then the **Audit Logs** tab. Each row is one action: who, when, from where, and its result.

- **Quick filters** cover the common searches: **MCP** for agent activity, **REST** for actions in the UI and the API, and **Failed** and **Denied** for sign-ins and requests that failed or were refused.
- **Filters** narrows by category, action, workspace, credential, or resource. Text filters match exact values, such as `dag_update`.
- **Select a row** to see every field of the entry, and **Copy JSON** to copy it.

To see everything one request did, such as an agent's MCP call and the run it started, copy its correlation ID into the **Correlation ID** filter. See [MCP Auditability](/mcp/auditability).

The page does not refresh on its own: select the refresh button to load new entries. Entries are kept for 7 days by default; see [Audit Logging](/server-admin/server#audit-logging).

::: details What is recorded
| Category | Records |
| --- | --- |
| `user` | Sign-ins, failed sign-ins, sign-outs, password changes, and changes to users |
| `dag` | Workflows created, edited, renamed, or deleted; runs started, retried, stopped, or deleted; approvals, human tasks, and backfills |
| `api_key` | API keys and service accounts |
| `webhook` | Webhooks and their tokens and settings |
| `notification` | Notification channels, routes, and test messages |
| `git_sync` | Pulls, publishes, deletes, and setting changes |
| `doc` | Wiki pages |
| `mcp` | MCP tool calls, resource reads, and refused MCP requests |
| `secret` | Secret refs and profiles, and values read with `dagu secret resolve` |
| `connection` | Connections and OAuth apps |
| `workspace` | Workspaces |
| `terminal` | Terminal sessions, and each command entered |
| `system` | Server and license settings, nodes, workers, skills, saved views, upgrades, and refused credentials |

Actions in the UI go through the REST API, so they are recorded with source `rest`, as a script's calls are. The server records them only while its license includes audit logs.
:::

## Related

- [Event Store](/server-admin/server#event-store) and [Audit Logging](/server-admin/server#audit-logging): settings
- [MCP Auditability](/mcp/auditability): MCP entries and their fields
- [Notifications](/web-ui/notifications): alerts on run outcomes
- [Roles](/server-admin/authentication/#roles)
