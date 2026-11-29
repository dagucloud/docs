# YAML Specification

This page documents the YAML fields accepted by the current Dagu workflow parser. It is a reference for the top-level DAG document and for individual step definitions.

For the generated JSON Schema shipped with the Dagu binary, run:

```bash
dagu schema dag
dagu schema dag steps
```

## Minimal Workflow

```yaml
steps:
  - run: echo "hello"
```

A workflow file defines one DAG. If `name` is omitted, Dagu uses the file name without its extension.

## Typical Workflow

```yaml
description: Publish the weekday sales report
labels:
  env: prod
  team: analytics

schedule: "0 8 * * MON-FRI"
catchup_window: 6h
overlap_policy: skip
timeout_sec: 3600

params:
  - name: REGION
    type: string
    default: us-east-1
    enum: [us-east-1, us-west-2]
    description: Sales region to report on

env:
  REPORT_DIR: reports

defaults:
  retry_policy:
    limit: 2
    interval_sec: 30

steps:
  - id: export_sales
    run: ./bin/export-sales --region "${REGION}" --out "${REPORT_DIR}/sales.json"

  - id: summarize
    action: jq.filter
    depends: export_sales
    with:
      input: ${REPORT_DIR}/sales.json
      filter: "{orders: length, revenue: (map(.total) | add)}"
    output: SUMMARY

  - id: render
    depends: summarize
    run: ./bin/render-report --summary "$SUMMARY"
    stdout:
      artifact: ${REPORT_DIR}/daily.md

handler_on:
  failure:
    action: mail.send
    with:
      to: ops@example.com
      subject: "sales-report failed"
      message: "See ${context.paths.log_file}"
```

## Top-Level Fields

Unknown top-level fields are rejected. The accepted top-level fields are listed below.

### Metadata

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `name` | string | DAG name. Must be 40 characters or fewer and match `^[a-zA-Z0-9_.-]+$`. | File name without extension |
| `description` | string | Human-readable description. | - |
| `group` | string | Group name used for organization. | - |
| `labels` | string, array, or object | Labels for filtering and workspace selection. | `[]` |
| `tags` | string, array, or object | Deprecated alias for labels. Prefer `labels`. | `[]` |

### Execution Mode

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `type` | string | Step scheduling mode. Accepted values are `graph`, `chain`, `agent`, and `build`. | `graph` |
| `tasks` | array | Goals an Agent DAG must satisfy. Required with `type: agent`, invalid otherwise. | `[]` |

`graph` schedules steps from their `depends` relationships.

```yaml
steps:
  - id: fetch_a
    run: curl https://api.example.com/a

  - id: fetch_b
    run: curl https://api.example.com/b

  - id: merge
    run: ./merge.sh
    depends: [fetch_a, fetch_b]
```

`chain` runs steps in definition order. In `chain` mode, `depends` is not allowed, and router steps are not allowed.

```yaml
type: chain

steps:
  - run: echo "first"
  - run: echo "second"
```

`agent` creates an Agent DAG: `steps` become a catalog of
actions, and `tasks` states when the run is finished. See
[Agent DAGs](/writing-workflows/agent).

```yaml
type: agent

env:
  - ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY}

llm:
  provider: anthropic
  model: claude-opus-5

steps:
  - name: design
    description: Write the design note.
    action: dag.run
    with: { dag: design }

tasks:
  - name: designed
    description: Finished when the design workflow succeeded.

---
name: design
steps:
  - name: draft
    run: echo "design drafted"
```

`build` schedules a graph from explicit dependencies and matching file paths. Eligible steps reuse a prior materialization when their recipe, declared inputs, and existing output still match. See [Build Workflows](/writing-workflows/incremental-workflows).

```yaml
type: build
working_dir: /srv/build

steps:
  - id: compile
    inputs:
      - name: source
        path: source.txt
    outputs:
      - name: artifact
        path: artifact.bin
    run: compiler "${inputs.source}" -o "${outputs.artifact}"
```

### Scheduling

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `schedule` | string, array, or object | Cron expression or [schedule alias](/writing-workflows/scheduling#schedule-aliases), multiple schedules, one-off `at` entries, or a `start`/`stop`/`restart` schedule map. | - |
| `calendar` | string | [Business calendar](/writing-workflows/business-calendars) of every start schedule entry that names none: a calendar file name, the built-in `weekdays`, or `none`. | - |
| `dates` | object | [Dates derived from the run's schedule slot](/writing-workflows/schedule-dates), read as `${dates.NAME}`. | - |
| `skip_if_successful` | boolean | Skip a scheduled run if the DAG already succeeded since the previous scheduled time. | `false` |
| `restart_policy` | string | Keeps a run of the DAG alive: `no`, `always`, or `unless-stopped`. Cannot be combined with `schedule` or a DAG-level `retry_policy`, or set in a base configuration. See [Services](/writing-workflows/services). | `no` |
| `restart_wait_sec` | integer | Seconds to wait before a scheduled restart. With `restart_policy`, the wait between the end of a run and the next one, which must be at least `1`. | `0` |
| `catchup_window` | string | Duration for replaying missed cron runs after scheduler downtime. If omitted, missed runs are not replayed. | - |
| `overlap_policy` | string | Catchup overlap behavior: `skip`, `all`, or `latest`. | `skip` |
| `watch` | object | [Watched folder](/writing-workflows/watched-folders): `path` (required), `pattern`, and `interval`. Starts one run for each file that arrives, with `WATCH_FILE` and `WATCH_NAME`. | - |

```yaml
# Single cron schedule
schedule: "0 2 * * *"

# Schedule alias: midnight each day
schedule: "@daily"

# Multiple cron schedules
schedule:
  - "0 9 * * MON-FRI"
  - "0 14 * * SAT,SUN"

# Object-form cron schedules
schedule:
  - expression: "*/20 * * * *"
  - expression: "30 */2 * * *"

# Cron with timezone
schedule: "CRON_TZ=America/New_York 0 9 * * *"

# One-off schedule
schedule:
  - at: "2026-03-29T09:30:00+09:00"

# Start, stop, and restart schedules
schedule:
  start:
    - "0 8 * * MON-FRI"
    - at: "2026-03-29T09:30:00+09:00"
  stop:
    - "0 18 * * MON-FRI"
  restart:
    - "0 12 * * MON-FRI"

# Profile-scoped schedules
schedule:
  - expression: "*/20 * * * *"
    profile: prod
  - expression: "30 */2 * * *"
    profile: dev

# Parameters per schedule entry
schedule:
  - expression: "0 5 * * *"
    params: {mode: incremental}
  - expression: "0 23 * * SUN"
    params: {mode: full}

# Business-day schedules
calendar: jp-banking
schedule:
  - "0 9 * * *"
  - expression: "0 18 * * *"
    business_days: [3, -1]
  - expression: "0 3 * * *"
    calendar: none

# Watched folder
watch:
  path: ~/Downloads/invoices
  pattern: "*.pdf"
  interval: 30s
```

`at` is accepted only in a top-level `schedule` array and under `schedule.start`. `schedule.stop` and `schedule.restart` accept cron entries only. `at` timestamps must be RFC 3339 timestamps with an explicit offset or `Z`, and seconds must be `:00`.

`profile` is an activation filter. A profile-scoped schedule participates in scheduling only when it matches the DAG's effective default runtime profile from the server-side DAG settings. Unscoped schedule entries are always active. If a DAG has no default runtime profile, profile-scoped entries are ignored. `profile` does not override the runtime profile used by the run.

A start entry, recurring or one-off, accepts `params`: literal values that override the DAG's `params` for the runs it starts. Keys it leaves out keep the DAG's defaults. See [Parameters per Schedule](/writing-workflows/scheduling#parameters-per-schedule).

An object-form start entry also accepts `calendar`, which overrides the DAG-level `calendar` or opts out with `none`, and `business_days`, a list of business days of the month from 1 to 23 or -23 to -1 (`-1` is the last). A fire on a day that is not a business day is dropped. One-off entries and stop or restart schedules take neither key. See [Business Calendars](/writing-workflows/business-calendars).

`watch.path` is the folder read; a leading `~` is the home directory. `watch.pattern` is a glob the file name must match, such as `*.pdf`, and matches every file when omitted. `watch.interval` is a duration of at least `1s` and defaults to `10s`. A DAG with `watch` needs no `schedule`. See [Watched Folders](/writing-workflows/watched-folders).

### Execution Control

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `queue` | string | Global queue name from `config.yaml`. If omitted, Dagu uses the DAG's local queue. | DAG name |
| `max_active_runs` | integer | Deprecated per-DAG run concurrency field. Local queues are FIFO with concurrency 1; use global queues for concurrency control. | `1` |
| `max_active_steps` | integer | Maximum number of concurrently running steps inside one DAG run, including action batches selected by an Agent DAG. `0` means unlimited. | `0` |
| `timeout_sec` | integer | Whole-DAG timeout in seconds. `0` means no timeout. | `0` |
| `delay_sec` | integer | Initial delay before execution starts, in seconds. | `0` |
| `max_clean_up_time_sec` | integer | Maximum cleanup time after termination, in seconds. | `5` |
| `preconditions` | string or array | DAG-level preconditions evaluated before any step starts. | - |
| `retry_policy` | object | Scheduler-driven retry policy for the whole DAG run. | - |
| `run_config` | object | UI/API controls for starting DAG runs. | - |
| `worker_selector` | object or `local` | Distributed worker label selector, or `local` to force local execution. | - |
| `node` | string | `required` makes the DAG run only bound to one node. See [Node Targeting](/writing-workflows/node-targeting#run-a-workflow-on-each-node). | - |
| `resources` | object | CPU and memory limits for the whole DAG run under `resources.limits`. See [DAG Run Resource Limits](/writing-workflows/dag-run-resource-limits). | - |

Top-level `resources` limits CPU and memory only. For DAG-level concurrency use `max_active_steps` or `queue`. For Kubernetes resource defaults, use top-level `kubernetes.resources`, which applies only to explicit `k8s.run` or `kubernetes.run` steps.

### DAG Retry Policy

Root `retry_policy` retries the whole DAG through the scheduler. It is separate from a step-level `retry_policy`.

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `limit` | integer or string | Maximum number of scheduler-issued DAG retries. `0` disables DAG-level automatic retries. | required |
| `interval_sec` | integer or string | Base delay before retrying, in seconds. | `60` |
| `backoff` | boolean or number | `true` means `2.0`; a number greater than `1.0` is used as the multiplier. | fixed interval |
| `max_interval_sec` | integer | Maximum retry delay, in seconds. | `3600` |

```yaml
retry_policy:
  limit: 2
  interval_sec: 60
  backoff: true
  max_interval_sec: 900
```

### History And Output Limits

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `hist_retention_days` | integer | Days of DAG-run history to retain. Must be `0` or greater. `0` uses the default when `hist_retention_runs` is not set. A DAG with a `restart_policy` keeps its latest 100 runs by default instead; see [Services](/writing-workflows/services#history). | `30` |
| `hist_retention_runs` | integer | Number of DAG runs to retain. Must be greater than `0` if set. Cannot be set with `hist_retention_days`. | - |
| `slot_retention_days` | integer | Days Dagu keeps the record of each schedule slot, which a [backfill](/writing-workflows/backfill) reads to skip slots that already ran. It outlasts the run history. An ended backfill stays listed as long. Must be greater than `0`. | `730` |
| `max_output_size` | integer | Maximum captured output size per step, in bytes. | `1048576` |

### Data, Environment, And Files

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `consts` | array | Ordered immutable values read through `${consts.name}`. Each entry has exactly one key with a string, number, or boolean value, and can reference only earlier consts. | - |
| `params` | string, array, or object | DAG parameters. Supports legacy string/map forms, inline rich definitions, and JSON Schema mode. | `[]` |
| `env` | array or object | DAG environment variables. | `[]` |
| `secrets` | array | Secret references resolved at runtime and exposed as environment variables. | `[]` |
| `dotenv` | string or array | `.env` files to load. `[]` disables dotenv loading. | `[".env"]` |
| `tools` | array or object | Pinned external CLI tools installed before the DAG starts. | - |
| `working_dir` | string | DAG working directory. Relative paths resolve from the DAG file directory. | See below |
| `shell` | string or array | Default shell for `run` steps. Step `with.shell` overrides it. | System default |
| `shell_args` | array | Additional arguments appended to the DAG-level shell for `run` steps. Step `with.shell_args` overrides them. | `[]` |
| `log_dir` | string | Custom log directory. | System default |
| `log_output` | string | Log output mode: `separate` or `merged`. | `separate` |
| `artifacts` | object | Per-run artifact storage configuration. | - |

When `working_dir` is omitted from the YAML and base config, local runs use the per-run `DAG_RUN_WORK_DIR` as the process working directory. When `working_dir` is explicitly set, Dagu uses that path and still exposes `DAG_RUN_WORK_DIR` as an environment variable.

`shell` accepts a string such as `bash -e` or an array such as `["bash", "-e"]`. `shell_args` appends additional arguments to that DAG-level shell. Use step-level `with.shell` and `with.shell_args` when only one `run` step needs a different shell invocation.

`dotenv` behavior:

- If `dotenv` is omitted, Dagu loads `.env`.
- If `dotenv` is a string or array, Dagu still prepends `.env` at load time and de-duplicates entries.
- If `dotenv: []` is set, dotenv loading is disabled.
- Files are resolved from `working_dir`; if the DAG file directory differs, Dagu also searches there.
- Missing dotenv files are skipped.

```yaml
dotenv:
  - .env.defaults
  - .env.production
```

Top-level `tools` uses pinned package versions:

```yaml
tools:
  - jqlang/jq@jq-1.7.1
  - google/pprof@d04f2422c8a17569c14e84da0fae252d9529826b
```

Object form:

```yaml
tools:
  provider: aqua
  packages:
    - package: jqlang/jq
      version: jq-1.7.1
      commands: [jq]
```

The default provider is `aqua`. `latest` is rejected; package versions must be pinned. `registry.type` is `standard`, `github_content`, or `local`, a registry file at an absolute path on the worker; see [Registry](/writing-workflows/tools#registry). Managed tools are scoped to the current DAG run and are not inherited by sub-DAGs.

### Parameters

Recommended rich parameter form:

```yaml
params:
  - name: region
    type: string
    default: us-east-1
    enum: [us-east-1, us-west-2]
    description: Deployment region
  - name: count
    type: integer
    default: 3
    minimum: 1
    maximum: 10
  - name: debug
    type: boolean
    default: false
```

Rich parameter fields use snake_case:

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | Parameter name. Required in rich list entries. |
| `type` | string | `string`, `integer`, `number`, or `boolean`. |
| `default` | string, integer, number, or boolean | Literal default value. |
| `eval` | string | Expression evaluated at execution time to produce the effective default. |
| `description` | string | Help text. |
| `required` | boolean | Requires runtime input when no default exists. |
| `enum` | array | Allowed values. |
| `minimum`, `maximum` | number | Numeric bounds. |
| `min_length`, `max_length` | integer | String length bounds. |
| `pattern` | string | RE2 regex for string validation. |

`default` values are literal. `eval` is optional and runs at execution time. Runtime precedence is: explicit override, then `eval`, then `default`. Params are evaluated from top to bottom, before DAG `env`, so later params can reference earlier params and `env` can reference params. An `eval` can read `consts`, and the run's `${dates.NAME}` and `${context.*}` values; see [Dynamic Defaults with `eval`](/writing-workflows/parameters#dynamic-defaults-with-eval).

JSON Schema parameter mode is also accepted:

```yaml
params:
  type: object
  properties:
    region:
      type: string
      default: us-east-1
  required: [region]
```

External schema mode:

```yaml
params:
  schema: ./params.schema.json
  values:
    region: us-east-1
```

### Defaults

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `defaults` | object | Default values applied to every step, `handler_on` step, and `foreach` body step. | - |

Accepted `defaults` fields:

| Field | Type | Merge behavior |
|-------|------|----------------|
| `retry_policy` | object | Step value replaces default. |
| `continue_on` | string or object | Step value replaces default. |
| `repeat_policy` | object | Step value replaces default. |
| `timeout_sec` | integer | Step value replaces default. |
| `mail_on_error` | boolean | Step value replaces default. |
| `signal_on_stop` | string | Step value replaces default. |
| `env` | array or object | Prepended before step `env`. |
| `preconditions` | string or array | Prepended before step `preconditions`. |
| `max_concurrent` | integer | Used by `parallel` and `foreach` steps that omit `max_concurrent`. Must be from `1` to `1000`. |

Unknown keys inside `defaults` cause a validation error.

```yaml
defaults:
  retry_policy:
    limit: 3
    interval_sec: 5
  env:
    LOG_LEVEL: info

steps:
  - id: fetch_data
    run: ./fetch.sh

  - id: critical_step
    run: ./critical.sh
    retry_policy:
      limit: 1
      interval_sec: 60
```

### Custom Actions

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `actions` | object | Reusable custom action definitions for this YAML document. | - |
| `step_types` | object | Deprecated legacy custom step type definitions. Prefer `actions`. | - |

Custom action definitions expand to built-in step definitions during DAG load. They are not runtime plugins.

Each `actions` entry accepts:

| Field | Type | Description |
|-------|------|-------------|
| `type` | string | Required built-in step type or alias used by the action template. |
| `input_schema` | object | Required inline JSON Schema object schema for `with`. |
| `output_schema` | object | Optional inline JSON Schema object schema for stdout validation. |
| `template` | object | Required step fragment expanded at load time. |
| `description` | string | Optional fallback description. |

Action names in steps can refer to built-ins, local custom actions, base-config custom actions, or remote action refs such as `action@version`, `owner/repo@version`, or `source:...@version`.

### Integrations And Defaults

| Field | Type | Description |
|-------|------|-------------|
| `container` | string or object | DAG-level shared container context. Mutually exclusive with top-level `ssh`. |
| `registry_auths` | object or string | Docker registry auth configuration as a map or Docker auth JSON string. |
| `ssh` | object | DAG-level SSH defaults. Mutually exclusive with top-level `container`. |
| `s3` | object | DAG-level defaults for `s3.*` actions. |
| `llm` | object | DAG-level defaults for chat completion steps, or the decision model and context controls for an Agent DAG. |
| `redis` | object | DAG-level defaults for `redis.<operation>` actions. |
| `mail_accounts` | object | Mail accounts keyed by email address, used by `mail.search`, `mail.organize`, and `mail.send` with `mailbox`. See [Mailbox](/step-types/mailbox#mail-accounts). |
| `harnesses` | object | Named harness configurations used by `harness.run`. |
| `harness` | object | Default harness configuration used by `harness.run`. |
| `kubernetes` | object | DAG-level defaults for explicit `k8s.run` and `kubernetes.run` steps. |
| `otel` | object | OpenTelemetry tracing configuration. |
| `webhook` | object | Webhook controls such as `forward_headers`. |

Top-level `kubernetes` is not a global execution mode. It is only merged into steps that explicitly use `action: k8s.run` or `action: kubernetes.run`.

### Container

`container` has two modes. At the DAG level it creates or attaches to one
shared container for the run. Command steps and CLI-based `harness.run` steps
inherit that shared container unless the step defines a supported step-level
`container:`.

String form attaches to an existing running container:

```yaml
container: my-running-container
```

Object exec mode:

```yaml
container:
  exec: my-running-container
  user: root
  working_dir: /app
  env:
    DEBUG: "true"
  shell: ["/bin/sh", "-c"]
```

Object image mode:

```yaml
container:
  image: python:3.11
  name: report-runner
  pull_policy: missing
  env:
    PYTHONUNBUFFERED: "1"
  volumes:
    - ./data:/data
  working_dir: /app
  platform: linux/amd64
  user: "1000:1000"
  ports:
    - "8080:8080"
  network: host
  startup: keepalive
  wait_for: running
  log_pattern: "Ready"
  restart_policy: unless-stopped
  keep_container: false
  shell: ["/bin/bash", "-c"]
```

Rules:

- Object form must set exactly one of `exec` or `image`.
- Exec mode allows only `exec`, `user`, `working_dir`, `env`, `env_file`, and `shell`.
- Image mode requires `image` and accepts the remaining container fields.
- `env_file` is a string or array of dotenv files loaded into the container. Later files override earlier ones, `env` overrides file values, and a missing file fails the run. Relative paths resolve from the working directory, then the DAG file's directory. See [Environment Files](/writing-workflows/container#environment-files).
- Image mode `pull_policy` accepts `always`, `missing`, `never`, or `fallback` and defaults to `missing`. `fallback` tries the registry first, then uses a compatible local image if the pull fails.
- Container `shell` is array form only.
- Relative host paths in `volumes` resolve from the DAG `working_dir`.
- The container runtime is selected by the Dagu process environment
  (`DAGU_CONTAINER_RUNTIME`, `DAGU_PODMAN_HOST`), not by a YAML field.

### SSH

```yaml
ssh:
  user: deploy
  host: production.example.com
  port: "22"
  key: ~/.ssh/id_rsa
  strict_host_key: true
  known_host_file: ~/.ssh/known_hosts
  shell: "/bin/bash -e"

steps:
  - action: ssh.run
    with:
      command: systemctl status myapp
```

Step-level SSH connection fields under `with` replace the DAG-level SSH config as a whole for that step.

`key` also accepts `{ file: <path> }` or `{ secret: <ref> }`. `password` and `passphrase` accept a string or `{ secret: <ref> }`. A `secret` reads the value from the secret registry when the run starts. See [Credentials from Secrets](/step-types/ssh#credentials-from-secrets).

### S3

Top-level `s3` provides defaults for `s3.upload`, `s3.download`, `s3.list`, and `s3.delete`.

```yaml
s3:
  region: us-east-1
  bucket: reports
  profile: analytics

steps:
  - action: s3.upload
    with:
      source: ./report.csv
      key: daily/report.csv
```

Accepted top-level S3 fields are `region`, `endpoint`, `access_key_id`, `secret_access_key`, `session_token`, `profile`, `force_path_style`, `disable_ssl`, and `bucket`.

### LLM

```yaml
llm:
  provider: openai
  model: gpt-4o
  system: |
    You are a helpful assistant.
  temperature: 0.7

steps:
  - action: chat.completion
    with:
      messages:
        - role: user
          content: |
            Summarize ${env.REPORT_PATH}
```

Supported provider values are `openai`, `openai-codex`, `anthropic`, `gemini`, `google`, `openrouter`, `zai`, `zhipu`, `zhipuai`, `glm`, `opencode`, `local`, `ollama`, `vllm`, and `llama`.

LLM config fields include `provider`, `model`, `system`, `temperature`, `max_tokens`, `top_p`, `base_url`, `api_key_name`, `provider_order`, `stream`, `thinking`, `tools`, `max_tool_iterations`, and `web_search`. [`provider_order`](/step-types/llm/providers#openrouter-provider-order) lists the OpenRouter upstream providers to try first and is accepted only with the `openrouter` provider. A `chat.completion` step also accepts [`files`](/step-types/llm/#files) under `with`, the files the model reads with the prompt, and `max_file_chars`, the most characters of text those files may hold (1,000,000 by default); the DAG-level `llm` block rejects both.

`model` accepts either a model-name string paired with `provider`, or an
ordered array used by `chat.completion` actions and Agent DAG decisions:

```yaml
llm:
  model:
    - provider: openrouter
      name: deepseek/deepseek-v4-flash
    - provider: anthropic
      name: claude-sonnet-4-5
```

Each array entry requires `provider` and `name` and can override
`temperature`, `max_tokens`, `top_p`, `base_url`, `api_key_name`, and
`provider_order`. The first
entry is primary; failures advance through later entries in order. An Agent DAG
keeps a successful fallback selected for later decisions in the same process.

A `type: agent` DAG accepts three additional fields in its root `llm`
block. They are invalid on a step-level LLM configuration and on the root of a
non-Agent DAG.

| Field | Type | Default | Description |
|---|---|---:|---|
| `max_context_tokens` | integer | `200000` | Provider-reported prompt-token threshold that starts observation aging. Dagu does not infer the model's context window. `0` disables proactive aging. |
| `observation_max_bytes` | integer | `524288` | Maximum bytes in each agent-facing tool result and repeated human answer. The source output remains unchanged, truncation preserves valid UTF-8, and `0` disables the limit. |
| `observation_keep_recent` | integer | `20` | Recent tool results kept complete after aging starts. Older results become deterministic one-line summaries. `0` disables aging, including overflow recovery. |

When an enabled Agent DAG receives a context-too-long error, it compacts every
tool result whose summary is smaller and retries the current model once before
advancing through any remaining fallback models. See
[Agent DAG Internals](/writing-workflows/agent-internals#context-window)
for the full trigger, persistence, and failure behavior.

### Redis

```yaml
redis:
  host: localhost
  port: 6379
  db: 0

params:
  - name: user_id
    required: true

steps:
  - action: redis.get
    with:
      key: cache:user:${params.user_id}
```

Top-level Redis fields are `url`, `host`, `port`, `password`, `username`, `db`, `tls`, `tls_skip_verify`, `mode`, `sentinel_master`, `sentinel_addrs`, `cluster_addrs`, and `max_retries`.

### Kubernetes

```yaml
kubernetes:
  namespace: batch
  context: production
  service_account: dagu-runner
  resources:
    requests:
      cpu: "100m"
      memory: "128Mi"

steps:
  - id: report
    action: k8s.run
    with:
      image: alpine:3.20
      command: echo hello
```

Step-level `with` overrides DAG-level `kubernetes` using Kubernetes merge rules: scalars replace, nested maps merge by key, arrays replace, and empty maps or arrays can clear inherited nested values.

### Notifications

| Field | Type | Description |
|-------|------|-------------|
| `mail_on` | object | Email notification triggers: `success`, `failure`, and `wait`. |
| `error_mail` | object | Mail settings for failure notifications. |
| `info_mail` | object | Mail settings for success notifications. |
| `wait_mail` | object | Mail settings for wait/approval notifications. |
| `smtp` | object | SMTP connection settings. |
| `smtp.host` | string | SMTP host. Optional for OAuth; an explicit value must match the provider endpoint. |
| `smtp.port` | string or integer | SMTP port. Optional for OAuth; an explicit value must be `587`. |
| `smtp.username` | string | SMTP username. Required with OAuth and when password authentication is used. |
| `smtp.password` | string | SMTP password. Mutually exclusive with `smtp.oauth`. |
| `smtp.oauth` | object | Provider-specific OAuth credentials. Mutually exclusive with `smtp.password`. |
| `smtp.oauth.provider` | string | `microsoft`, `google_service_account`, or `google_refresh`. |
| `smtp.oauth.tenant_id` | string | Microsoft Entra tenant ID. |
| `smtp.oauth.client_id` | string | Microsoft or Google OAuth client ID. |
| `smtp.oauth.client_secret` | string | Microsoft or Google OAuth client secret. |
| `smtp.oauth.service_account_json` | string | Google service-account credential JSON. |
| `smtp.oauth.refresh_token` | string | Google OAuth refresh token. |

```yaml
mail_on:
  success: true
  failure: true
  wait: true

error_mail:
  from: alerts@example.com
  to:
    - oncall@example.com
  prefix: "[ALERT]"
  attach_logs: true

smtp:
  host: smtp.example.com
  port: "587"
  username: notifications@example.com
  password: ${env.SMTP_PASSWORD}
```

OAuth field requirements depend on the provider:

| Provider | Required fields in `smtp.oauth` | SMTP endpoint |
| --- | --- | --- |
| `microsoft` | `tenant_id`, `client_id`, `client_secret` | `smtp.office365.com:587` |
| `google_service_account` | `service_account_json` | `smtp.gmail.com:587` |
| `google_refresh` | `client_id`, `client_secret`, `refresh_token` | `smtp.gmail.com:587` |

```yaml
smtp:
  username: notifications@contoso.com
  oauth:
    provider: microsoft
    tenant_id: "${env.SMTP_TENANT_ID}"
    client_id: "${env.SMTP_CLIENT_ID}"
    client_secret: "${env.SMTP_CLIENT_SECRET}"
```

OAuth SMTP requires STARTTLS and a server that advertises XOAUTH2. When an
inherited or overriding SMTP configuration uses OAuth, the complete `smtp`
block is replaced instead of merging individual credential fields. See
[Email Notifications](/writing-workflows/email-notifications#smtp-providers) for
provider setup and complete examples.

`mail.send` step inputs use `message`, not `body`.

### Lifecycle Handlers

| Field | Type | Description |
|-------|------|-------------|
| `handler_on.init` | step | Runs before normal steps after DAG preconditions pass. |
| `handler_on.success` | step | Runs when the DAG succeeds. |
| `handler_on.failure` | step | Runs when the DAG fails. |
| `handler_on.abort` | step | Runs when the DAG is aborted. |
| `handler_on.wait` | step | Runs when the DAG enters wait status for approval. |
| `handler_on.exit` | step | Runs when the DAG exits. |

Handlers use the same step schema as normal steps and receive `defaults`.

```yaml
handler_on:
  init:
    run: echo "starting"
  failure:
    action: mail.send
    with:
      to: ops@example.com
      subject: "${context.dag.name} failed"
      message: "See ${context.paths.log_file}"
  exit:
    run: ./cleanup.sh
```

## Step Fields

Steps are defined as an array.

```yaml
steps:
  - id: first
    run: echo "first"

  - id: second
    run: echo "second"
    depends: first
```

Nested arrays define a parallel group for chain dependency injection.

```yaml
type: chain

steps:
  - run: echo "start"
  - - run: echo "branch A"
    - run: echo "branch B"
  - run: echo "finish"
```

Plain string step entries are legacy syntax and normalize to the legacy command executor. Prefer object steps with `run`.

### Step Identity

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `name` | string | Step name. Auto-generated when omitted in array form. | Auto-generated |
| `id` | string | Stable identifier for references and dependencies. | - |
| `description` | string | Human-readable step description. | - |
| `depends` | string or array | Dependencies by step name or `id`. Not allowed in `type: chain`. | - |

Step `id` must be 40 characters or fewer, match `^[a-zA-Z][a-zA-Z0-9_]*$`, and cannot be one of `env`, `params`, `args`, `stdout`, `stderr`, `output`, or `outputs`. Hyphens are not allowed in step IDs. Use `load_data`, not `load-data`.

### Preferred Execution Fields

| Field | Type | Description |
|-------|------|-------------|
| `run` | string or array | Shell command or multi-line shell script. Array form is legacy compatibility. |
| `action` | string | Built-in, custom, or remote action name. |
| `with` | object | Inputs for `action`, or shell config for `run`. |
| `dependencies` | string or array | Files, directories, or glob patterns snapshotted into the run work directory for local and distributed execution. |
| `working_dir` | string | Step working directory. Resolved when the step starts, so it can read an earlier step's output, such as `${steps.worktree.outputs.path}`. |
| `env` | array or object | Step-specific environment variables. |
| `stdin` | string | File path piped to the step command's standard input. Only `run` steps accept it. |
| `stdout` | string or object | Redirect stdout to a file, artifact, or run outputs. |
| `stderr` | string or object | Redirect stderr to a file or artifact. |
| `log_output` | string | Step-level log output mode. |
| `output` | string or object | Captured step output variable or structured output mapping. |
| `outputs` | array | Declared value outputs, or a path-backed output for build execution. |
| `inputs` | array | Named regular-file inputs for build execution. |
| `output_schema` | object | Inline JSON Schema for stdout JSON validation. |
| `timeout_sec` | integer | Step timeout in seconds. |
| `container` | string or object | Step-level container override. |
| `worker_selector` | object | Step-level distributed worker selector. |
| `pass_env` | boolean or array | Parent environment values handed to a child run. Not supported with `action: dag.enqueue`. |
| `foreach` | object | Inline per-item iteration over body steps. See [Foreach](#foreach). |
| `signal_on_stop` | string | Signal sent to the step process when the run is stopped, such as `SIGINT`. Defaults to the signal Dagu received. |
| `mail_on_error` | boolean | Send an error email when this step fails. |

`run` and `action` are mutually exclusive.

`stdin` names a file, not inline content. A leading `~` expands, and a relative path resolves against the step working directory. The path is value-resolved before the command starts, and unlike `run`, a path that resolves to nothing or still carries a reference fails the step. See [Standard Input](/writing-workflows/data-flow#standard-input).

`dependencies` accepts literal paths relative to the DAG `working_dir`, or to the authored DAG file's directory when `working_dir` is omitted. Each declaration must match at dispatch time. The snapshot becomes the DAG's process working directory, also for local runs; an explicit step `working_dir` still takes precedence. Exact files, directories, and glob patterns are supported. See [File Dependencies](/writing-workflows/file-dependencies) for transfer behavior, examples, validation rules, and bundle limits.

Array-form `run` is accepted for legacy compatibility, but new workflows should use string `run`. Use `action: exec` when a command must run as direct argv without shell parsing.

For `run` steps, put shell controls under `with`:

```yaml
steps:
  - id: build
    run: |
      npm install
      npm run build
    with:
      shell: bash
      shell_args: [-e, -o, pipefail]
```

Accepted `with` keys for `run` are `shell`, `shell_args`, and `shell_packages`.

For action steps, action-specific inputs go under `with`:

```yaml
steps:
  - id: wait_for_api
    action: wait.http
    with:
      url: https://api.example.com/health
      status: 200
      poll_interval: 5s
    timeout_sec: 300
```

`with` and `config` cannot both be used. `config` is a legacy alias.

### Legacy Execution Fields

The parser still accepts these legacy step fields, but new workflow files should prefer `run` or `action`:

| Field | Replacement |
|-------|-------------|
| `command` | `run`, or `action: exec` for direct argv execution |
| `exec` | `action: exec` |
| `script` | `run` or action-specific input |
| `shell` | `with.shell` on a `run` step |
| `shell_args` | `with.shell_args` on a `run` step |
| `shell_packages` | `with.shell_packages` on a `run` step |
| `type` | `action` |
| `call` and step `params` | `action: dag.run` with `with.dag` and `with.params` |
| `messages`, `llm` | `action: chat.completion` with `with` |
| `value`, `routes` | `action: router.route` with `with` |

Do not combine `run` or `action` with legacy execution fields.

### Built-In Actions

Accepted built-in action names:

| Action | Purpose |
|--------|---------|
| `a2a.get_task`, `a2a.send` | Send a message to a remote A2A agent and read the task it starts, over JSON-RPC and HTTPS. See [A2A](/step-types/a2a). |
| `artifact.list`, `artifact.read`, `artifact.write` | DAG-run artifact operations. |
| `archive.create`, `archive.extract`, `archive.list` | Archive operations. |
| `browser.extract`, `browser.run` | Browser automation in a local Chrome. See [Browser](/step-types/browser). |
| `chat.completion` | LLM chat completion. |
| `clickhouse.query` | ClickHouse queries over the HTTP interface. See [ClickHouse](/step-types/sql/clickhouse). |
| `computer.extract`, `computer.run` | Desktop automation on macOS and Windows. See [Computer](/step-types/computer). |
| `container.run` | Container executor. |
| `dag.run` | Run a child DAG synchronously. |
| `dag.enqueue` | Enqueue a child DAG asynchronously. |
| `data.convert`, `data.pick`, `data.filter` | Data conversion, selection, and row filtering helpers. See [Data](/step-types/data). |
| `decision.evaluate` | Typed model answers for classification, scoring, and yes/no questions. |
| `docker.run` | Docker executor. |
| `exec` | Direct process execution without shell parsing. |
| `file.copy`, `file.delete`, `file.list`, `file.mkdir`, `file.move`, `file.read`, `file.stat`, `file.write` | File operations. |
| `git.checkout` | Clone or update a Git repository. |
| `git.worktree.add`, `git.worktree.remove` | Create, reuse, and remove linked worktrees in a local Git repository. See [Git](/step-types/git#linked-worktrees). |
| `harness.run` | Coding-agent harness execution through a CLI or an [ACP](/step-types/harness/acp) connection. |
| `human.task` | Wait for acknowledgement or typed operator input in a root DAG. |
| `http.request` | HTTP requests. |
| `jq.filter` | jq transforms. |
| `js.run` | Sandboxed JavaScript transforms. |
| `k8s.run`, `kubernetes.run` | Kubernetes job execution. |
| `log.write` | Write a log message. |
| `mail.organize`, `mail.search`, `mail.send` | Find, organize, and send email. See [Mailbox](/step-types/mailbox) and [Mail](/step-types/mail). |
| `mcp.call` | Call one tool on a remote MCP server over Streamable HTTP. See [MCP Call](/step-types/mcp). |
| `noop` | Placeholder step. |
| `outputs.write` | Write run-level or action outputs. |
| `postgres.query`, `postgres.import` | PostgreSQL query/import actions. |
| `redis.<operation>` | Redis operation selected by the action suffix. |
| `router.route` | Conditional routing. |
| `s3.delete`, `s3.download`, `s3.list`, `s3.upload` | S3 operations. |
| `sftp.download`, `sftp.upload` | SFTP transfers. |
| `sqlite.query`, `sqlite.import` | SQLite query/import actions. |
| `ssh.run` | Remote shell over SSH. |
| `state.get`, `state.set`, `state.delete`, `state.list`, `state.diff` | Persistent JSON state across DAG runs. See [Persistent State](/writing-workflows/persistent-state). |
| `template.render` | Template rendering. |
| `wait.duration`, `wait.file`, `wait.http`, `wait.until` | Wait and polling actions. |
| `xlsx.read`, `xlsx.info`, `xlsx.list_sheets`, `xlsx.write`, `xlsx.append`, `xlsx.update_rows`, `xlsx.validate`, `xlsx.write_cells`, `xlsx.sheet`, `xlsx.convert`, `xlsx.extract` | Read, write, validate, convert, and extract fields from `.xlsx` workbooks. See [XLSX](/step-types/xlsx). |

DuckDB is provided as the official [`duckdb@v1` action](/step-types/sql/duckdb), not as a built-in SQL action.

### Direct Exec

Use `action: exec` to run a binary with explicit argv and no shell parsing.

```yaml
steps:
  - action: exec
    with:
      command: /usr/bin/python3
      args:
        - -u
        - app.py
        - --limit
        - 10
```

`with.command` is required. `with.args` accepts strings, numbers, and booleans.

### Child DAG Actions

```yaml
steps:
  - id: run_child
    action: dag.run
    with:
      dag: child_workflow
      params:
        MODE: blocking
```

```yaml
steps:
  - id: enqueue_child
    action: dag.enqueue
    with:
      dag: child_workflow
      params:
        MODE: background
      queue: background
```

`dag.run` waits for the child DAG to finish. `dag.enqueue` waits only until the child run is persisted and queued. `dag.enqueue` accepts the same `with.dag` and `with.params` inputs as `dag.run`, plus `with.queue`.

### Human Task

`action: human.task` defines a processless step that enters `Waiting` until an operator completes it through the Web UI, REST API, or local CLI.

```yaml
steps:
  - id: release_review
    action: human.task
    with:
      prompt: Choose the release target
      form:
        type: object
        properties:
          environment:
            type: string
            enum: [staging, production]
          replicas:
            type: integer
            minimum: 1
            default: 2
        required: [environment]

  - id: deploy
    depends: [release_review]
    run: ./deploy.sh '${steps.release_review.outputs.environment}'
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Explicit step ID used by completion commands and output references. |
| `with.prompt` | string | Yes | Non-empty operator instructions. Value references are resolved when the task opens. |
| `with.form` | object | No | Flat typed input schema. Omit for acknowledgement-only tasks. |
| `with.artifacts` | array | No | Artifact-relative paths shown to the operator as review context. Value references are resolved when the task opens. |
| `with.push_back.rewind_to` | string | With `push_back` | ID or name of an upstream step the task depends on. A push-back reruns it and every step that depends on it, then opens the task again. |
| `with.push_back.form` | object | No | Flat feedback schema with the `with.form` rules. `additionalProperties` must stay `false`. |

The form root supports `type: object`, `title`, `description`, `properties`, `required`, and `additionalProperties`. `additionalProperties` defaults to `false`. Declared properties support `string`, `integer`, `number`, and `boolean`, using the same scalar constraints and string coercion as [typed parameters](/writing-workflows/parameters). Nested declared objects and arrays are invalid.

Each declared form property automatically becomes `${steps.<id>.outputs.<property>}`. Do not author `outputs` on a human task. Optional properties without a submitted value or default remain absent, and undeclared properties never become outputs. Feedback properties of `with.push_back.form` never become outputs; the rewound steps receive them as push-back context.

Human tasks are allowed only in root DAGs. A root DAG containing one may run locally or on a distributed worker, but a human task cannot be used in a child DAG, `foreach.steps`, or a lifecycle handler. Execution, retry, repeat, timeout, container, step-level worker selector, approval, and authored output fields are not supported on the same step.

When a completion unblocks a step or no manual steps remain waiting, Dagu enqueues the same DAG run; completion never starts it immediately. See [Human Tasks](/writing-workflows/human-tasks) for examples, completion surfaces, persistence, queue recovery, distributed execution, and the comparison with approval gates.

### Parallel Child DAG Runs

| Field | Type | Description |
|-------|------|-------------|
| `parallel.items` | array or string | Items to fan out: a static list, or a reference such as `${env.ITEMS}` whose value expands to a list at runtime. |
| `parallel.max_concurrent` | integer | Maximum concurrent child runs, from `1` to `1000`. Defaults to `defaults.max_concurrent`, or `10`. |

`parallel` is valid only with `action: dag.run` or `action: dag.enqueue`, and it requires `items`.

```yaml
steps:
  - action: dag.run
    with:
      dag: file_processor
      params: "file=${ITEM}"
    parallel:
      items: [file1.csv, file2.csv, file3.csv]
      max_concurrent: 2
```

Inside each parallel child run, `ITEM` is set to the current item.

### Nodes

| Field | Type | Description |
|-------|------|-------------|
| `nodes` | string, array, or object | Run the step once on every [node](/writing-workflows/node-inventory) a label selector matches, such as `web,env=prod`. |
| `nodes.labels` | string or array | Selector, required in the object form. |
| `nodes.max_concurrent` | integer | Nodes running at once, from `1` to `1000`. Defaults to `1`. |
| `nodes.keep_going` | boolean | Start the remaining nodes after one fails. Defaults to `false`. |

`nodes` is valid on `action: dag.run` and on command steps: `run`, `command`, or `script` without an action, `ssh.run`, `sftp.upload`, and `sftp.download`. It cannot be combined with `parallel`, `foreach`, `worker_selector`, `container`, or `repeat_policy`. See [Node Targeting](/writing-workflows/node-targeting).

### Foreach

`foreach` runs an inline list of body steps once per item, without a child DAG. A step with `foreach` cannot also set `run`, `action`, or `parallel`.

| Field | Type | Description |
|-------|------|-------------|
| `foreach.items` | array or string | Required. A static list, or a reference that resolves to a JSON array. |
| `foreach.steps` | array | Required. Body steps run for each item. |
| `foreach.as` | string | Name of the current item in the `foreach` namespace. Defaults to `item`; cannot be `index` or `key`. |
| `foreach.key` | string | Expression that produces a stable key for each item. Defaults to the item index. |
| `foreach.max_concurrent` | integer | Maximum item bodies running at once, from `1` to `1000`. Defaults to `defaults.max_concurrent`, or `10`. |
| `foreach.collect` | object | Output names mapped to expressions copied from each successful item body into the aggregate. |

Body steps read `${foreach.item}` (or `${foreach.<as>}`), `${foreach.index}`, and `${foreach.key}`. They also see the `foreach` step's own `env` and the `output:` variables of the steps before it, as the `foreach` step does; a body step's own `env` wins. A child run that a body step starts does not inherit these values; pass them with [`pass_env`](/writing-workflows/sub-dags#passing-environment-values).

```yaml
steps:
  - id: per_region
    foreach:
      items: [us, eu, ap]
      max_concurrent: 2
      steps:
        - id: check
          run: printf 'status=ok-%s\n' "${foreach.item}" >> "$DAGU_OUTPUT_FILE"
          outputs:
            - name: status
      collect:
        status: ${steps.check.outputs.status}
    output: REGION_STATUS
```

`REGION_STATUS` holds a JSON aggregate with `summary`, per-item `items`, and the collected `outputs` of successful items.

### Output

Declared value outputs publish validated values for later steps:

```yaml
steps:
  - id: get_version
    run: |
      printf 'version=%s\n' "$(cat VERSION)" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: version

  - id: build
    run: docker build -t "app:${steps.get_version.outputs.version}" .
    depends: get_version
```

Use one declared output name per strict reference:

```yaml
steps:
  - id: get_config
    run: cat config.json
    output_schema:
      type: object
      properties:
        port:
          type: integer
      required: [port]
```

`output_schema` must be an inline JSON Schema object. It is not a path. When present, Dagu captures stdout, decodes it as JSON, validates it, and fails the step on invalid JSON or schema mismatch.

On a `chat.completion` step, `output_schema` also tells the model the shape to answer in, and only the listed properties are published; see [Structured output](/step-types/llm/#structured-output).

In a build workflow, an input declaration requires `name` and `path`. An output declaration can use `path` instead of `type`:

```yaml
type: build
working_dir: /srv/build

steps:
  - id: compile
    inputs:
      - name: source
        path: source.txt
    outputs:
      - name: artifact
        path: artifact.bin
    run: compiler "${inputs.source}" -o "${outputs.artifact}"
```

Input and output names must match `^[A-Za-z][A-Za-z0-9_]*$` and be unique within their respective list. `type` and `path` cannot appear on the same output declaration, and a step can declare at most one path output. Build paths are valid only on host command or shell steps without DAG-level or step-level containers. See [Build Workflows](/writing-workflows/incremental-workflows) for path and reuse rules.

Use `stdout.artifact` or `stderr.artifact` to write command output into the run artifact directory:

```yaml
steps:
  - id: report
    run: ./generate-report
    stdout:
      artifact: reports/report.md
```

Artifact stream paths are relative to the run artifact directory. Absolute paths, Windows drive paths, and paths containing `..` are rejected. Artifact stream outputs auto-enable artifacts unless `artifacts.enabled: false` is set.

Each execution attempt replaces the artifact, so after retries or repetitions it holds only the latest attempt's output. `stdout.artifact` and `stderr.artifact` must resolve to different files. See [Artifacts](/writing-workflows/artifacts#stream-output-to-artifacts).

### Conditions And Continuation

| Scope | Field | Type | Description |
|-------|-------|------|-------------|
| DAG root | `preconditions` | string or array | Conditions checked before any normal step executes. If a condition is not met, Dagu aborts the DAG run before running steps. |
| Step | `preconditions` | string or array | Conditions checked before the step executes. |
| Step | `continue_on` | string or object | Conditions under which the DAG continues after failure or skip. |

```yaml
preconditions:
  - eval: "$(date +%u)"
    expected: "re:[1-5]"  # Run only on weekdays

steps:
  - id: deploy
    run: ./deploy.sh
    preconditions:
      - condition: "${env.ENVIRONMENT}"
        expected: production
      - eval: "`git branch --show-current`"
        expected: main

  - id: optional
    run: ./optional.sh
    continue_on:
      failure: true
      skipped: true
      exit_code: [0, 1, 2]
      output: ["WARNING", "re:^INFO:"]
      mark_success: true
```

Precondition fields for both DAG root and step preconditions:

| Field | Type | Description |
|-------|------|-------------|
| `condition` | string | Value to compare when `expected` is set, or command text when `expected` is omitted. |
| `eval` | string | Dynamic expression evaluated before comparing with `expected`; command substitution can use `$()` or backticks. |
| `expected` | string | Required with `eval`; optional with `condition`. Exact value, regex pattern with `re:`, or numeric comparison with `num:`. |
| `negate` | boolean | Invert the condition result. |

Each precondition must set `condition` or `eval`, not both. Use `condition` with `expected` for literal or value-resolved comparisons. In that form, Dagu resolves scoped references such as `${env.NAME}` but leaves `$()` and backticks as ordinary text. Use `eval` with `expected` when the compared value must be computed at runtime; both `$(command)` and `` `command` `` command substitution are supported. When `expected` is omitted, only `condition` is valid and Dagu runs the resolved `condition` as a command check. Shell syntax in a command check is interpreted only by the selected shell.

`expected` supports two prefixes: `re:` for a Go regular expression, and `num:` for a numeric comparison using `>`, `>=`, `<`, or `<=`. A `num:` threshold may be a single whole value reference, such as `num:>=${threshold}`. A value that is not a number fails the step rather than skipping it. See [Numeric Comparison](/writing-workflows/control-flow#numeric-comparison).

For more examples, see [DAG-Level Conditions](/writing-workflows/control-flow#dag-level-conditions).

### Retry And Repeat

Step-level `retry_policy` retries one step.

| Field | Type | Description |
|-------|------|-------------|
| `limit` | integer or string | Maximum retry attempts after the first failure. Required when `retry_policy` is present. |
| `interval_sec` | integer or string | Base interval between retries, in seconds. Required when `retry_policy` is present. |
| `backoff` | boolean or number | `true` means `2.0`; a number greater than `1.0` is used as the multiplier. |
| `max_interval_sec` | integer | Maximum interval between retries. |
| `exit_code` | array | Exit codes that trigger retry. Default is all non-zero exits. These are process exit codes (0-255), not HTTP status codes. |

```yaml
steps:
  - run: curl -fsS https://api.example.com
    retry_policy:
      limit: 5
      interval_sec: 2
      backoff: true
      max_interval_sec: 60
      exit_code: [7, 22, 28] # curl: connection failed, HTTP status >= 400, timeout
```

`repeat_policy` repeats one step.

| Field | Type | Description |
|-------|------|-------------|
| `repeat` | string or boolean | `while`, `until`, or legacy `true` for `while`. Without `condition` or `exit_code`, `while` repeats while the attempt succeeds and `until` repeats until it succeeds. |
| `interval_sec` | integer or string | Delay between repetitions. |
| `backoff` | boolean or number | Exponential backoff multiplier. |
| `max_interval_sec` | integer or string | Maximum repetition interval. |
| `limit` | integer or string | Maximum number of executions. Without it the step is a [continuous step](/writing-workflows/control-flow#repeat-without-a-limit) with bounded logs and sampled history. |
| `condition` | string | Condition to evaluate. |
| `expected` | string | Exact value, regex pattern with `re:`, or numeric comparison with `num:`. |
| `exit_code` | array | Exit codes that trigger repeat. |
| `on_limit` | string | Outcome of an `until` step that reaches `limit` with its condition unmet: `succeed` (default) keeps the last attempt's result, `fail` fails the step. `fail` requires `repeat: until`, `condition`, and `limit`. See [Fail at the Limit](/writing-workflows/control-flow#fail-at-the-limit). |

```yaml
steps:
  - run: check-process.sh
    repeat_policy:
      repeat: while
      exit_code: [0]
      interval_sec: 60
      limit: 30
```

Each execution sees its zero-based index as `${context.step.repeat_index}` and
`DAG_RUN_STEP_REPEAT_INDEX`. See
[Repeat Index](/writing-workflows/control-flow#repeat-index).

### Approval

| Field | Type | Description |
|-------|------|-------------|
| `approval.prompt` | string | Message displayed to the approver. |
| `approval.input` | array | Parameter names to collect from the approver. |
| `approval.required` | array | Required parameters, as a subset of `input`. |
| `approval.rewind_to` | string | Optional step name or ID to restart from on push-back. |

```yaml
steps:
  - id: deploy_prod
    run: ./deploy.sh production
    approval:
      prompt: "Approve production deploy?"
      input: [APPROVED_BY]
      required: [APPROVED_BY]
```

The step runs, then enters waiting status until approved. Collected inputs become environment variables for subsequent steps.

### Step-Level Container

Step `container` uses the same string/object forms as top-level `container`.
For actions that support step-level containers, it overrides the DAG-level
container for that step. Without a step-level container, command steps and
CLI-based `harness.run` steps inherit the DAG-level shared container when one is
configured.

```yaml
steps:
  - id: run_in_container
    container:
      image: python:3.11
      volumes:
        - /data:/data:ro
    run: python process.py

  - id: run_migration
    container: my-app-container
    run: php artisan migrate
```

## Variable Substitution

Dagu resolves scoped references such as `${params.name}`, `${env.NAME}`, `${consts.name}`, and `${steps.step_id.outputs.name}` in fields that support value resolution before the field is used. In `run`, unqualified `$NAME` and `${NAME}` remain shell syntax. Dagu does not execute `$()` or backticks in `run`. Literal defaults in `params` are not executed; use `eval` when a parameter default must be computed by Dagu before steps start.

```yaml
params:
  - name: USER
    default: john
  - name: DOMAIN
    default: example.com
  - name: TODAY
    eval: "`date +%Y-%m-%d`"

steps:
  - run: echo "Hello ${params.USER} from ${params.DOMAIN}"
  - run: echo "Today is ${params.TODAY}"
  - run: 'echo "The shell can still run this: `date +%Y-%m-%d`"'
```

Declared step outputs are referenced through the `steps` namespace:

```yaml
steps:
  - id: get_config
    run: |
      printf 'port=5432\n' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: port

  - id: print_port
    run: echo "Port is ${steps.get_config.outputs.port}"
    depends: get_config
```

## Built-In Run Context and Runtime Variables

Use `${context.*}` for Dagu-managed run metadata in value-resolved YAML fields. Dagu also projects selected values into process environment variables for scripts and tools.

Common structured references:

| Reference | Description |
|----------|-------------|
| `${context.dag.name}` | Current DAG name. |
| `${context.run.id}` | Current DAG-run ID. |
| `${context.run.status}` | Current status in lifecycle handlers and status-aware surfaces. |
| `${context.attempt.id}` | Current DAG-run attempt ID. |
| `${context.attempt.started_at}` | UTC timestamp for the current attempt start. |
| `${context.step.name}` | Current step or handler name. |
| `${context.step.repeat_index}` | Zero-based execution index of a step with `repeat_policy`. |
| `${context.trigger.type}` | Trigger type. |
| `${context.paths.log_file}` | Path to the DAG-run log file. |
| `${context.paths.work_dir}` | Per-run isolated work directory path. |
| `${context.paths.artifacts_dir}` | Per-run artifact directory. References auto-enable artifact storage unless disabled explicitly. |
| `${context.paths.step_stdout_file}` | Current step stdout file path. |
| `${context.paths.step_stderr_file}` | Current step stderr file path. |
| `${context.paths.step_output_file}` | Current step output file path for declared outputs. |

Common environment projections:

| Variable | Description |
|----------|-------------|
| `DAG_NAME` | Current DAG name. |
| `DAG_RUN_ID` | Current DAG-run ID. |
| `DAG_RUN_LOG_FILE` | Path to the DAG-run log file. |
| `DAG_RUN_STEP_NAME` | Current step name. |
| `DAG_RUN_STEP_STDOUT_FILE` | Current step stdout file path. |
| `DAG_RUN_STEP_STDERR_FILE` | Current step stderr file path. |
| `DAG_RUN_STEP_REPEAT_INDEX` | Zero-based execution index of a step with `repeat_policy`. |
| `DAG_RUN_WORK_DIR` | Per-run isolated work directory path. |
| `DAG_RUN_ARTIFACTS_DIR` | Per-run artifact directory when artifacts are enabled. |
| `DAGU_OUTPUT_FILE` | Current step output file path for declared outputs. |
| `ITEM` | Current `parallel` item. |
| `TRACEPARENT`, `TRACESTATE` | W3C trace context of the current step span, when [OpenTelemetry tracing](/server-admin/opentelemetry#step-processes) is enabled. |

See [Runtime Context and Variables](/writing-workflows/runtime-variables) for the full list and compatibility notes.

## Complete Example

```yaml
description: Daily ETL pipeline for production data
labels:
  env: production
  type: etl
  priority: critical

schedule: "0 2 * * *"

max_active_steps: 5
timeout_sec: 7200
hist_retention_days: 90

params:
  - name: ENVIRONMENT
    default: production
  - name: DATE
    eval: "`date +%Y-%m-%d`"

env:
  DATA_DIR: /data/etl
  LOG_LEVEL: info

dotenv:
  - /etc/dagu/production.env

container:
  image: python:3.11-slim
  pull_policy: missing
  env:
    PYTHONUNBUFFERED: "1"
  volumes:
    - ./data:/data
    - ./scripts:/scripts:ro

preconditions:
  - eval: "$(date +%u)"
    expected: "re:[1-5]"

steps:
  - id: validate_environment
    run: ./scripts/validate.sh

  - id: extract_data
    run:
      - mkdir -p /data/raw
      - python extract.py --date="${params.DATE}" --output "/data/raw/${params.DATE}.json"
      - printf 'raw_data_path=%s\n' "/data/raw/${params.DATE}.json" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: raw_data_path
    retry_policy:
      limit: 3
      interval_sec: 300
    depends: validate_environment

  - id: transform_data
    action: dag.run
    with:
      dag: transform_module
      params: "type=${ITEM} input=${steps.extract_data.outputs.raw_data_path}"
    parallel:
      items: [customers, orders, products]
      max_concurrent: 2
    depends: extract_data

  - id: load_data
    container:
      image: postgres:16
      env:
        PGPASSWORD: ${env.DB_PASSWORD}
    run: psql -h "${env.DB_HOST}" -U "${env.DB_USER}" -f load.sql
    depends: transform_data

  - id: validate_results
    run: python validate_results.py --date="${params.DATE}"
    mail_on_error: true
    depends: load_data

handler_on:
  success:
    run: ./scripts/notify-success.sh
  failure:
    action: mail.send
    with:
      to: data-team@example.com
      subject: "ETL failed - ${params.DATE}"
      message: "Check logs at ${context.paths.log_file}"
  exit:
    run: ./scripts/cleanup.sh "${params.DATE}"

mail_on:
  failure: true

smtp:
  host: smtp.company.com
  port: "587"
  username: etl-notifications@company.com
  password: ${env.SMTP_PASSWORD}

---
name: transform_module
params:
  - name: type
    required: true
  - name: input
    required: true
container:
  image: python:3.11-slim
  volumes:
    - ./scripts:/scripts:ro
steps:
  - id: transform
    run: python /scripts/transform.py --type="${params.type}" --input="${params.input}"
```

## Common Accuracy Gotchas

- Top-level `resources` sets run-wide CPU and memory limits. Kubernetes pod resources belong under `kubernetes.resources`.
- Step IDs cannot contain hyphens. Use underscores.
- `max_active_steps` defaults to `0`, which means unlimited step concurrency inside one DAG run.
- `mail.send` uses `message`, not `body`. With `mailbox`, it sends through that account in `mail_accounts` instead of `smtp`.
- `type: chain` forbids explicit `depends` and router steps.
- `run` and `action` are mutually exclusive.
- `output_schema` is an inline JSON Schema object, not a file path.
- `dotenv` defaults to `.env`; specifying extra files does not remove `.env`. Use `dotenv: []` to disable dotenv loading.
