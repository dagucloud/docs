---
description: Move crontab entries to scheduled DAGs, or wrap them with dagu exec, to get logs, run history, retries, and alerts for every run.
---

# Migrating from Cron

A crontab line becomes a DAG file with a `schedule`. The Dagu scheduler starts it at the same times, and each run gets its own log, status, and history in the UI. To keep cron in charge of timing for now, wrap the command with [`dagu exec`](#wrap-a-command-with-dagu-exec) instead.

```mermaid
flowchart LR
  C["crontab line"] -->|"move: Dagu schedules it"| D["DAG file"]
  C -->|"wrap: cron schedules it"| E["dagu exec"]
  D --> R["Each run: log, status,<br/>history, alerts"]
  E --> R
```

## Move a Crontab Line to a DAG

This crontab entry backs up a database every night at 01:30 Tokyo time:

```text
CRON_TZ=Asia/Tokyo
30 1 * * * /opt/scripts/backup-db.sh >> /var/log/backup-db.log 2>&1
```

1. Save it as `~/.config/dagu/dags/backup-db.yaml`. The file name is the DAG name. Drop the redirect: Dagu captures stdout and stderr.

   ```yaml
   schedule: "CRON_TZ=Asia/Tokyo 30 1 * * *"
   steps:
     - id: backup
       run: /opt/scripts/backup-db.sh
   ```

2. Validate it and check the next run. `dagu ls -n` prints times in UTC; add `--local-time` for the server's time zone.

   ```bash
   dagu validate ~/.config/dagu/dags/backup-db.yaml
   dagu ls -n backup-db
   ```

   ```text
   NAME       NEXT_RUN
   backup-db  2026-12-04T16:30:00Z
   ```

3. Run it once by hand and read the result: `dagu start backup-db`.
4. Delete the line with `crontab -e`, so the job does not run twice.
5. Keep the scheduler running: `dagu start-all` starts it with the UI on `http://127.0.0.1:8080`. For a host service, see [Linux Systemd](/server-admin/deployment/systemd). The scheduler picks up new and changed DAG files on its own.

Each DAG has a page in the UI with its **Cron** trigger, steps, YAML, and each run's log and timeline:

![The backup-db workflow page: Manual and Cron triggers above the dump, compress, and upload steps, the YAML, recent run activity, and the step timeline of the latest run](/migration-cron-dag-page.png)

An AI client connected over [MCP](/mcp/) can convert crontab lines too: it previews each DAG against the server before saving it.

## What Replaces Each Cron Feature {#how-the-concepts-map}

| Cron | Dagu |
| --- | --- |
| A crontab line | A DAG file with a [`schedule`](/writing-workflows/scheduling) in the DAGs directory, `~/.config/dagu/dags/` by default |
| `CRON_TZ=Asia/Tokyo` | The same prefix in `schedule`, or the server-wide [`tz`](/server-admin/server#timezone) |
| `@hourly`, `@daily`, `@weekly` | The same descriptors, plus `@every 15m` |
| `@reboot` for a long-running process | [`restart_policy: always`](/writing-workflows/services) keeps it running |
| `cmd1 && cmd2` | Steps linked with `depends` |
| `>> job.log 2>&1` | A log per step, kept with the run's history for 30 days by default (`hist_retention_days`) |
| `flock -n` against overlapping runs | Built in: a scheduled run is skipped while the previous run is running or queued |
| Variables at the top of the crontab | `env` or `dotenv` in the DAG, or in `base.yaml` for every DAG of the [namespace](/web-ui/namespaces) |
| `MAILTO` | [Email on failure](#email-on-failure), UI [Notifications](/web-ui/notifications), or [Dagu Console alerts](#monitor-from-dagu-console) |
| anacron, for runs missed while the host was down | [`catchup_window`](/writing-workflows/scheduling) replays them when the scheduler starts |
| `crontab -l` | The **Workflows** list in the UI, or `dagu ls -n` |
| Finding out that a job did not run | Missed-schedule and deadline alerts in [Dagu Console](/overview/console-monitoring) |

## Add Retries, Timeouts, and Failure Handlers

Split a script into steps when its parts fail for different reasons, then give each step its own policy:

```yaml
schedule: "CRON_TZ=Asia/Tokyo 30 1 * * *"
timeout_sec: 3600
steps:
  - id: dump
    run: pg_dump --format=custom --file=/backups/app.dump app
    retry_policy:
      limit: 3
      interval_sec: 60
  - id: upload
    run: aws s3 cp /backups/app.dump s3://example-backups/app.dump
    depends: dump
handler_on:
  failure:
    run: /opt/scripts/notify-oncall.sh
```

- `retry_policy` runs a failed `dump` up to 3 more times, a minute apart.
- `timeout_sec` stops the whole run after an hour.
- `handler_on.failure` runs when the run fails. See [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) and [Error Handling](/writing-workflows/error-handling).

To run the same script at several times with different arguments, give `schedule` a list of entries, each with its own `params`. See [Scheduling](/writing-workflows/scheduling).

## Environment and Secrets

Steps receive a fixed set of the scheduler's environment variables, such as `PATH`, `HOME`, `LANG`, `TZ`, and names that start with `DAGU_`, `DAG_`, or `LC_`. Declare everything else the job needs, as you would at the top of a crontab. `base.yaml` applies to every DAG of the default namespace:

```yaml
# ~/.config/dagu/base.yaml
env:
  - PATH: /usr/local/bin:/usr/bin:/bin
  - BACKUP_DIR: /backups
secrets:
  - name: PGPASSWORD
    provider: file
    key: /run/secrets/pg-password
```

Dagu masks secret values in its logs and captured outputs. See [Environment Variables](/writing-workflows/environment-variables) and [Secrets](/writing-workflows/secrets). To forward more of the scheduler's own variables, list them under `env_passthrough` in `config.yaml`.

## Email on Failure

With [SMTP configured](/writing-workflows/email-notifications), these lines in `base.yaml` replace `MAILTO` for every DAG of the default namespace:

```yaml
# ~/.config/dagu/base.yaml
mail_on:
  failure: true
error_mail:
  from: dagu@example.com
  to: ops@example.com
  prefix: "[dagu]"
  attach_logs: true
```

To route failures to Slack, Microsoft Teams, Telegram, email, or a webhook from rules in the UI instead, use [Notifications](/web-ui/notifications).

## Monitor from Dagu Console

Connect the server to [Dagu Console](/overview/console-monitoring) to see every server's runs in one place. Console opens an alert when a run fails, a scheduled run does not start, a workflow misses its deadline, or a run takes far longer than usual. It sends alerts by email, Slack, Microsoft Teams, Google Chat, Discord, PagerDuty, or webhook. Missed-schedule, deadline, and running-too-long alerts need a Team or Pro plan, or a trial. See [Alerts and Email](/overview/console-monitoring-alerts).

With [Remote MCP](/overview/cloud-remote-access) on, members retry and stop runs from Console, and AI clients connected to Dagu Cloud over MCP read logs and act on runs.

## Keep Cron and Wrap the Command With `dagu exec` {#wrap-a-command-with-dagu-exec}

`dagu exec` runs one command as a Dagu run, without a DAG file. Put it in the crontab to keep cron's schedule and still get a log, a status, and history for each run:

```text
30 1 * * * /usr/local/bin/dagu exec --name backup-db -- /opt/scripts/backup-db.sh
```

Run it by hand the same way, and read the latest result later:

```bash
dagu exec --name db-migrate -- psql -f migrate.sql
dagu status db-migrate
```

The command runs on this host, and `dagu exec` waits for it, printing progress. The run appears in the UI under its name with the server's other runs. No file is added to the DAGs directory.

### Options

```text
dagu exec [flags] -- <command> [args...]
```

| Flag | Description |
| --- | --- |
| `-N`, `--name` | Name of the run's DAG. Default: `exec-` and the command's base name, such as `exec-backup-db_sh` for `/opt/scripts/backup-db.sh`. At most 40 characters |
| `-r`, `--run-id` | Run ID. Default: generated |
| `-E`, `--env` | `KEY=VALUE` for the command's environment. Repeatable |
| `--dotenv` | Dotenv file to load; a relative path starts from the current directory. Repeatable |
| `--workdir` | Working directory. Default: the current directory |
| `--shell` | Shell that runs the command |
| `--base` | File to use in place of the namespace's `base.yaml` |
| `--worker-label` | `key=value` label of the [distributed worker](/server-admin/distributed/) to run on. Repeatable. Needs queues on and a coordinator |
| `-q`, `--quiet` | Print no progress |

```bash
dagu exec \
  --env LOG_LEVEL=debug \
  --dotenv /opt/app/.env.production \
  --workdir /opt/app \
  -- node index.js
```

### Settings From `base.yaml` {#base-config-applies}

A namespace's `base.yaml` holds settings for each of its DAGs. It also applies to `dagu exec` runs, so its `env`, `secrets`, `handler_on`, and mail settings cover wrapped commands. Use `--base` to pick another file per environment:

```bash
dagu exec --base ~/configs/prod-base.yaml -- ./deploy.sh
```

Values passed with `--env` can appear in run details and logs. Put credentials under `secrets` in `base.yaml`, where Dagu masks them.

## Related

- [Scheduling](/writing-workflows/scheduling)
- [Workflow Basics](/writing-workflows/basics)
- [CLI Reference](/getting-started/cli)
- [Dagu Console Monitoring](/overview/console-monitoring)
