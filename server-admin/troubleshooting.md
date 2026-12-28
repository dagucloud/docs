---
description: Symptom, cause, and fix tables for common Dagu server problems with schedules, runs, the scheduler lock, storage, sign-in, and secrets.
---

# Troubleshooting

Find the symptom in the tables below. Each row gives the usual cause and the fix. Log messages are quoted as Dagu writes them, so you can search for them in your logs. For a worker that does not connect, see [Troubleshoot Worker Connections](/server-admin/distributed/troubleshooting).

## First Checks

```bash
dagu version
dagu config                          # paths in use
dagu ps                              # runs in progress on this host
dagu history --limit 20              # recent runs
dagu status --run-id <run-id> <dag>  # one run in detail
journalctl -u dagu -n 200            # service logs (systemd)
curl -s http://localhost:8090/health # dagu scheduler only, not start-all
```

| Logs | Where |
| --- | --- |
| Server and scheduler | The service manager: `journalctl -u dagu`, `docker logs`, or the console that started Dagu |
| A run and its steps | `data/namespaces/<namespace>/logs/<dag name>/` under `DAGU_HOME`, or the run's page in the UI |
| Audit log | `logs/admin/audit/` |

Set `debug: true` (or `DAGU_DEBUG=true`) for `DEBUG` messages while you diagnose. See [Logging](/server-admin/operations#logging).

## Server and UI {#server-and-web-ui}

| Symptom | Cause | Fix |
| --- | --- | --- |
| Startup fails with `bind: address already in use` | Another process holds the port. | Stop that process, or set `port` (`DAGU_PORT`). |
| The UI opens on the host but not from other machines | `host` defaults to `127.0.0.1`. | Set `host: 0.0.0.0` (`DAGU_HOST`), or put a reverse proxy in front. See [Server Configuration](/server-admin/server). |
| The UI asks to create an admin account | No `auth.mode` is set, so builtin authentication is on and has no users yet. | Complete the setup page. See [Authentication](/server-admin/authentication/). |
| Everyone is signed out after a restart or a move | `data/auth/token_secret` changed or was not persisted. | Keep the `data` directory on persistent storage. |
| A DAG is missing from the list | The file does not validate, lies outside the DAGs directory, or is named `*.test.yaml`. | Run `dagu validate <file>`, and compare the path with the `DAGs directory` line of `dagu config`. Rename `*.test.yaml` files; see [Upgrades](/server-admin/upgrades#upgrading-from-2-27-0-or-earlier). |

## Schedules

| Symptom | Cause | Fix |
| --- | --- | --- |
| No schedule runs at all | No scheduler is active. | With `dagu scheduler`, `curl -s 'http://localhost:8090/health?role=active'` must return `200`. With `dagu start-all`, check that the service runs. |
| One DAG does not run, and `dagu ls -n` shows `-` as its next run | The DAG is suspended, or the scheduler is [paused](/writing-workflows/scheduling#pausing-the-scheduler). | Resume the DAG, or select **Resume** on **System Status**. |
| Runs start at the wrong hour | The schedule uses the server's time zone (`tz`, `DAGU_TZ`). | Set the time zone per schedule with `CRON_TZ=`. |
| Runs skip some days | A [business calendar](/writing-workflows/business-calendars) excludes them. | Preview with `dagu calendar fires <dag>`. |
| Slots missed during downtime never ran | The DAG has no `catchup_window`. | Set [`catchup_window`](/writing-workflows/scheduling#catchup-missed-run-replay). For a standby pair, see [`failover_recovery_window`](/server-admin/deployment/high-availability#settings). |
| A slot ran twice | A scheduler host runs 2.26.0 or older, or the data directory has a different path on each host. | Upgrade every host, and mount the data directory at the same path. See [High Availability](/server-admin/deployment/high-availability). |
| Both schedulers report `active` | They do not share a data directory. | Compare `dagu config` on each host, and confirm the shared volume is mounted on both. |

## Runs

| Symptom | Cause | Fix |
| --- | --- | --- |
| A run shows running, but its process is gone | The process was killed, or its host crashed. | The scheduler [marks it failed](/writing-workflows/scheduling#zombie-detection) within about 4 minutes and logs `Confirmed zombie DAG run, updated to failed status`. Opening the run in the UI or with `dagu status` repairs it sooner. |
| Runs were marked failed after a host crashed | Runs on a failed host are not resumed. | Set a DAG-level [`retry_policy`](/writing-workflows/durable-execution#root-retry-policy) to start them again. |
| Runs stop when the service restarts | The service manager ends every process of the service. | Set `KillMode=process`. See [Keep Runs Across Restarts](/server-admin/upgrades#keep-runs-across-restarts). |
| Runs stay queued | The queue is full, no scheduler is active, or no worker matches. | Open the run: **Run details** show why it waits. See [Reasons a Run Stays Queued](/server-admin/queues#queued-runtime-conditions). |

## Scheduler Lock Messages {#scheduler-lock-messages}

These messages come from `dagu scheduler` and `dagu start-all` when schedulers share a data directory.

| Log message | Meaning | What to do |
| --- | --- | --- |
| `Waiting to acquire scheduler lock` | This instance is a standby. Another scheduler holds the lock. | Expected on a standby. On a single server, look for a forgotten scheduler using the same data directory. |
| `Acquired scheduler lock` | This instance is now active. | Nothing. |
| `Took over the scheduler lock from a failed instance` | The previous active scheduler stopped renewing the lock. | Find out why that instance failed. Its host's logs have the cause. |
| `Failed to renew scheduler lock, will retry` | A renewal failed, usually on slow or unavailable storage. | Check the storage. If it continues past `scheduler.lock_stale_threshold`, this instance stops. |
| `Failed to check scheduler lock, will retry` | A standby could not read the lock. | Check the storage. The standby keeps waiting. |
| `Skipping scheduler tick: scheduler lock lease expired` | The instance has gone too long without a renewal and dispatches nothing. | It stops shortly. Check the storage and any host stalls. |
| `Scheduler lock lost, self-fencing` | The instance could no longer hold the lock and exits with status 1. | Confirm the supervisor restarted it. Then look for the cause in storage and host logs. |

## Storage

| Symptom | Cause | Fix |
| --- | --- | --- |
| `stale file handle` or other I/O errors on NFS | The mount is `soft`, or the storage server had an outage. | Mount with `hard`, and check the storage server. |
| `no space left on device` | The disk or its inodes are full. | Check with `df -h` and `df -i`. Lower `hist_retention_days`, set [`dag_runs.retention_days`](/server-admin/operations#server-wide-retention) to also remove the history of DAGs that no longer run, or remove old history with `dagu rm --history`. See [Delete Old Runs](/server-admin/operations#log-cleanup). |

## Sign-In and Secrets

| Symptom | Cause | Fix |
| --- | --- | --- |
| `secret store: decrypt ...` errors after a restore or a move | `data/auth/encryption_key` is not the original, or `DAGU_ENCRYPTION_KEY` changed. | Restore the original key from the [backup](/server-admin/backup-restore). |
| Dagu Console reports that all servers are in use | The server lost `data/license/` and registered as a new server. | Restore `data/license/`. See [Keep the server's identity](/overview/console-servers-manage#keep-the-server-s-identity). |

## Getting Help

See the [support policy](/server-admin/support-policy). A report is easiest to act on with the Dagu version, install method, operating system, storage type, and the relevant log lines with secrets removed.
