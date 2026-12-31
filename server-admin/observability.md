---
description: Check that a Dagu server is healthy, find out what its runs did, and get an alert when a run fails or a server goes down.
---

# Observability

Check that the server is healthy, find out what its runs did, and get an alert when something fails.

| You want to know | Look at |
| --- | --- |
| Whether the server is up, and its CPU, memory, and disk | [Server Health](#resource-monitoring) |
| What a run or the server wrote | [Logs](/server-admin/logs) |
| Which runs failed or wait for someone | [Events](/web-ui/events#events) |
| Who changed or started something | [Audit Logs](/web-ui/events#audit-logs) |
| Trends in Prometheus and Grafana | [Metrics](/server-admin/prometheus-metrics) |
| Where the time in a run went | [Traces](/server-admin/opentelemetry) |

## Server Health {#resource-monitoring}

To check that a server is up, call its health endpoint, which needs no credential:

```bash
curl -fsS http://localhost:8080/api/v1/health
```

`dagu scheduler` answers on port `8090` instead, at `/health`.

The **System Status** page charts the CPU, memory, disk, and load average of the server. Disk is the disk that holds the data directory. In a container with limits, CPU and memory are measured against those limits.

![Resource Usage charts on the System Status page](/operations-resource-usage.png)

To keep a longer history or take samples less often, set these in `config.yaml`:

```yaml
monitoring:
  retention: 24h   # default; DAGU_MONITORING_RETENTION
  interval: 5s     # default; DAGU_MONITORING_INTERVAL
```

The history is kept in memory, so it starts empty after a restart. To read it from a script:

```bash
curl -H "Authorization: Bearer $DAGU_API_TOKEN" \
  'http://localhost:8080/api/v1/services/resources/history?duration=30m'
```

`duration` defaults to `1h` and is capped at `retention`. The endpoint needs the developer, manager, or admin role.

## Alerts {#alerting}

| Want | Use |
| --- | --- |
| Slack, Teams, Google Chat, email, Telegram, webhook, or command alerts managed in the UI | [Notifications](/web-ui/notifications) |
| PagerDuty or SolarWinds incidents that open on failure and resolve on recovery | [Incident Routing](/web-ui/incidents) |
| Email from a DAG definition | [Email Notifications](/writing-workflows/email-notifications) |
| Any call from a DAG on failure or success | [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| Alerts from Prometheus | [Alerting Rules](/server-admin/prometheus-metrics#alerting-rules) |
| Alerts across servers | [Dagu Console alerts](/overview/console-monitoring-alerts) |

## Several Servers {#monitoring-across-servers}

Connect servers to Dagu Console and turn on [Monitoring](/overview/console-monitoring) to see them in one place. Dagu Console alerts by email, chat, PagerDuty, or webhook when a workflow fails, misses its deadline, or runs far past its usual time, and when a server stops reporting or its disk is almost full. See [Alerts and Email](/overview/console-monitoring-alerts). The server reports over outbound HTTPS and sends metadata only.
