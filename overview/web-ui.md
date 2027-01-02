---
description: A tour of the UI, in a browser or in Dagu Desktop. The workflow page where you edit, start, and debug workflows, the Overview, the other pages in the navigation, and the server settings for the UI.
---

# UI {#web-ui}

The UI is where you edit workflows, start and follow runs, read logs, and answer approvals. `dagu start-all` serves it to your browser, and [Dagu Desktop](/getting-started/installation/desktop) shows the same UI in its own window.

![The Overview page: run counts, runs that need attention, runs over time, runs in progress, and the runs up next](/dashboard.png)

## Open the UI {#start-the-ui}

- **In a browser:** start the server, then open <http://localhost:8080>. On the first visit, the UI asks you to create the admin account.
- **In Dagu Desktop:** open the app. It starts Dagu in the background and opens the UI signed in.

```bash
dagu start-all
```

The server listens on `127.0.0.1:8080` by default. To reach it from other hosts, bind another address, and serve it over [TLS](/server-admin/authentication/tls):

```bash
dagu start-all --host 0.0.0.0 --port 9000
```

## Workflow Page {#workflow-page}

Open a workflow from **Workflows** to edit it and follow its runs:

![A workflow page: the workflow bar at the top, the step graph on the canvas, and the run panel below](/workflow-page.png)

1. **Workflow bar** at the top: the name, the selected run and its actions, and **Start**.
2. **Canvas**: the steps as a graph, each marked with its state in the selected run.
3. **Activity** at the bottom: recent runs, the steps of the selected run, and their logs.

The page shows the latest run until you select another one. The URL records the selected run and step, so a copied link opens the same view.

### Start a Run {#start-and-control-runs}

Click **Start**, set the parameters and an optional runtime profile, and start the run now or enqueue it.

![The start dialog with parameters and a runtime profile](/runtime-profile-start-dialog.png)

The icons next to the run chip stop, retry, or reschedule the selected run. **Run details** shows its parameters and timing, and for a queued run, why it has not started.

### Edit the Workflow

Users with write access edit on the canvas or in the **YAML** tab:

![The canvas beside the YAML tab](/workflow-editor.png)

- **Add a step** with `N` or the **+** after a step, and drag from one step to another to add a dependency.
- **YAML** shows the whole file, with validation and completion.
- **Cron** on the canvas builds a schedule from a form, and previews the next runs.
- **Save** shows your changes before it writes the file.

### Follow a Run {#activity-panel}

Click a step on the canvas to see its status, error, and log. The same panel retries a failed step, also while the run goes on, and holds a step that has not started. See [Fix a Failed Run](/web-ui/fix-a-failed-run) and [Hold a Step](/web-ui/hold-a-step). **Activity** at the bottom has the tabs of the selected run:

| Tab | Shows |
| --- | --- |
| **Log** | The selected step's log. A failed step opens on its stderr. With no step selected, **Scheduler log** shows the log of the run, and **Command output** the last lines of a step or [of each node](/writing-workflows/node-targeting#node-output). |
| **History** | Each step's status across recent runs |
| **Outputs** | Values that the steps published |
| **Actions** | Approvals and [human tasks](/writing-workflows/human-tasks) that wait for input |
| **Artifacts** | Files the run produced. See [Artifacts](/writing-workflows/artifacts). |

Other tabs, such as **Timeline**, **Definition**, and **Chat**, appear when the run has something to show.

![The Log tab of a failed step](/workflow-logs.png)

When a run waits for input, the canvas shows **Open actions**. Complete the form on **Actions** to let the run go on:

![The Actions tab with a waiting approval](/workflow-actions.png)

::: details Keyboard shortcuts
| Key | Action |
| --- | --- |
| `[` / `]` | Select the older or newer run |
| `Shift+L` | Follow the latest run |
| `l` | Open the log of the selected step |
| `N` | Add a step |
| `F` or `0` | Fit the graph in view |
| `Ctrl/Cmd+S` | Save |
| `Ctrl/Cmd+K` | Open the command palette |
| `Shift+?` | Show every canvas shortcut |
:::

## Overview

**Overview** shows the last 24 hours:

- **Needs attention:** failed runs, runs waiting for input, and runs that take far longer than usual. **Review** on a waiting run opens it to answer.
- **Runs over time:** each workflow's runs on a lane. Click a run to open it.
- **In progress** and **Up next:** the running runs, and the next scheduled ones.

The **Cockpit** tab shows the runs as a board, one column per status. See [Cockpit](/web-ui/cockpit).

## Other Pages {#main-areas}

The navigation shows only the pages your role allows. **Search...** at its top, or `Ctrl`/`Cmd`+`K`, finds workflows, pages, and actions. The namespace selector above it switches the pages to another [namespace](/web-ui/namespaces). It appears for admins, and for users who can see more than one namespace.

| Page | Use it to |
| --- | --- |
| **Executions** | Find runs of every workflow, and retry, reschedule, or delete them in bulk. See [Executions](/web-ui/executions). |
| **Queues** | See each queue's capacity, why its runs wait, and dequeue them. See [Queues](/server-admin/queues). |
| **Artifacts** | Find files that runs produced. See [Artifacts](/writing-workflows/artifacts). |
| **Wiki** | Keep Markdown runbooks next to the workflows. See [Wiki](/web-ui/wiki). |
| **Library** | See the child DAGs that every namespace can call. See [Library](/web-ui/namespaces#library). |
| **Skills** | Keep the instructions that AI steps load. See [Skills](#skills). |
| **Sandboxes** | Open, stop, and delete the [sandboxes](/writing-workflows/sandbox/manage#web-ui) that steps run in, and change the [settings of each host](/writing-workflows/sandbox/resources#change). In beta. |
| **Files** | Edit the scripts and other files beside the workflows, and sync them with a Git repository. See [Files](/web-ui/files) and [Git Sync](/server-admin/git-sync). |
| **Events** | Follow every run's status changes, and on **Audit Logs**, who changed or ran what. See [Events and Audit Logs](/web-ui/events). |
| **Notifications** | Send run events to Slack, Teams, email, or webhooks. See [Notifications](/web-ui/notifications). |
| **Profiles & Secrets** | Manage the [runtime profiles](/web-ui/profiles) and [secret refs](/web-ui/secrets) that runs select. |
| **Integrations** | Connect an [AI agent over MCP](/mcp/quickstart#connect-from-the-ui), and manage [connections](/features/connections/), [workload identities](/features/identity/web-ui), [webhooks](/server-admin/authentication/webhooks), and the [REST API](/web-ui/api). |
| **Calendars** | Edit the [business calendars](/writing-workflows/business-calendars) that schedules follow. |
| **Base Config** | Edit the defaults that the namespace's DAGs inherit. See [Base Configuration](/server-admin/base-config). |
| **System Status** | Check the scheduler, workers, and host. See [System Status](#system-status). |
| **Namespaces** | Create and delete [namespaces](/web-ui/namespaces). Admins only. |
| **Users**, **API Keys**, **Settings** | Manage accounts, keys, the license, and [remote nodes](/server-admin/remote-nodes). Admins only, except that a namespace manager finds **API Keys** under **Configure**, for the keys of the namespaces they manage. See [User Management](/server-admin/authentication/user-management). |

### Skills

**Skills** keeps the instructions that `chat.completion` and `harness.run` steps load, such as a refund policy or a review checklist:

![The Skills page: six skills with their descriptions and file counts, and a warning under one of them](/skills.png)

**Add skill** creates a skill, or imports skills from a folder, a ZIP file, or a GitHub repository. Select a skill to edit its files. See [Skills](/features/skills/manage).

### System Status

**System Status** shows the scheduler and coordinator, the connected workers, and the host's CPU, memory, and disk:

![Workers section of System Status: four workers that joined with an invite, with their labels, platforms, and running counts, the Add worker button, and one pending invite](/workers.png)

Admins invite and remove [workers](/server-admin/distributed/workers/#web-ui-workers-page) here, and [pause the scheduler](/writing-workflows/scheduling#pausing-the-scheduler). **Paths** lists where the server keeps its files.

## Try the Demo Workflows

The repository has demo workflows for the features on this page. Copy them into a new directory and start the server on it:

```bash
git clone --depth 1 https://github.com/dagucloud/dagu.git
./dagu/examples/workspace-demo/setup.sh ~/dagu-demo
DAGU_HOME=~/dagu-demo dagu start-all
```

::: warning
Use a new directory: `setup.sh` overwrites files with the same names.
:::

## Server Settings for the UI

Set these in the server's `config.yaml`:

```yaml
terminal:
  enabled: true        # adds Terminal for administrators; off by default

ui:
  navbar_title: "Ops Workflows"
  navbar_color: "#00D9FF"

remote_nodes:          # other servers to manage from this UI
  - name: production
    api_base_url: https://prod.example.com/api/v1
    auth_type: token
    auth_token: ${PROD_TOKEN}
```

**Terminal** gives shell access to the server host as the user that runs Dagu. Enable it only where that access is intended. See [Remote Nodes](/server-admin/remote-nodes) for managing other servers.

## Related

- [Authentication](/server-admin/authentication/): users, roles, and single sign-on
- [Namespaces](/web-ui/namespaces)
- [Cockpit](/web-ui/cockpit)
- [Notifications](/web-ui/notifications)
- [REST API](/web-ui/api)
