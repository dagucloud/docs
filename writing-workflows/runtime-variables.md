---
description: Run metadata Dagu provides to every run, as ${context.*} references in YAML and DAG_* environment variables in scripts, with when each is set.
---

# Runtime Variables

Dagu gives every run metadata about itself: the DAG name, run ID, log paths, trigger, and schedule window. This page lists all of it and when each value is available.

Read a value in one of two ways:

- **`${context.*}` references** in YAML fields. Dagu resolves them before the step or handler starts. This is the preferred form.
- **Environment variables** such as `$DAG_RUN_ID` inside scripts and programs that read the process environment.

Reference syntax, resolution timing, and precedence are on [Variables Reference](/writing-workflows/template-variables).

```yaml
steps:
  - id: report
    run: |
      echo "DAG ${context.dag.name}, run ${context.run.id}"
      echo "Writing to $DAG_RUN_WORK_DIR"

handler_on:
  failure:
    action: mail.send
    with:
      to: oncall@example.com
      subject: "${context.dag.name} failed"
      message: "Log: ${context.paths.log_file}"
```

Dagu fills in the `${context.*}` references before each step starts, and the shell expands `$DAG_RUN_WORK_DIR` while the step runs.

## Context References

Each reference is a string. A reference that is not available in the current scope stays as written, for example `${context.run.status}` in a normal step. Values without a note are available in every step and handler. The environment variable that carries the same value, if any, is listed under the reference.

### Run

| Reference (environment variable) | Value |
| --- | --- |
| `${context.dag.name}`<br>`DAG_NAME` | DAG name |
| `${context.run.id}`<br>`DAG_RUN_ID` | Run ID, such as `034rZkt36lnWMsDqnxAuLV` |
| `${context.run.status}`<br>`DAG_RUN_STATUS` | Run status, such as `failed`. Lifecycle handlers only. |
| `${context.run.root_name}`, `${context.run.root_id}` | Name and ID of the root run. Sub-DAG runs only; see [Root Run](#root-run). |
| `${context.attempt.id}` | Attempt ID. Each retry of the run is a new attempt. |
| `${context.attempt.started_at}` | Start of the attempt, UTC RFC 3339 |
| `${context.trigger.type}` | How the run started: `scheduler`, `manual`, `webhook`, `subdag`, `retry`, `catchup`, `restart`, `file`, `backfill`, or `a2a`. It is `unknown` when Dagu did not record it. A retry of a backfill run stays `backfill`. |
| `${context.trigger.actor}` | Username of whoever started the run, or `apikey:<name>` for a request with an API key. Scheduled runs and other runs that no signed-in user started have none. |
| `${context.profile.name}` | Selected [runtime profile](/writing-workflows/runtime-profiles). Runs with a profile only. |
| `${context.profile.resolved_at}` | When that profile was resolved, UTC RFC 3339 |

The schedule references `${context.run.scheduled_at}`, `interval_start`, `interval_end`, `next_scheduled_at`, and `timezone` are described in [Schedule Window](#schedule-window).

### Step

| Reference (environment variable) | Value |
| --- | --- |
| `${context.step.id}` | Current step `id`, when it has one |
| `${context.step.name}`<br>`DAG_RUN_STEP_NAME` | Current step or handler name |
| `${context.step.repeat_index}`<br>`DAG_RUN_STEP_REPEAT_INDEX` | Execution index from `0`. Steps with `repeat_policy` only. |
| `${context.pushback.iteration}`<br>`DAG_PUSHBACK_ITERATION` | Push-back count. Steps rerun after a [push-back](#push-back-context-dag-pushback) only. |
| `${context.pushback.previous_stdout_file}`<br>`DAG_PUSHBACK_PREVIOUS_STDOUT_FILE` | Stdout log from before the rewind |

### Paths

| Reference (environment variable) | Value |
| --- | --- |
| `${context.paths.log_file}`<br>`DAG_RUN_LOG_FILE` | Run log file |
| `${context.paths.work_dir}`<br>`DAG_RUN_WORK_DIR` | [Per-run work directory](#per-run-work-directory-dag-run-work-dir). Not set in dry runs. |
| `${context.paths.dag_dir}`<br>`DAG_DIR` | [Folder of the DAG file](#dag-dir), for the scripts and other files beside it |
| `${context.paths.wiki_dir}`<br>`DAG_WIKI_DIR` | [Wiki directory](#wiki-directory) of the DAG |
| `${context.paths.artifacts_dir}`<br>`DAG_RUN_ARTIFACTS_DIR` | [Artifact directory](#artifacts-directory), when artifact storage is on |
| `${context.paths.step_stdout_file}`<br>`DAG_RUN_STEP_STDOUT_FILE` | Current step stdout log |
| `${context.paths.step_stderr_file}`<br>`DAG_RUN_STEP_STDERR_FILE` | Current step stderr log |
| `${context.paths.step_output_file}`<br>`DAGU_OUTPUT_FILE` | File that receives [declared outputs](/writing-workflows/outputs) |

Step values change for every step, so `${context.step.name}` and the step log paths always point at the step or handler that is running.

To pass a value that has no environment variable to a program, map it in step `env`:

```yaml
steps:
  - id: notify
    env:
      - ROOT_RUN: ${context.run.root_id}
    run: ./notify.sh "$ROOT_RUN"
```

## Other Environment Variables

These variables have no `${context.*}` reference, because they hold JSON or belong to one kind of run.

| Variable | Set in | Value |
| --- | --- | --- |
| `DAG_PARAMS_JSON` | Every step, when the run has parameters | All resolved parameters as JSON. See [Parameter Payload](#parameter-payload-dag-params-json). |
| `PWD` | Every step | Working directory of the step |
| `DAG_WAITING_STEPS` | `wait` handler | Comma-separated names of steps waiting for a person or [on hold](/web-ui/hold-a-step) |
| `DAG_FAILED_STEPS` | `success`, `failure`, `abort`, and `exit` handlers | Comma-separated names of steps that ended `failed`, empty when none did |
| `DAG_PUSHBACK` | Steps rerun after a push-back | Push-back history as JSON. See [Push-Back Context](#push-back-context-dag-pushback). |
| `WEBHOOK_PAYLOAD`, `WEBHOOK_PAYLOAD_FILE`, `WEBHOOK_HEADERS` | Webhook-triggered runs | Request body and allowlisted headers. See [Webhook Payload](#webhook-payload). |
| `WATCH_FILE`, `WATCH_NAME` | Runs started by a [watched folder](/writing-workflows/watched-folders) | Path and name of the file that arrived. The name comes from whoever wrote the file, so quote it. |
| `ITEM` | Children of a `parallel` step | The current item |
| `TRACEPARENT`, `TRACESTATE` | Every step, when [OpenTelemetry](/server-admin/opentelemetry#step-processes) is on | W3C trace context of the step span. A value in the step's own `env` wins. |

Dagu-managed names such as `DAG_RUN_ID` are protected: a DAG `env` entry, dotenv file, or profile with the same name does not replace them.

## Schedule Window

A scheduled run can load exactly the data that arrived since the previous time of its schedule. Dagu gives it a window of time: it starts at the previous time of the schedule (`interval_start`, included), and ends at the scheduled time of this run (`interval_end`, not included).

```mermaid
flowchart LR
    A["11:30<br/>interval_start"] -->|"window of the 12:00 run"| B["12:00<br/>scheduled_at = interval_end"]
    B --> C["12:30<br/>next_scheduled_at"]
```

```yaml
schedule: "CRON_TZ=Asia/Tokyo */30 * * * *"

steps:
  - id: load
    run: |
      ./load.sh \
        --from "${context.run.interval_start}" \
        --to "${context.run.interval_end}"
```

| Reference | Value |
| --- | --- |
| `${context.run.scheduled_at}` | The scheduled time of the run, UTC RFC 3339. It can be earlier than the real start. |
| `${context.run.interval_start}` | The previous time of the schedule |
| `${context.run.interval_end}` | Same time as `scheduled_at` |
| `${context.run.next_scheduled_at}` | The next time of the schedule |
| `${context.run.timezone}` | Timezone of the schedule, such as `Asia/Tokyo` |

None of these has an environment variable. These runs have a scheduled time:

- scheduled, catch-up, one-off, and [backfill](/writing-workflows/backfill) runs
- runs started with `--scheduled-at`
- runs that the [`restart_policy`](/writing-workflows/services) starts, with the time of that start
- runs of a DAG with [`dates`](/writing-workflows/schedule-dates) and a recurring schedule. When such a run has no other scheduled time, it gets the last time of the schedule before the run was created.
- reruns and sub-DAG runs of all these runs, which keep the scheduled time

Details of the window:

- The window comes from the schedule, not from earlier runs, and is recorded when the run is created. A retry, `dagu restart`, or `dagu start --from-run-id` processes the same window even after the schedule changes, unless `--scheduled-at` names another time.
- Bounds are UTC RFC 3339 timestamps. `timezone` is the schedule's `CRON_TZ` or `TZ` zone, else the server zone, or a `UTC±HH:MM` offset when the zone has no name. `@every` schedules use `UTC`.
- Only recurring start schedules for the run's profile count. One-off `at` entries do not start or end a window, and neither does a time that a [business calendar](/writing-workflows/business-calendars) skips. When the calendar skips the weekend, Monday's window starts at the scheduled time on Friday.
- A DAG with no recurring schedule has no `interval_start` or `next_scheduled_at`.
- A sub-DAG run uses the scheduled time, window, and timezone of its parent. See [Scheduled Time](/writing-workflows/sub-dags#schedule-slot).

For a date such as the day before the scheduled time, declare it in [`dates`](/writing-workflows/schedule-dates) and read `${dates.NAME}`.

## Root Run

A sub-DAG run is stored under the root run at the top of its chain, and the CLI, REST API, and UI address it by the root's name and ID plus its own run ID. `${context.run.root_name}` and `${context.run.root_id}` name that root at any depth, while `${context.run.id}` stays the sub-DAG run's own ID.

Neither root reference has an environment variable, and in a root run both are unavailable. See [Root Run Identity](/writing-workflows/sub-dags#root-run-identity) for building a UI link to a sub-DAG run.

## Per-Run Work Directory (`DAG_RUN_WORK_DIR`)

Each run gets its own empty directory. When neither the DAG nor the [base configuration](/server-admin/base-config) sets `working_dir`, every step runs in it, so files written by one step are visible to the next without any setup.

```yaml
steps:
  - id: write_scratch
    run: echo "intermediate data" > scratch.txt

  - id: read_scratch
    depends: write_scratch
    run: cat scratch.txt
```

With an explicit `working_dir`, steps run there instead, and the per-run directory is still available:

```yaml
working_dir: /app/project

steps:
  - id: build
    run: make build

  - id: keep_output
    depends: build
    run: cp build/output.tar.gz "${context.paths.work_dir}/"
```

| Run | Location |
| --- | --- |
| Local | Under `paths.dag_run_work_dir`, default `{paths.data_dir}/dag-run-work` |
| Distributed worker | A temporary directory on the worker, removed when the task or worker ends |
| Sub-DAG | Its own directory, separate from the parent's |
| Dry run | None. The variable is not set. |

Retries of a run reuse its directory. Deleting the run, including through history retention, deletes the directory.

::: details Local storage layout
```text
<dag_run_work_dir>/<dag>/<root-run-id-hash>/
├── root/
└── <child-run-id-hash>/
```

`<dag>` is the same file-safe DAG name used under `paths.dag_runs_dir`. The root run uses `root/`, and each child run uses a sibling directory. A hash is the lowercase, unpadded Base32 encoding of the first 16 bytes of the SHA-256 of the run ID.

A run that already had a work directory under the older nested layout keeps using it. Do not run two Dagu versions on the same run at the same time when they share a work root: upgrade them together.
:::

## Folder of the DAG (`DAG_DIR`) {#dag-dir}

A step starts in the [work directory of its run](#per-run-work-directory-dag-run-work-dir), so a plain path such as `scripts/load.sh` does not lead to the files beside the DAG. `DAG_DIR` does:

```yaml
steps:
  - id: load
    run: sh "$DAG_DIR/scripts/load.sh" > out.csv

  - id: report
    depends: load
    run: psql -f "$DAG_DIR/sql/daily.sql"
```

Always quote it, because the path can hold a space. In PowerShell, write `"$env:DAG_DIR\scripts\load.ps1"`, and in `cmd`, `"%DAG_DIR%\scripts\load.cmd"`.

| Run | `DAG_DIR` |
| --- | --- |
| On the Dagu host | The folder of the DAG file |
| Any step lists [`dependencies`](/writing-workflows/file-dependencies) | The folder with the copies, the same as `DAG_RUN_WORK_DIR`, on any host |
| On a worker, without `dependencies` | No value |
| In a [sandbox](/writing-workflows/sandbox/files#dag-dir) | The folder of the DAG file, when the sandbox shares it |
| Of a DAG without a file, such as one sent over the REST API | No value |

- **No value:** when a step names `DAG_DIR`, the run fails before its first step, and the error says what to write.
- **Child runs** get the folder of their own DAG file.
- **Retries** read the files as they are then, so a retry runs the script that you fixed. If you moved the DAG file since, start a new run.
- **Your own `DAG_DIR`:** a value from `env`, `params`, a `.env` file, or a runtime profile wins over the one of Dagu. `${context.paths.dag_dir}` always holds the one of Dagu.

### When a Plain Path Fails {#plain-path}

When a shell step fails because it names a file beside the DAG with a plain path, its error ends with the path to write:

```text
scripts/load.sh is not in the folder of the run. It is beside the DAG.
Write "$DAG_DIR/scripts/load.sh"
```

`dagu validate` and the editor warn about such a path before the run, and the editor offers the fix.

## Wiki Directory {#wiki-directory}

<a id="wiki-directory-contextpathswiki_dir"></a><a id="wiki-directory-context-paths-wiki-dir"></a>

`${context.paths.wiki_dir}` and `DAG_WIKI_DIR` point to the DAG's [Wiki](/web-ui/wiki) page directory. Unlike the work and artifact directories, it is shared by every run of the DAG, which makes it a place for runbooks and durable notes.

```yaml
steps:
  - id: show_runbook
    run: cat "${context.paths.wiki_dir}/runbook.md"
```

| DAG | Directory |
| --- | --- |
| `operations` in the default namespace | `<paths.wiki_dir>/operations` |
| `operations` in namespace `platform` | `operations/` in the [Wiki directory](/web-ui/namespaces#what-a-namespace-owns) of `platform` |

`DAGU_WIKI_DIR` sets the default namespace's Wiki root, where a namespace made from a v2 workspace reads its old pages until it has a `wiki/` of its own, as [After the Upgrade](/server-admin/upgrade-to-v3#after-the-upgrade) says; other namespaces use `wiki/` in their DAG directory. See [Configuration](/server-admin/configuration#wiki-directory). The deprecated `${context.paths.docs_dir}` and `DAG_DOCS_DIR` still resolve to the same directory.

## Artifacts Directory {#artifacts-directory}

`${context.paths.artifacts_dir}` and `DAG_RUN_ARTIFACTS_DIR` point to the directory for files that the run keeps for people, such as reports. They are set when [artifact storage is on](/writing-workflows/artifacts#turn-storage-on-or-off).

```yaml
steps:
  - id: write_report
    run: ./generate-report --format markdown > "${context.paths.artifacts_dir}/summary.md"
```

See [Storage Location](/writing-workflows/artifacts#storage-location) for the path of the directory.

## Parameter Payload (`DAG_PARAMS_JSON`)

`DAG_PARAMS_JSON`, and `${params}` in YAML, hold every resolved parameter as one JSON object: DAG defaults merged with CLI or API overrides. Values are strings, even for `integer` or `boolean` parameters. A run started with raw JSON, such as `dagu start etl.yaml -- '{"region":"eu"}'`, keeps that JSON exactly. The variable is not set when the run has no parameters.

```yaml
params:
  - name: environment
    default: dev

steps:
  - id: read_environment
    action: jq.filter
    with:
      filter: '"Environment: \(.environment)"'
      raw: true
      data: ${params}
```

## Push-Back Context (`DAG_PUSHBACK`)

When a reviewer pushes back an [approval](/writing-workflows/approval) or a [human task](/writing-workflows/human-tasks#requesting-changes), Dagu reruns the rewound steps with the reviewer's feedback:

- `DAG_PUSHBACK`: JSON with the current `iteration`, the reviewer (`by`), a server timestamp (`at`), the latest `inputs`, and the `history` from oldest to newest.
- `DAG_PUSHBACK_ITERATION`: the iteration as a plain number.
- Each feedback input that `approval.input` or the form of `with.push_back` declares, as its own variable, such as `FEEDBACK`. `DAG_PUSHBACK` has the others.
- `DAG_PUSHBACK_PREVIOUS_STDOUT_FILE`: the step's stdout log from before the rewind, when it had one.

None of these is set on the first execution. A step that declares `approval.input` receives only those inputs from an approval push-back. `chat.completion` and `harness.run` steps also receive the feedback directly, with no wiring in the DAG.

`DAG_PUSHBACK` stays within 30 KiB. When the history is longer, it keeps the newest entries that fit; the run status keeps the full history.

::: details Example `DAG_PUSHBACK` value
```json
{
  "iteration": 2,
  "by": "reviewer",
  "at": "2026-04-26T06:18:43Z",
  "inputs": { "FEEDBACK": "Tighten the executive summary" },
  "history": [
    {
      "iteration": 1,
      "by": "reviewer",
      "at": "2026-04-26T06:12:10Z",
      "inputs": { "FEEDBACK": "Add error counts" }
    },
    {
      "iteration": 2,
      "by": "reviewer",
      "at": "2026-04-26T06:18:43Z",
      "inputs": { "FEEDBACK": "Tighten the executive summary" }
    }
  ]
}
```
:::

## Webhook Payload

A run started by a [webhook](/server-admin/authentication/webhooks) receives the request body:

- `WEBHOOK_PAYLOAD`: the body as JSON. For a [public URL](/server-admin/authentication/public-webhook-urls), the body exactly as sent.
- `WEBHOOK_PAYLOAD_FILE`: a private file with the same body, removed when the run ends. It is always set, and it is the only copy when the body is too large for one environment variable: 128 KiB or more on Linux and macOS, more than 32,767 characters on Windows.
- `WEBHOOK_HEADERS`: request headers allowlisted in `webhook.forward_headers`, as a JSON object of lowercase names to arrays of values. `{}` when none were sent. `Authorization` is never forwarded.

```yaml
webhook:
  forward_headers:
    - X-GitHub-Event

tools:
  - jqlang/jq@jq-1.7.1

steps:
  - id: route
    run: |
      event=$(printf '%s' "$WEBHOOK_HEADERS" | jq -r '."x-github-event"[0]')
      branch=$(jq -r '.ref' "$WEBHOOK_PAYLOAD_FILE")
      echo "event=$event branch=$branch"
```

The payload is input from outside: validate it, and read it from the environment or the file rather than writing `${env.WEBHOOK_PAYLOAD}` into a script, where its quotes could break the command. The server limits the body to `webhooks.max_payload_size`, 1 MB by default.

## Short Aliases

Workflows written before the `context` namespace may use short forms such as `${run.id}`, `${dag.name}`, `${step.name}`, or `${paths.log_file}`. They still resolve, but only for the fields that existed then, and new fields are added only under `context`. Use `${context.*}` in new workflows.

A parameter or variable named `context`, `run`, or `step` does not collide with these: read it as `${params.run}` or `${env.RUN}`.

## Related Pages

- [Variables Reference](/writing-workflows/template-variables): reference forms, timing, and precedence
- [Environment Variables](/writing-workflows/environment-variables): defining your own variables
- [Outputs](/writing-workflows/outputs): `DAGU_OUTPUT_FILE` and declared outputs
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers): using run status in handlers
