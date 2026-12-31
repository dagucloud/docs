---
description: Upgrade a production Dagu server, an active and standby pair, Kubernetes, and workers, keep runs alive across restarts, and roll back.
---

# Upgrade Dagu

This page is the procedure for upgrading a production server. For the `dagu upgrade` command itself, see [Upgrade From the CLI, UI, or MCP](/server-admin/self-upgrade). Fixes ship only in the latest stable release series; see the [support policy](/server-admin/support-policy).

## Upgrade With an AI Agent {#upgrade-with-an-ai-agent}

Paste this into Claude Code, Codex, or another agent that has a shell on the server:

```text
Upgrade Dagu on this machine to the latest stable release.
Follow https://docs.dagu.sh/server-admin/upgrades

Before you change anything, show me the current and new versions,
what changes for my setup, and the commands you will run.
Then wait for my OK.

Back up first. If a step fails, stop and tell me.
```

To upgrade by hand, follow the rest of this page.

## Before You Upgrade

1. Read the [version notes](/server-admin/version-notes) for every version you skip. They list the changes that need action. The full release notes are at https://github.com/dagucloud/dagu/releases.
2. [Back up](/server-admin/backup-restore) configuration, DAGs, and the data directory.
3. For critical workflows, install the target version on a staging server first. See [Multi-Environment Deployments](/server-admin/deployment/multi-environment).

## Single Server

```bash
dagu upgrade      # latest stable release; --version v2.x.y picks one
dagu version
```

`dagu upgrade` offers to restart the service the installer set up. With `--yes`, it prints the restart command instead, such as `sudo systemctl restart dagu`.

Other ways to install the new version:

- **UI:** with `allow_web_upgrade: true`, an administrator selects **Update now** in the update notice. See [Upgrade From the UI](/server-admin/self-upgrade#upgrade-from-the-web-ui).
- **MCP:** with the same setting, an administrator's MCP client calls `dagu_execute` with `action: "upgrade"`. See [Upgrade Through MCP](/server-admin/self-upgrade#upgrade-through-mcp).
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

In a [high availability](/server-admin/deployment/high-availability) setup, two hosts share a data directory. The scheduler of one host is active, and the other waits as a standby. Upgrade the standby first. The upgraded instance then takes over once, and an older version never takes over from a newer one.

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

Upgrade the binary or image on each worker host as well. The **Workers** section of **System Status** ([Workers](/server-admin/distributed/workers/#web-ui-workers-page)) marks each worker that is older or newer than the server.

Workers that still mount the data directory of the server must connect to the coordinator instead. See [Migrating Shared-Filesystem Workers](/server-admin/distributed/workers/shared-filesystem).

## Verify

- `dagu version` on each host prints the new version.
- A manual run of a known DAG succeeds, and scheduled DAGs run at their next slot.
- On a pair, exactly one host is active.

## Roll Back

An older version may not read state that a newer one wrote, so roll back by restoring the backup taken before the upgrade:

1. Stop Dagu on every host.
2. [Restore](/server-admin/backup-restore#restore) the backup taken before the upgrade.
3. Install the previous binary, for example with `dagu upgrade --version v2.x.y --force`, and start Dagu.

Runs made since the backup are lost from the history.
