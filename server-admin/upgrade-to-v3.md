---
description: Upgrade a Dagu 2.x install to 3.0. Preview the migration from workspaces to projects, stop v2, watch the first start, read the migration report, settle each item that needs attention, and roll back.
---

# Upgrade to v3.0

v3.0 replaces workspaces with [projects](/web-ui/projects). The first start of v3.0 on a v2 install migrates it before it schedules or serves anything: each workspace becomes a project, and the runs, logs, and settings of every DAG move into its project's state directory. Every install migrates, with or without workspaces, since the default project's state moves too.

Migration moves no DAG file, base config file, Wiki page, or skill, and edits none. A DAG that ran on v2 runs on v3.0 from the same file, under the same name, in the same working directory, with the same base config, secrets, profiles, notification routes, and incident policies. The [report](#read-the-migration-report) lists each exception.

::: danger No downgrade
A v2 binary cannot read the state that v3.0 migrated. The only way back is to restore a backup taken before the upgrade, which loses the runs made since. See [Roll Back](#roll-back).
:::

## What Changes

| v2 | v3.0 |
| --- | --- |
| Workspace `billing` | Project `billing`. A workspace name that breaks the [name rules](/web-ui/projects#names) gets a valid name and keeps the old one as its display name |
| DAG labelled `workspace=billing` | A DAG of project `billing`. Its file stays where it is and runs in place |
| DAG without a `workspace` label | A DAG of the default project |
| Global base config | The default project's. Each workspace's project also reads it, as on v2, until the project has a `base.yaml` of its own |
| Global secrets, profiles, profile defaults, notification routes, and incident policies | The default project's. Each workspace's project also gets a copy of each global entry it inherited |
| `<dags_dir>/workspaces/billing/base.yaml` | Read after the global base config, as on v2, until the project has a `base.yaml` of its own |
| Wiki pages under `<wiki_dir>/billing/` | Project `billing`'s Wiki, read where they are until the project has a `wiki/` of its own |
| Saved views of workspace `billing` | Project `billing`'s saved views, shown to the whole project. A view of all workspaces, or of the DAGs without one, stays in the default project |
| A2A agents at `/a2a/agents/{id}` | Per-project URLs, `/a2a/agents/{project}/{id}`. The old URLs keep serving the default project's agents. Each other project publishes from `a2a` in its DAG directory. See [A2A agents](/ai/a2a-agents#projects) |
| User, service account, or API key with roles in selected workspaces | A role in each of those projects, `viewer` in the default project, and no server-wide role |
| `workspace_mappings`, `default_workspace_access` | Read as `project_mappings` and `default_project_access`, with a warning, until v3.1 |
| `workspace` label | An ordinary label |
| REST API workspace paths, the `workspace` parameter, and the `workspaceAccess` field of users, API keys, and service accounts | The paths answer `404`, the parameter is ignored, and a body with `workspaceAccess` gets `400`. See [Workspaces](/web-ui/workspaces) for what replaced each |
| `paths.queue_dir`, `paths.suspend_flags_dir`, `paths.proc_dir`, `paths.dag_state_dir`, `paths.webhooks_dir`, `paths.views_dir`, `paths.event_store_dir` | Read only by migration, to find v2's state. Each project keeps these stores in its state directory, and the queues defined in `config.yaml` are kept in `<paths.data_dir>/server/` |

Projects other than the default one keep their DAG files in `paths.projects_dir`, which defaults to `projects` beside the default `dags` directory. Every project keeps its state in `<paths.data_dir>/projects/<name>/`. See [Layout](/web-ui/projects#layout).

## Before You Upgrade

### Back Up

[Back up](/server-admin/backup-restore) `DAGU_HOME`, and every path that the configuration moves outside it, such as `paths.dags_dir`, `paths.alt_dags_dir`, `paths.wiki_dir`, `paths.log_dir`, and `paths.data_dir`, and the service's configuration and environment files, such as a systemd `EnvironmentFile`. Take a backup before the preview, and the final one after every v2 process has stopped and before v3.0 starts, also on Kubernetes and Docker Compose. The final backup is the rollback.

### Preview the Migration

`dagu migrate workspaces` prints what the first start of v3.0 would do to an install. It changes nothing on disk and takes no lock, so it can run while v2 still serves the install.

1. Unpack the v3.0 release archive from https://github.com/dagucloud/dagu/releases into a directory of its own. Do not install it over the v2 binary yet.
2. Run its `dagu` as the service user, from the service's working directory, with the service's configuration and environment, such as the variables of a systemd `EnvironmentFile`:

   ```bash
   ./dagu migrate workspaces --dagu-home /var/lib/dagu
   ```

   Add `--config` when the service starts with `--config`, and set in the environment or the config what the service sets with other flags, such as `--dags`. To preview a copy of the install, point the flags at the copy, and its config's absolute paths too. Add `--context local` when a remote CLI context is selected.

::: warning Run only the preview
Every v3.0 command that reads state, such as `dagu status` or `dagu start`, migrates the install when it is the first v3.0 process to open it. Run only `dagu migrate workspaces`, `dagu config`, and `dagu version` until you upgrade.
:::

The output has three parts:

```text
Preview of the migration to projects. Nothing was changed.

Projects (3)
  default
    the DAG files in
      /var/lib/dagu/dags
      that belong to no workspace
  billing
    made from workspace "billing", which stays its display name
    1 DAG file runs in place
    base config:
      /var/lib/dagu/base.yaml,
      then
      /var/lib/dagu/dags/workspaces/billing/base.yaml
      (v2's order)
    runs and state:
      /var/lib/dagu/data/projects/billing
  ops
    made from workspace "-ops", which stays its display name
    ...

State that moves into projects (6)
  /var/lib/dagu/data/dag-runs
    -> /var/lib/dagu/data/projects/default/runs
  /var/lib/dagu/logs
    -> /var/lib/dagu/data/projects/default/logs
    stays where it is: /var/lib/dagu/logs/admin
  ...

Needs attention (4)

  Workspaces whose names change (1)
    workspace "-ops" becomes project "ops", since "-ops" is not a valid project
      name
    What to do: Nothing to do. The project shows the workspace name as its
      display name, and workspace_mappings that name the workspace keep granting
      the same access until v3.1.

  Files that stop loading (1)
    /var/lib/dagu/dags/old.yaml
      (workspace=gone)
    What to do: The workspace label of each file names no workspace that becomes
      a project, so the file does not load. ...
```

- **Projects** lists the default project, with the DAG files that belong to it, and each project made from a workspace: its name and the workspace it came from, how many DAG files run in place as its own, the base config files it reads in order, and its state directory.
- **State that moves into projects** lists each v2 directory that moves, and the directories in it that stay, such as the audit logs.
- **Needs attention** groups the items that need a decision, each group with what to do. The preview also lists the runs that are running now, which the first start cancels. [Items That Need Attention](#items-that-need-attention) explains each group.

The command exits `0` whether or not items need attention, and non-zero when it cannot read the install or a migration has started and not finished. Run it again after each change you make, until the list holds only what you accept.

### Settle What You Can

- Fix every item under **Paths that stop v3.0 from starting**. v3.0 refuses to start until they are fixed. See [`path-overlap`](#path-overlap).
- If the install sets `paths.data_dir` to the same directory as `DAGU_HOME`, as Helm charts before 2.1.0 did, the default projects directory, `<data_dir>/projects`, is where v3.0 keeps project state. Set `paths.projects_dir`, or `DAGU_PROJECTS_DIR`, to a directory of its own before you upgrade, such as `/data/dag-projects` when both are `/data`. `dagu migrate workspaces` lists the overlap.
- Settle [`labelled-library-dag`](#labelled-library-dag) before the upgrade when a listed file must stay private: every user can read it from the first start.
- Settle [`shared-queue`](#shared-queue) before the upgrade when the shared limit matters: from the first start, each project's runs get a limit of their own.
- Settle the other items now or after the upgrade. Each one says what the first start does when it is left as it is.
- Before the upgrade, change files only in v2's DAG directories. Migration moves the runs and settings of DAG files in v2's DAG directories only, so a file moved to `paths.projects_dir` early runs in its project while its runs and settings stay in the default project.
- Keep `paths.workspaces_dir`, `paths.queue_dir`, `paths.suspend_flags_dir`, `paths.proc_dir`, and the other paths in the last row of [What Changes](#what-changes) set until the migration has finished. Migration reads them to find v2's state.
- Let running DAG runs finish. The first start cancels each run still running, as `dagu stop` does.

## Upgrade

### Single Server

1. Stop every v2 server, scheduler, and coordinator process that shares the data directory. Workers may keep running.

   ```bash
   sudo systemctl stop dagu
   ```

2. Once no run is left running, take the final [backup](#back-up). Nothing writes state now, so it is the rollback point.
3. Install v3.0, as in [Upgrades](/server-admin/upgrades#single-server).
4. Start Dagu. The first v3.0 process to start migrates the install under a lock in `paths.data_dir`. Other v3.0 processes wait for it.

Migration waits while a v2 scheduler or coordinator is still running and logs what it waits for. A v2 server cannot be detected, so stopping it is up to you.

### Watch the Migration

While migration waits or runs, the health endpoint of each v3.0 server, scheduler, and coordinator answers `200` with its progress: `/api/v1/health` on the server, and `/health` on the health port of a separate scheduler (default `8090`) or coordinator (default `8091`). Every other request gets `503` with `Retry-After: 10`, so an orchestrator neither restarts the process nor holds a rolling update.

```bash
curl -s http://localhost:8080/api/v1/health
```

```json
{"status":"migrating","migration":{"phase":"moving","moved":1840,"total":5120}}
```

| `phase` | Migration |
| --- | --- |
| `starting` | Has not reported yet |
| `waiting-for-v2` | Waits for each v2 scheduler and coordinator in `waitingFor` to stop |
| `stopping-runs` | Cancels the runs still running and waits for their processes, named in `waitingFor`, to exit |
| `waiting-for-runs` | Waits, cancelling nothing, for the run processes in `waitingFor` to exit |
| `moving` | Moves state. `moved` of `total` moves are done |
| `waiting-for-space` | Waits for free space to copy state to another file system. `space` names the path, `neededBytes`, and `freeBytes` |
| `done` | Has finished |

- State moves by rename. A directory on another file system, such as one that `paths.queue_dir` placed there, is copied. Before it copies, migration checks the free space there and waits until there is enough. The process keeps running while it waits.
- A process killed during migration resumes it on its next start.
- A run on a worker is marked cancelled, and the coordinator stops it when the worker next connects.

When migration finishes, the health endpoint answers `"status":"healthy"` again, and the process starts as usual and logs the [migration report](#read-the-migration-report). A poll can miss the `done` phase, so wait for `healthy`. In distributed mode, workers stay unready until they reach a migrated coordinator, so `--wait` lasts at least as long as migration. If Helm's `--timeout` passes first, Helm marks the release failed while migration goes on: wait for `healthy`, then run the same `helm upgrade` again.

### Active and Standby Pair

Stop Dagu on both hosts before either starts v3.0, unlike the usual [standby-first order](/server-admin/upgrades#active-and-standby-pair). Then start both: the first process to start migrates, and the others wait for it.

### Distributed Workers

1. Stop every v2 server, scheduler, and coordinator.
2. Start the v3.0 coordinators, servers, and schedulers, and let migration finish.
3. Upgrade the workers.

A v3.0 coordinator gives a worker older than v3.0 only tasks of the default project. Queued runs of other projects wait in their queues until a v3.0 worker connects; such a run dispatched without a queue can time out, and one bound to an older worker fails. A v3.0 worker takes no task from a coordinator older than v3.0, and `dagu worker --check` fails against one. Each says why in its log, and the **Workers** section of **System Status** shows each worker's version and marks an older one **gets only default-project runs**. See [Workers on System Status](/server-admin/distributed/workers/#web-ui-workers-page).

### Kubernetes

Upgrade the chart to 2.1.0 or later in the same `helm upgrade` that installs v3.0. The chart uses `/data` as both the Dagu home and `paths.data_dir`, so the default projects directory, `/data/projects`, would be where Dagu keeps project state, and v3.0 would refuse to start. Chart 2.1.0 sets `paths.projects_dir` from the value `config.projectsDir`, `/data/dag-projects` by default, also on `helm upgrade --reuse-values`. If you change it, keep it on the volume and outside `/data/projects`.

Set `image.tag` to the v3.0 release: an empty tag uses the chart's `appVersion`, which is still a 2.x release.

Stop v2 before `helm upgrade`, so the final backup can be taken between the two versions; in distributed mode, a rolling update would also start v3.0 pods while v2 pods still serve. For a release named `dagu`:

1. Scale the pods that use the volume to zero and wait for them to exit. In standalone mode:

   ```bash
   kubectl --namespace dagu scale deployment dagu-ui --replicas=0
   kubectl --namespace dagu wait pod --for=delete --timeout 10m \
     --selector 'app.kubernetes.io/instance=dagu,app.kubernetes.io/component=ui'
   ```

   In distributed mode:

   ```bash
   kubectl --namespace dagu scale deployment dagu-ui dagu-scheduler dagu-coordinator --replicas=0
   kubectl --namespace dagu wait pod --for=delete --timeout 10m \
     --selector 'app.kubernetes.io/instance=dagu,app.kubernetes.io/component in (ui,scheduler,coordinator)'
   ```

2. Once both commands succeed, take the final backup of the PVC.
3. Upgrade:

   ```bash
   helm repo update dagu
   helm upgrade dagu dagu/dagu --namespace dagu --version 2.1.0 --values dagu-values.yaml \
     --set image.tag=3.0.0 --wait --timeout 30m
   ```

`helm upgrade` restores the replica counts of the chart's values. The probes pass while migration runs, so Kubernetes neither restarts a pod nor marks the upgrade failed, and a finished `helm upgrade` does not mean migration finished. [Watch the migration](#watch-the-migration) until the health endpoint reports `healthy`. Do not pass `--atomic` or `--rollback-on-failure`: a rollback would start v2 on migrated storage.

### Docker Compose

Mount a `projects` directory beside `dags` on every server-side service, so the DAG files of projects you create stay on the host:

```yaml
volumes:
  - dagu-data:/var/lib/dagu
  - ./dags:/var/lib/dagu/dags
  - ./projects:/var/lib/dagu/projects
```

Create `projects` before you start, as you created `dags`, so it stays writable. Workers need no such mount.

Stop the whole stack with `docker compose down`, which keeps named volumes, before you change the image tag. Then start it with `docker compose up -d`, so no v2 container runs beside a v3.0 one.

## Read the Migration Report

Migration records its report before its first move, so the report describes the install as v2 left it, with the runs it cancelled. When it cannot build the report, it logs `Failed to build the report of the migration to projects` and migrates without one. Read the report in any of these places:

- **Web UI**: admins open **Administration** > **Projects**, then **Open report**.
- **Log**: the process that migrated logs one `Made a workspace into a project` line for each workspace, and one `Needs attention after the migration to projects` warning for each group, with its `kind`, `items`, and `action`.
- **CLI**: `dagu migrate workspaces` prints the recorded report once the install is migrated.
- **API**: `GET /api/v1/projects/migration-report`, for admins.

The report has the parts of the preview: the projects, the state that moved, and each group that needs attention. A group's `kind` never changes between releases; its title and text may.

## Items That Need Attention

`<projects_dir>/X/` stands for the DAG directory of project `X`, such as `/var/lib/dagu/projects/billing/`.

### `path-overlap`

**Paths that stop v3.0 from starting.** A DAG directory, `paths.dags_dir`, `paths.projects_dir`, or `paths.alt_dags_dir`, is `paths.data_dir` or contains it, is, contains, or lies inside a directory that holds state, or is another DAG directory. For example:

```text
paths.projects_dir "/data/projects" is <data_dir>/projects
```

This happens when `paths.data_dir` is the Dagu home, since `paths.projects_dir` then defaults to `<data_dir>/projects`. Set each listed DAG directory to a directory of its own, outside `paths.data_dir` and the state directories, before you upgrade. A DAG directory may lie inside `paths.data_dir` in a directory that holds no state, such as `/data/dag-projects`.

### `live-run` and `cancelled-run`

**Runs that are running now** (preview) and **Runs that migration cancelled** (report). Let runs finish before you upgrade. After it, retry each listed run that still needs to complete.

### `renamed-workspace`

**Workspaces whose names change.** A workspace name that breaks the project name rules, or whose name is taken, gets a valid name: `-ops` becomes `ops`, or `ops-2` when a workspace `ops` exists. Nothing to do. Pages show the workspace name as the project's display name. Commands, links, and the API use the new name. `workspace_mappings` that name the workspace keep granting the same access until v3.1.

### `file-in-place`

**Files that run in place.** Each DAG file of a workspace keeps running where it is, as its project's DAG, with the base config listed with the project. Nothing to do.

To move a file into its project, move it to `<projects_dir>/X/` by hand or in git. It keeps its name and run history. A relative `working_dir` or file path in it then resolves from the new directory. While both files exist, the one in `<projects_dir>/X/` runs. A project with a file that runs in place cannot be deleted.

### `copied-global-setting`

**Global settings copied into projects.** Each project made from a workspace has its own copy of each global secret, profile, profile default, notification route, and incident policy that the workspace used on v2. A change to the default project's entry no longer reaches the copies. Remove each copy that a project does not need, and change secrets in each project that holds a copy.

### `library-in-dags-dir`

**DAGs that become library DAGs.** `paths.alt_dags_dir` lies inside `paths.dags_dir`, so v2 listed and scheduled these DAGs. They are now [library](/web-ui/projects#library) DAGs: not listed or scheduled, and every project can call them with `dag.run`. To schedule one, move its file into a project's DAG directory.

### `link-out-of-dags-dir`

**DAGs reached through a link out of the DAG directory.** Discovery no longer follows a symbolic link out of `paths.dags_dir`, so these DAGs are not listed or scheduled. To keep one, move its file into a DAG directory.

### `labelled-library-dag`

**Library DAGs with a workspace label.** On v2 only the users of the labelled workspace saw these DAGs. Every user can read a library DAG's definition. Before the upgrade, move a file that must stay private from the library into `paths.dags_dir`, keeping its label, which must name its v2 workspace: the preview then lists it under [`file-in-place`](#file-in-place), and it runs in place as its project's, with its runs. Remove its `schedule` first, if it has one: v2 schedules a DAG in `paths.dags_dir`, though not in the library.

### `unsettled-label`

**Files that stop loading.** The file's `workspace` label names no workspace, has two values, or is not a valid workspace name, as after a typo. On v2, only users with access to every workspace saw it. The file does not load. Each past run goes to the project of the workspace its own labels named, or to the default project, where users with a role there can read it. To load it, move the file into `<projects_dir>/X/`, or remove the `workspace` label from the file's first document, which makes it a default-project DAG that every user with a role there can read.

### `hidden-label`

**Files hidden from users limited to workspaces.** On an install that had no workspaces left, every `workspace` label is unsettled. These files load in the default project, as on v2. The kind also lists labelled files that discovery skips, such as those in a hidden directory: none is listed or scheduled, as on v2. In both cases, users and API keys whose only role in the default project is the `viewer` role that migration gave them get `404` for these files. To show them, remove the `workspace` label from the file's first document, or move the file into a project.

### `later-document`

**Later documents whose base config changes.** A file belongs to one project, chosen by its first document. A later document runs in that project with its base config, and its own `workspace` label is an ordinary label. To keep the base config it had, move it into a file of its own in the project its label names. A `dag.run` call to it from its old file then fails, as for a [`cross-project-call`](#cross-project-call).

### `shadowed-in-place`

**Workspace DAGs that a project's own file replaces.** `<projects_dir>/X/` already has a DAG of the same file name or name, which runs in place of the workspace's file. To keep both, move the workspace's file into `<projects_dir>/X/` under a file name and DAG name of its own. To keep only the workspace's DAG, move its file into `<projects_dir>/X/` in place of the project's file. Deleting the project's file is not enough: the workspace's file no longer runs in place.

### `missing-skill`

**Skills that a project lacks.** The skills in `<dags_dir>/skills/` stay the default project's, so each listed DAG fails validation until its project has the skill. Copy the skill folder to `<projects_dir>/X/skills/`.

### `cross-project-call`

**Calls of a DAG in another project.** A DAG calls only DAGs of its own project and of the library, so each listed `dag.run` or `dag.enqueue` step fails: the name is looked up only in the caller's project and the library. To keep a `dag.run` call, move the called DAG's file to `paths.alt_dags_dir`, where every project can call it. A library DAG cannot be queued, so change a `dag.enqueue` step to `dag.run` before you do. A library DAG runs in its caller's project, with that project's base config, secrets, and profiles. Move only a DAG meant to be shared: every user can read a library DAG's definition, and the library schedules nothing, so the DAG's own `schedule` stops.

### `variable-call-target`

**Calls whose target contains a variable.** Migration cannot tell where these calls lead. A target found in neither the caller's project nor the library fails the step with an error that names both. Check that each target lies in one of them.

### `library-base-config`

**Library DAGs whose base config changes.** On v2 a library DAG read the base config of its own `workspace` label, or the global one without a label. It now reads the base config of the calling DAG's project. Check that each listed project's base config suits the DAG.

### `shared-dag-name`

**DAG names that several projects share.** Each run of the name moved to the project of the workspace its labels named, or stayed in the default project. The rest of the name's state, such as its queue and [persistent state](/writing-workflows/persistent-state), stayed in the default project. Rename the DAGs so that each name belongs to one project.

### `shared-dag-file-name`

**DAG file names that several projects share.** The suspend flag, DAG settings, and webhook of the file name stayed in the default project when it has such a file, else went to the project of the file whose path sorts first. A suspended DAG stays suspended in each project. Rename the files so that each name belongs to one project. A renamed file is not suspended: suspend it again before the scheduler picks it up. A file renamed outside Dagu also loses its webhook: create the webhook again under the new name, or rename through Dagu, which keeps it.

### `shared-queue`

**Queues that DAGs of several projects share.** A queue not defined in `config.yaml` belongs to a project, so it now limits the runs of each project on its own. Define the queue in `config.yaml` to keep one limit for every project.

## After the Upgrade

None of these steps is required. Each finishes the move to the v3.0 layout. Below, `X` is the project's name and `W` the name of the workspace it came from; they differ only for a [renamed workspace](#renamed-workspace).

- **Base config.** A project made from a workspace reads `paths.base_config`, then `<dags_dir>/workspaces/W/base.yaml`, until `<projects_dir>/X/base.yaml` exists. Then it reads that file alone, so copy into it what it needs from both files. The [migration report](#read-the-migration-report) lists the base config files each project reads, in order.
- **Wiki.** A project made from a workspace reads its Wiki from `<wiki_dir>/W/` until `<projects_dir>/X/wiki/` exists. To move it, move the pages there with any tool. The server moves their attachments, revisions, and page metadata the next time it opens the project's Wiki.
- **DAG files.** Move each file that runs in place into `<projects_dir>/X/`, as [`file-in-place`](#file-in-place) says. A new file in `paths.dags_dir` whose `workspace` label names a migrated project does not load, and the error names the project.
- **Path keys.** Remove the paths in the last row of [What Changes](#what-changes) from `config.yaml` and the environment. The server warns at startup while `paths.queue_dir`, `paths.suspend_flags_dir`, or `paths.proc_dir` is set.
- **Access keys.** The server warns at startup for each `workspace_mappings` and `default_workspace_access` it reads, and says how to convert it: for example, `project_mappings` names each project by the name migration gave it, and needs `{project: default, role: viewer}` added to each group to keep v2's view of the default project. That explicit grant also shows the [`hidden-label`](#hidden-label) files, which the viewer role that migration gave does not, so settle those first. The old key yields to a user's matched `group_mappings` or `role_attribute_path` role; under `project_mappings`, the user gets the higher of the two. Check each user who gets both before you switch. Convert each key as its warning says before v3.1, which stops reading them. On Kubernetes, chart 2.1.0 takes them as `projectMappings` and `defaultProjectAccess` under `auth.oidc.roleMapping` and `auth.proxy.roleMapping`, and still renders `workspaceMappings` and `defaultWorkspaceAccess` until v3.1. Keep `default_workspace_access: none` until then: `default_project_access: none` gives an unmatched user no role, where the old key gave `viewer` in the default project. See [OIDC Project Access](/server-admin/authentication/oidc-workspace-access) and [Proxy Authentication](/server-admin/authentication/proxy).
- **Scripts and API clients.** Pass `--project` or `DAGU_PROJECT` to CLI commands, and the `project` parameter to API calls, to address a project other than the default one. The workspace paths of the REST API answer `404`, with no aliases: use `/projects` to list and manage projects, and `/settings/base-config`, `/notification-routes/project`, `/incident-policies/project`, and `/profiles/_defaults`, each with `?project=<name>`. The `workspace` parameter is ignored, and `dagu secret resolve --workspace` is an unknown flag. `dagu sync` always addresses the default project. See [Choose a Project](/web-ui/projects#choose-a-project).

## Roll Back

1. Stop Dagu on every host.
2. Install the v2 binary or image by hand, as in [Closed Networks](/server-admin/deployment/closed-network#install), or with your package manager. Do not run any command of the v3.0 binary, `dagu upgrade` included: on restored v2 state it migrates again.
3. Move the migrated directories aside: `DAGU_HOME`, and every path that the backup holds outside it. Restoring over them would leave v3.0's files, such as the record of the finished migration, beside the v2 state, and a later upgrade would skip the migration.
4. [Restore](/server-admin/backup-restore#restore) the backup taken before the upgrade into the empty paths, and start Dagu.

Runs made since the backup are lost from the history. Do not start a v2 binary on the migrated directories: it reads v2's layout, which migration emptied, so it shows no run history, secrets, or settings.
