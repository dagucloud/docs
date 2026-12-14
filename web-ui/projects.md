---
description: Give each team its own DAGs, runs, base config, secrets, profiles, notifications, Wiki, and access inside one Dagu server, and share child DAGs through the library.
---

# Projects

A project is a set of DAG files with its own runs, logs, base config, secrets, profiles, notification routes, incident policies, Wiki, skills, git sync, and access, inside one Dagu server. Every install has the `default` project. Create more for teams or functions, such as `billing` or `data-platform`.

::: tip Upgrading from v2
v3.0 makes each v2 workspace a project on its first start. See [Upgrade to v3.0](/server-admin/upgrade-to-v3).
:::

::: warning Projects Are Not Environments
Every project shares the server's scheduler, workers, queues defined in `config.yaml`, and encryption key. Projects separate what people see and change through the UI, API, MCP, and CLI. They do not isolate workflow code: a step runs with its process's permissions, which reach every project's runs, state, and secrets. Run [separate Dagu deployments](/server-admin/deployment/multi-environment) for development, staging, and production, and for groups whose workflows must not reach each other.
:::

## Select a Project

The project selector at the top of the navigation lists the projects you have a role in, by display name. It appears when you can see more than one. Every page shows the selected project, and the browser remembers it. A link with `?project=<name>` selects that project.

The address of a page of one resource, such as a workflow and its runs, a queue, a Wiki page, or a connection, names its project with `?project=`, so a copied link opens the same resource for anyone with a role there. Switching projects updates it.

- A link to a project that does not exist, or that you have no role in, keeps your selection. A page of one resource shows **Project not found** with a button to open that kind of list in your selected project; a list page shows your selected project's list.
- **Workflow not found** and **Run not found** name the project shown, and link the same page in each project you can see that has a workflow of that name.

## Layout

```text
/var/lib/dagu/                  DAGU_HOME
├── config.yaml                 server-wide settings
├── base.yaml                   the default project's base config
├── dags/                       the default project's DAG directory
├── projects/                   paths.projects_dir
│   └── billing/                the billing project's DAG directory
│       ├── base.yaml           its base config, not a DAG
│       ├── invoices.yaml       its DAG files
│       ├── wiki/               its Wiki
│       └── skills/             its skills
└── data/                       paths.data_dir
    ├── projects.json           the list of projects
    └── projects/
        ├── default/            the default project's state
        └── billing/            billing's runs, logs, artifacts, settings
```

- The default project's DAG directory is `paths.dags_dir`, and its base config is the file at `paths.base_config`.
- Every other project's DAG directory is `<paths.projects_dir>/<name>/`. `paths.projects_dir` (`DAGU_PROJECTS_DIR`, or `--projects-dir` on `dagu server`, `scheduler`, and `start-all`) defaults to `projects` beside the default `dags` directory.
- A project's state lives in `<paths.data_dir>/projects/<name>/`, never in its DAG directory. When `paths.log_dir`, `paths.artifact_dir`, `paths.dag_runs_dir`, or `paths.dag_run_work_dir` is set, each project's logs, artifacts, runs, or run work directories are in `.projects/<name>/` under that path.
- A directory in `paths.projects_dir` is a project only once a project of its name is created. A checkout's `scripts/` or `.git/` never is.

A DAG directory never shares a directory with state. Dagu refuses to start when `paths.dags_dir`, `paths.projects_dir`, or `paths.alt_dags_dir` is `paths.data_dir` or contains it, is, contains, or lies inside a directory that holds state, or is another of them, and the error names the paths. An install whose `paths.data_dir` is its Dagu home, as in the Helm chart, sets `paths.projects_dir`.

Keep `paths.projects_dir` on the same storage as `paths.dags_dir`. The server warns when they are on different file systems, since a container that mounts only `dags` loses every project's DAG files when it is recreated.

## Create a Project

1. Open **Administration** > **Projects** and choose **New project**.
2. Enter a display name, such as `Payments Team`. Dagu suggests a name from it.
3. Check the name and choose **Create project**.

Or run `dagu project create <name>` on the server. Only admins create projects. Every server, scheduler, and coordinator starts using a new project without a restart, and the scheduler starts scheduling it. [Catch-up](/writing-workflows/scheduling#catchup-missed-run-replay) replays no slot from before the project was created.

Dagu creates the project's DAG directory when it does not exist. A directory that already exists, such as one a git checkout brought, becomes the project's, with its DAG files, `base.yaml`, and Wiki.

### Names

| Name | Valid | Reason |
| --- | --- | --- |
| `billing`, `day-ahead`, `ETL_2` | yes | |
| `-ops`, `_internal` | no | Must start with a letter or digit |
| `my.project` | no | Only ASCII letters, digits, `-`, and `_` |
| `Default` | no | Reserved for the default project, in any case |
| `COM1` | no | Windows device name |

A name is 1 to 64 characters, unique without regard to case, and never changes. Commands, links, and API calls use the name; pages show the display name, which is up to 200 characters. An admin changes the display name of any project, the default project included, with **Change display name**.

## Add Workflows

Put the DAG file in the project's DAG directory:

```text
/var/lib/dagu/projects/billing/invoices.yaml
```

A DAG is identified by its project and its name, so two projects may each have a DAG named `report`. A DAG file moved by hand to another project's DAG directory starts there with no runs; its runs stay in the old project.

A `workspace` label no longer places a DAG. It is an ordinary label, except that a default-project DAG whose `workspace` label names a project made from a v2 workspace does not load, and the error names the project.

## What a Project Owns

| Setting | In a project | Details |
| --- | --- | --- |
| Base config | The default project reads `paths.base_config`, every other project `base.yaml` in its DAG directory. No server-wide layer applies, except to a project made from a v2 workspace until it has a `base.yaml`; see [After the Upgrade](/server-admin/upgrade-to-v3#after-the-upgrade) | [Base Configuration](/server-admin/base-config) |
| Secrets | A ref resolves in the DAG's project only | [DAG Secret Refs](/web-ui/secrets) |
| Profiles | The project's defaults, then the selected profile | [Profiles](/web-ui/profiles) |
| Notifications | The project's routes, which send to server-wide channels | [Notifications](/web-ui/notifications) |
| Incidents | The DAG's policy, which inherits the project's | [Incident Routing](/web-ui/incidents) |
| Wiki | `wiki/` in the project's DAG directory. The default project keeps `paths.wiki_dir`. A project made from a v2 workspace reads its old pages until it has a `wiki/` | [Wiki](/web-ui/wiki) |
| Skills | `skills/` in the project's DAG directory | |
| Git sync | `git_sync` in `config.yaml` syncs the default project. An admin gives another project its own repository, branch, and path | [Git Sync](/server-admin/git-sync) |
| Queues | A queue defined in `config.yaml` is shared by every project under one limit. Any other queue belongs to its project | [Queues](/server-admin/queues) |
| Connections | A DAG uses its project's connections only, never another project's. OAuth apps are server-wide | [Connections](/features/connections/) |

A run reads its project's settings whether it is started, retried, queued, or a sub-DAG run. Notification channels, notification settings such as SMTP, and incident providers are server-wide, and only admins change them.

## Library

The library, `paths.alt_dags_dir`, holds child DAGs that several projects call. It belongs to no project.

```text
projects/intraday    forecast ──dag.run──┐
                                         ├──▶ library: score
projects/day-ahead   auction  ──dag.run──┘
```

- `dag.run` resolves a name among the DAGs in the caller's file, then in the caller's project, then in the library. A target in another project fails the step: a path to another project's DAG file gets an error that names both projects, and a name that only another project has fails as missing from the caller's project and the library.
- A library DAG runs in the project that starts it, recorded there, with that project's base config, secrets, profiles, and skills.
- Library DAGs are not listed among a project's DAGs and are not scheduled. Every user with a role in a project can read them; only admins change them. The **Library** page lists them.

## Access

Admins set each user's and API key's roles in **Users** and **API Keys**:

| Role | Effect |
| --- | --- |
| **Server-wide role** | Applies in every project. `admin` is server-wide only. A user or API key may have none |
| **Project roles** | A role below `admin` in one project, such as `developer` in `billing` and `viewer` in `default` |

The role in a project is the higher of the two. A user or API key with no role in a project gets `404` for its DAGs, runs, logs, and Wiki pages, and the project appears in no list or search. A user with the `manager` role in a project manages API keys and service accounts whose roles all name projects in which that user is `manager`, and of the keys that users own, only their own. Such a user finds **API Keys** and **Service Accounts** under **Configure**; see [API Keys](/server-admin/authentication/api-keys#where-keys-are-managed).

OIDC and proxy authentication map identity-provider groups to project roles with `project_mappings` and `default_project_access`. See [OIDC Project Access](/server-admin/authentication/oidc-workspace-access) and [Proxy Authentication](/server-admin/authentication/proxy).

Whoever can change a project's DAG directory runs code with that project's secrets, and whoever can change the library runs code with the secrets of every project that calls it. Limit write access to those directories accordingly.

## Choose a Project

### CLI

A command addresses the project named by `--project`, else by `DAGU_PROJECT`, else the project whose DAG directory holds the current directory, else `default`:

```bash
cd /var/lib/dagu/projects/billing && dagu start invoices    # billing
dagu start --project billing invoices                       # billing
DAGU_PROJECT=billing dagu status invoices                   # billing
cd /tmp && dagu start cleanup                               # default
```

- A name matches without regard to case. A name that no project has fails the command, and the error says whether `--project` or `DAGU_PROJECT` named it.
- A DAG name that the addressed project lacks fails the command. When another project or the library has a DAG of that name, the error names it and the `--project` to pass, or the library DAG's file.
- A DAG file given by path must be in the addressed project, in the library, or outside every project. A file of another project is refused, and the error names its project.
- Every step that runs on the server gets `DAGU_PROJECT` set to its run's project, so a `dagu` command in the step addresses that project. A step on a worker does not.
- `dagu server`, `scheduler`, `coordinator`, `start-all`, and `worker` serve every project and refuse `--project`.
- `--project` needs the local context. A remote context addresses the default project.

### API and MCP

API paths that address DAGs, runs, queues, secrets, profiles, notification routes, incident policies, base config, Wiki pages, or git sync, and MCP targets that address DAGs, runs, or Wiki pages, take a `project` parameter. Without it, a request addresses the default project, except that `/search/dags`, `/search/wiki`, and MCP `dag_search` and `wiki_search` cover every project the caller can see. A request for a project the caller cannot see gets `404`, as for one that does not exist, and a `404` for a DAG the project lacks names the projects the caller can see that have one. See [REST API](/web-ui/api#projects) and [MCP](/mcp/).

## Delete a Project

Open **Administration** > **Projects**, choose **Delete** on the project's row, type the name, and click **Delete project**. Or run `dagu project delete <name>`, which asks first; pass `--yes` in scripts.

Delete waits for every server, scheduler, and coordinator to let go of the project, then removes its DAG directory, its runs, logs, and settings, its role grants, and each API key and service account left with no role. It cannot be undone. It is refused, changing nothing:

- for the default project;
- while a run of the project is queued, running, or waiting for a person;
- while a git checkout tracks files in the project's DAG directory;
- while the project has a record of a file outside its DAG directory that runs in place as the project's, as after an [upgrade from v2](/server-admin/upgrade-to-v3#file-in-place), even when the file is gone;
- while the v2 Wiki folder of the workspace it came from still holds pages;
- while the project owns [connections](/features/connections/); the error names them.

## Projects Page

Besides each project, **Administration** > **Projects** shows admins:

- **Missing** projects, whose DAG directory is gone and that have no file running in place. They are not scheduled, and keep their runs, settings, and access until the directory returns or the project is deleted.
- **Deleting** projects, where a delete is running or stopped partway. Delete the project again to finish it.
- State directories of projects that are not registered, as after restoring an older backup, to restore or delete.
- The [migration report](/server-admin/upgrade-to-v3#read-the-migration-report) of an upgrade from v2, and each file that runs in place.
- The warning that `paths.projects_dir` and `paths.dags_dir` are on different file systems.

## REST API

| Action | Endpoint |
| --- | --- |
| List the projects you can see | `GET /api/v1/projects` |
| Create a project (admin) | `POST /api/v1/projects` |
| Change a display name (admin) | `PATCH /api/v1/projects/{projectName}` |
| Delete a project (admin) | `DELETE /api/v1/projects/{projectName}` |
| Read the migration report (admin) | `GET /api/v1/projects/migration-report` |

Full request and response schemas are in the Web UI's [API reference](/web-ui/api#interactive-reference) and `GET /api/v1/openapi.json`.
