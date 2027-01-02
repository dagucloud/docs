---
description: Move JP1/AJS3 jobnets to Dagu DAGs, map units, calendars, and reruns, and replace delay monitoring with Dagu Console alerts, one job group at a time.
---

# Migrating from JP1/AJS3

A JP1/AJS3 jobnet becomes a DAG: one YAML file you keep in Git. Jobs become steps, relation lines become `depends`, and delay monitoring becomes alerts in Dagu Console. Move one job group at a time and run it beside JP1/AJS3 until the results match.

If you want a converter for your JP1/AJS3 definitions, [request it](https://dagu.sh/contact).

## How the Concepts Map

| JP1/AJS3 | Dagu |
| --- | --- |
| Jobnet | [DAG](/writing-workflows/basics), one YAML file |
| Job | [Step](/writing-workflows/basics#steps), such as a `run:` command |
| Relation line between units | `depends` |
| Nested jobnet | [`dag.run`](/writing-workflows/sub-dags) step |
| Recovery unit | `handler_on.failure`, see [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| Judgment job | `preconditions` on the next step, or a [router](/step-types/router) step |
| Schedule rule | [`schedule`](/writing-workflows/scheduling) |
| Calendar of open and closed days | [Business calendar](/writing-workflows/business-calendars) |
| File monitoring job as a start condition | [`watch`](/writing-workflows/watched-folders): one run per file that arrives in a folder |
| File monitoring job inside a jobnet | [`wait.file`](/step-types/wait) step |
| Rerun from the job that ended abnormally | `dagu retry`: failed steps and the steps after them run again, succeeded steps keep their results |
| Rerun of one job, or from one job | `dagu retry --step <id>`, with `--downstream` for the steps after it |
| Agent host | [SSH](/step-types/ssh) or a [node inventory](/writing-workflows/node-inventory) for hosts reached over SSH, or a [worker](/server-admin/distributed/) selected by `worker_selector` |
| Concurrency limit | `max_active_steps` within a run, or a [queue](/server-admin/queues) across runs |
| Concurrent runs of one jobnet | A scheduled run is skipped while the previous run is running or queued |
| Start delay monitoring | [Missed-schedule alerts](#delay-monitoring-and-alerts) in Dagu Console |
| End delay monitoring | [Deadline and running-too-long alerts](#delay-monitoring-and-alerts) in Dagu Console |
| JP1/AJS3 - View | [UI](/overview/web-ui) in a browser, and the `dagu` CLI |
| Operator permissions | [Roles](/server-admin/authentication/user-management) per server or per [namespace](/web-ui/namespaces#access) |
| Monitoring jobs across manager hosts | [Dagu Console](/overview/console-monitoring): every server's runs, failures, and machines in one place |
| Manager host database | Files in the data directory |

## Convert a Jobnet

A nightly jobnet that waits for a file, runs three jobs in order, and calls a recovery job on failure, saved as `sales-nightly.yaml`:

```mermaid
flowchart TB
  S(["22:30 on weekdays"]) --> W["wait_for_sales_file"] --> L["load_sales"] --> A["aggregate"] --> E["export_report"]
  F(["any step fails"]) -.-> R["recover_sales.sh"]
```

```yaml
schedule: "CRON_TZ=Asia/Tokyo 30 22 * * *"
calendar: weekdays

steps:
  - id: wait_for_sales_file
    action: wait.file
    with:
      path: /data/inbound/sales.csv
      poll_interval: 30s
    timeout_sec: 3600

  - id: load_sales
    run: /opt/batch/load_sales.sh
    depends: wait_for_sales_file

  - id: aggregate
    run: /opt/batch/aggregate.sh
    depends: load_sales

  - id: export_report
    run: /opt/batch/export_report.sh
    depends: aggregate

handler_on:
  failure:
    run: /opt/batch/recover_sales.sh
```

- `calendar: weekdays` runs it Monday through Friday. For Japanese holidays, name a [calendar file](/writing-workflows/business-calendars) instead, and check the next fire times with `dagu calendar fires <dag>`.
- The `wait_for_sales_file` step fails if the file has not arrived after an hour, which fails the run and starts the recovery job.
- To rerun from the job that failed, run `dagu retry --run-id <run-id> sales-nightly`, or select **Retry** on the run in the UI.

## Delay Monitoring and Alerts

Connect each server to [Dagu Console](/overview/console-monitoring). It receives each server's run reports and opens alerts that replace JP1/AJS3 delay monitoring:

| JP1/AJS3 | Dagu Console alert rule |
| --- | --- |
| Abnormal end | **Failed runs** |
| Start delay | **Scheduled runs that do not start**, after the minutes late you choose |
| End delay | **Must succeed by** a time of day, on chosen days, and **Runs running too long** |

Alerts go to email, Slack, Microsoft Teams, Google Chat, Discord, PagerDuty, or a webhook, and the **Alerts** page lists the open ones across servers:

![Dagu Console Alerts page: open alerts for a run running too long, a muted workflow's failure, a server that stopped reporting, and an acknowledged failure](/monitoring/alerts-light.png)

Missed-schedule, deadline, and running-too-long alerts need a Team or Pro plan, or a trial. See [Alerts and Email](/overview/console-monitoring-alerts) for every rule and its settings. For a closed network, the same monitoring can run inside your network instead of in Dagu Cloud, on request under an Enterprise agreement. See [Private Control Plane](/server-admin/deployment/closed-network#private-control-plane).

## Operations After the Move

- **Act on runs remotely.** With [Remote MCP](/overview/cloud-remote-access) on, members retry and stop runs from Dagu Console, and AI clients connected to Dagu Cloud over [MCP](/mcp/dagu-cloud) read logs and act on runs.
- **Availability.** A [standby scheduler on shared storage](/server-admin/deployment/high-availability) takes over when the active one stops.
- **Operator access.** The `operator` role runs and stops jobs without editing them, and `viewer` is read-only. Sign-in goes through your identity provider with SSO, and audit logs record changes. These need a [self-host license](/overview/self-host-license).
- **Support.** Enterprise agreements include support with first-response targets. See the [support policy](/server-admin/support-policy).

## Move Job Groups Step by Step

1. Export the unit definitions of one job group as text.
2. Convert them to DAG files: job to step, relation line to `depends`, recovery unit to `handler_on.failure`. A script does this mechanically, or an [AI client connected over MCP](/ai/#write-workflows-with-an-ai-tool) writes each DAG and checks it against the server before saving.
3. Run `dagu validate` on every generated file.
4. Recreate calendars, and compare the next fire times with `dagu calendar fires`.
5. Run the group beside JP1/AJS3, on test data or with side effects turned off, and compare results.
6. Stop the group in JP1/AJS3 and let its Dagu schedules take over.
7. Set up [backups](/server-admin/backup-restore) and [alerts](/overview/console-monitoring-alerts) before you move the next group.
