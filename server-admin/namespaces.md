---
description: Give each team of a Dagu server its own DAGs, runs, secrets, connections, and roles. What a namespace has of its own, what all namespaces share, and how to create, use, and delete one.
---

# Namespaces

A namespace is a separate set of DAGs on one Dagu server, with its own runs, settings, and roles. Someone with a role only in `day-ahead` sees the DAGs and runs of `day-ahead`. The other namespaces do not appear for this person.

Every server has the namespace `default`. Add others when several teams use one server. The [Namespace Reference](/web-ui/namespaces) has the exact rules, such as for names, paths, and the API.

::: warning Namespaces separate people, not the code in DAGs
They control what a person can do in the UI, the API, and MCP. The steps of a DAG can still read the runs and secrets of every namespace. [Multi-Tenancy](/server-admin/multi-tenancy/) says when to use separate servers instead.
:::

## Which Namespace a DAG Belongs To {#dag-directory}

A DAG belongs to the namespace whose folder has its file. No setting or label in the file changes this. Only DAGs [from a v2 workspace](#workspaces) can be elsewhere.

```text
$DAGU_HOME/
├── base.yaml              base config of default
├── dags/                  DAGs of default
│   └── cleanup.yaml
└── namespaces/
    ├── intraday/          DAGs of intraday
    │   ├── base.yaml      base config of intraday
    │   └── forecast.yaml
    └── day-ahead/         DAGs of day-ahead
        └── auction.yaml
```

- A DAG that you create in the UI goes to the folder of the selected namespace.
- Two namespaces can each have a DAG of the same name.
- A file that you move to another namespace starts there without runs. Its earlier runs stay where they were.

`paths.namespaces_dir`, or `DAGU_NAMESPACES_DIR`, puts the folder `namespaces` somewhere else.

## Own and Shared {#own-and-shared}

Each namespace has its own DAGs, runs, logs, base config, secrets, profiles, connections, notification routes, incident policies, webhooks, Wiki, skills, Git Sync, named sandboxes, and roles.

All namespaces share:

- users, API keys, service accounts, and sign-in methods
- `config.yaml` with its queues, the encryption key, the license, and the audit log
- the scheduler, coordinators, workers, and remote nodes
- notification channels, incident providers, OAuth apps, and business calendars
- the [library](#library)
- the images, agent CLIs, and limits of each host that runs sandboxes

A namespace inherits nothing from `default`. Its DAGs get only its own base config, stored secrets, and connections. A name that exists only in another namespace fails:

```text
connection not found: "team-model" in namespace "day-ahead"
```

## Create a Namespace {#create}

In the UI and the API, only admins create namespaces.

1. Open the namespace selector at the top of the navigation, and choose **New namespace**.
2. Enter a **Display name**, such as `Day-Ahead Auctions`. Pages show it, and you can change it later.
3. Check the **Name**, such as `day-ahead`. Links, the API, the command line, and the folder use it. It never changes.
4. Click **Create namespace**.

Or on the command line:

```console
$ dagu namespace create day-ahead
Created namespace day-ahead. Its DAG directory is /var/lib/dagu/namespaces/day-ahead.
```

Running servers use the new namespace within about 5 seconds, without a restart.

- A name has 1 to 64 ASCII letters, digits, `_`, and `-`, and starts with a letter or digit. Upper and lower case make no difference. `default` and device names of Windows, such as `con`, are refused.
- A new namespace has no secrets, profiles, or roles. It gets a connection for each [model key](/features/connections/models#shared-keys) that an admin shares with all namespaces.
- When the folder already exists, for example from a Git checkout, its DAG files and `base.yaml` belong to the new namespace. Until you create the namespace, Dagu ignores the folder.

**Administration** > **Namespaces** lists all namespaces. There, an admin also changes display names and deletes namespaces.

## Give Access {#access}

An admin gives roles to people in **Administration** > **Users**. API keys and service accounts can have the same two kinds of roles:

- **Server-wide role** applies in every namespace, also in those created later. To give none, choose **None, namespace roles only**. `admin` exists only here.
- **Namespace roles** apply in the namespaces that you select, each with its own role.

If both apply, the higher role counts. A personal API key never has more rights than its owner. From high to low, the [roles](/server-admin/authentication/user-management#roles) are `admin`, `manager`, `developer`, `operator`, and `viewer`. A namespace in which a person has no role answers `404`, as if it did not exist.

Roles for users need a [Team or Pro license](/overview/self-host-license) or its trial. Without one, every user that you add is an admin of all namespaces.

With [external authorization](/server-admin/authentication/external-authorization), your own policy decides instead. A caller that it allows to use MCP sees every namespace there.

To change the settings of a namespace, a person needs this role in it, or a higher one:

| Setting | Role |
| --- | --- |
| DAGs, base config, notification routes, incident policies | `developer` |
| Secrets, profiles, connections | `manager`. A few settings, such as token export and protected profiles, need `admin` |
| Git Sync | `admin` |

### Roles from Groups {#groups}

With single sign-on, the groups of your identity provider can give roles in namespaces:

```yaml
# config.yaml
auth:
  oidc:
    role_mapping:
      group_mappings:
        dagu-admins: admin            # server-wide
      namespace_mappings:
        trading-team:
          - namespace: intraday
            role: developer
          - namespace: day-ahead
            role: viewer
      default_namespace_access: none
```

`default_namespace_access` decides for people whom no mapping matches: `none` gives them no role, and `all` gives them `default_role` in every namespace, which is `viewer` unless you change it. For [proxy authentication](/server-admin/authentication/proxy), the same keys go under `auth.proxy.role_mapping`.

## Share DAGs Through the Library {#library}

The library is a folder of DAGs that every namespace can call with [`dag.run`](/writing-workflows/sub-dags). It has no default. Set it in `config.yaml`:

```yaml
paths:
  alt_dags_dir: /srv/dagu/library
```

A library DAG runs in the namespace that calls it, with the base config, secrets, and connections of that namespace. Only people with a role there see the run. Every user can read the DAG itself.

`dag.run` looks for a DAG in the file of the caller, then in the namespace of the caller, then in the library. It never starts a DAG of another namespace.

::: warning
Whoever can change the library runs code with the secrets of every namespace that calls it. In the UI, only admins can.
:::

## Use the Command Line {#cli}

A command takes its namespace from the first of these:

1. the option `--namespace`
2. the variable `DAGU_NAMESPACE`, which Dagu also sets in the steps of a run on the server
3. the namespace whose folder contains the current directory
4. `default`

```bash
dagu start --namespace intraday forecast
```

Two commands differ: `dagu ps` lists the runs of all namespaces unless you name one, and `dagu sync` works only on `default`. With a [remote context](/getting-started/cli#remote-contexts), the current directory does not count.

`dagu server`, `dagu scheduler`, `dagu coordinator`, `dagu worker`, and `dagu start-all` serve every namespace. A local `dagu` command checks no roles, so whoever can run it on the server's files reaches every namespace.

## Sync Each Namespace with Git {#git-sync}

Each namespace can have its own [Git Sync](/server-admin/git-sync). To keep several namespaces in one repository, give each a folder in it, and set the folder on the [**Files**](/web-ui/files) page of the namespace. The `base.yaml` in that folder syncs too, except for `default`.

## Delete a Namespace {#delete}

::: danger A deletion cannot be undone
It removes the DAG folder with all its files, all runs, logs, artifacts, and settings, the roles in the namespace, and each API key and service account that has no role elsewhere.
:::

An admin deletes a namespace on the **Namespaces** page or with `dagu namespace delete day-ahead`. Dagu refuses and says why, for example while:

- a run is queued, active, or waiting for a person
- the namespace has connections
- a Git checkout of your own tracks files in its folder

`default` cannot be deleted. Named sandboxes of the namespace stay on their hosts until you [delete them](/writing-workflows/sandbox/manage).

## Upgrade from Workspaces {#workspaces}

Namespaces replace the workspaces of v2. The first start of v3 [makes a namespace from each workspace](/server-admin/upgrade-to-v3). The DAG files of the workspace stay in `dags/`, and still belong to the new namespace. You can move them to its folder at any time.
