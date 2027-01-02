---
description: Find the page for each task when you run your own Dagu server, from installing and securing it to upgrades, backups, and monitoring.
---

# Operations

Find the page for your task, from installing a Dagu server to keeping it running.

```mermaid
flowchart LR
    I["Install"] --> C["Configure"] --> S["Secure"] --> X["Scale"] --> O["Observe"] --> M["Maintain"]

    style I stroke:#3b82f6,stroke-width:1.6px
    style C stroke:#3b82f6,stroke-width:1.6px
    style S stroke:#f59e0b,stroke-width:1.6px
    style X stroke:#f59e0b,stroke-width:1.6px
    style O stroke:#22c55e,stroke-width:1.6px
    style M stroke:#22c55e,stroke-width:1.6px
```

One `dagu start-all` process is a complete server and keeps all state in files. It runs the UI, the scheduler, which starts workflows at their time, and the coordinator, which hands runs to other machines when you add some.

## Install

| Task | Page |
| --- | --- |
| Install the binary on macOS, Linux, Windows, or with npm | [Installation](/getting-started/installation/) |
| Choose between a single host, containers, Kubernetes, or a cloud VM | [Deployment](/server-admin/deployment/) |
| Run as a service | [Linux Systemd](/server-admin/deployment/systemd), [macOS Service](/server-admin/deployment/macos), [Windows Service](/server-admin/deployment/windows) |
| Run in containers | [Docker](/server-admin/deployment/docker), [Docker Compose](/server-admin/deployment/docker-compose), [Kubernetes (Helm)](/server-admin/deployment/kubernetes) |
| Install with no internet access | [Closed Networks](/server-admin/deployment/closed-network) |
| Check CPU, memory, disk, and platform support | [System Requirements](/server-admin/system-requirements) |

## Configure

| Task | Page |
| --- | --- |
| Learn where settings come from: `config.yaml`, `DAGU_*` variables, flags, `DAGU_HOME` | [Configuration](/server-admin/configuration) |
| Set the listen address, public URL, reverse-proxy path, timezone, and UI | [Server Configuration](/server-admin/server) |
| Look up any key, its environment variable, and its default | [Configuration Reference](/server-admin/reference) |
| Share defaults such as `env`, handlers, and SMTP across the workflows of a namespace | [Base Configuration](/server-admin/base-config) |
| Limit how many runs execute at once | [Queues](/server-admin/queues) |
| <a id="environment-variable-filtering"></a>See which environment variables reach your steps | [Host Variables](/writing-workflows/environment-variables#host-variables) |
| Keep workflows in a Git repository | [Git Sync](/server-admin/git-sync) |

## Secure

| Task | Page |
| --- | --- |
| Pick an authentication method | [Authentication](/server-admin/authentication/) |
| Users, roles, and API keys | [Builtin Auth (RBAC)](/server-admin/authentication/builtin), [API Keys](/server-admin/authentication/api-keys) |
| Single sign-on | [OIDC](/server-admin/authentication/oidc), [Proxy Authentication](/server-admin/authentication/proxy) |
| Keep teams or customers apart | [Multi-Tenancy](/server-admin/multi-tenancy/), [Namespaces](/server-admin/namespaces) |
| Serve HTTPS | [TLS/HTTPS](/server-admin/authentication/tls) |
| Restrict which hosts, origins, and client IPs reach the server | [Server Configuration](/server-admin/server#restrict-network-access) |
| Remote access without opening a port | [Tunnel (Tailscale)](/server-admin/tunnel) |

## Scale

| Task | Page |
| --- | --- |
| Run steps on other machines | [Distributed Execution](/server-admin/distributed/) |
| Route runs to workers with GPUs, regions, or other labels | [Worker Labels](/server-admin/distributed/worker-labels) |
| Secure coordinator and worker traffic | [Transport Security](/server-admin/distributed/transport-security) |
| Keep schedules running when a host fails | [High Availability](/server-admin/deployment/high-availability) |
| Manage several servers from one UI | [Remote Nodes](/server-admin/remote-nodes) |

## Observe

| Task | Page |
| --- | --- |
| See every server, failure, and missed deadline in one place, with alerts | [Monitoring in Dagu Console](/overview/console-monitoring) |
| Scrape metrics | [Prometheus Metrics](/server-admin/prometheus-metrics) |
| Trace runs | [OpenTelemetry](/server-admin/opentelemetry) |
| <a id="monitoring"></a>Check server health, CPU, memory, and disk | [Observability](/server-admin/observability) |
| <a id="logging"></a>Read server logs, run logs, and access logs | [Logs](/server-admin/logs) |
| Send failures to Slack, Teams, email, PagerDuty, or a webhook | [Notifications](/web-ui/notifications), [Incident Routing](/web-ui/incidents) |
| Audit logs | [Server Configuration](/server-admin/server#audit-logging) |

## Maintain

| Task | Page |
| --- | --- |
| Back up and restore | [Backup and Restore](/server-admin/backup-restore) |
| Upgrade | [Upgrade](/server-admin/upgrades) |
| <a id="graceful-shutdown"></a>Stop and restart without losing runs | [Keep Runs Going During a Restart](/server-admin/upgrades#keep-runs-across-restarts) |
| <a id="log-cleanup"></a><a id="server-wide-retention"></a>Delete old runs and their logs | [Delete Old Runs](/server-admin/delete-old-runs) |
| Diagnose a problem | [Troubleshooting](/server-admin/troubleshooting) |
| Check a download and the support window | [Verify Releases](/server-admin/verify-releases), [Support Policy](/server-admin/support-policy) |
