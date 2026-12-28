---
description: Report DAG runs from Kubernetes Jobs, CI steps, and other short-lived machines to Dagu Console with a run key, without running a Dagu server or taking a license.
---

# Job Runs

A DAG that runs on a machine that exists only for that run, such as a Kubernetes Job, a CI step, or a Cloud Run job, can report its run to [Dagu Console](https://console.dagu.sh) with a run key. Console lists the run with your servers' runs, keeps it after the machine is gone, and alerts when it fails or its machine goes away.

```mermaid
sequenceDiagram
    participant J as Job machine (dagu start)
    participant C as Dagu Console
    J->>C: Run started (run key)
    loop About every minute
        J->>C: Status and steps
    end
    J->>C: Finished, within 10 seconds
    Note over C: Listed on Runs, alerts if it failed.<br/>No report for 3 intervals: Machine went away.
```

- **No server**: the machine takes no license and none of your plan's servers. A run key only writes runs; it reads nothing.
- **One run per process**: `dagu start`, `dagu exec`, `dagu retry`, and `dagu restart` report their top-level run. A sub-DAG reports as a step of its parent. A run on a [distributed worker](/server-admin/distributed/) is reported by its server, not with the key.
- **No effect on the run**: reporting never changes the run's status, exit code, or start time, and adds at most about 10 seconds to the process's exit.

Console counts job runs as **monitored runs**.

## Set It Up

1. In Dagu Console, open **Servers**. Under **Jobs**, enter a name in **New run key**, such as `k8s-prod`, and select **Create run key**. Copy the key: it starts with `drk_` and is shown only once.
2. Set it on each machine that runs your DAGs, as `DAGU_CLOUD_RUN_KEY` or `cloud.run_key`:

   ```bash
   DAGU_CLOUD_RUN_KEY=drk_... dagu start etl.yaml
   ```

   On Kubernetes, keep it in a Secret. In CI, keep it in a secret named `DAGU_CLOUD_RUN_KEY`.
3. Run a DAG. The process prints `Reporting this run to Dagu Console`, and the run shows on Console's **Runs** page under the key's name.

- A value that does not start with `drk_` is ignored with a warning, and the run goes on without reporting.
- Steps never inherit the key, and the process's output never names the key or the workspace, since job logs are often public.
- To stop a key, select **Revoke** next to it on **Servers**. Machines that use it stop reporting at once.

## Examples

### Kubernetes CronJob

Runs `nightly-etl` every day at 02:00 UTC in a new Pod. The DAG comes from a ConfigMap, and the run key from a Secret:

```bash
kubectl create secret generic dagu-run-key \
  --from-literal=DAGU_CLOUD_RUN_KEY=drk_...
```

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: nightly-etl
data:
  nightly-etl.yaml: |
    steps:
      - id: extract
        run: echo extracting
      - id: load
        run: echo loading
        depends: [extract]
---
apiVersion: batch/v1
kind: CronJob
metadata:
  name: nightly-etl
spec:
  schedule: "0 2 * * *"
  timeZone: Etc/UTC
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      backoffLimit: 0
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: dagu
              image: ghcr.io/dagucloud/dagu:latest
              args: ["dagu", "start", "/dags/nightly-etl.yaml"]
              envFrom:
                - secretRef:
                    name: dagu-run-key
              volumeMounts:
                - name: dags
                  mountPath: /dags
                  readOnly: true
          volumes:
            - name: dags
              configMap:
                name: nightly-etl
```

- Console lists the run under the key's name, with the Pod's name as its host.
- `args`, not `command`, keeps the image's [entrypoint](/server-admin/deployment/docker-images#entrypoint-and-process-reaping), which reaps processes that steps leave behind.
- `backoffLimit: 0` keeps a failed run one run: each Pod Kubernetes starts again would be a new run in Console. Retry inside the DAG with [`retry_policy`](/writing-workflows/durable-execution#step-retry-policy) instead.
- A Pod evicted or killed for memory mid-run sends no finish. Console records the run as [**Machine went away**](#when-it-reports) and alerts.
- A CronJob that never starts sends nothing. Give the workflow a [deadline](/overview/console-monitoring-alerts#deadline-alerts) in Console, such as **Must succeed by** 03:00.

### GitHub Actions

See [GitHub Actions](/getting-started/installation/github-actions#monitor-runs-in-dagu-console) for a scheduled workflow that reports each run with the key.

## When It Reports

- **At the start**, then about every minute while the run lasts, and at once when its status changes, such as to waiting for an approval. Console sets the interval, between 30 seconds and 5 minutes.
- **At the finish**, tried for up to 10 seconds so the process exits soon whether or not Console answers. A finish not sent in that time is lost: nothing is kept on the machine to send later.
- **Over HTTPS** from the machine, honoring `HTTPS_PROXY`, `NO_PROXY`, and the system's certificates. No inbound port is needed.

A run whose machine stops reporting it for three report intervals, about 3 minutes, is recorded as **Machine went away** and opens a [lost-run alert](/overview/console-monitoring-alerts#lost-run-alerts). If the machine's finish arrives after all, it replaces that record.

## What Is Sent

- **The run**: DAG name, run and attempt IDs, status, times, failed step names, and its steps with status, times, retries, and dependencies, as a server sends [run status](/overview/console-monitoring#run-status).
- **Where it ran**: the platform (GitHub Actions, GitLab CI, Buildkite, CircleCI, Azure Pipelines, Jenkins, Cloud Run, AWS Batch, or Kubernetes), a link to the CI run where the platform gives one, and the hostname.
- **The trigger**: only when given with `--trigger-type`, or for a retry or restart. Otherwise Console shows the platform in its place.
- **The Dagu version.**

Logs, outputs, parameters, and the DAG file are never sent.

## Error Messages

A job run reports at the `runs` level unless `cloud.report` says otherwise, so by default it sends no error messages.

- **To send them**, set `cloud.report: errors` or `DAGU_CLOUD_REPORT=errors` on the machine. A failed run then carries the error messages of up to 5 failed steps, each up to 2 KB from its end, as a server does at [`errors`](/overview/console-monitoring#error-messages). A machine that is gone leaves them nowhere else.
- **Masking**: the values of declared secrets and GitHub, AWS, and Slack token formats are replaced. Messages can still contain hosts, paths, or data a step printed.
- **To discard them for a whole workspace** when they arrive, use the setting under **What to keep from Dagu servers** in Console's **Settings**.
- **Report nothing**: with `cloud.report` set to `off` or `health`, a job run does not report.

## Limits

A workspace has a monthly allowance of job runs, counted by calendar month in its time zone. The **Jobs** section on **Servers** shows how many are used.

| Plan | Job runs a month | Price |
| --- | --- | --- |
| No plan | 1,000 | Free |
| Team, or a trial | 10,000 | Included |
| Pro | 20,000 | Included |
| Run Monitoring 10K | 10,000 | $19 per month, or $190 per year |
| Run Monitoring 100K | 100,000 | $99 per month, or $990 per year |

- **Run Monitoring plans** are bought by an owner on Console's **Billing** page, apart from Team and Pro, and cover no server. For more than 100,000 a month, [contact the Dagu team](https://dagu.sh/contact).
- **Several plans**: the largest allowance applies, not the sum. Pro with Run Monitoring 10K has 20,000.
- **Past the allowance**, until the month ends, successful runs are counted but not listed, and the process prints `Dagu Console counted this run but does not list it: this month's job runs are used`. Failed runs still alert, and are listed up to 110% of the allowance. Owners get an email at 80% and at 100%. Nothing is charged automatically.
- **History**: finished job runs show for 30 days with Team, Pro, a trial, or a Run Monitoring plan, and 7 days without.
- **Alerts**: without a plan, failure and lost-run alerts go by email. Team, Pro, a trial, or a Run Monitoring plan also sends them to chat, PagerDuty, and webhooks, and lets owners give a job's workflow a [deadline](/overview/console-monitoring-alerts#deadline-alerts) and a [running-too-long limit](/overview/console-monitoring-alerts#running-too-long-alerts).
- **Report size**: up to 64 KiB. A run that does not fit drops its steps first, then its error messages, then all but its first failed step name.

## Related Pages

- [Monitoring](/overview/console-monitoring)
- [Alerts and Email](/overview/console-monitoring-alerts)
- [Console Pages](/overview/console-monitoring-pages)
- [Kubernetes Deployment](/server-admin/deployment/kubernetes)
