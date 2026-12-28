---
description: What connecting a self-hosted server to Dagu Cloud gives you, how the connection works, and how many servers a workspace can hold.
---

# Servers

A server is one Dagu installation that you run yourself. Connect it to a [Dagu Console](https://console.dagu.sh) workspace to monitor it from outside your network, or to turn on the features of a [Team or Pro plan](/overview/self-host-license). Workflows still run on your server and its workers.

| To | See |
| --- | --- |
| Connect a server from the UI, a shell, or a container, or one without Internet access | [Connect a Server](/overview/console-connect) |
| Name or disconnect a server, or keep its identity in a container | [Manage Servers](/overview/console-servers-manage) |
| Choose what a server reports, and get alerts | [Monitoring](/overview/console-monitoring) |
| Use a server from Claude, ChatGPT, or a coding agent | [Remote MCP](/overview/cloud-remote-access) |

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

## Server Slots {#slots}

Each connected server takes one slot of its workspace. Workers take none.

| Workspace | Slots |
| --- | --- |
| No plan, or in a trial | 3 |
| Team | 3 |
| Pro | 15 |

A slot stays taken until the server is [disconnected](/overview/console-servers-manage#check-ins-and-disconnecting), also when the server is gone. The **Servers** page in Dagu Console lists every connected server with its status, Dagu version, and last report.
