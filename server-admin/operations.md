---
description: Run Dagu in production. Service setup, graceful shutdown, resource monitoring, logs and history retention, alerting, and the environment steps receive.
---

# Operations

This page covers the day-to-day running of a production server: how it starts and stops, what to monitor, how to get alerted, where logs go, when old runs are deleted, and which environment variables reach your steps.

## Running as a Service

The [script installer](/getting-started/installation/) sets up a service for you. To write one yourself, follow the page for your platform:

| Platform | Guide |
| --- | --- |
| Linux | [systemd](/server-admin/deployment/systemd) |
| macOS | [launchd](/server-admin/deployment/macos) |
| Windows | [Windows Service](/server-admin/deployment/windows) |
| Containers | [Docker](/server-admin/deployment/docker), [Docker Compose](/server-admin/deployment/docker-compose), [Kubernetes](/server-admin/deployment/kubernetes) |

Whether runs in progress survive a restart depends on the service manager. See [Keep Runs Across Restarts](/server-admin/upgrades#keep-runs-across-restarts).

## Graceful Shutdown

`dagu start-all`, `dagu server`, `dagu scheduler`, and `dagu worker` shut down on `SIGTERM` or `SIGINT`. By default, the first three then exit, and the runs that they started keep going unless the service manager ends them. Two settings change what happens to those runs:

```mermaid
flowchart LR
    S[SIGTERM<br/>or SIGINT] --> D{drain_timeout?}
    D -- set --> W[Start no new runs,<br/>wait for running ones]
    D -- 0 --> P
    W --> P{enable_propagation?}
    P -- true --> F[Signal remaining runs,<br/>wait for cleanup, exit]
    P -- false --> X[Exit, remaining<br/>runs keep going]
```

```yaml
# config.yaml
signal_handling:
  drain_timeout: 5m          # DAGU_SIGNAL_DRAIN_TIMEOUT, default 0 (no wait)
  enable_propagation: true   # DAGU_SIGNAL_PROPAGATION, default false
```

- **`drain_timeout`** lets runs finish before Dagu stops. Use it in containers, where stopping the container ends every run inside it.
- **`enable_propagation`** stops the remaining runs cleanly. Each run stops its steps within its [cleanup time](/writing-workflows/execution-control#cleanup-timeout), runs its `abort` and `exit` handlers, and records its final status. Runs that start after the signal arrives are not included.

**`dagu worker` always stops its runs** in this clean way, once `drain_timeout` has passed. It waits up to `worker.shutdown_timeout` (default `60s`) for them to end, then cancels them.

While Dagu waits, a repeated `SIGTERM` is ignored, because container runtimes and service managers can send it more than once. A second `SIGINT`, such as pressing Ctrl+C again, exits immediately.

```text
level=INFO msg="Waiting for running DAG processes to finish" processes=1 timeout=5m0s
level=INFO msg="Running DAG processes finished"
```

When the timeout passes first, Dagu logs `DAG processes still running after the drain timeout`.

Give the service manager more time than the drain plus the slowest cleanup: raise `TimeoutStopSec` in a systemd unit, or `stop_grace_period` in Docker Compose. `docker stop` waits only 10 seconds by default.

## Monitoring

| Need | Use |
| --- | --- |
| Failures, missed deadlines, and server health across many servers, with alerts | [Dagu Console Monitoring](#monitoring-across-servers) |
| CPU, memory, disk, and load of one server | [Resource Monitoring](#resource-monitoring) |
| Metrics for Prometheus and Grafana | `/api/v1/metrics` on the server. See [Prometheus Metrics](/server-admin/prometheus-metrics). |
| Traces of runs and steps | [OpenTelemetry](/server-admin/opentelemetry) |
| Liveness probes | `GET /api/v1/health` on the server, `GET /health` on port `8090` of `dagu scheduler` |

### Monitoring Across Servers

Connect servers to Dagu Console and turn on [Monitoring](/overview/console-monitoring) to see them in one place. Dagu Console alerts by email, chat, PagerDuty, or webhook when a workflow fails, misses its deadline, or runs far past its usual time, and when a server stops reporting or its disk is almost full. See [Alerts and Email](/overview/console-monitoring-alerts). The server reports over outbound HTTPS and sends metadata only.

### Resource Monitoring

The **System Status** page charts the CPU, memory, disk, and load average of the server. Disk is the disk that holds the data directory. In a container with limits, CPU and memory are measured against those limits.

![Resource Usage charts on the System Status page](/operations-resource-usage.png)

```yaml
# config.yaml
monitoring:
  retention: 24h   # DAGU_MONITORING_RETENTION, how long history is kept in memory
  interval: 5s     # DAGU_MONITORING_INTERVAL, how often a sample is taken
```

History is kept in memory and starts empty after a restart. To read it from a script:

```bash
curl -H "Authorization: Bearer $DAGU_API_TOKEN" \
  'http://localhost:8080/api/v1/services/resources/history?duration=30m'
```

`duration` defaults to `1h` and is capped at `retention`. The endpoint needs the developer, manager, or admin role.

## Alerting

| Want | Use |
| --- | --- |
| Slack, Teams, Google Chat, email, Telegram, webhook, or command alerts managed in the UI | [Notifications](/web-ui/notifications) |
| PagerDuty or SolarWinds incidents that open on failure and resolve on recovery | [Incident Routing](/web-ui/incidents) |
| Email from a DAG definition | [Email Notifications](/writing-workflows/email-notifications) |
| Any call from a DAG on failure or success | [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| Alerts from Prometheus | [Alerting Rules](/server-admin/prometheus-metrics#alerting-rules) |
| Alerts across servers | [Dagu Console alerts](/overview/console-monitoring-alerts) |

## Logging

Dagu writes application logs (server, scheduler, worker, and run activity) to standard error, where the service manager collects them, plus optional HTTP access logs from the web server. Run logs and step output go to files in the state directory of the run's [namespace](/web-ui/namespaces), or under `paths.log_dir` when you set it.

| Setting | Env | Default | Effect |
| --- | --- | --- | --- |
| `log_format` | `DAGU_LOG_FORMAT` | `text` | `text` or `json` |
| `debug` | `DAGU_DEBUG` | `false` | Adds `DEBUG` messages with source locations, and request headers in access logs |
| `access_log_mode` | `DAGU_ACCESS_LOG_MODE` | `none` | Which HTTP requests are logged; see below |
| `paths.log_dir` | `DAGU_LOG_DIR` | `logs` in the state directory of each namespace | Where run logs and step output are written |

Request headers make each access log entry much larger, so turn `debug` on only while you diagnose a problem. Restart the server after changing these settings.

### HTTP Access Logs

| `access_log_mode` | Logs |
| --- | --- |
| `none` | No HTTP requests. Application logs, warnings and errors included, are unaffected. |
| `non-public` | Every request except the health, login, and initial setup endpoints, and the metrics endpoint when metrics are public. |
| `all` | Every request. |

When a reverse proxy already records HTTP requests, keep `none` to avoid duplicate logs.

## Delete Old Runs {#log-cleanup}

Dagu deletes old runs by itself. Deleting a run removes its status, log, step output, sub-DAG logs, artifact directory, and work directory.

### Set How Long a DAG Keeps Runs {#history-retention}

Each DAG keeps its runs for `hist_retention_days` days, 30 by default. Set it in a DAG, or in [`base.yaml`](/server-admin/base-config) for every DAG of a namespace:

```yaml
hist_retention_days: 7
```

- Old runs are deleted when the DAG starts its next run. A DAG that no longer runs keeps its history until you delete it or set a [server-wide retention](#server-wide-retention).
- To keep a number of runs instead of days, set `hist_retention_runs`. A DAG cannot set both.
- `0` means the default of 30 days. A negative value is rejected.

### Limit the History of the Whole Server {#server-wide-retention}

`dag_runs.retention_days` in `config.yaml` limits the history of every DAG on the server, including DAGs that no longer run or whose file was deleted:

```yaml
dag_runs:
  retention_days: 90   # DAGU_DAG_RUNS_RETENTION_DAYS, default 0 (off)
```

Dagu then keeps each finished run for `retention_days` or for the `hist_retention_days` of its DAG, whichever is longer. The time counts from the last update of the run or its sub-runs. A run with an unfinished sub-run stays. The setting also covers runs on workers. A negative value is rejected.

The scheduler deletes older runs once a day. The first deletion starts 5 minutes after the scheduler starts and can be large. Scheduling goes on meanwhile.

Some runs stay longer:

- **DAGs that keep a number of runs:** the setting does not apply to a DAG with `hist_retention_runs`, or to a [service](/writing-workflows/services#history) without its own `hist_retention_days`. If a service sets `hist_retention_days`, the daily deletion keeps its 10 newest runs.
- **DAGs without a file:** if the file is missing or does not load, Dagu uses the retention recorded with the newest run. If there is no such record, the history stays until you delete it with `dagu rm --history`.

### Delete Runs by Hand {#delete-runs-by-hand}

Use [`dagu rm --history`](/getting-started/cli#rm):

```bash
dagu rm -H --dry-run my-workflow          # preview
dagu rm -H --older-than 30d my-workflow   # remove runs older than 30 days
dagu rm -H -d my-workflow                 # remove history and the DAG file
```

The command keeps active runs, and asks before it deletes unless `--force` is set. It ignores `dag_runs.retention_days`. Use [`dagu history`](/getting-started/cli#history) to review runs first, or `dagu history --format json` to export them.

## Environment Variables That Reach Steps {#environment-variable-filtering}

<a id="security"></a>Steps and sub-DAG runs do not inherit the whole environment of the Dagu process. From it, Dagu passes only the variables in this table and those that you add to the configuration. It never passes its own credentials.

| Passed to steps | Names |
| --- | --- |
| Unix and macOS | `PATH`, `HOME`, `USER`, `SHELL`, `TMPDIR`, `TERM`, `EDITOR`, `VISUAL`, `LANG`, `LC_ALL`, `LC_CTYPE`, `TZ`, `LD_LIBRARY_PATH`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR`, `DISPLAY`, `XAUTHORITY`, `DBUS_SESSION_BUS_ADDRESS`, `SSH_AUTH_SOCK`, `DOCKER_HOST`, `DOCKER_TLS_VERIFY`, `DOCKER_CERT_PATH`, `DOCKER_API_VERSION` |
| Windows | `USERPROFILE`, `SYSTEMROOT`, `WINDIR`, `SYSTEMDRIVE`, `COMSPEC`, `PATHEXT`, `TEMP`, `TMP`, `PATH`, `PSMODULEPATH`, `HOME`, `TZ`, `APPDATA`, `LOCALAPPDATA`, `USERNAME`, `USERDOMAIN`, `PROGRAMFILES`, `PROGRAMFILES(X86)`, `PROGRAMDATA`, `SSH_AUTH_SOCK`, `SSH_AGENT_PID`, `DOCKER_HOST`, `DOCKER_TLS_VERIFY`, `DOCKER_CERT_PATH`, `DOCKER_API_VERSION` |
| All platforms, by prefix | `DAGU_`, `DAG_`, `LC_`, `KUBERNETES_` |

Matching is case-sensitive on Unix and case-insensitive on Windows. To pass more variables that exist in the Dagu process environment, list them in the server configuration:

```yaml
env_passthrough:            # DAGU_ENV_PASSTHROUGH=SSL_CERT_FILE,HTTPS_PROXY
  - SSL_CERT_FILE
  - HTTPS_PROXY
env_passthrough_prefixes:   # DAGU_ENV_PASSTHROUGH_PREFIXES=AWS_
  - AWS_
```

Every variable is still available for `${VAR}` expansion while Dagu parses the DAG, so a workflow can copy a value into its own `env:`. See [Environment Variables](/writing-workflows/environment-variables#referencing-system-variables).

**Dagu's own credentials are never passed or expanded,** even though they start with `DAGU_`, and `env_passthrough` does not change this:

- `DAGU_AUTH_BASIC_PASSWORD`, `DAGU_AUTH_OIDC_CLIENT_SECRET`, `DAGU_AUTH_TOKEN_SECRET`, `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD`
- `DAGU_ENCRYPTION_KEY`, `DAGU_SECRETS_VAULT_TOKEN`, `DAGU_LICENSE`, `DAGU_LICENSE_KEY`, `DAGU_CLOUD_RUN_KEY`
- `DAGU_PEER_TOKEN`, `DAGU_WORKER_INVITE`, `DAGU_TUNNEL_TAILSCALE_AUTH_KEY`
- `DAGU_GITSYNC_AUTH_TOKEN`, `DAGU_GITSYNC_AUTH_SSH_PASSPHRASE`, `DAGU_XLSX_PASSWORD`, `DAGU_MCP_API_KEY`
- The `_FILE` forms that name a file holding one of these, such as `DAGU_AUTH_BASIC_PASSWORD_FILE`. See [Secrets From Files](/server-admin/configuration#secrets-from-files).

Dagu's own processes, such as the `dagu start` process that runs a DAG, still receive them. A secret with `provider: env` cannot read them either, and the run fails. To give a step such a value, set it in Dagu's environment under another name too, and declare that name as a secret, which also masks the value in logs:

```yaml
secrets:
  - name: VAULT_TOKEN
    provider: env
    key: WORKFLOW_VAULT_TOKEN

steps:
  - id: read_config
    run: vault kv get secret/app
```

See [Secrets](/writing-workflows/secrets) for providers and masking.

## Related

- [Server Configuration](/server-admin/server)
- [Configuration Reference](/server-admin/reference)
- [Backup and Restore](/server-admin/backup-restore)
- [Troubleshooting](/server-admin/troubleshooting)
