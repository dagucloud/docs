---
description: Send a Dagu server's audit entries to Dagu Console, so the record of who did what outlives the server, its disk, and its local retention.
---

# Audit Logs

A Dagu server keeps its [audit log](/server-admin/server#audit-logging) on its own disk, for 7 days by default. With `cloud.audit` on, it also sends the entries to [Dagu Console](https://console.dagu.sh), which keeps them for 90 days in the workspace's **Audit log**, beside the changes made in Dagu Console itself. That copy survives the loss of the server or its disk, and later edits of the local files. An administrator of the server can still forge or drop entries before they are sent.

```mermaid
flowchart LR
    A["Change, sign-in, MCP call"] -->|masked| F["Local audit files · 7 days"]
    F --> P["Audit Logs page in Dagu"]
    F -->|HTTPS| C["Dagu Console · 90 days"]
```

Nothing changes locally: the server keeps writing its audit files and serving its own **Audit Logs** page.

## Requirements

- Local audit is on (`audit.enabled`, the default), which needs a license with audit logs: Team, Pro, or a trial.
- The server is connected to Dagu Console with a license that checks in. See [Connect a Server](/overview/console-connect).
- The workspace is on Team or Pro, or in a trial. Otherwise Dagu Console refuses the entries; the server keeps them and asks again every hour.
- The server can reach `https://console.dagu.sh`. No inbound port is needed.

## Turn It On

Set `cloud.audit`, or `DAGU_CLOUD_AUDIT`, and restart Dagu:

```yaml
cloud:
  audit: changes
```

| Level | Sends |
| --- | --- |
| `off` (default) | Nothing |
| `changes` | Every entry except successful reads: all changes, sign-ins, and terminal sessions, and everything that failed or was denied |
| `all` | Every entry |

A read is a call to a read-only MCP tool, such as `dagu_read`, or a read of an MCP resource.

For each MCP call, the server sends one entry, with the result. The local log also holds the entries `received` and `started` of the call.

When you turn this on for the first time, the server also sends the older entries that it still has.

In the UI, the **Audit logs** card under **Administration** › **Plan & features** shows the level, what each entry carries, and where Dagu Console stores it. You cannot change the level there.

## What Is Sent

Each entry carries:

- its time, category, action, and result;
- the user ID, name, and IP address;
- the resource, workspace, credential, and MCP tool involved;
- where it came from (UI, API, MCP, or CLI), and a correlation ID that ties an MCP call to the changes it made;
- its details, which can include a run's parameters.

A terminal session has an entry for its start and one for its end, and nothing that was typed in it. Entries that Dagu 2.31.1 or earlier wrote can hold typed lines.

An entry is at most 16 KiB, and each name or identifier in it at most 256 bytes. Dagu cuts what is longer, and lists the cut fields in the entry under `truncated`.

### Masking

Dagu masks secrets when it writes an entry, whether or not it sends the entry. The local files and the server's **Audit Logs** page therefore hold the masked entry too. Dagu masks each entry again before it sends it, in case a secret was added in the meantime.

Dagu masks the values of the secrets in its own store, and tokens in common formats, such as those of GitHub, AWS, and Slack. It checks every field except those whose value it generates or picks from a fixed set, such as the ID, the time, the category, the action, and the result.

It does not find these secrets:

- secrets from external providers, such as Vault or AWS Secrets Manager
- values that were not in Dagu's store when the entry was written or sent

If Dagu cannot mask an entry, for example because the secret values fail to load, the entry stays on the server.

## In Dagu Console

Workspace owners open **Audit log** in Dagu Console.

- **Shows** entries from every server that sends them, the changes made in Dagu Console to the workspace (members, servers, plan, alert settings), and each download or purge of the log, newest first.
- **Filters** by server, namespace, range (up to the last 90 days), category, action, user, and result.
- **Download** saves the matching entries as a JSON Lines file, up to 10 times an hour.
- **Retention** is 90 days after arrival, or longer on a custom plan. Deleting the workspace deletes them.
- **Location**: Dagu Console stores them in the United States.

## Limits

Dagu Console accepts a daily quota of entries. The servers of the workspace share it:

| Workspace | Daily quota (days are UTC) |
| --- | --- |
| Team or Pro | 5,000 entries and about 10 MB for each server that the plan pays for |
| Trial | A quarter of the quota of one server |

- **When the quota is used up,** new entries wait in the local files of each server until 00:00 UTC, and are sent then. **Today's audit quota** on the **Audit log** page shows how much is used.
- **Failed and denied entries** may use a fifth of the quota. Dagu Console counts further ones, but does not store them.

Longer retention, higher volume, and streaming to your SIEM or storage come with a custom plan. [Contact us](https://dagu.sh/contact).

## Delivery and Gaps

The server sends new entries within about 5 seconds. Dagu Console stores each entry once, even when the server sends it again.

- **Outages.** Entries wait in the local files while Dagu Console is unreachable or does not accept them. Set `audit.retention_days` to more days than the longest outage that you expect.
- **Containers and spot VMs.** Keep `<admin_logs_dir>/audit` and `<data_dir>/cloud` on a persistent volume. Otherwise, entries that were not sent are lost with the disk.
- **Shutdown.** When you stop a server gracefully, it goes on sending for up to `cloud.audit_drain_timeout`. The default of 25 seconds fits the 30 seconds that Kubernetes gives a Pod to stop. `docker stop` kills the server after 10 seconds, so set `8s` there. With `0`, the server stops at once. Any other value must be at least `5s`.

When the server knows that entries were lost, the **Audit log** shows a gap in their place, with the time range and one of these reasons:

| Reason | Cause |
| --- | --- |
| Deleted | Local retention deleted the entries before they were sent |
| Stopped | The server stopped before it sent them. If its disk survives, they arrive after the next start, and the gap says so |
| Not read or stored | The server could not read a line of its local files, or Dagu Console could not store an entry |

There is no gap when the server is killed without a stop signal, or loses its disk, before it sends the entries.

## Which Processes Send Entries {#servers-that-come-and-go}

`dagu server` and `dagu start-all` write audit entries and send them. When several of these processes share the audit files, one of them sends the entries of all. Workers and the coordinator write no audit entries.

The command `dagu secret` writes its own entries to the audit files. They are sent when the command uses the same `DAGU_HOME` as a running server. In a throwaway container, change secrets through the server's API instead.

## Turn It Off

Set `cloud.audit: off` and restart Dagu. Dagu Console keeps what it already has for its retention. Turned on again, the server resumes where it stopped; entries deleted in between show as a gap.

## Related Pages

- [Audit Logging](/server-admin/server#audit-logging): the server's local audit log
- [MCP Auditability](/mcp/auditability)
- [Plans and Licenses](/overview/self-host-license)
- [Configuration Reference](/server-admin/reference)
