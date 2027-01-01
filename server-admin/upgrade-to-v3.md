---
description: Upgrade a Dagu 2.x install to 3.0. Preview the migration from workspaces to namespaces, stop v2, watch the first start, read the migration report, settle each item it lists, and go back to v2.
---

# Upgrade to v3.0

v3.0 replaces workspaces with [namespaces](/web-ui/namespaces). The first start of v3.0 on a v2 install migrates it before it schedules or serves anything: each workspace becomes a namespace, and the runs, logs, and settings of every DAG move into its namespace's state directory. Every install migrates, with or without workspaces, since the default namespace's state moves too.

Migration moves no DAG file, base config file, Wiki page, or skill, and edits none. It writes one new file for each namespace made from a workspace, its [`base.yaml`](#copied-base-config). A DAG that ran on v2 runs on v3.0 from the same file, under the same name, in the same working directory, with the same base config, secrets, profiles, notification routes, and incident policies. The [report](#read-the-migration-report) lists each exception.

::: warning Going back to v2
A v2 binary cannot read the state that v3.0 migrated. For 30 days, `dagu migrate undo` gives it back to v2, with the runs made since. Take a backup all the same: it is the only other way back. See [Go Back to v2](#roll-back).
:::

## What Changes

| v2 | v3.0 |
| --- | --- |
| Workspace `billing` | Namespace `billing`. A workspace name that breaks the [name rules](/web-ui/namespaces#names) gets a valid name and keeps the old one as its display name |
| DAG labelled `workspace=billing` | A DAG of namespace `billing`. Its file stays where it is and runs in place |
| DAG without a `workspace` label | A DAG of the default namespace |
| Global base config | The default namespace's. The `base.yaml` of each workspace's namespace gets a copy of its settings |
| Global secrets, profiles, profile defaults, notification routes, and incident policies | The default namespace's. Each workspace's namespace also gets a copy of each global entry it inherited |
| `<dags_dir>/workspaces/billing/base.yaml` | Its settings go into `<namespaces_dir>/billing/base.yaml`, over those of the global base config. Nothing reads the old file any more |
| Wiki pages under `<wiki_dir>/billing/` | Namespace `billing`'s Wiki, read where they are until the namespace has a `wiki/` of its own |
| Saved views of workspace `billing` | Namespace `billing`'s saved views, shown to the whole namespace. A view of all workspaces, or of the DAGs without one, stays in the default namespace |
| Connections of workspace `billing`, and those of `global`, which DAGs without a `workspace` label use | Moved into namespace `billing`, and into the default namespace. No connection is copied. OAuth apps and the notification connection stay server-wide |
| A2A agents at `/a2a/agents/{id}` | Per-namespace URLs, `/a2a/agents/{namespace}/{id}`. The old URLs keep serving the default namespace's agents. Each other namespace publishes from `a2a` in its DAG directory. `${context.a2a.context_key}` gets a new value for each conversation, so new runs do not find the state that v2 stored under the old one. See [A2A agents](/ai/a2a/reference#namespaces) |
| User, service account, or API key with roles in selected workspaces | A role in each of those namespaces, `viewer` in the default namespace, and no server-wide role |
| `workspace_mappings`, `default_workspace_access` | Read as `namespace_mappings` and `default_namespace_access`, with a warning, until v3.1 |
| `workspace` label | An ordinary label |
| REST API workspace paths, the `workspace` parameter, and the `workspaceAccess` field of users, API keys, and service accounts | The paths answer `404`, the parameter is ignored, and a body with `workspaceAccess` gets `400`. See [Workspaces](/web-ui/workspaces) for what replaced each |
| External authorization: the resource type `project`, the workflow property `project`, and the actions `projects.read` and `projects.write` | The resource type `namespace`, the workflow property `namespace`, and the actions `namespaces.read` and `namespaces.write`, with no alias. A workflow's ID is `<namespace>/<name>`, where v2 sent `default/<name>` for every workflow. See [Update External Authorization Policies](#update-external-authorization-policies) |
| A value that a path takes from a JSON secret, such as `${DATA.host}`, in plain text in logs and outputs | [Masked](/writing-workflows/secrets#masking) as a whole secret is, unless it has fewer than four characters. A parent run that reads it from the output of a child run, a file that `stdout:` writes, and a model get `*******` without an error, as does a shell step in a retry or after an approval or a human task. Use `${DATA.host}` in the step that needs the value, and keep settings that are not secret out of the JSON secret |
| A child run called from a `foreach` body reads the item, the `env` of the `foreach` step, and output variables when it runs in the parent's process | It reads none of them, as on a worker: `$REGION` is empty in a shell, and `${REGION}` stays as text. On the step that calls the child, pass a variable with `pass_env: [REGION]` and the item with `params`, such as `ITEM: "${foreach.item}"` |
| The inputs of an approval or a push-back can have any names, and each becomes an environment variable of the next steps | Only a name that [`approval.input`](/writing-workflows/approval) lists becomes a variable. An approval with another name is refused. Other feedback of a push-back is in `DAG_PUSHBACK` only. Add the names that your steps read to `approval.input` |
| A run can set a param of any name when the schema in `params` uses `$ref`, `allOf`, or another composition keyword at the root | A name that no `properties` of the schema lists is refused. Add it to `properties`, or set `additionalProperties: true` |
| `peer.cert_file`, `peer.key_file`, and `peer.client_ca_file` have no effect on calls to a coordinator without `peer.insecure: false` | They select TLS. A call fails when a file does not load or does not fit the coordinator |
| A client whose TLS fails on the network path uses plaintext for 10 minutes, unless `peer.insecure` is `false` | The call fails. See [When TLS Fails](/server-admin/distributed/troubleshooting#when-tls-fails) |
| Git Sync does not list a new script or other supporting file. You commit it to the repository | Git Sync lists every new file in the DAG directory, and `dagu sync publish --all` and **Publish** publish them. See [Check the Files That Git Sync Publishes](#files-git-sync-publishes) |
| The **Git Sync** page | The [**Files**](/web-ui/files) page. The address `/git-sync` leads there |
| `DAG_DIR` is not set, or comes from the environment of the Dagu process | [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir) is the folder of the DAG file. A value that the DAG or a runtime profile sets still wins. One from the environment of the Dagu process no longer reaches a step |
| Dagu Cloud report protocol 2 | Protocol 4, which names the namespace of each run. See [Dagu Cloud](#dagu-cloud) |
| `paths.queue_dir`, `paths.suspend_flags_dir`, `paths.proc_dir`, `paths.dag_state_dir`, `paths.webhooks_dir`, `paths.views_dir`, `paths.event_store_dir` | Read only by migration, to find v2's state. Each namespace keeps these stores in its state directory, and the queues defined in `config.yaml` are kept in `<paths.data_dir>/server/` |

Namespaces other than the default one keep their DAG files in `paths.namespaces_dir`, which defaults to `namespaces` beside the default `dags` directory. Every namespace keeps its state in `<paths.data_dir>/namespaces/<name>/`. See [Layout](/web-ui/namespaces#layout).

## Before You Upgrade

### Back Up

[Back up](/server-admin/backup-restore) `DAGU_HOME`, and every path that the configuration moves outside it, such as `paths.dags_dir`, `paths.alt_dags_dir`, `paths.wiki_dir`, `paths.log_dir`, and `paths.data_dir`, and the service's configuration and environment files, such as a systemd `EnvironmentFile`. Take a backup before the preview, and the final one after every v2 process has stopped and before v3.0 starts, also on Kubernetes and Docker Compose. The final backup is the way back to v2 when [`dagu migrate undo`](#migrate-undo) cannot be used, such as after its 30 days.

### Preview the Migration

`dagu migrate workspaces` prints what the first start of v3.0 would do to an install. It changes nothing on disk and takes no lock, so it can run while v2 still serves the install.

1. Unpack the v3.0 release archive from https://github.com/dagucloud/dagu/releases into a directory of its own. Do not install it over the v2 binary yet.
2. Run its `dagu` as the service user, from the service's working directory, with the service's configuration and environment, such as the variables of a systemd `EnvironmentFile`:

   ```bash
   ./dagu migrate workspaces --dagu-home /var/lib/dagu
   ```

   Add `--config` when the service starts with `--config`, and set in the environment or the config what the service sets with other flags, such as `--dags`. To preview a copy of the install, point the flags at the copy, and its config's absolute paths too. Add `--context local` when a remote CLI context is selected.

::: warning Run only the preview
A v3.0 command that reads state, such as `dagu status` or `dagu start`, migrates the install unless a run, scheduler, or coordinator of v2 is active. It cannot detect a v2 server. Run only `dagu migrate workspaces`, `dagu config`, and `dagu version` until you upgrade.
:::

The output has three parts:

```text
Preview of the migration to namespaces. Nothing was changed.

Namespaces (3)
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
      /var/lib/dagu/dags/workspaces/billing/base.yaml,
      copied into the namespace's base.yaml
    runs and state:
      /var/lib/dagu/data/namespaces/billing
  ops
    made from workspace "-ops", which stays its display name
    ...

State that moves into namespaces (6)
  /var/lib/dagu/data/dag-runs
    -> /var/lib/dagu/data/namespaces/default/runs
  /var/lib/dagu/logs
    -> /var/lib/dagu/data/namespaces/default/logs
    stays where it is: /var/lib/dagu/logs/admin
  ...

Needs attention (5)

  Workspaces whose names change (1)
    workspace "-ops" becomes namespace "ops", since "-ops" is not a valid
      namespace name
    What to do: Nothing to do. The namespace shows the workspace name as its
      display name, and workspace_mappings that name the workspace keep granting
      the same access until v3.1.

  Files that stop loading (1)
    /var/lib/dagu/dags/old.yaml
      (workspace=gone)
    What to do: The workspace label of each file names no workspace that becomes
      a namespace, so the file does not load. ...
```

- **Namespaces** lists the default namespace, with the DAG files that belong to it, and each namespace made from a workspace: its name and the workspace it came from, how many DAG files run in place as its own, the v2 base configs copied into its `base.yaml`, and its state directory.
- **State that moves into namespaces** lists each v2 directory that moves, and the directories in it that stay, such as the audit logs.
- **Needs attention** groups the items that need a decision, each group with what to do. The preview also lists the runs that are running now, which the first start cancels. [Items That Need Attention](#items-that-need-attention) explains each group.

The command exits `0` whether or not items need attention, and non-zero when it cannot read the install or a migration has started and not finished. Run it again after each change you make, until the list holds only what you accept.

### Settle What You Can

- Fix every item under **Paths that stop v3.0 from starting**. v3.0 refuses to start until they are fixed. See [`path-overlap`](#path-overlap).
- If the install sets `paths.data_dir` to the same directory as `DAGU_HOME`, as Helm charts before 3.0 did, the default namespaces directory, `<data_dir>/namespaces`, is where v3.0 keeps namespace state. Set `paths.namespaces_dir`, or `DAGU_NAMESPACES_DIR`, to a directory of its own before you upgrade, such as `/data/dag-namespaces` when both are `/data`. `dagu migrate workspaces` lists the overlap.
- Settle [`labelled-library-dag`](#labelled-library-dag) before the upgrade when a listed file must stay private: every user can read it from the first start.
- Settle [`shared-queue`](#shared-queue) before the upgrade when the shared limit matters: from the first start, each namespace's runs get a limit of their own.
- Prepare the processes that call a coordinator, such as workers on other hosts, for the [TLS changes](#what-changes):
  - On v2, look for the log line `Peer TLS setting ignored`. It names certificate files that v3.0 starts to use. Remove the files that the coordinator's certificate does not verify against.
  - On v2, look for `Plaintext · TLS failed on the network path` on **System Status**. The proxy or service mesh in the path of that process must pass TLS. Otherwise, set `peer.insecure: true` on the process.
- Settle the other items now or after the upgrade. Each one says what the first start does when it is left as it is.
- Before the upgrade, change files only in v2's DAG directories. Migration moves the runs and settings of DAG files in v2's DAG directories only, so a file moved to `paths.namespaces_dir` early runs in its namespace while its runs and settings stay in the default namespace.
- Keep `paths.workspaces_dir`, `paths.queue_dir`, `paths.suspend_flags_dir`, `paths.proc_dir`, and the other paths in the last row of [What Changes](#what-changes) set until the migration has finished. Migration reads them to find v2's state.
- Let running DAG runs finish. When the first process to start is a server, scheduler, or coordinator, it cancels each run still running, as `dagu stop` does. Any other command that reads state, such as `dagu status`, cancels nothing: it exits with `1` and names what is active.

### Check the Files That Git Sync Publishes {#files-git-sync-publishes}

Skip this when Git Sync is off, or only pulls.

v2 left new scripts, data files, and logs in the DAG directory alone. v3.0 lists them as **Untracked**, so the first **Publish** or `dagu sync publish --all` pushes them to the repository. **A cron job that runs `dagu sync publish --all` does so without asking.**

Before you upgrade, look for files that the repository does not have:

- Add what does not belong in Git, such as `credentials.json`, logs, or `output/`, to a `.gitignore` in the DAG directory.
- Files with secrets in their usual names, such as `.env` and `*.pem`, are [never published](/web-ui/files#hidden) as new files.

After the upgrade, `dagu sync status` shows what the next publish would push.

### Update External Authorization Policies

A server with external authorization names a namespace in each request to the policy decision point (PDP). v3.0 renames what v2 sent, and the PDP gets only the new names:

| v2 | v3.0 |
| --- | --- |
| Resource type `project` | Resource type `namespace` |
| `project` in a workflow's `properties` | `namespace` |
| Actions `projects.read` and `projects.write` | `namespaces.read` and `namespaces.write` |
| Workflow ID `default/<name>` for every workflow | `<namespace>/<name>`, such as `billing/invoices` for a DAG of a namespace made from workspace `billing` |

A policy that matches only the v2 names denies these requests after the upgrade. Before you upgrade, change the policy to allow the v3.0 names as well, and remove the v2 names once every server runs v3.0.

## Upgrade

### Single Server

1. Stop every v2 server, scheduler, and coordinator process that shares the data directory. Workers may keep running.

   ```bash
   sudo systemctl stop dagu
   ```

2. Once no run is left running, take the final [backup](#back-up), and leave v2 stopped: skip the backup page's step that starts Dagu again. Nothing writes state now, so it is the rollback point.
3. Install v3.0, as in [Upgrade a Server](/server-admin/upgrades#upgrade-a-server).
4. Start Dagu. The first v3.0 process to start migrates the install under a lock in `paths.data_dir`. Other v3.0 processes wait for it.

Migration waits while a v2 scheduler or coordinator is still running and logs what it waits for. A v2 server cannot be detected, so stopping it is up to you.

### Watch the Migration

While migration waits or runs, the health endpoint of each v3.0 server, scheduler, and coordinator answers `200` with its progress: `/api/v1/health` on the server, and `/health` on the health port of a separate scheduler (default `8090`) or coordinator (default `8091`). Every other request gets `503` with `Retry-After: 10`, so an orchestrator neither restarts the process nor holds a rolling update.

In a browser, every page of Dagu shows what the migration does and whether you have to act, such as to stop a v2 process that it names. It opens Dagu when the migration is done, and you can close it at any time.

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
| `waiting-for-legacy-runs` | Waits for the runs in `waitingFor`, which it cannot cancel, of an install that ran v2 with [namespaces turned on](#names-from-releases-with-projects) |
| `planning` | Saves a copy of the settings for [`dagu migrate undo`](#migrate-undo) and plans the moves |
| `moving` | Moves state. `moved` of `total` moves are done |
| `waiting-for-space` | Waits for free space to copy state to another file system. `space` names the path, `neededBytes`, and `freeBytes` |
| `done` | Has finished |

- State moves by rename. A directory on another file system, such as one that `paths.queue_dir` placed there, is copied. Before it copies, migration checks the free space there and waits until there is enough. The process keeps running while it waits.
- Before it moves anything, migration copies the settings that it rewrites, secrets included, to `<data_dir>/migration/before-v3/`. When it cannot, it stops without a change and names the path. The scheduler deletes the copy after 30 days.
- A migration that is stopped, such as with Ctrl+C, or killed goes on at the next start. After a kill, that start first waits about 30 seconds.
- A run whose process was killed counts as running for about 20 seconds, or for up to 90 seconds when Dagu cannot tell that the process is gone, as on a network file system.
- Any other `dagu` command waits too. After a second, it prints what the migration does, such as `Updating data: stopping runs (etl:0193f1c2)`.
- A run on a worker is marked cancelled, and the coordinator stops it when the worker next connects.

When migration finishes, the health endpoint answers `"status":"healthy"` again, and the process starts as usual and logs the [migration report](#read-the-migration-report). A poll can miss the `done` phase, so wait for `healthy`. In distributed mode, workers stay unready until they reach a migrated coordinator, so `--wait` lasts at least as long as migration. If Helm's `--timeout` passes first, Helm marks the release failed while migration goes on: wait for `healthy`, then run the same `helm upgrade` again.

### Active and Standby Pair

Stop Dagu on both hosts before either starts v3.0, unlike the usual [standby-first order](/server-admin/deployment/high-availability#upgrade). Then start both: the first process to start migrates, and the others wait for it.

### Distributed Workers

1. Stop every v2 server, scheduler, and coordinator.
2. Start the v3.0 coordinators, servers, and schedulers, and let migration finish.
3. Upgrade the workers.

A v3.0 coordinator gives a worker older than v3.0 only tasks of the default namespace. Queued runs of other namespaces wait in their queues until a v3.0 worker connects; such a run dispatched without a queue can time out, and one bound to an older worker fails. A v3.0 worker takes no task from a coordinator older than v3.0, and `dagu worker --check` fails against one. Each says why in its log, and the **Workers** section of **System Status** marks an older one **Default namespace only**. See [Workers on System Status](/server-admin/distributed/workers/#web-ui-workers-page).

### Kubernetes

Upgrade to chart 3.0 or later, which installs v3.0. The chart uses `/data` as both the Dagu home and `paths.data_dir`, so the default namespaces directory, `/data/namespaces`, would be where Dagu keeps namespace state, and v3.0 would refuse to start. Chart 3.0 sets `paths.namespaces_dir` from the value `config.namespacesDir`, `/data/dag-namespaces` by default, also on `helm upgrade --reuse-values`. If you change it, keep it on the volume and outside `/data/namespaces`.

Remove an `image.tag` that names a 2.x release from your values: an empty tag uses the chart's `appVersion`, the v3.0 release.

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
   helm upgrade dagu dagu/dagu --namespace dagu --version 3.0.0 --values dagu-values.yaml \
     --wait --timeout 30m
   ```

`helm upgrade` restores the replica counts of the chart's values. The probes pass while migration runs, so Kubernetes neither restarts a pod nor marks the upgrade failed, and a finished `helm upgrade` does not mean migration finished. [Watch the migration](#watch-the-migration) until the health endpoint reports `healthy`. Do not pass `--atomic` or `--rollback-on-failure`: a rollback would start v2 on migrated storage.

### Docker Compose

Mount a `namespaces` directory beside `dags` on every server-side service, so the DAG files of namespaces you create stay on the host:

```yaml
volumes:
  - dagu-data:/var/lib/dagu
  - ./dags:/var/lib/dagu/dags
  - ./namespaces:/var/lib/dagu/namespaces
```

Create `namespaces` before you start, as you created `dags`, so it stays writable. Workers need no such mount. An install that ran with `experimental_projects` and keeps its namespaces' DAG files in a `projects` directory mounts that directory instead, as `./projects:/var/lib/dagu/namespaces`.

Stop the whole stack with `docker compose down`, which keeps named volumes, before you change the image tag. Then start it with `docker compose up -d`, so no v2 container runs beside a v3.0 one.

### Dagu Cloud

A server connected to [Dagu Cloud](/overview/dagu-cloud) reports with protocol 4 from its first v3.0 start. Each run, scheduled DAG, and queue not defined in `config.yaml` names its namespace, so Dagu Cloud shows a DAG of the same name in two namespaces as two workflows. Runs reported before the upgrade stay with the default namespace, and the first report after it marks a gap in the run history since the last v2 report.

A Dagu Cloud that does not accept protocol 4 refuses the report. The server keeps running its DAGs, logs the refusal once, and shows the reason on its license settings page until Dagu Cloud accepts a report.

## Read the Migration Report

Migration records its report before its first move, so the report describes the install as v2 left it, with the runs it cancelled. When it cannot build the report, it logs `Failed to build the report of the migration to namespaces` and migrates without one. To see the items it would have listed, run the [preview](#preview-the-migration) on a restored copy of the final backup. Read the report in any of these places:

- **UI**: admins open **Administration** > **Namespaces**, then **Open report**.
- **Log**: the process that migrated logs one `Made a workspace into a namespace` line for each workspace, and one `Needs attention after the migration to namespaces` warning for each group, with its `kind`, `items`, and `action`.
- **CLI**: `dagu migrate workspaces` prints the recorded report once the install is migrated.
- **API**: `GET /api/v1/namespaces/migration-report`, for admins.

The report has the parts of the preview: the namespaces, the state that moved, and each group that needs attention. A group's `kind` never changes between releases; its title and text may.

## Items That Need Attention

`<namespaces_dir>/X/` stands for the DAG directory of namespace `X`, such as `/var/lib/dagu/namespaces/billing/`.

### `path-overlap`

**Paths that stop v3.0 from starting.** A DAG directory, `paths.dags_dir`, `paths.namespaces_dir`, or `paths.alt_dags_dir`, is `paths.data_dir` or contains it, is, contains, or lies inside a directory that holds state, or is another DAG directory. For example:

```text
paths.namespaces_dir "/data/namespaces" is <data_dir>/namespaces
```

This happens when `paths.data_dir` is the Dagu home, since `paths.namespaces_dir` then defaults to `<data_dir>/namespaces`. Set each listed DAG directory to a directory of its own, outside `paths.data_dir` and the state directories, before you upgrade. A DAG directory may lie inside `paths.data_dir` in a directory that holds no state, such as `/data/dag-namespaces`.

### `live-run` and `cancelled-run`

**Runs that are running now** (preview) and **Runs that migration cancelled** (report). Let runs finish before you upgrade. After it, retry each listed run that still needs to complete.

### `renamed-workspace`

**Workspaces whose names change.** A workspace name that breaks the namespace name rules, or whose name is taken, gets a valid name: `-ops` becomes `ops`, or `ops-2` when a workspace `ops` exists. Nothing to do. Pages show the workspace name as the namespace's display name. Commands, links, and the API use the new name. `workspace_mappings` that name the workspace keep granting the same access until v3.1.

### `file-in-place`

**Files that run in place.** Each DAG file of a workspace keeps running where it is, as its namespace's DAG, with the settings it had on v2. Nothing to do.

To move a file into its namespace, move it to `<namespaces_dir>/X/` by hand or in git. It keeps its name and run history. A relative `working_dir` or file path in it then resolves from the new directory. While both files exist, the one in `<namespaces_dir>/X/` runs. A namespace with a file that runs in place cannot be deleted.

### `copied-base-config`

**Base configs copied into namespaces.** A namespace inherits no base config, so Dagu writes `<namespaces_dir>/X/base.yaml` for each namespace made from a workspace. The file has the settings that the workspace's DAGs got on v2: those of `paths.base_config`, with those of `<dags_dir>/workspaces/W/base.yaml` over them.

A later change to one of the two v2 files does not reach the namespace. When you change a shared setting, such as an SMTP password, change it in each namespace's `base.yaml`.

- The copy holds the credentials of the v2 files. Only the user that runs Dagu can read it on the host, and developers of the namespace see it under **Base Config**.
- When both files had settings, the copy has none of their comments. The v2 files keep theirs.
- A `base.yaml` that already exists in `<namespaces_dir>/X/` stays as it is, and the namespace is not listed.
- A v2 file that is not valid, with broken YAML or an `env` entry without a value, is copied alone. The namespace's DAGs do not load, as on v2, until you correct the copy. Add the settings of the other v2 file to it too; a comment in the copy names that file.
- When Dagu cannot write the file, it does not start, and the error names the directory. Make the directory writable, or set `paths.namespaces_dir` to another directory, then start Dagu again.

### `copied-global-setting`

**Global settings copied into namespaces.** Each namespace made from a workspace has its own copy of each global secret, profile, profile default, notification route, and incident policy that the workspace used on v2. A change to the default namespace's entry no longer reaches the copies. Remove each copy that a namespace does not need, and change secrets in each namespace that holds a copy.

### `library-in-dags-dir`

**DAGs that become library DAGs.** `paths.alt_dags_dir` lies inside `paths.dags_dir`, so v2 listed and scheduled these DAGs. They are now [library](/web-ui/namespaces#library) DAGs: not listed or scheduled, and every namespace can call them with `dag.run`. To schedule one, move its file into a namespace's DAG directory.

### `link-out-of-dags-dir`

**DAGs reached through a link out of the DAG directory.** Discovery no longer follows a symbolic link out of `paths.dags_dir`, so these DAGs are not listed or scheduled. To keep one, move its file into a DAG directory.

### `labelled-library-dag`

**Library DAGs with a workspace label.** On v2 only the users of the labelled workspace saw these DAGs. Every user can read a library DAG's definition. Before the upgrade, move a file that must stay private from the library into `paths.dags_dir`, keeping its label, which must name its v2 workspace: the preview then lists it under [`file-in-place`](#file-in-place), and it runs in place as its namespace's, with its runs. Remove its `schedule` first, if it has one: v2 schedules a DAG in `paths.dags_dir`, though not in the library.

### `unsettled-label`

**Files that stop loading.** The file's `workspace` label names no workspace, has two values, or is not a valid workspace name, as after a typo. On v2, only users with access to every workspace saw it. The file does not load. Each past run goes to the namespace of the workspace its own labels named, or to the default namespace, where users with a role there can read it. To load it, move the file into `<namespaces_dir>/X/`, or remove the `workspace` label from the file's first document, which makes it a default-namespace DAG that every user with a role there can read.

### `hidden-label`

**Files hidden from users limited to workspaces.** On an install that had no workspaces left, every `workspace` label is unsettled. These files load in the default namespace, as on v2. The kind also lists labelled files that discovery skips, such as those in a hidden directory: none is listed or scheduled, as on v2. In both cases, users and API keys whose only role in the default namespace is the `viewer` role that migration gave them get `404` for these files. To show them, remove the `workspace` label from the file's first document, or move the file into a namespace.

### `later-document`

**Later documents whose base config changes.** A file belongs to one namespace, chosen by its first document. A later document runs in that namespace with its base config, and its own `workspace` label is an ordinary label. To keep the base config it had, move it into a file of its own in the namespace its label names. A `dag.run` call to it from its old file then fails, as for a [`cross-project-call`](#cross-project-call).

### `shadowed-in-place`

**Workspace DAGs that a namespace's own file replaces.** `<namespaces_dir>/X/` already has a DAG of the same file name or name, which runs in place of the workspace's file. To keep both, move the workspace's file into `<namespaces_dir>/X/` under a file name and DAG name of its own. To keep only the workspace's DAG, move its file into `<namespaces_dir>/X/` in place of the namespace's file. Deleting the namespace's file is not enough: the workspace's file no longer runs in place.

### `missing-skill`

**Skills that a namespace lacks.** The skills in `<dags_dir>/skills/` stay the default namespace's, so each listed DAG fails validation until its namespace has the skill. Copy the skill folder to `<namespaces_dir>/X/skills/`.

### `cross-project-call`

**Calls of a DAG in another namespace.** A DAG calls only DAGs of its own namespace and of the library, so each listed `dag.run` or `dag.enqueue` step fails: the name is looked up only in the caller's namespace and the library. To keep a `dag.run` call, move the called DAG's file to `paths.alt_dags_dir`, where every namespace can call it. A library DAG cannot be queued, so change a `dag.enqueue` step to `dag.run` before you do. A library DAG runs in its caller's namespace, with that namespace's base config, secrets, and profiles. Move only a DAG meant to be shared: every user can read a library DAG's definition, and the library schedules nothing, so the DAG's own `schedule` stops.

### `variable-call-target`

**Calls whose target contains a variable.** Migration cannot tell where these calls lead. A target found in neither the caller's namespace nor the library fails the step with an error that names both. Check that each target lies in one of them.

### `library-base-config`

**Library DAGs whose base config changes.** On v2 a library DAG read the base config of its own `workspace` label, or the global one without a label. It now reads the base config of the calling DAG's namespace. Check that each listed namespace's base config suits the DAG.

### `shared-dag-name`

**DAG names that several namespaces share.** Each run of the name moved to the namespace of the workspace its labels named, or stayed in the default namespace. The rest of the name's state, such as its queue and [persistent state](/writing-workflows/persistent-state), stayed in the default namespace. Rename the DAGs so that each name belongs to one namespace.

### `shared-dag-file-name`

**DAG file names that several namespaces share.** The suspend flag, DAG settings, and webhook of the file name stayed in the default namespace when it has such a file, else went to the namespace of the file whose path sorts first. A suspended DAG stays suspended in each namespace. Rename the files so that each name belongs to one namespace. A renamed file is not suspended: suspend it again before the scheduler picks it up. A file renamed outside Dagu also loses its webhook: create the webhook again under the new name, or rename through Dagu, which keeps it.

### `shared-queue`

**Queues that DAGs of several namespaces share.** A queue not defined in `config.yaml` belongs to a namespace, so it now limits the runs of each namespace on its own. Define the queue in `config.yaml` to keep one limit for every namespace.

## After the Upgrade

None of these steps is required. Each finishes the move to the v3.0 layout. Below, `X` is the namespace's name and `W` the name of the workspace it came from; they differ only for a [renamed workspace](#renamed-workspace).

- **Base config.** Check `<namespaces_dir>/X/base.yaml`, which the upgrade wrote, and remove the settings that the namespace does not need. Nothing reads `<dags_dir>/workspaces/W/base.yaml` any more, so you can delete it.
- **Wiki.** A namespace made from a workspace reads its Wiki from `<wiki_dir>/W/` until `<namespaces_dir>/X/wiki/` exists. To move it, move the pages there with any tool. The server moves their attachments, revisions, and page metadata the next time it opens the namespace's Wiki.
- **DAG files.** Move each file that runs in place into `<namespaces_dir>/X/`, as [`file-in-place`](#file-in-place) says. A new file in `paths.dags_dir` whose `workspace` label names a migrated namespace does not load, and the error names the namespace.
- **Path keys.** Remove the paths in the last row of [What Changes](#what-changes) from `config.yaml` and the environment. The server warns at startup while `paths.queue_dir`, `paths.suspend_flags_dir`, `paths.proc_dir`, or `paths.event_store_dir` is set.
- **Access keys.** The server warns at startup for each `workspace_mappings` and `default_workspace_access` it reads, and says how to convert it: for example, `namespace_mappings` names each namespace by the name migration gave it, and needs `{namespace: default, role: viewer}` added to each group to keep v2's view of the default namespace. That explicit grant also shows the [`hidden-label`](#hidden-label) files, which the viewer role that migration gave does not, so settle those first. The old key yields to a user's matched `group_mappings` or `role_attribute_path` role; under `namespace_mappings`, the user gets the higher of the two. Check each user who gets both before you switch. Convert each key as its warning says before v3.1, which stops reading them. On Kubernetes, chart 3.0 takes them as `namespaceMappings` and `defaultNamespaceAccess` under `auth.oidc.roleMapping` and `auth.proxy.roleMapping`, and still renders `workspaceMappings` and `defaultWorkspaceAccess` until v3.1. Keep `default_workspace_access: none` until then: `default_namespace_access: none` gives an unmatched user no role, where the old key gave `viewer` in the default namespace. See [OIDC Namespace Access](/server-admin/authentication/oidc-workspace-access) and [Proxy Authentication](/server-admin/authentication/proxy).
- **Prometheus.** The metrics per DAG have a `namespace` label, so their series start anew at the upgrade. Where two namespaces have a DAG of the same name, group by `namespace` and `dag`. An API key or account that covers only some workspaces or namespaces now gets `403` on private metrics: scrape with one that has a role in every namespace, such as `viewer`. See [Prometheus Metrics](/server-admin/prometheus-metrics#metrics).
- **Scripts and API clients.** Pass `--namespace` or `DAGU_NAMESPACE` to CLI commands, and the `namespace` parameter to API calls, to address a namespace other than the default one. A step that runs on the server has `DAGU_NAMESPACE` set to its run's namespace, so a command with a [remote context](/getting-started/cli#remote-contexts) in a step of namespace `billing` acts in `billing` on the other server, and fails when that server has no such namespace. Add `--namespace default` to such a command to act in the default namespace there. The workspace paths of the REST API answer `404`, with no aliases: use `/namespaces` to list and manage namespaces, and `/settings/base-config`, `/notification-routes/namespace`, `/incident-policies/namespace`, and `/profiles/_defaults`, each with `?namespace=<name>`. The `workspace` parameter is ignored, so a request that names only it gets the default namespace, or every namespace the caller can see on `/search/dags` and `/search/wiki`. `dagu secret resolve --workspace` is an unknown flag. `dagu sync` always addresses the default namespace. See [Choose a Namespace](/web-ui/namespaces#choose-a-namespace).

## Names From Releases With Projects

Releases 2.28.0 to 2.31.1 could turn namespaces on, under the name projects, with the undocumented `experimental_projects` switch, which 2.32 calls `experimental_namespaces`. v3.0 reads the names those releases used as the new ones until v3.1. A config key, flag, environment variable, or command read under an old name logs a warning. Rename each before v3.1.

| Old name | v3.0 name |
| --- | --- |
| `paths.projects_dir`, `DAGU_PROJECTS_DIR`, `--projects-dir` | `paths.namespaces_dir`, `DAGU_NAMESPACES_DIR`, `--namespaces-dir`. While none of them is set and the default `namespaces` directory does not exist, an existing `projects` directory beside it is used |
| `project_mappings`, `default_project_access`, and each grant's `project`, under `auth.oidc.role_mapping` and `auth.proxy.role_mapping`, and their `DAGU_AUTH_*` variables | `namespace_mappings`, `default_namespace_access`, and `namespace` |
| `dagu project`, `--project`, `DAGU_PROJECT` | `dagu namespace`, `--namespace`, `DAGU_NAMESPACE`. A step gets both variables, with one value |
| `?project=`, paths under `/api/v1/projects`, `projectGrants` | `?namespace=`, `/api/v1/namespaces`, `namespaceGrants`. A request that names different namespaces under both names gets `400` |
| MCP `project` inputs and `?project=` in resource URIs | `namespace` |
| <code v-pre>{{project.name}}</code>, <code v-pre>{{project.displayName}}</code>, `PROJECT_NAME`, `PROJECT_DISPLAY_NAME` in notifications | <code v-pre>{{namespace.name}}</code>, <code v-pre>{{namespace.displayName}}</code>, `NAMESPACE_NAME`, `NAMESPACE_DISPLAY_NAME`. A webhook's default payload keeps `project` beside `namespace` |
| UI links with `?project=` and pages under `/projects` | Open the same page with `?namespace=` and under `/namespaces` |

The first start of v3.0 renames the state those releases kept, such as `<data_dir>/projects/` and `<data_dir>/projects.json`, to `namespaces/` and `namespaces.json`. The DAG directories of namespaces stay where they are. The report kind [`cross-project-call`](#cross-project-call) keeps its name.

## Go Back to v2 {#roll-back}

### With `dagu migrate undo` {#migrate-undo}

For 30 days after the migration, `dagu migrate undo` gives the state back to v2, with the runs that v3.0 made. It also works when the migration stopped halfway. The log of the first start and `dagu migrate workspaces` name the last day.

1. Stop Dagu on every host. In [Dagu Desktop](/getting-started/installation/desktop), choose **Quit Dagu Desktop** in the tray.
2. Run the v3.0 binary as the service user, with the service's configuration and environment. `--dry-run` only shows what goes back:

   ```bash
   dagu migrate undo --dry-run
   dagu migrate undo
   ```

   ```text
   This gives the data in /var/lib/dagu/data back to Dagu v2.

     Goes back:    4030 runs, 18 of them made since the update
     As before the update of 2027-01-10 09:12:
                   secrets, profiles, notification routes, incident policies, views
                   The secret billing/token changed since then and gets its old value back.
     Set aside:    namespace "mobile", created since the update, with 3 runs
     Not touched:  DAG files
                   v2 does not load those in /var/lib/dagu/namespaces/mobile

   Stop Dagu on every other computer that uses this data first.
   Go back to v2? [y/N]
   ```

   With Docker Compose, stop the stack with `docker compose down`, keep the v3.0 image tag, and run `docker compose run --rm dagu dagu migrate undo`, where the first `dagu` is the name of the service. On Kubernetes, scale the pods to zero as in [Kubernetes](#kubernetes), then run the command in a pod with the v3.0 image, the same volume, and the same environment.

3. Install the latest v2 release by hand, as in [Closed Networks](/server-admin/deployment/closed-network#install), or with your package manager. v3.0 leaves the state alone from now on, so its `dagu upgrade` refuses to run. A release before v2.28.0 does not find the logs of the runs that v3.0 made. With Docker Compose, set the image tag to the v2 release. On Kubernetes, install the chart version that you used before. For Dagu Desktop, install the app of the v2 release.
4. If external authorization policies no longer allow the v2 names, add them back. Then start Dagu.

| State | In v2 again |
| --- | --- |
| Runs, logs, artifacts, persistent state, suspend flags, DAG settings, webhooks, connections | As v3.0 left them. v2 shows a run of a DAG without a `workspace` label to every user, also one from a namespace made from a workspace |
| Secrets, profiles, notification routes, incident policies, saved views | As they were before the migration. The current ones are set aside |
| Queued runs | A run that still waits goes back to its queue. One that v3.0 started does not |
| Schedules | Go on from the last tick of v3.0. No slot runs twice |
| Users, API keys, service accounts | Stay. A role in a namespace made from a workspace becomes the same role in that workspace, and a role in any other namespace is removed. An account with a server-wide role keeps only that role |
| Accounts without a role in the default namespace | Disabled, and API keys expired, since v2 shows the DAGs without a workspace to every account. The command names them before it asks |
| Namespaces created since, runs of [library](/web-ui/namespaces#library) DAGs | Set aside |
| DAG files | Not touched. v2 does not load those in the DAG directory of a namespace |

What is set aside goes to `<data_dir>/migration/undone-<time>/`. Dagu never deletes it.

A command that stopped partway goes on when you run it again. To update to v3.0 again later, run `dagu migrate redo` with the v3.0 binary, then start Dagu: it migrates as it did the first time. Accounts that `dagu migrate undo` disabled stay disabled until an admin enables them.

### From the Backup {#restore-the-backup}

Restore the backup after the 30 days, or on an install that ran v2 with [namespaces turned on](#names-from-releases-with-projects), for which `dagu migrate undo` has no copy of the settings. Runs made since the backup are lost from the history.

1. Stop Dagu on every host.
2. Install the v2 binary or image by hand, as in [Closed Networks](/server-admin/deployment/closed-network#install), or with your package manager. Do not run any command of the v3.0 binary, `dagu upgrade` included: on restored v2 state it migrates again.
3. Move the migrated directories aside: `DAGU_HOME`, and every path that the backup holds outside it. Restoring over them would leave v3.0's files, such as the record of the finished migration, beside the v2 state, and a later upgrade would skip the migration.
4. [Restore](/server-admin/backup-restore#restore) the backup taken before the upgrade into the empty paths. If external authorization policies no longer allow the v2 names, add them back. Then start Dagu.

Do not start a v2 binary on migrated state without one of these two ways: it reads v2's layout, which migration emptied, so it shows no run history, secrets, or settings.
