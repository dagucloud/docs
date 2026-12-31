---
description: Upgrade a Dagu server with one command, with an AI agent, or from the UI. Keep runs going during the restart, and roll back.
---

# Upgrade

Back up, install the new version, and restart.

## Upgrade a Server {#upgrade-a-server}

1. [Back up your data](/server-admin/backup-restore), and check the [release notes](https://github.com/dagucloud/dagu/releases) for required actions.
2. Install the new version:

   ::: code-group

   ```bash [Installer or archive]
   dagu upgrade   # add sudo for a system-wide install
   ```

   ```bash [apt]
   sudo apt update
   sudo apt install --only-upgrade dagu
   ```

   ```bash [dnf]
   sudo dnf upgrade dagu
   ```

   ```bash [Homebrew]
   brew upgrade dagu
   ```

   ```bash [Snap]
   sudo snap refresh dagu
   ```

   ```bash [Docker Compose]
   # If the image tag is pinned, change it first
   docker compose pull
   docker compose up -d
   ```

   :::

3. Restart the server. `dagu upgrade` offers to do it, and apt, dnf, and Docker Compose do it for you.
4. Run `dagu version` to confirm the new version.

To install a specific version, run `dagu upgrade --version v2.x.y`. See [all options](/getting-started/cli#upgrade).

## Upgrade With an AI Agent {#upgrade-with-an-ai-agent}

Paste this prompt into Claude Code, Codex, or another agent with a shell on the server:

```text
Upgrade Dagu on this machine to the latest stable release.
Follow https://docs.dagu.sh/server-admin/upgrades

Before you change anything, show me the current and new versions,
what changes for my setup, and the commands you will run.
Then wait for my OK.

Back up first. If a step fails, stop and tell me.
```

## Upgrade From the UI {#upgrade-from-the-web-ui}

Let admins upgrade with one click when the installer runs Dagu as a service. Add this to `config.yaml` and restart:

```yaml
allow_web_upgrade: true
```

When a new release is out, admins select **Update now** in the notice at the top of the UI. If the upgrade fails, the previous version stays in place and the notice shows the error. [MCP clients](/mcp/tools#upgrading-dagu) can start the same upgrade.

## Upgrade Other Setups {#other-setups}

| Setup | What to do |
| --- | --- |
| Active and standby pair | [Upgrade the standby first](/server-admin/deployment/high-availability#upgrade) |
| Kubernetes | [Upgrade the Helm release](/server-admin/deployment/kubernetes#upgrade) |
| Workers | Upgrade the server, then each worker |
| Desktop app | [Install the update it offers](/getting-started/installation/desktop#updates) |
| No internet access | [Replace the binary](/server-admin/deployment/closed-network#install) |

## Keep Runs Going During a Restart {#keep-runs-across-restarts}

Runs in progress survive a restart when the installer set up the service. In two cases, change a setting first:

- **Your own systemd unit, or one from an older installer:** run `sudo systemctl edit dagu` and add:

  ```ini
  [Service]
  KillMode=process
  ```

- **Containers:** set [`signal_handling.drain_timeout`](/server-admin/operations#graceful-shutdown) to give runs time to finish before the container stops.

## Try a Pre-Release {#pre-releases}

Run `dagu upgrade --pre-release`. Later upgrades include newer pre-releases until the stable version is out. For apt and dnf, [add the preview channel](/getting-started/installation/linux#install-prereleases).

## Turn Off Update Notices {#update-notifications}

The server checks GitHub for new releases once a day and notifies admins in the UI. To stop the checks, set `check_updates: false` in `config.yaml`.

## Roll Back {#roll-back}

::: warning
Restore the backup as well. An older version may fail to read data that a newer one wrote. Runs made since the backup are lost.
:::

1. Stop Dagu on every host.
2. [Restore the backup](/server-admin/backup-restore#restore) you made before the upgrade.
3. Install the previous version and start Dagu:

   ```bash
   dagu upgrade --version v2.x.y --force
   ```
