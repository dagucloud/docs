---
description: Send a Dagu server's audit entries to Dagu Console, so the record of who did what outlives the server, its disk, and its local retention.
---

# Audit Logs

A Dagu server keeps its [audit log](/server-admin/server#audit-logging) on its own disk, for 7 days by default. With `cloud.audit` on, it also sends the entries to [Dagu Console](https://console.dagu.sh), which keeps them for 90 days in the workspace's **Audit log**, beside the changes made in Dagu Console itself. That copy survives the server, its disk, and anyone who edits the local files afterwards.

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
| `changes` | Every entry except successful reads: every change, sign-in, and terminal session, and failed or denied reads |
| `all` | Every entry |

- **A successful read** is a successful call to a read-only MCP tool, such as `dagu_read`, or a successful MCP resource read. Any other tool or action is sent.
- **An MCP call** is sent as one entry, its result. The local log also keeps the call's `received` and `started` entries.
- **History**: when first turned on, the server sends the entries it still holds, at Dagu Console's pace.

The **Audit logs** card on **Plan & features** shows the level, what each entry carries, and where Dagu Console stores it. It is read-only: change `cloud.audit` in the configuration.

## What Is Sent

Each entry carries:

- its time, category, action, and result;
- the user ID, name, and IP address;
- the resource, workspace, credential, and MCP tool involved;
- where it came from (UI, API, MCP, or CLI), and a correlation ID that ties an MCP call to the changes it made;
- its details, which can include a run's parameters.

A terminal session has an entry for its start and one for its end, and nothing that was typed in it. Entries that Dagu 2.31.1 or earlier wrote can hold typed lines.

A field over its limit is cut, and the entry lists it under `truncated`. See [Limits](#limits).

### Masking

Every audit entry is masked when it is written, whether or not it is sent, so the local files and the server's **Audit Logs** page hold the masked entry too.

| Case | Behavior |
| --- | --- |
| **Replaced** | Values of secrets in Dagu's own store, and common token formats such as GitHub, AWS, and Slack tokens |
| **Masked again before sending** | Catches a secret added after its entry was written |
| **Left as written** | Fields Dagu generates or picks from a fixed set: ID, time, category, action, result. Every other field is masked |
| **Not caught** | Secrets from external providers such as Vault or AWS Secrets Manager, and values not in Dagu's store when the entry was written or sent |
| **Not sent** | An entry that could not be masked, as while secret values fail to load. It stays on the server |

Dagu Console's copy is not tamper-proof: a server administrator can still forge or drop entries before they leave the server.

## In Dagu Console

Workspace owners open **Audit log** in Dagu Console.

- **Shows** entries from every server that sends them, the changes made in Dagu Console to the workspace (members, servers, plan, alert settings), and each download or purge of the log, newest first.
- **Filters** by server, namespace, range (up to the last 90 days), category, action, user, and result.
- **Download** saves the matching entries as a JSON Lines file, up to 10 times an hour.
- **Retention** is 90 days after arrival, or longer on a custom plan. Deleting the workspace deletes them.
- **Location**: Dagu Console stores them in the United States.

## Limits

| Limit | Value |
| --- | --- |
| Daily quota | 5,000 entries and about 10 MB per server the plan pays for, shared by the workspace's servers. A trial gets a quarter of one server's. Days are UTC |
| Failures | Failed and denied entries may take a fifth of the daily quota. Past that, they are counted, not stored |
| Pace | One request every 5 seconds per server, in bursts of up to 10 |
| Request | Up to 1,000 entries and 1 MiB compressed |
| Entry | 16 KiB as JSON. Names and identifiers 256 bytes each, category and action 64 bytes |

- **Past the daily quota**, Dagu Console holds the workspace's servers back until 00:00 UTC. Their entries wait in the local files and go out then. **Today's audit quota** on the **Audit log** page shows how much is used.
- **A request that starts below the quota is stored whole**, so a day can end a little past it.
- **Gaps count as entries** toward the pace and the quota.

Longer retention, higher volume, and streaming to your SIEM or storage come with a custom plan. [Contact us](https://dagu.sh/contact).

## Delivery and Gaps

- **When**: within about 5 seconds of new entries, up to 1,000 per request. Nothing is sent while no entry is written.
- **At least once**: the server moves past entries only after Dagu Console stores them. A resent entry is stored once.
- **Outages**: while Dagu Console is unreachable or holds the server back, entries wait in the local files. Keep `audit.retention_days` longer than the longest outage you expect.
- **Stopping**: on a graceful stop, the server keeps sending for `cloud.audit_drain_timeout`, 25 seconds by default, which fits Kubernetes' 30-second grace period. Under `docker stop`, which kills after 10 seconds, set it to `8s`. `0` stops at once; any other value must be at least `5s`.

When the server knows entries were lost, the log shows a gap row for the time range:

| Reason | When |
| --- | --- |
| Deleted | Local retention deleted entries before they were sent |
| Stopped | The server stopped before it sent them. If its disk survives, they arrive after it starts again, and the gap says so |
| Not read or stored | A line in the local files could not be read, or Dagu Console could not store an entry |

A server killed without a stop signal, or a disk lost before its entries were sent, loses them with no gap.

## Servers That Come and Go

- **Without a persistent disk**, as on a spot VM or an autoscaled container, keep `<admin_logs_dir>/audit` and `<data_dir>/cloud` on a persistent volume. Otherwise entries not yet sent are lost with the disk.
- **Only the web server sends**: `dagu server` and `dagu start-all`. Workers and the coordinator write no audit entries.
- **`dagu secret`** writes its entries in its own process. They go out when it shares `DAGU_HOME` with a running web server. In a throwaway container, change secrets through the server's API instead.
- **Several processes**: in a distributed install, every process writes to the shared audit files, and one sends them.

## Turn It Off

Set `cloud.audit: off` and restart Dagu. Dagu Console keeps what it already has for its retention. Turned on again, the server resumes where it stopped; entries deleted in between show as a gap.

## Related Pages

- [Audit Logging](/server-admin/server#audit-logging): the server's local audit log
- [MCP Auditability](/mcp/auditability)
- [Plans and Licenses](/overview/self-host-license)
- [Configuration Reference](/server-admin/reference)
