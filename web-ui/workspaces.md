---
description: v3.0 replaces workspaces with projects. What each workspace feature became, and where to read about it.
---

# Workspaces

v3.0 replaces workspaces with [projects](/web-ui/projects). The first start of v3.0 on a v2 install makes each workspace a project and moves its runs and settings into it. See [Upgrade to v3.0](/server-admin/upgrade-to-v3).

| v2 workspaces | v3.0 projects |
| --- | --- |
| The workspace selector, with **All workspaces** and **Default workspace** | The [project selector](/web-ui/projects#select-a-project). Each page shows one project, and the default project holds what had no workspace |
| The label `workspace=<name>` puts a DAG in a workspace | A DAG belongs to the project whose DAG directory holds its file, `<paths.projects_dir>/<name>/`. A workspace's DAG files keep running in place as its project's after the [upgrade](/server-admin/upgrade-to-v3). The label is an ordinary label |
| Global `base.yaml`, then `<paths.dags_dir>/workspaces/<name>/base.yaml` | `base.yaml` in the project's DAG directory. No server-wide layer applies. A project made from a workspace reads the two old files until it has a `base.yaml` of its own |
| Secret refs resolve in the workspace, then in **Global** | Secret refs resolve in the DAG's project only |
| Global profile defaults, then the workspace's | The project's profile defaults |
| Notification routes and incident routing inherit the global ones | Each project has its own routes and policies |
| Connections of a workspace, or `global` ones for DAGs without a workspace label | The project's [connections](/features/connections/). The first start moves each workspace's connections into its project, and the `global` ones into the default project |
| Wiki pages in `<paths.wiki_dir>/<name>/` | `wiki/` in the project's DAG directory. A project made from a workspace reads the old pages until it has a `wiki/` of its own |
| **Workspace Access**: all workspaces, or a role per selected workspace | A [server-wide role and project roles](/web-ui/projects#access) |
| The `workspaceAccess` field of users and API keys | `role`, now optional, and `projectGrants`. A create or update that sends `workspaceAccess` gets `400`. See [User Management](/server-admin/authentication/user-management#api) |
| `workspace_mappings`, `default_workspace_access` | `project_mappings`, `default_project_access`. v3.0 reads the old keys, with a warning, until v3.1 |
| Renaming a workspace | A project's name never changes. An admin changes its display name |
| The `workspace` API parameter | The [`project` parameter](/web-ui/api#project-and-remote-node-parameters). The workspace paths, `/workspaces`, `/settings/workspaces/{name}/base-config`, the global and workspace notification routes and incident policies, and `/profiles/_global` and `/profiles/_workspaces/{name}`, answer `404`; their [project paths](/web-ui/api) take `?project=<name>` |
| `dagu secret resolve --workspace` | `dagu secret resolve --project` |
