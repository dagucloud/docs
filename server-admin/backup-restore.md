---
description: What to copy from DAGU_HOME, how to take a consistent backup, and how to restore Dagu on the same or a new host.
---

# Backup and Restore

Dagu keeps all of its state in files under `DAGU_HOME`. To back it up, copy that directory while Dagu is stopped, without the directories that describe running processes. No database dump is needed.

## What to Back Up {#what-to-back-up}

```text
$DAGU_HOME/
├── config.yaml           server configuration
├── base.yaml             the default namespace's DAG defaults
├── calendars/            business calendars
├── dags/                 the default namespace's DAG files, and its Wiki in dags/wiki/
├── namespaces/           the other namespaces' DAG files, base config, and Wiki
├── data/
│   ├── auth/             encryption key, sign-in token secret
│   ├── license/          server ID and license
│   ├── users/  apikeys/  namespaces.json
│   ├── scheduler/
│   │   └── locks/        LEAVE OUT
│   ├── namespaces/<name>/  each namespace's runs, logs, artifacts, secrets, and settings
│   │   ├── state/proc/          LEAVE OUT
│   │   └── library/state/proc/  LEAVE OUT
│   ├── service-registry/ LEAVE OUT
│   ├── cache/            LEAVE OUT
│   └── ...               queues, notifications, more
└── logs/                 admin logs; audit logs in logs/admin/audit/
```

Back up everything except the directories marked `LEAVE OUT`. They describe processes that will not exist after a restore. Skip `dags/`, or the directory of a namespace in `namespaces/`, only when [Git Sync](/server-admin/git-sync) holds every file in it.

::: danger Keep the encryption key
Secrets and other values Dagu encrypts can be read only with the key in `data/auth/encryption_key`, or `DAGU_ENCRYPTION_KEY` when that is set. If the key is missing at startup, Dagu generates a new one and the old values cannot be read. Store the backup as carefully as the secrets it protects.
:::

`data/license/` holds the server's ID. Without it, the restored server registers as a new server and takes another license slot. See [Keep the server's identity](/overview/console-servers-manage#keep-the-server-s-identity).

### Find `DAGU_HOME` {#find-dagu-home}

Run `dagu config` with the same configuration and environment as the service. It prints the main paths in use. Back up any path that the configuration moves outside `DAGU_HOME`, such as `paths.dags_dir`, `paths.namespaces_dir`, `paths.alt_dags_dir`, or `paths.log_dir`, as well.

| Install | Default `DAGU_HOME` |
| --- | --- |
| Script installer, Linux system service | `/var/lib/dagu` |
| Script installer, user service or macOS | `~/.dagu` |
| Windows installer, service | `%ProgramData%\Dagu` |
| Docker image | `/var/lib/dagu` |
| Helm chart | `/data` |

When `DAGU_HOME` is not set, it is `~/.dagu` if that directory exists. Otherwise the files are in two directories: the configuration, `dags/`, `namespaces/`, and `calendars/` in `~/.config/dagu`, and `data/` and `logs/` in the data directory of the OS. Back up both. See [File Locations](/server-admin/configuration#file-locations) for the path on each OS.

## Back Up

1. Stop Dagu, so no file changes during the copy. In an active and standby pair, stop it on both hosts.
2. Copy `DAGU_HOME`, leaving out those directories.
3. Start Dagu again.

This example is for the script installer's system service, with `DAGU_HOME=/var/lib/dagu`:

```bash
sudo systemctl stop dagu

sudo tar -C /var/lib -czf /backup/dagu-$(date +%F).tar.gz \
  --exclude='dagu/data/namespaces/*/state/proc' \
  --exclude='dagu/data/namespaces/*/library/state/proc' \
  --exclude='dagu/data/service-registry' \
  --exclude='dagu/data/scheduler/locks' \
  --exclude='dagu/data/cache' \
  dagu

sudo systemctl start dagu
```

For a [high availability](/server-admin/deployment/high-availability) pair, stop and start `dagu-scheduler dagu-server` on both hosts instead.

To back up without stopping, take an atomic snapshot of the volume with LVM, ZFS, or your NFS filer. A file-by-file copy of a live system can capture one file before a change and a related file after it.

## Restore

1. Stop Dagu on every host.
2. Restore the files to the same absolute path. The data directory's path is part of each schedule slot's run ID, so at a different path a catch-up can run a slot again that already ran.

   ```bash
   sudo tar -C /var/lib -xzf /backup/dagu-2026-11-09.tar.gz
   sudo chown -R dagu:dagu /var/lib/dagu
   ```

3. Decide what may replay. A DAG with `catchup_window` replays the slots it missed since the backup, up to its window, when the scheduler starts. To prevent that, start `dagu server` alone first and [suspend](/web-ui/api#suspend-resume-dag-scheduling) those DAGs, or [pause the scheduler](/writing-workflows/scheduling#pausing-the-scheduler) to replay none.
4. Start the scheduler, or the whole service.
5. Check the result:

   ```bash
   dagu history --limit 5
   # Scheduler health, served by `dagu scheduler` (not start-all)
   curl -s http://localhost:8090/health
   ```

   Run one DAG that uses a secret. If it succeeds, the encryption key was restored.

A run that was in progress when the backup was taken shows as running. Dagu finds that its process is gone and marks it failed the next time the run is read, for example in the DAG list or with `dagu status`. See [Runs Whose Process Died](/writing-workflows/scheduling#zombie-detection).

## Test Your Backups

Restore to a separate host on a regular schedule and run one workflow that uses a secret. A backup that has never been restored is untested.

## Related

- [Upgrades](/server-admin/upgrades): take a backup before each upgrade, and roll back from it
- [High Availability](/server-admin/deployment/high-availability)
- [Troubleshooting](/server-admin/troubleshooting#sign-in-and-secrets)
