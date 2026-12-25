---
description: Name connected servers, keep a server's identity across container restarts, check in, and disconnect servers to free their slots.
---

# Manage Servers

The **Servers** page in [Dagu Console](https://console.dagu.sh) lists every connected server with its status, Dagu version, and last report.

Each connected server takes one slot of the workspace. A workspace has one slot per server that its plan covers, or 3 slots in a trial or on free monitoring. To add one, see [Connect a Server](/overview/console-connect).

## Name Servers

Dagu Console shows each server by the name it reports: `license.server_name`, else the hostname. In Docker and Kubernetes the hostname is often a random container ID, so set a name:

```yaml
license:
  server_name: prod-eu-1
```

or `DAGU_LICENSE_SERVER_NAME=prod-eu-1`. The server sends it at every check-in, so a change shows in Dagu Console within an hour.

To rename a server by hand, use **Server name** on the server's **Settings** tab in Dagu Console, or **Rename** next to **Server** on **Plan & features** in Dagu. Both set the same name, which Dagu Console and Dagu show in place of the reported one. Clear it to show the reported name again.

## Keep the Server's Identity {#keep-the-server-s-identity}

Dagu stores the server's ID and license in the `license` folder of the data directory (`paths.data_dir`). Persist that directory in containers. Without it, every restart registers as a new server and takes another slot, until the workspace runs out of slots.

## Check-ins and Disconnecting {#check-ins-and-disconnecting}

Connected servers check in with Dagu Console every hour. **Check now** on **Plan & features** checks in at once, and the page also checks in when you return to it from Dagu Console.

| To disconnect | Where | Effect |
| --- | --- | --- |
| From the server | **Disconnect** on **Plan & features**, or `dagu license deactivate` | Frees the slot right away |
| From Dagu Console | **Disconnect server** on the server's **Settings** tab, or **Disconnect** on the **Servers** page for a server that stopped reporting | The server stops using the license at its next check-in |

- A server whose license comes from `DAGU_LICENSE` or `DAGU_LICENSE_KEY` cannot disconnect itself. Remove the variable and restart Dagu.
- A server that still has the server key connects again when it restarts. Replace the key to prevent that.
- Slots are never freed automatically. A server that is gone for good keeps its slot until it is disconnected.

## Related

- [Connect a Server](/overview/console-connect)
- [Monitoring](/overview/console-monitoring): what a connected server reports
- [Plans and Licenses](/overview/self-host-license): how many servers each plan covers
