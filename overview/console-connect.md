---
description: Connect a self-hosted server to a Dagu Console workspace from the UI, the command line, or a server key, or give an air-gapped server an offline license.
---

# Connect a Server

Connect your Dagu server to a [Dagu Console](https://console.dagu.sh) workspace to use [monitoring](/overview/console-monitoring), or the features of a [Team or Pro plan](/overview/self-host-license). A workspace without a plan can connect up to 3 servers for free.

| Your server | Use |
| --- | --- |
| Has a UI that you can open | [The UI](#from-the-web-ui) |
| You reach it only by shell | [The command line](#from-the-command-line) |
| Is a container, or one of many | [A server key](#with-a-server-key) |
| Cannot reach the Internet | [An offline license](#air-gapped-servers) |

## From the UI {#from-the-web-ui}

![The Connect to Dagu Cloud card on Plan & features: three reporting levels with Health, run status, and error messages selected, Remote MCP through Dagu Cloud unchecked, Start free trial checked, and the Connect and start trial button](/license-connect-card.png)

1. Open **Plan & features** as an administrator.
2. On the **Connect to Dagu Cloud** card, choose what the server reports. Check **Remote MCP through Dagu Cloud** to use the server from [MCP clients](/overview/cloud-remote-access) as well. **Start free trial** is checked by default; uncheck it to connect without starting the trial.
3. Select **Connect and start trial**, or **Connect for free** when the trial is unchecked.
4. Dagu Console opens in a new tab. Sign in or sign up, check that it shows the same code as Dagu, choose the workspace, and approve the server. Dagu waits up to an hour for the approval.

Dagu loads the license within a few seconds. The **Overview** card then shows the plan, workspace, server name, and last check-in, and **Manage in Dagu Console** opens the server's page.

## From the Command Line

Run `dagu license activate` without a key when the server's UI is not reachable from your browser:

```bash
dagu license activate --report runs
```

Dagu prints a URL. Open it in any browser and approve the server as a workspace owner. The license is saved once approved; restart a running Dagu server to load it.

- `--report` sets what the server reports: `runs`, `errors`, `health`, or `off`. Dagu asks when it is omitted. See [Monitoring](/overview/console-monitoring#from-the-command-line).
- `--remote-access` sets the highest role for calls through Dagu Cloud: `off`, `viewer`, `operator`, or `developer`.
- `dagu license check` prints the license status.

## With a Server Key

For containers, fleets, and other automated setups, select **Create server key** under **Add a server** on the **Servers** page in Dagu Console, and give the key to each server:

```bash
export DAGU_LICENSE_KEY=DAGU-XXXX-XXXX-XXXX-XXXX
```

The key also works as `license.key` in the configuration file, or in **License key** on **Plan & features**.

- Every server that starts with the key takes a slot until the workspace's slots are used up.
- **Replace server key** issues a new key. Servers already connected stay connected; the previous key stops connecting new ones.
- New servers, and servers that lost their data directory, need the current key.
- In a container, persist the data directory, or each restart takes another slot. See [Keep the Server's Identity](/overview/console-servers#keep-the-server-s-identity).

## Air-Gapped Servers {#air-gapped-servers}

A server that cannot reach Dagu Console uses an offline license, which never checks in. On a plan or during a trial:

1. On the **Servers** page in Dagu Console, open **Add a server**, enter a **Server name** under **Offline server**, and select **Add offline server**.
2. Copy the license token. It is shown once.
3. Give it to the server as `DAGU_LICENSE=<token>`, or save it to a file and set `DAGU_LICENSE_FILE`. Dagu also reads `license/license.jwt` in the data directory.

An offline server holds a slot until its license is revoked. A license made during a trial is valid until the trial ends. For central monitoring and alerts inside an air-gapped network, see [Private Control Plane](/server-admin/deployment/closed-network#private-control-plane).

## How It Connects

```mermaid
sequenceDiagram
    participant D as Dagu server
    participant C as Dagu Console
    actor O as Workspace owner
    D->>C: Request a license, with a code
    O->>C: Check the code, choose the workspace, approve
    C-->>D: Signed license
    loop Every hour
        D->>C: Check in
        C-->>D: License, renewed or changed
    end
```

The server always opens the connection. Connecting shares only the license check-in unless [monitoring](/overview/console-monitoring), [public webhook URLs](/server-admin/authentication/public-webhook-urls), or [Remote MCP](/overview/cloud-remote-access) is on. See [Security and Data Flow](/overview/security).

## Related

- [Manage Servers](/overview/console-servers): name, disconnect, and free slots
- [Plans and Licenses](/overview/self-host-license): what each plan turns on
- [`dagu license`](/getting-started/cli#license): the command reference
