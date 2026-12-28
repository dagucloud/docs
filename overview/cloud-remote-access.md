---
description: Turn on Remote MCP so that Claude, ChatGPT, and other MCP clients can use a self-hosted server through Dagu Cloud, and choose the highest role that they get.
---

# Turn On Remote MCP

[Remote MCP](/mcp/dagu-cloud) lets MCP clients, such as Claude, ChatGPT, and coding agents, use this server through Dagu Cloud. They read logs, start, retry, and stop runs, and edit DAGs, up to the role that you choose.

It is a setting on each server, and it is off until an admin turns it on. The server connects out to Dagu Cloud and receives each call over that connection, so it needs no public address, open port, or API key.

After you turn it on, [connect a client](/mcp/dagu-cloud-clients) to `https://console.dagu.sh/mcp`.

::: tip Buttons in Dagu Console
The same setting turns on **Retry**, **Stop**, and the other buttons in Dagu Console, which use the same MCP tools. See [Manage Runs](/overview/console-manage-runs).
:::

## Before You Begin {#requirements}

- **Server:** started with `dagu server` or `dagu start-all`.
- **Connection:** the server is [connected to Dagu Cloud](/overview/console-connect). Offline licenses cannot use Remote MCP.
- **Plan:** the workspace is on Team or Pro, or in a [trial](/overview/self-host-license#trial).
- **Network:** outbound HTTPS to `console.dagu.sh` and `relay.dagu.sh`.
- **Role:** `admin` on the server.

## Turn It On {#turn-it-on}

1. In Dagu, open **Administration** › **Plan & features**.
2. In the **Remote MCP** section, select **Turn on**.
3. Choose the highest role a call may get. See [Choose a Role](#levels).
4. Select **Turn on**.

Within a few seconds, **Connection** shows **Connected**. No restart is needed.

![The Remote MCP section on the Settings page. Role is Operator, the Human tasks switch is on, Connection is Connected, and Last call shows Claude, alex@example.com, 3 minutes ago. Below are the MCP URL with a copy button and the steps to connect Claude, ChatGPT, and Claude Code.](/cloud-remote-access-settings.png)

Now [connect an MCP client](/mcp/dagu-cloud-clients).

On a server not yet connected, check **Remote MCP through Dagu Cloud** on the **Connect to Dagu Cloud** card instead, and choose the role there. See [Connect a Server](/overview/console-connect#from-the-web-ui).

::: warning Developer runs any command
**Developer** is preselected, and it lets calls create DAGs whose steps run any command on the host as Dagu's OS user. Choose it only for people you would give a shell on that host.
:::

## Choose a Role {#levels}

| Role | A call may | Choose it for |
| --- | --- | --- |
| **Viewer** | Read DAGs, runs, and logs | Answering questions about failures |
| **Operator** | Also start, enqueue, retry, and stop runs of existing DAGs | Running and recovering workflows |
| **Developer** | Also create and edit DAGs, and run inline specs | Writing workflows from a coding agent |

The role is a ceiling. Each person gets the lower of this role and the **Server role** a workspace owner gives them in Dagu Cloud. MCP clients are also limited by the access chosen when they connected and by the workspace's **MCP policy**. See [Control What a Client Can Do](/mcp/dagu-cloud-access#what-a-call-may-do).

At every role:

- No call gets `manager` or `admin`. Calls reach only the MCP tools, never the terminal, users, API keys, the license, or these settings.
- Dagu Cloud signs each call for one request to this server. The signature expires after one minute and is accepted once. See [How a Remote Call Is Checked](/overview/security#how-a-remote-call-is-checked).
- The role applies in every [namespace](/web-ui/namespaces) on the server, also when `auth.mode` is `none` or `basic`.
- Calls arrive over the server's own connection, so your reverse proxy, `ip_access.allowed_ips`, and [external authorization](/server-admin/authentication/external-authorization) hook do not check them.
- Every role reads logs. What an MCP client reads goes to its model provider. See [Data](/mcp/dagu-cloud-access#data).

## Let Calls Approve Waiting Steps {#approvals}

Turn on **Human tasks** in the **Remote MCP** section. It is off by default and needs **Operator** or **Developer**.

With it on, MCP clients can approve, reject, or push back a step that waits for a person. The workspace's **MCP policy** and the client's connection must allow approvals too. **Approve** and **Reject** in Dagu Console also need this setting.

The setting also covers [releasing a held step and setting a step's status](/mcp/tools#step-control). The tools of Dagu Cloud do not include these two.

With it off, a client's decision is refused, and the run keeps waiting.

## Set It in Configuration {#in-configuration}

For servers managed as code, set both choices in the [configuration file](/server-admin/reference#configuration-file):

```yaml
cloud:
  remote_access: operator   # off, viewer, operator, or developer
  remote_approvals: false
```

The environment variables are `DAGU_CLOUD_REMOTE_ACCESS` and `DAGU_CLOUD_REMOTE_APPROVALS`.

- **A key you set wins over the UI**, `off` and `false` included. The section shows **Set in configuration**. To change it, edit the value and restart Dagu.
- **A key you leave unset is chosen in the UI**, and saved in `cloud/access-settings.json` under `paths.data_dir`. In a container, persist that directory, or Remote MCP turns off at each restart.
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

## Turn It Off {#turn-it-off}

Select **Turn off** in the **Remote MCP** section. The server closes its connection, calls in flight end, and new calls are refused. Monitoring and the license keep working.

To stop one person or one client and keep the server open to others, end the connection or lower the person's **Server role** in Dagu Cloud. See [Revoke Access](/mcp/dagu-cloud-access#revoke-access).

## Troubleshooting

When the server does not connect, check **Connection** in the **Remote MCP** section.

| You see | Fix |
| --- | --- |
| Access from Dagu Cloud needs a plan or a trial. | Select **Start free trial**, or choose Team or Pro in Dagu Console. The server asks again within 10 minutes. |
| A network error | Allow outbound HTTPS to `console.dagu.sh` and `relay.dagu.sh`. The server retries at least once a minute. |
| **Set in configuration**, with no **Change** | `cloud.remote_access` or `cloud.remote_approvals` is set. Edit it and restart Dagu. |

When the server is connected but an action is refused, see [Connect a Client](/mcp/dagu-cloud-clients#troubleshooting) for MCP clients, and [Manage Runs](/overview/console-manage-runs#troubleshooting) for Dagu Console.

## Related

- [Connect a Client](/mcp/dagu-cloud-clients): add the endpoint and sign in
- [Access and Security](/mcp/dagu-cloud-access): every limit on a call, and how to revoke access
- [Manage Runs](/overview/console-manage-runs): the buttons in Dagu Console
- [Security and Data Flow](/overview/security): every connection a server makes
- [Plans and Licenses](/overview/self-host-license): connect a server and start a trial
