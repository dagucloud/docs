---
description: The exact rules of namespaces. Names, paths, what each one owns, roles, how commands and API calls choose one, and when a delete is refused.
---

# Namespace Reference

To set up namespaces for your teams, start with [Namespaces](/server-admin/namespaces). This page lists the exact rules.

A namespace is a set of DAG files with its own runs, logs, base config, secrets, profiles, notification routes, incident policies, Wiki, skills, git sync, and access, inside one Dagu server. Every install has the `default` namespace. Create more for teams or functions, such as `billing` or `data-platform`.

::: tip Upgrading from v2
v3.0 makes each v2 workspace a namespace on its first start. See [Upgrade to v3.0](/server-admin/upgrade-to-v3).
:::

::: warning Namespaces Are Not Environments
Every namespace shares the server's scheduler, workers, queues defined in `config.yaml`, and encryption key. Namespaces separate what people see and change through the UI, API, MCP, and CLI. They do not isolate workflow code: a step runs with its process's permissions, which reach every namespace's runs, state, and secrets. Run [separate Dagu deployments](/server-admin/deployment/multi-environment) for development, staging, and production, and for groups whose workflows must not reach each other.
:::

## Select a Namespace

The namespace selector at the top of the navigation lists the namespaces you have a role in, by display name. It appears when you can see more than one, and always for admins, with **New namespace** and **Manage namespaces**. Every page shows the selected namespace, and the browser remembers it. A link with `?namespace=<name>` selects that namespace.

The address of a page of one resource, such as a workflow and its runs, a queue, a Wiki page, or a connection, names its namespace with `?namespace=`, so a copied link opens the same resource for anyone with a role there. Switching namespaces updates it.

- A link to a namespace that does not exist, or that you have no role in, keeps your selection. A page of one resource shows **Namespace not found** with a button to open that kind of list in your selected namespace; a list page shows your selected namespace's list.
- **Workflow not found** and **Run not found** name the namespace shown, and link the same page in each namespace you can see that has a workflow of that name.

## Layout

```text
/var/lib/dagu/                  DAGU_HOME
├── config.yaml                 server-wide settings
├── base.yaml                   the default namespace's base config
├── dags/                       the default namespace's DAG directory
├── namespaces/                 paths.namespaces_dir
│   └── billing/                the billing namespace's DAG directory
│       ├── base.yaml           its base config, not a DAG
│       ├── invoices.yaml       its DAG files
│       ├── wiki/               its Wiki
│       └── skills/             its skills
└── data/                       paths.data_dir
    ├── namespaces.json         the list of namespaces
    └── namespaces/
        ├── default/            the default namespace's state
        └── billing/            billing's runs, logs, artifacts, settings
```

- The default namespace's DAG directory is `paths.dags_dir`, and its base config is the file at `paths.base_config`.
- Every other namespace's DAG directory is `<paths.namespaces_dir>/<name>/`. `paths.namespaces_dir` (`DAGU_NAMESPACES_DIR`, or `--namespaces-dir` on `dagu server`, `scheduler`, and `start-all`) defaults to `namespaces` beside the default `dags` directory.
- A namespace's state lives in `<paths.data_dir>/namespaces/<name>/`, never in its DAG directory. When `paths.log_dir`, `paths.artifact_dir`, `paths.dag_runs_dir`, or `paths.dag_run_work_dir` is set, each namespace's logs, artifacts, runs, or run work directories are in `namespaces/<name>/` under that path.
- A directory in `paths.namespaces_dir` is a namespace only once a namespace of its name is created. A checkout's `scripts/` or `.git/` never is.

A DAG directory never shares a directory with state. Dagu refuses to start when `paths.dags_dir`, `paths.namespaces_dir`, or `paths.alt_dags_dir` is `paths.data_dir` or contains it, is, contains, or lies inside a directory that holds state, or is another of them, and the error names the paths. An install whose `paths.data_dir` is its Dagu home, as in the Helm chart, sets `paths.namespaces_dir`.

Keep `paths.namespaces_dir` on the same storage as `paths.dags_dir`. The server warns when they are on different file systems, since a container that mounts only `dags` loses every namespace's DAG files when it is recreated.

## Create a Namespace

1. Open **Administration** > **Namespaces** and choose **New namespace**.
2. Enter a display name, such as `Payments Team`. Dagu suggests a name from it.
3. Check the name and choose **Create namespace**.

Or run `dagu namespace create <name>` on the server. Only admins create namespaces. Every server, scheduler, and coordinator starts using a new namespace without a restart, and the scheduler starts scheduling it. [Catch-up](/writing-workflows/scheduling#catchup-missed-run-replay) replays no slot from before the namespace was created.

Dagu creates the namespace's DAG directory when it does not exist. A directory that already exists, such as one a git checkout brought, becomes the namespace's, with its DAG files, `base.yaml`, and Wiki.

### Names

| Name | Valid | Reason |
| --- | --- | --- |
| `billing`, `day-ahead`, `ETL_2` | yes | |
| `-ops`, `_internal` | no | Must start with a letter or digit |
| `my.namespace` | no | Only ASCII letters, digits, `-`, and `_` |
| `Default` | no | Reserved for the default namespace, in any case |
| `COM1` | no | Windows device name |

A name is 1 to 64 characters, unique without regard to case, and never changes. Commands, links, and API calls use the name; pages show the display name, which is up to 200 characters. An admin changes the display name of any namespace, the default namespace included, with **Change display name**.

## Add Workflows

Put the DAG file in the namespace's DAG directory:

```text
/var/lib/dagu/namespaces/billing/invoices.yaml
```

A DAG is identified by its namespace and its name, so two namespaces may each have a DAG named `report`. A DAG file moved by hand to another namespace's DAG directory starts there with no runs; its runs stay in the old namespace.

A `workspace` label no longer places a DAG. It is an ordinary label, except that a default-namespace DAG whose `workspace` label names a namespace made from a v2 workspace does not load, and the error names the namespace.

## What a Namespace Owns

| Setting | In a namespace | Details |
| --- | --- | --- |
| Base config | The default namespace reads `paths.base_config`, every other namespace `base.yaml` in its DAG directory. No server-wide layer applies | [Base Configuration](/server-admin/base-config) |
| Secrets | A ref resolves in the DAG's namespace only | [DAG Secret Refs](/web-ui/secrets) |
| Profiles | The namespace's defaults, then the selected profile | [Profiles](/web-ui/profiles) |
| Notifications | The namespace's routes, which send to server-wide channels | [Notifications](/web-ui/notifications) |
| Incidents | The DAG's policy, which inherits the namespace's | [Incident Routing](/web-ui/incidents) |
| Wiki | `wiki/` in the namespace's DAG directory. The default namespace keeps `paths.wiki_dir`. A namespace made from a v2 workspace reads its old pages until it has a `wiki/` | [Wiki](/web-ui/wiki) |
| Skills | `skills/` in the namespace's DAG directory | |
| Git sync | `git_sync` in `config.yaml` syncs the default namespace. An admin gives another namespace its own repository, branch, and path | [Git Sync](/server-admin/git-sync) |
| Queues | A queue defined in `config.yaml` is shared by every namespace under one limit. Any other queue belongs to its namespace | [Queues](/server-admin/queues) |
| Connections | A DAG uses its namespace's connections only, never another namespace's. OAuth apps are server-wide | [Connections](/features/connections/) |

A run reads its namespace's settings whether it is started, retried, queued, or a sub-DAG run. Notification channels, notification settings such as SMTP, and incident providers are server-wide, and only admins change them.

## Library

The library, `paths.alt_dags_dir`, holds child DAGs that several namespaces call. It belongs to no namespace.

```text
namespaces/intraday    forecast ──dag.run──┐
                                           ├──▶ library: score
namespaces/day-ahead   auction  ──dag.run──┘
```

- `dag.run` resolves a name among the DAGs in the caller's file, then in the caller's namespace, then in the library. A target in another namespace fails the step: a path to another namespace's DAG file gets an error that names both namespaces, and a name that only another namespace has fails as missing from the caller's namespace and the library.
- A library DAG runs in the namespace that starts it, recorded there, with that namespace's base config, secrets, profiles, and skills.
- Library DAGs are not listed among a namespace's DAGs and are not scheduled. Every user with a role in a namespace can read them; only admins change them. The **Library** page lists them.

## Access

Admins set each user's and API key's roles in **Users** and **API Keys**:

| Role | Effect |
| --- | --- |
| **Server-wide role** | Applies in every namespace. `admin` is server-wide only. A user or API key may have none |
| **Namespace roles** | A role below `admin` in one namespace, such as `developer` in `billing` and `viewer` in `default` |

The role in a namespace is the higher of the two. A user or API key with no role in a namespace gets `404` for its DAGs, runs, logs, and Wiki pages, and the namespace appears in no list or search. A user with the `manager` role in a namespace manages API keys and service accounts whose roles all name namespaces in which that user is `manager`, and of the keys that users own, only their own. Such a user finds **API Keys** and **Service Accounts** under **Configure**; see [API Keys](/server-admin/authentication/api-keys#where-keys-are-managed).

OIDC and proxy authentication map identity-provider groups to namespace roles with `namespace_mappings` and `default_namespace_access`. See [OIDC Namespace Access](/server-admin/authentication/oidc-workspace-access) and [Proxy Authentication](/server-admin/authentication/proxy).

Whoever can change a namespace's DAG directory runs code with that namespace's secrets, and whoever can change the library runs code with the secrets of every namespace that calls it. Limit write access to those directories accordingly.

## Choose a Namespace

### CLI

A command addresses the namespace named by `--namespace`, else by `DAGU_NAMESPACE`, else the namespace whose DAG directory holds the current directory, else `default`:

```bash
cd /var/lib/dagu/namespaces/billing && dagu start invoices    # billing
dagu start --namespace billing invoices                       # billing
DAGU_NAMESPACE=billing dagu status invoices                   # billing
cd /tmp && dagu start cleanup                                 # default
```

- A name matches without regard to case. A name that no namespace has fails the command, and the error says whether `--namespace` or `DAGU_NAMESPACE` named it.
- [`sync`](/getting-started/cli#sync) works on the default namespace only, and fails when the command addresses another one. [`ps`](/getting-started/cli#ps) lists every namespace's runs unless `--namespace` or `DAGU_NAMESPACE` names one.
- A DAG name that the addressed namespace lacks fails the command. When another namespace or the library has a DAG of that name, the error names it and the `--namespace` to pass, or the library DAG's file.
- A DAG file given by path must be in the addressed namespace, in the library, or outside every namespace. A file of another namespace is refused, and the error names its namespace.
- Every step that runs on the server gets `DAGU_NAMESPACE` set to its run's namespace, so a `dagu` command in the step addresses that namespace. A step on a worker does not.
- `dagu server`, `scheduler`, `coordinator`, `start-all`, and `worker` serve every namespace and refuse `--namespace`.
- With a [remote context](/getting-started/cli#remote-contexts), `--namespace`, else `DAGU_NAMESPACE`, names a namespace of that server, else the command addresses `default`. The current directory does not choose. A step of `billing` that runs `dagu --context prod start invoices` therefore starts the DAG in `billing` on `prod`. Pass `--namespace default` to address the default namespace there.

### API and MCP

API paths that address DAGs, runs, queues, secrets, profiles, notification routes, incident policies, base config, Wiki pages, skills, or git sync, and the [MCP tools](/mcp/tools), take a `namespace` parameter. Without it, a request addresses the default namespace, except that `/search/dags`, `/search/wiki`, and MCP `dag_search` and `wiki_search` cover every namespace the caller can see. A request for a namespace the caller cannot see gets `404`, as for one that does not exist, and a `404` for a DAG the namespace lacks names the namespaces the caller can see that have one. See [REST API](/web-ui/api#namespaces) and [MCP](/mcp/).

## Delete a Namespace

Open **Administration** > **Namespaces**, choose **Delete** on the namespace's row, type the name, and click **Delete namespace**. Or run `dagu namespace delete <name>`, which asks first; pass `--yes` in scripts.

Delete waits for every server, scheduler, and coordinator to let go of the namespace, then removes its DAG directory, its runs, logs, and settings, its role grants, and each API key and service account left with no role. It cannot be undone. It is refused, changing nothing:

- for the default namespace;
- while a run of the namespace is queued, running, or waiting for a person;
- while a git checkout tracks files in the namespace's DAG directory;
- while the namespace has a record of a file outside its DAG directory that runs in place as the namespace's, as after an [upgrade from v2](/server-admin/upgrade-to-v3#file-in-place), even when the file is gone;
- while the v2 Wiki folder of the workspace it came from still holds pages;
- while the namespace owns [connections](/features/connections/); the error names them.

## Namespaces Page

Besides each namespace, **Administration** > **Namespaces** shows admins:

- **Missing** namespaces, whose DAG directory is gone and that have no file running in place. They are not scheduled, and keep their runs, settings, and access until the directory returns or the namespace is deleted.
- **Deleting** namespaces, where a delete is running or stopped partway. Delete the namespace again to finish it.
- State directories of namespaces that are not registered, as after restoring an older backup, to restore or delete.
- The [migration report](/server-admin/upgrade-to-v3#read-the-migration-report) of an upgrade from v2, and each file that runs in place.
- The warning that `paths.namespaces_dir` and `paths.dags_dir` are on different file systems.

## REST API

| Action | Endpoint |
| --- | --- |
| List the namespaces you can see | `GET /api/v1/namespaces` |
| Create a namespace (admin) | `POST /api/v1/namespaces` |
| Change a display name (admin) | `PATCH /api/v1/namespaces/{namespaceName}` |
| Delete a namespace (admin) | `DELETE /api/v1/namespaces/{namespaceName}` |
| Read the migration report (admin) | `GET /api/v1/namespaces/migration-report` |

Full request and response schemas are in the UI's [API reference](/web-ui/api#interactive-reference) and `GET /api/v1/openapi.json`.
