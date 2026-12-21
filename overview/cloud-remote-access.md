---
description: Let your Dagu Cloud workspace read logs, retry and stop runs, and approve waiting steps on a self-hosted server, from Dagu Console or MCP clients. The server connects out, and you set the highest role.
---

# Remote Access

Remote access lets people in your Dagu Cloud workspace act on this server from outside your network. Members read logs, retry and stop runs, and approve waiting steps in [Dagu Console](https://console.dagu.sh). Their MCP clients, such as Claude and ChatGPT, do the same through `https://console.dagu.sh/mcp`.

The server opens an outbound connection to Dagu Cloud and receives each call over it, so it needs no public address, open port, or API key. Remote access is off until you turn it on, and you choose the highest role any call gets.

<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-architecture-portrait.svg" width="480" height="790">
  <img src="/mcp/mcp-architecture.svg" width="720" height="500" alt="An MCP client connects to Dagu Console at console.dagu.sh with OAuth. Dagu Console sends signed calls through the relay at relay.dagu.sh to Dagu servers over a WebSocket each server opens, and servers report to Dagu Console. Servers accept no inbound connections." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

To connect an MCP client straight to the server with an API key instead, see the [MCP Quickstart](/mcp/quickstart).

## Before You Begin {#requirements}

- **Version:** Dagu v2.22 or later, started with `dagu server` or `dagu start-all`.
- **Connection:** the server is [connected to Dagu Cloud](/overview/self-host-license#connect-a-server). Offline licenses cannot use remote access.
- **Plan:** the workspace is on Team or Pro, or in a [trial](/overview/self-host-license#trial).
- **Network:** outbound HTTPS to `console.dagu.sh` and `relay.dagu.sh`.
- **Role:** `admin` on the server.

## Turn On Remote Access {#turn-it-on}

1. In Dagu, open **Administration** › **Settings**.
2. In the **Remote MCP** section, select **Turn on**.
3. Choose the highest role a call may get. See [Choose a Role](#levels).
4. Select **Turn on**.

Within a few seconds, **Connection** shows **Connected**. No restart is needed.

![The Remote MCP section on the Settings page. Role is Operator, the Human tasks switch is on, Connection is Connected, and Last call shows Claude, alex@example.com, 3 minutes ago. Below are the MCP URL with a copy button and the steps to connect Claude, ChatGPT, and Claude Code.](/cloud-remote-access-settings.png)

Members can now act on runs from Dagu Console. To connect an MCP client, copy the **MCP URL** and follow **Connect a client**, or see [Dagu Cloud MCP](/mcp/dagu-cloud#connect) for every client.

On a server not yet connected, check **Remote MCP through Dagu Cloud** on the **Connect to Dagu Cloud** card instead, and choose the role there. See [Connect a Server](/overview/self-host-license#from-the-web-ui).

::: warning Developer runs any command
**Developer** is preselected, and it lets calls create DAGs whose steps run any command on the host as Dagu's OS user. Choose it only for people you would give a shell on that host.
:::

## Choose a Role {#levels}

| Role | A call may | Choose it for |
| --- | --- | --- |
| **Viewer** | Read DAGs, runs, and logs | Answering questions about failures |
| **Operator** | Also start, enqueue, retry, and stop runs of existing DAGs | Running and recovering workflows |
| **Developer** | Also create and edit DAGs, and run inline specs | Writing workflows from a coding agent |

The role is a ceiling. Each person gets the lower of this role and the **Server role** a workspace owner gives them in Dagu Cloud. MCP clients are also limited by the access chosen when they connected and by the workspace's **MCP policy**. See [Control What a Client Can Do](/mcp/dagu-cloud#what-a-call-may-do).

At every role:

- No call gets `manager` or `admin`. Calls reach only the MCP tools, never the terminal, users, API keys, the license, or these settings.
- Dagu Cloud signs each call for one request to this server. The signature expires after one minute and is accepted once. See [How a Remote Call Is Checked](/overview/security#how-a-remote-call-is-checked).
- The role applies in every workspace on the server, also when `auth.mode` is `none` or `basic`.
- Calls arrive over the server's own connection, so your reverse proxy, `ip_access.allowed_ips`, and [external authorization](/server-admin/authentication/external-authorization) hook do not check them.
- Every role reads logs. What an MCP client reads goes to its model provider. See [Data](/mcp/dagu-cloud#data).

## Let Calls Approve Waiting Steps {#approvals}

Turn on **Human tasks** in the **Remote MCP** section. It is off by default and needs **Operator** or **Developer**.

With it on, members can select **Approve** and **Reject** in Dagu Console, and MCP clients can approve, reject, or push back a step that waits for a person. A client also needs approvals allowed by the workspace's **MCP policy** and by its connection.

With it off, those buttons are disabled, a client's decision is refused, and the run keeps waiting.

## Act on Runs from Console {#act-on-runs-from-dagu-console}

With remote access on, members act on this server's runs from Dagu Console. A run appears there once the server's [monitoring](/overview/console-monitoring) reports it.

| Action | Where | Needs |
| --- | --- | --- |
| **View log** | A run's page, or a failure alert | Viewer |
| **Retry** | A finished run's page, or a failure alert | Operator |
| **Stop** | A running run's page, or an alert for a run that runs too long | Operator |
| **Approve**, **Reject** | A waiting run's page, linked from **Needs attention** on **Overview** | Operator and **Human tasks** |

Each member gets the lower of their **Server role** and this server's role. A button the member cannot use is disabled and says why.

**View log** shows the last 200 lines of a step's log, and Dagu Cloud does not keep them. A step that asks for a form, or a wait inside a sub-workflow, opens in Dagu instead.

## Set It in Configuration {#in-configuration}

For servers managed as code, set both choices in the [configuration file](/server-admin/reference#configuration-file):

```yaml
cloud:
  remote_access: operator   # off, viewer, operator, or developer
  remote_approvals: false
```

The environment variables are `DAGU_CLOUD_REMOTE_ACCESS` and `DAGU_CLOUD_REMOTE_APPROVALS`.

- **A key you set wins over the UI**, `off` and `false` included. The section shows **Set in configuration**. To change it, edit the value and restart Dagu.
- **A key you leave unset is chosen in the UI**, and saved in `cloud/access-settings.json` under `paths.data_dir`. In a container, persist that directory, or remote access turns off at each restart.
- **From a shell**, `dagu license activate --remote-access operator` connects the server and saves the role as the UI does.
- **With several server processes**, each holds its own connection. Processes that share the data directory apply a change within 5 seconds.

## Review Remote Calls {#audit-log}

**Last call** in the **Remote MCP** section shows the latest call: the client, the person, and when. **Recent MCP calls** below it lists the last eight, with the tool, action, target, person, and any failure.

Every call is in the server's [audit log](/mcp/auditability), with the person's email as **Actor**. Open **Monitor** › **Events**, select the **Audit Logs** tab, and select **MCP**. Select a row to see where a call came from:

| Field | Value |
| --- | --- |
| **Credential type** | `cloud` |
| **Credential ID** | The person's connection to Dagu Cloud |
| `credential_name` | The MCP client's name, or `Dagu Console` |
| `subject_id` | `cloud:` and the person's Dagu Cloud user ID |
| `cloud_workspace` | The Dagu Cloud workspace the call came from |

To list only remote calls, call `GET /api/v1/audit?credentialType=cloud`. To keep the entries in Dagu Cloud as well, see [Audit Logs in Dagu Console](/overview/console-audit-logs).

## Turn Off Remote Access {#turn-it-off}

Select **Turn off** in the **Remote MCP** section. The server closes its connection, calls in flight end, and new calls are refused. Monitoring and the license keep working.

To stop one person or one client and keep the server open to others, end the connection or lower the person's **Server role** in Dagu Cloud. See [Revoke Access](/mcp/dagu-cloud#revoke-access).

## Troubleshooting

### The Server Does Not Connect

Check **Connection** in the **Remote MCP** section.

| You see | Fix |
| --- | --- |
| Access from Dagu Cloud needs a plan or a trial. | Select **Start free trial**, or choose Team or Pro in Dagu Console. The server asks again within 10 minutes. |
| A network error | Allow outbound HTTPS to `console.dagu.sh` and `relay.dagu.sh`. The server retries at least once a minute. |
| **Set in configuration**, with no **Change** | `cloud.remote_access` or `cloud.remote_approvals` is set. Edit it and restart Dagu. |

### A Member's Action Is Refused

Dagu Console shows why next to the disabled button or after the action.

| Message | Fix |
| --- | --- |
| The server is not connected for calls. | Start the server, and check that **Connection** shows **Connected**. |
| Remote access on this server allows only reading. | Change the role to **Operator** or **Developer**. |
| Remote approvals are off on this server. | Turn on **Human tasks**. |
| This server's Dagu is too old for calls from Dagu Cloud. | Upgrade the server to v2.22 or later. |
| The server refused Dagu Cloud's signature. | Sync the server's clock with NTP. A signature is valid for one minute. |
| The server did not answer in time. | The action may have run anyway. Check the run before you try again. |

For the messages an MCP client shows, see [Dagu Cloud MCP](/mcp/dagu-cloud#troubleshooting).

## Related

- [Dagu Cloud MCP](/mcp/dagu-cloud): connect clients and set workspace limits
- [Security and Data Flow](/overview/security): every connection a server makes
- [Plans and Licenses](/overview/self-host-license): connect a server and start a trial
