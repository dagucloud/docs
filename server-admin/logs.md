---
description: Find the logs of the Dagu server and of each run, change the log format and level, and turn on HTTP access logs.
---

# Logs

Dagu writes application logs (server, scheduler, worker, and run activity) to standard error, where the service manager collects them, plus optional HTTP access logs from the web server. Run logs and step output go to files in the state directory of the run's [namespace](/server-admin/namespaces), or under `paths.log_dir` when you set it.

## Find a Log

| Log | Where |
| --- | --- |
| Server on Linux | `journalctl -u dagu`, or `journalctl --user -u dagu` for a user service |
| Server on macOS | `~/Library/Logs/Dagu/` |
| Server on Windows | `C:\ProgramData\Dagu\logs\` |
| Server in a container | `docker logs dagu` |
| A run and its steps | The run's page in the UI, or `data/namespaces/<namespace>/logs/<dag name>/` under `DAGU_HOME` |
| Audit log | The [**Audit Logs** tab](/web-ui/events#audit-logs), or `logs/admin/audit/` |

A server that you start by hand writes to its console instead.

A run's logs are deleted with the run. See [Delete Old Runs](/server-admin/delete-old-runs).

## Settings

| Setting | Env | Default | Effect |
| --- | --- | --- | --- |
| `log_format` | `DAGU_LOG_FORMAT` | `text` | `text` or `json` |
| `debug` | `DAGU_DEBUG` | `false` | Adds `DEBUG` messages with source locations, and request headers in access logs |
| `access_log_mode` | `DAGU_ACCESS_LOG_MODE` | `none` | Which HTTP requests are logged; see below |
| `paths.log_dir` | `DAGU_LOG_DIR` | `logs` in the state directory of each namespace | Where run logs and step output are written |

Request headers make each access log entry much larger, so turn `debug` on only while you diagnose a problem. Restart the server after changing these settings.

## HTTP Access Logs

| `access_log_mode` | Logs |
| --- | --- |
| `none` | No HTTP requests. Application logs, warnings and errors included, are unaffected. |
| `non-public` | Every request except the health, login, and initial setup endpoints, and the metrics endpoint when metrics are public. |
| `all` | Every request. |

When a reverse proxy already records HTTP requests, keep `none` to avoid duplicate logs.
