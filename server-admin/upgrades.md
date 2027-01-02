---
description: Upgrade a Dagu server with one command, with an AI agent, or from the UI. Keep runs going during the restart, and roll back.
---

# Upgrade

Back up, install the new version, and restart.

::: warning From 2.x to 3.0
Follow [Upgrade to v3.0](/server-admin/upgrade-to-v3) instead. The first start of v3.0 moves the data into namespaces, and every v2 server, scheduler, and coordinator has to stop before it. For 30 days, [`dagu migrate undo`](/server-admin/upgrade-to-v3#migrate-undo) gives the data back to v2.
:::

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

To install a specific version, run `dagu upgrade --version v3.x.y`. See [all options](/getting-started/cli#upgrade).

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

## Upgrade Other Setups {#other-setups}

| Setup | What to do |
| --- | --- |
| Active and standby pair | [Upgrade the standby first](/server-admin/deployment/high-availability#upgrade) |
| Kubernetes | [Upgrade the Helm release](/server-admin/deployment/kubernetes#upgrade) |
| Workers | Upgrade the server, then each worker |
| Desktop app | [Install the update it offers](/getting-started/installation/desktop#updates) |
| No internet access | [Replace the binary](/server-admin/deployment/closed-network#install) |

## Keep Runs Going During a Restart {#keep-runs-across-restarts}

Whether runs in progress survive the restart depends on how Dagu runs:

| How Dagu runs | Runs in progress |
| --- | --- |
| Service from an installer or package | Keep going |
| Your own LaunchAgent on macOS | Keep going |
| Your own systemd unit | Keep going only with [`KillMode=process`](/server-admin/deployment/systemd#change-an-existing-unit) |
| Container | End. Let them finish first in [Docker](/server-admin/deployment/docker#configure), [Docker Compose](/server-admin/deployment/docker-compose#let-runs-finish-on-stop), or [Kubernetes](/server-admin/deployment/kubernetes#upgrade) |
| Worker on another machine | Keep going while the server restarts |

If the systemd service of an older installer lacks `KillMode=process`, `dagu upgrade` shows how to add it.

## Next Steps

- [Upgrade from the UI](/server-admin/upgrade-from-ui): give admins an **Update now** button.
- [Try a pre-release](/server-admin/upgrade-pre-releases): get new features before the stable release.
- [Roll back](/server-admin/upgrade-roll-back): return to the previous version.
