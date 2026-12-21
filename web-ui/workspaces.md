---
description: v3.0 replaces workspaces with namespaces. What each workspace feature became, and where to read about it.
---

# Workspaces

v3.0 replaces workspaces with [namespaces](/web-ui/namespaces). The first start of v3.0 on a v2 install makes each workspace a namespace and moves its runs and settings into it. See [Upgrade to v3.0](/server-admin/upgrade-to-v3).

| v2 workspaces | v3.0 namespaces |
| --- | --- |
| The workspace selector, with **All workspaces** and **Default workspace** | The [namespace selector](/web-ui/namespaces#select-a-namespace). Each page shows one namespace, and the default namespace holds what had no workspace |
| The label `workspace=<name>` puts a DAG in a workspace | A DAG belongs to the namespace whose DAG directory holds its file, `<paths.namespaces_dir>/<name>/`. A workspace's DAG files keep running in place as its namespace's after the [upgrade](/server-admin/upgrade-to-v3). The label is an ordinary label, with [one exception](/web-ui/namespaces#add-workflows) |
| Global `base.yaml`, then `<paths.dags_dir>/workspaces/<name>/base.yaml` | `base.yaml` in the namespace's DAG directory. No server-wide layer applies. A namespace made from a workspace reads the two old files until it has a `base.yaml` of its own; copy what it needs from both, as [After the Upgrade](/server-admin/upgrade-to-v3#after-the-upgrade) says |
| Secret refs resolve in the workspace, then in **Global** | Secret refs resolve in the DAG's namespace only |
| Global profile defaults, then the workspace's | The namespace's profile defaults |
| Notification routes and incident routing inherit the global ones | Each namespace has its own routes and policies |
| Connections of a workspace, or `global` ones for DAGs without a workspace label | The namespace's [connections](/features/connections/). The first start moves each workspace's connections into its namespace, and the `global` ones into the default namespace |
| Wiki pages in `<paths.wiki_dir>/<name>/` | `wiki/` in the namespace's DAG directory. A namespace made from a workspace reads the old pages until it has a `wiki/` of its own |
| **Workspace Access**: all workspaces, or a role per selected workspace | A [server-wide role and namespace roles](/web-ui/namespaces#access) |
| The `workspaceAccess` field of users and API keys | `role`, now optional, and `namespaceGrants`. A create or update that sends `workspaceAccess` gets `400`. See [User Management](/server-admin/authentication/user-management#api) |
| `workspace_mappings`, `default_workspace_access` | `namespace_mappings`, `default_namespace_access`. v3.0 reads the old keys, with a warning, until v3.1 |
| Renaming a workspace | A namespace's name never changes. An admin changes its display name |
| The `workspace` API parameter | The [`namespace` parameter](/web-ui/api#namespace-and-remote-node-parameters). The workspace paths, `/workspaces`, `/settings/workspaces/{name}/base-config`, the global and workspace notification routes and incident policies, and `/profiles/_global` and `/profiles/_workspaces/{name}`, answer `404`; their [namespace paths](/web-ui/api) take `?namespace=<name>` |
| `dagu secret resolve --workspace` | `dagu secret resolve --namespace` |
