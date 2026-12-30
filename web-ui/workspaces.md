---
description: Group workflows, runs, and Wiki pages by team inside one Dagu server, and scope secrets, profile defaults, notifications, and access to each workspace.
---

# Workspaces

A workspace groups workflows, runs, and Wiki pages by team or function, such as `finance` or `data-platform`, inside one Dagu server. The selector at the top of the navigation switches between them.

![Workspace selector open with All workspaces, Default workspace, three named workspaces, and New workspace](/web-ui-workspace-selector-demo.png)

::: warning Workspaces Are Not Environments
Every workspace shares the server's scheduler, workers, queues, storage, and Git Sync. To separate development, staging, and production, run [separate Dagu deployments](/server-admin/deployment/multi-environment).
:::

Workspaces are a feature of v2. In v3.0, [namespaces](/server-admin/namespaces) replace them. See [Namespaces in v3.0](#namespaces-in-v3-0).

## Select a Workspace

The selection applies to Overview, Workflows, Executions, Artifacts, Wiki, Search, Notifications, and Incidents, and the browser remembers it.

| Selection | Shows |
| --- | --- |
| **All workspaces** | Everything your account can access |
| **Default workspace** | Workflows without a workspace label, and Wiki pages outside named workspaces |
| A named workspace | That workspace's workflows, runs, and Wiki pages |

## Create a Workspace

1. Open the selector and choose **New workspace**.
2. Enter a name such as `finance`, and press **Enter**.

Names use letters, numbers, `_`, and `-`. `all`, `default`, and `global` are reserved. Creating a workspace needs the `developer` role or higher. An existing top-level Wiki folder with the same name becomes the workspace's Wiki.

## Add Workflows

A workflow belongs to a workspace when its labels include `workspace=<name>`:

```yaml
labels:
  - workspace=finance
  - team=accounting
steps:
  - id: run
    run: echo "month-end close for finance"
```

A workflow without the label belongs to the default workspace.

## What Each Workspace Has of Its Own {#what-a-workspace-scopes}

| Feature | In a named workspace | Details |
| --- | --- | --- |
| Wiki | Pages live under `<paths.wiki_dir>/<workspace>/` and cannot move to another workspace. | [Wiki](/web-ui/wiki#workspaces) |
| Secrets | Dagu looks for a secret in the DAG's workspace first, then in **Global**, never in another workspace. | [Secrets Stored in Dagu](/web-ui/secrets) |
| Default variables and secrets | They apply to every DAG in the workspace, after the global defaults. | [Profiles](/web-ui/profiles) |
| Base config, the YAML settings that all DAGs share | **Base Config** with the workspace selected edits `<paths.dags_dir>/workspaces/<workspace>/base.yaml`, applied after the global `base.yaml`. | [Base Configuration](/server-admin/base-config) |
| Notifications | The workspace inherits the global rules or sets its own. A DAG can still override it. | [Notifications](/web-ui/notifications) |
| Incidents | The workspace inherits global routing, sets its own, or turns incidents off. A DAG can still override it. | [Incident Routing](/web-ui/incidents) |
| Access | Users and API keys get a role per workspace. | [Access](#access) |

When the same variable or setting is in several places, the last one wins. For a DAG in `finance`:

- **Variables and secrets:** the global defaults, then the defaults of `finance`, then the profile of the run
- **YAML settings:** the global `base.yaml`, then the `base.yaml` of `finance`, then the DAG file

## Access

Admins set **Workspace Access** on each user and API key:

| Access | Effect |
| --- | --- |
| **All workspaces** | The account's role applies everywhere. |
| **Selected workspaces** | A role per workspace, such as `developer` in `data-platform` and `viewer` in `finance`. Other named workspaces are hidden. |

Workflows in the default workspace follow the account's top-level role in both cases. See [User Management](/server-admin/authentication/user-management) and [API Keys](/server-admin/authentication/api-keys).

Workspace access filters what accounts see and change. It does not isolate execution. [Multi-Tenancy](/server-admin/multi-tenancy/) says when to use separate servers.

## Rename and Delete

Renaming a workspace moves its Wiki pages to the new name.

Deleting a workspace removes it from the selector. DAG files, run history, users, and API keys stay. Dagu refuses to delete a workspace that still has Wiki pages, since they would become default-workspace pages. Before deleting, also update DAGs labeled `workspace=<name>` and accounts limited to it.

## Namespaces in v3.0

The first start of v3.0 makes a [namespace](/server-admin/namespaces) from each workspace, and moves its runs, settings, and roles there. DAG files stay where they are. A DAG without a workspace label belongs to the namespace `default`.

To upgrade:

1. Run `dagu migrate workspaces` with the v3.0 binary. It changes nothing. It shows what will move and what needs your attention, such as DAGs that more people can see afterwards.
2. Stop every server, scheduler, and coordinator that uses the data.
3. [Back up](/server-admin/backup-restore) the data directory, the DAG directories, and each directory that you set elsewhere, such as `paths.log_dir`. If you set `DAGU_ENCRYPTION_KEY`, keep that key too. Without the backup, you cannot return to v2.
4. Start v3.0. Runs that are active at that moment are canceled.

You can leave feedback on [GitHub](https://github.com/dagucloud/dagu/issues/3288).

### Settings That Move {#settings-that-move}

When a v2 server starts, it logs one warning, `Workspaces become namespaces in v3.0, and a migration command moves these settings, so no action is needed now`, with a `settings` attribute listing each workspace setting in use that v3.0 moves into namespaces:

| Setting | Reported when |
| --- | --- |
| Base config | `<paths.dags_dir>/workspaces/<workspace>/base.yaml` has content. |
| Secret | A Dagu-managed secret belongs to a named workspace. |
| Profile entry | A workspace profile default has entries. |
| Notification route | A workspace sets its own notification routes. |
| Incident policy | A workspace sets its own incident routing. |
| Config key | `auth.oidc.role_mapping` or `auth.proxy.role_mapping` sets `workspace_mappings` or `default_workspace_access`. |
| User or API key | Access is limited to selected workspaces. |
| Wiki directory | A DAG in a named workspace has a Wiki directory at `<paths.wiki_dir>/<workspace>/<dag>`. |

Admins see the same list behind a warning icon in the navigation, with a link to the feedback issue. **Dismiss** hides the icon in that browser until another setting comes into use. Neither appears when no workspace settings are in use.

## REST API

| Action | Endpoint |
| --- | --- |
| List workspaces | `GET /api/v1/workspaces` |
| Create a workspace | `POST /api/v1/workspaces` |
| Rename or update a workspace | `PATCH /api/v1/workspaces/{workspaceId}` |
| Delete a workspace | `DELETE /api/v1/workspaces/{workspaceId}` |
| List settings that v3.0 moves into namespaces (admin) | `GET /api/v1/workspaces/deprecation` |

Full request and response schemas are in the UI's [API reference](/web-ui/api#interactive-reference) and `GET /api/v1/openapi.json`.
