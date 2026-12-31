---
description: Let admins upgrade a Dagu server with the Update now button, find out why it is missing, and turn off update notices.
---

# Upgrade From the UI

Admins can upgrade the server with an **Update now** button. A new version is installed only when an admin starts the upgrade.

## Turn On the Button

The button is off by default. It works when the script or Windows installer set up Dagu as a service. To turn it on, add this to `config.yaml` and restart the server:

```yaml
allow_web_upgrade: true
```

## Upgrade the Server

1. In the notice at the top of the UI, select **Update now**.
2. Read whether the restart ends runs in progress, then confirm.

The page reloads when the new version is running. If the upgrade fails, the previous version stays in place, and the notice shows the error and **Try again**.

[MCP clients](/mcp/tools#upgrading-dagu) can start the same upgrade.

## Find Out Why the Button Is Missing

| Cause | What to do |
| --- | --- |
| `allow_web_upgrade` is off | Turn it on and restart the server |
| Installed with a package manager or in a container | Use [the command for your install](/server-admin/upgrades#upgrade-a-server) |
| Started without the installer's service | Run `dagu upgrade` on the host, then restart |
| The service user can't replace the binary | Run `sudo dagu upgrade` on the host |

## Turn Off Update Notices {#update-notifications}

The server checks GitHub for new releases once a day. To stop the checks and the notices, add this to `config.yaml`:

```yaml
check_updates: false
```
