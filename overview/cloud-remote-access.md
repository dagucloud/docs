---
description: Turn on remote access so that your Dagu Cloud workspace can act on a self-hosted server, and choose the highest role that it gets.
---

# Remote Access

Remote access is a setting on your server that lets your Dagu Cloud workspace act on it. It is off until an admin turns it on. In Dagu, the setting is named **Remote MCP**.

It allows two things:

| Use | How |
| --- | --- |
| [Manage runs](/overview/console-manage-runs) in a browser | Buttons in [Dagu Console](https://console.dagu.sh) |
| [Use an MCP client](/mcp/dagu-cloud), such as Claude or ChatGPT | The MCP URL `https://console.dagu.sh/mcp` |

The server connects out to Dagu Cloud and receives each call over that connection, so it needs no public address, open port, or API key. You choose the highest role that any call gets.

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

Members can now [manage runs](/overview/console-manage-runs) in Dagu Console. To connect an MCP client, see [Dagu Cloud MCP](/mcp/dagu-cloud#connect).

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

When the server does not connect, check **Connection** in the **Remote MCP** section.

| You see | Fix |
| --- | --- |
| Access from Dagu Cloud needs a plan or a trial. | Select **Start free trial**, or choose Team or Pro in Dagu Console. The server asks again within 10 minutes. |
| A network error | Allow outbound HTTPS to `console.dagu.sh` and `relay.dagu.sh`. The server retries at least once a minute. |
| **Set in configuration**, with no **Change** | `cloud.remote_access` or `cloud.remote_approvals` is set. Edit it and restart Dagu. |

When the server is connected but an action is refused, see [Manage Runs](/overview/console-manage-runs#troubleshooting) for Console, and [Dagu Cloud MCP](/mcp/dagu-cloud#troubleshooting) for MCP clients.

## Related

- [Manage Runs](/overview/console-manage-runs): the actions in Dagu Console
- [Dagu Cloud MCP](/mcp/dagu-cloud): connect clients and set workspace limits
- [Security and Data Flow](/overview/security): every connection a server makes
- [Plans and Licenses](/overview/self-host-license): connect a server and start a trial
