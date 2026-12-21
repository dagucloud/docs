---
description: Upgrade a production Dagu server, an active and standby pair, Kubernetes, and workers, keep runs alive across restarts, and roll back.
---

# Upgrades

This page is the procedure for upgrading a production server. [Self-Upgrade](/server-admin/self-upgrade) describes the `dagu upgrade` command itself. Fixes ship only in the latest stable release series; see the [support policy](/server-admin/support-policy).

## Before You Upgrade

1. Read the [version notes](#version-notes) below for every version you skip. They list the changes that need action. The full release notes are at https://github.com/dagucloud/dagu/releases.
2. [Back up](/server-admin/backup-restore) configuration, DAGs, and the data directory.
3. For critical workflows, install the target version on a staging server first. See [Multi-Environment Deployments](/server-admin/deployment/multi-environment).

## Single Server

```bash
dagu upgrade      # latest stable release; --version v2.x.y picks one
dagu version
```

`dagu upgrade` offers to restart the service the installer set up. With `--yes`, it prints the restart command instead, such as `sudo systemctl restart dagu`.

Other ways to install the new version:

- **Web UI:** with `allow_web_upgrade: true`, an administrator selects **Update now** in the update notice. See [Upgrade From the Web UI](/server-admin/self-upgrade#upgrade-from-the-web-ui).
- **Package manager or container:** use `brew upgrade dagu`, `snap refresh dagu`, or pull the new image.
- **No internet access:** replace the binary by hand, as in [Closed Networks](/server-admin/deployment/closed-network#install).

A restart ends runs in progress unless the service keeps them, as described next.

## Keep Runs Across Restarts {#keep-runs-across-restarts}

Each run is a separate process, so it can outlive the Dagu process that started it and record its own result. Whether it does depends on the service manager:

| Service manager | Runs survive a restart |
| --- | --- |
| systemd with `KillMode=process` (the installer's unit) | Yes |
| systemd with the default `KillMode=control-group` | No, every process of the service ends |
| macOS launchd agent from the installer | Yes |
| Windows service from the installer | Yes |
| Container | No. `signal_handling.drain_timeout` lets them finish before it stops |

A unit set up by an older installer keeps the systemd default until the installer runs again. `dagu upgrade` detects this and offers to add the override before it restarts the service. To add it by hand:

```bash
sudo systemctl edit dagu          # or: systemctl --user edit dagu
```

```ini
[Service]
KillMode=process
```

`systemctl edit` reloads systemd, so the next restart already keeps runs.

For containers, set `signal_handling.drain_timeout`. A stopping Dagu then starts no new runs and waits up to that long for the running ones. See [Graceful Shutdown](/server-admin/operations#graceful-shutdown), and for Helm, [Kubernetes](/server-admin/deployment/kubernetes#upgrade). Runs on [workers](/server-admin/distributed/) outside the container keep going while Dagu restarts.

## Active and Standby Pair

Upgrade the standby first. The upgraded instance then takes over once, and an older version never takes over from a newer one.

```mermaid
sequenceDiagram
    participant A as host-a (active)
    participant L as Scheduler lock
    participant B as host-b (standby)
    Note over B: Steps 1-2
    B->>B: Stop, install new binary, start
    B->>L: Wait for the lock (standby)
    Note over A: Step 3
    A->>L: Stop and release the lock
    L-->>B: host-b takes the lock, now active
    A->>A: Install new binary, start
    A->>L: Wait for the lock, now standby
```

1. Find the standby. It answers `{"status":"healthy","role":"standby"}`:

   ```bash
   curl -s http://host-a:8090/health
   curl -s http://host-b:8090/health
   ```

2. On the standby host, stop Dagu, replace the binary, and start it. It comes back as a standby:

   ```bash
   sudo systemctl stop dagu-scheduler dagu-server
   # install the new binary at /usr/local/bin/dagu
   sudo systemctl start dagu-scheduler dagu-server
   ```

3. Do the same on the active host. Its scheduler releases the lock when it stops, so the upgraded standby becomes active within `scheduler.lock_retry_interval` (default `5s`) plus its startup.
4. Confirm that every host reports the new version and that exactly one answers `200` for the active role:

   ```bash
   dagu version
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-a:8090/health?role=active'
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-b:8090/health?role=active'
   ```

## Kubernetes

Follow [Kubernetes](/server-admin/deployment/kubernetes#upgrade). A new chart version can change the default image, so read its `appVersion` first:

```bash
helm repo update
helm show chart dagu/dagu | grep -E '^(version|appVersion):'
```

## Workers

Upgrade the binary or image on each worker host as well. The **Workers** section of **System Status** ([Workers](/server-admin/distributed/workers/#web-ui-workers-page)) shows each worker's version and marks one that is older or newer than the server.

## Verify

- `dagu version` on each host prints the new version.
- A manual run of a known DAG succeeds, and scheduled DAGs run at their next slot.
- On a pair, exactly one host is active.

## Version Notes {#version-notes}

### Upgrading From 2.x to 3.0 {#upgrading-to-3-0}

v3.0 replaces workspaces with namespaces. Its first start migrates the install, moving the runs, logs, and settings of every DAG into its namespace, and a v2 binary cannot read the result. Follow [Upgrade to v3.0](/server-admin/upgrade-to-v3) instead of the steps above: it previews the migration, stops every v2 server, scheduler, and coordinator before the first start, and explains the report.

### Upgrading From 2.28.1 or Earlier {#upgrading-from-2-28-1-or-earlier}

A worker keeps a run for 5 minutes without the coordinator that dispatched it, where it kept it for 90 seconds, and a coordinator fails a silent run after 5 minutes too. See [Coordinator Outages](/server-admin/distributed/workers/#coordinator-outages).

Upgrade coordinators before workers. A new worker under an older coordinator can keep a run that the coordinator has already failed, and a retry of that run can start beside it.

### Upgrading From 2.27.0 or Earlier {#upgrading-from-2-27-0-or-earlier}

A DAG file whose name ends in `.test.yaml` or `.test.yml` becomes a [workflow test](/writing-workflows/workflow-tests) file. It leaves the DAG list, the scheduler stops running it, and `dagu start` refuses it.

Before the upgrade, rename such files, for example `smoke.test.yaml` to `smoke-test.yaml`. Update everything that starts one by its old name or path, such as the `dag` of a `dag.run` step or a script that runs `dagu start`.

To find them, run `dagu config` with the server's configuration and environment and read the `DAGs directory` line. Then search that directory:

::: code-group

```bash [Linux / macOS]
dagu config | grep 'DAGs directory'
find -H /path/to/dags -name '*.test.yaml' -o -name '*.test.yml'
```

```powershell [Windows]
dagu config | Select-String 'DAGs directory'
Get-ChildItem -LiteralPath 'C:\path\to\dags' -Recurse -File -Force |
  Where-Object { $_.Name -like '*.test.yaml' -or $_.Name -like '*.test.yml' }
```

:::

Search `paths.alt_dags_dir` too when it is set (`dagu config --values` lists it), and every other directory with DAG files started by path. Neither command follows symbolic links to directories found during the search.

After the upgrade, `dagu scheduler`, `dagu server`, and `dagu start-all` log a warning at startup for each such file whose first document has top-level `steps` and no `cases`:

```text
/path/to/dags/smoke.test.yaml reads as a DAG, with steps and no cases, but Dagu treats it as a test file and does not run it as a DAG; rename it, for example to smoke-test.yaml
```

### Upgrading From 2.26.0 or Earlier {#upgrading-from-2-26-0-or-earlier}

Later releases change the scheduler in four ways:

- **Cron slot run IDs have a new format.** The new version cannot recognize a run the old version started, so a slot that ran in the same minute as the handover can run again. Hand over in a minute with no schedule due.
- **The data directory must have the same path on every host,** because it is part of each slot's run ID.
- **A scheduler that loses the lock exits with status 1,** not 0. It needs a supervisor that restarts it.
- **Stopping the scheduler no longer stops runs it started from a queue.** `scheduler.failover_recovery_window` is on by default, at 2 minutes.

On Windows, the service keeps runs going through restarts once it runs the new version. The restart that installs it ends the runs 2.26.0 started, so upgrade when no critical run is in progress.

## Roll Back

An older version may not read state that a newer one wrote, so roll back by restoring the backup taken before the upgrade. To roll back from v3.0 to 2.x, follow [Roll Back](/server-admin/upgrade-to-v3#roll-back) instead: it installs v2 before it restores, since a v3.0 command that reads state migrates restored v2 state again.

1. Stop Dagu on every host.
2. [Restore](/server-admin/backup-restore#restore) the backup taken before the upgrade.
3. Install the previous binary, for example with `dagu upgrade --version v2.x.y --force`, and start Dagu.

Runs made since the backup are lost from the history.
