---
description: Every dagu command and flag, grouped by job, from starting and inspecting runs to serving the UI, managing contexts, and browser and spreadsheet tools.
---

# CLI Reference

The `dagu` binary runs workflows, inspects their runs, serves the UI, and manages an installation. Each entry below gives the purpose, usage, flags, and an example. `dagu <command> --help` prints the flags of the installed version.

## Command Index

**Remote** marks commands that can also act on another server, through a [remote context](#remote-contexts). Every other command works on this host's installation and refuses a remote context.

**Run workflows**

| Command | What it does | Remote |
| --- | --- | --- |
| [`start`](#start) | Run a DAG now and wait for it to finish | yes |
| [`enqueue`](#enqueue) | Put a run in its queue for the scheduler to start | yes |
| [`exec`](#exec) | Run one command as a DAG run, without a YAML file | |
| [`dry`](#dry) | Plan a run without executing any step | |
| [`stop`](#stop) | Stop a running or waiting run | yes |
| [`restart`](#restart) | Stop a run and start it again with a new run ID | yes |
| [`retry`](#retry) | Run a finished run again under the same run ID | yes |
| [`hold`, `release`](#hold) | Keep a step from starting, and let it start again | yes |
| [`dequeue`](#dequeue) | Remove a queued run | yes |
| [`backfill`](#backfill) | Run a scheduled DAG for past schedule slots | |
| [`human-task complete`](#human-task-complete) | Complete a step that waits for a person | |
| [`human-task push-back`](#human-task-push-back) | Send a waiting task back with feedback | |
| [`chat`](#chat) | Read, answer, or end a waiting chat step | |

**Inspect runs and DAGs**

| Command | What it does | Remote |
| --- | --- | --- |
| [`status`](#status) | Show a run's steps, logs, and result | yes |
| [`history`](#history) | List past runs with filters | yes |
| [`ps`](#ps) | List runs in progress on this host | |
| [`ls`](#ls) | List DAG definitions, next runs, and last results | |
| [`validate`](#validate) | Check DAG files without running them | |
| [`test`](#test) | Run workflow tests with mocked steps | |
| [`calendar`](#calendar) | Check business calendars and preview schedule fires | |

**Run the server**

| Command | What it does | Remote |
| --- | --- | --- |
| [`start-all`](#start-all) | UI, scheduler, and coordinator in one process | |
| [`server`](#server) | UI and REST API only | |
| [`scheduler`](#scheduler) | Scheduler only | |
| [`coordinator`](#coordinator) | Coordinator for distributed workers | |
| [`worker`](#worker) | Worker that takes runs from coordinators | |
| [`worker invite`](#worker-invite) | Create an invite for a worker on another host | |
| [`peer init`](#peer-init) | Create a shared peer CA and token | |

**Manage an installation**

| Command | What it does | Remote |
| --- | --- | --- |
| [`context`](#context) | Add and select remote servers for the CLI | |
| [`config`](#config) | Show resolved paths and settings | |
| [`namespace`](#namespace) | Create, list, and delete namespaces | |
| [`migrate workspaces`](#migrate-workspaces) | Preview the upgrade of a v2 install to namespaces | |
| [`migrate undo`](#migrate-undo), [`migrate redo`](#migrate-redo) | Go back to v2 after the upgrade, or upgrade again | |
| [`profile`](#profile) | Manage runtime profiles | |
| [`secret`](#secret) | Print a secret's value | |
| [`nodes`](#nodes) | Manage SSH node inventories and worker nodes | yes |
| [`sandbox`](#sandbox) | Check for, open, stop, and delete sandboxes (beta) | |
| [`sync`](#sync) | Pull and publish Git Sync items | |
| [`rm`](#rm) | Delete run history or a DAG definition | |
| [`prune-artifacts`](#prune-artifacts) | Delete artifact directories no run uses | |
| [`cleanup`](#cleanup) | Deprecated form of `rm --history` | |
| [`license`](#license) | Connect to Dagu Console and manage the license | |
| [`upgrade`](#upgrade) | Replace the binary with a newer release | |
| [`version`](#version), [`schema`](#schema), [`example`](#example), [`completion`](#completion) | Version, field reference, example DAGs, shell completion | |

**Browser, desktop, and spreadsheet tools**

| Command | What it does | Remote |
| --- | --- | --- |
| [`browser session`](#browser-session) | Work a site step by step, then export a browser step | |
| [`browser writes`](#browser-writes) | Review and approve what browser steps may submit | |
| [`browser cache clear`](#browser-cache-clear) | Forget recorded browser actions | |
| [`computer check`](#computer-check) | Check that computer steps can drive this desktop | |
| [`computer elements`](#computer-elements) | List the UI elements of the front window | |
| [`computer cache clear`](#computer-cache-clear), [`computer cache show`](#computer-cache-show) | Forget or show recorded desktop actions | |
| [`xlsx inspect`](#xlsx-inspect), [`xlsx read`](#xlsx-read) | Look at a workbook before writing xlsx steps | |
| [`xlsx cache clear`](#xlsx-cache-clear) | Forget cached xlsx extractions | |

## Global Flags

| Flag | Description |
| --- | --- |
| `--context <name>` | CLI context to use (default: the current context, or `local`) |
| `-c, --config <file>` | Configuration file (default: `~/.config/dagu/config.yaml`) |
| `--dagu-home <dir>` | Use this directory as `DAGU_HOME` for this command |
| `--namespace <name>` | [Namespace](/web-ui/namespaces) the command addresses (default: `DAGU_NAMESPACE`, else the namespace whose DAG directory holds the current directory, else `default`) |
| `-q, --quiet` | Suppress output |
| `--cpu-profile` | Write a CPU profile to `cpu.pprof` |
| `-h, --help` | Show help |

`version`, `schema`, `completion`, `peer init`, `xlsx inspect`, and `xlsx read` do not take `--config`, `--dagu-home`, `--namespace`, `--quiet`, or `--cpu-profile`. `example` takes no `--quiet` or `--namespace`, and the `migrate` commands take no `--namespace`, `--quiet`, or `--cpu-profile`. `sync` works on the default namespace only, and fails when another one is addressed. `start-all`, `server`, `scheduler`, `coordinator`, and `worker` serve every namespace and refuse `--namespace`.

A DAG argument is the name of a DAG in the addressed namespace, or a path to a YAML file. `human-task` takes the DAG name only. A file of another namespace is refused, except by [`test`](#test), which runs each test file in the namespace of its DAG. A file in the [library](/web-ui/namespaces#library), or outside every namespace, runs in the addressed namespace.

A DAG name that the addressed namespace lacks fails the command. When other namespaces have a DAG of that name, a command that loads the DAG, such as `start`, `enqueue`, `validate`, or `stop` without `--run-id`, names them and the `--namespace` to pass. When the library has one, it names the library DAG's file:

```text
$ dagu start slow
Error: failed to load DAG from slow: DAG slow not found in namespace default; namespaces with a DAG of that name: weather. Run the command with --namespace weather
```

Commands that read run history, such as `status` and `retry`, give no such hint.

A namespace name that no namespace has fails the command too, and the error says whether `--namespace` or `DAGU_NAMESPACE` named it, so a stale `DAGU_NAMESPACE` is easy to spot. Run [`dagu namespace list`](#namespace) to see the namespaces.

## Remote Contexts

A context points the CLI at another server's REST API. The built-in `local` context, always present, works on this host.

```bash
# Add a server and make it current
dagu context add staging \
  --server https://staging.example.com/api/v1 \
  --api-key dagu_xxxxxxxxxxxxxxxxxxxx
dagu context use staging

# Or pick a context for one command
dagu --context staging status nightly-backup
```

- `--server` is the API base URL, not the UI URL. With `base_path: /dagu` on the server, use `https://example.com/dagu/api/v1`.
- Remote commands act on DAGs that exist on that server. Pass the DAG's file name or unique name; a local path such as `./job.yaml` is rejected.
- `--namespace`, else `DAGU_NAMESPACE`, names a [namespace](/web-ui/namespaces) of that server, else the command addresses `default`. The current directory does not choose. When the server does not have the namespace, or the context's API key cannot see it, the command fails before it changes anything.
- `--profile` on `start` and `enqueue`, and `--recursive-output` on `start`, work only in the local context. To pick a profile on a remote server, use the UI or the REST API `profile` field.
- Contexts are stored under `paths.contexts_dir`, with API keys encrypted at rest. Manage them with [`context`](#context).

## Run Workflows

### `start`

Run a DAG and wait for it to finish. The command prints the run's step tree and exits non-zero when the run fails.

```bash
dagu start [flags] <DAG> [-- PARAMS...]
```

| Flag | Description |
| --- | --- |
| `-p, --params` | Parameters: `KEY=value` pairs, positional values, or a JSON object. Values after `--` do the same |
| `--params-stdin` | Read parameters from piped stdin, up to 1 MiB. `--` and `--params` take precedence |
| `-r, --run-id` | Run ID for the new run |
| `-N, --name` | Override the DAG name |
| `--profile` | [Runtime profile](/writing-workflows/runtime-profiles) for the run |
| `--labels` | Extra labels, comma-separated `key=value` or `key` (`--tags` is a deprecated alias) |
| `--scheduled-at` | Run for a schedule slot: `latest`, a date, a time in the schedule's zone, or RFC 3339. See [Run a Past Slot Again](/writing-workflows/scheduling#running-a-past-slot) |
| `--from-run-id` | Run again with the definition and parameters of a past run, for its slot unless `--scheduled-at` names another |
| `--only` | Run only this step, by name or ID; repeatable. Other steps are recorded as skipped |
| `--outputs-from` | With `--only`: a finished run whose work directory and upstream outputs feed the selected steps |
| `--output-from` | With `--only`: take one skipped step's outputs from a run, as `<step>=<run-id>`; repeatable |
| `--allow-changed` | Reuse outputs of skipped steps even when they changed since that run |
| `--reuse-from` | A finished run whose unchanged steps are reused; only changed steps and those after them run. See [Run Only the Steps That Changed](/writing-workflows/outputs#rerunning-changed-steps) |
| `--no-reuse` | Recompute [build steps](/writing-workflows/incremental-workflows) instead of reusing earlier results |
| `--node` | Narrow the run to this node; repeatable. See [Narrow a Run to Listed Nodes](/writing-workflows/node-targeting#narrow-a-run-to-listed-nodes) |
| `--worker-label` | Worker label (`key=value`) the run requires, replacing `worker_selector`; repeatable |
| `--default-working-dir` | Working directory for a DAG without `working_dir` |
| `--recursive-output` | Expand sub-DAG runs in the final tree, as [`status --recursive-output`](#status) does |

`--trigger-type` and `--worker-id` are set by Dagu when it launches a run itself. `--output <step>.<name>=<value>` is deprecated; use `--output-from`.

```bash
dagu start etl.yaml -- DATE=2026-01-01 ENV=prod
dagu start --run-id batch-001 --profile prod etl
echo 'DATE=2026-01-01' | dagu start --params-stdin etl
dagu start --scheduled-at 2026-11-09 etl
```

Run one step with the outputs of an earlier run, or rerun only what changed after an edit:

```bash
dagu start --only report --outputs-from 0358hGcngBQM7KuBv8W6h3 etl
dagu start --reuse-from 0358hGcngBQM7KuBv8W6h3 etl
```

A DAG with `restart_policy: always` or `unless-stopped` has one run at a time, so `start` fails while one is active. See [Services](/writing-workflows/services#one-run-at-a-time).

::: details Rules for --only and --reuse-from
- `--only` starts a new run of the current definition under the DAG's own name. Preconditions and `handler_on.init` apply. The `success`, `failure`, `abort`, `wait`, and `exit` handlers run only when a selected step is an end step, one no other step depends on.
- Only skipped steps that a selected step depends on, directly or through others, carry outputs. Without `--outputs-from` or `--output-from`, a `${steps.<id>.outputs.<name>}` reference to a skipped step stays unresolved.
- `--outputs-from` copies that run's work directory and the outputs of steps that succeeded in it. `--output-from` names the run of one step, which must have succeeded there; it wins over `--outputs-from` for that step, and the step cannot also be in `--only`.
- A skipped step that changed since its source run (the step, a step it depends on, the parameters, the profile, the base config, or top-level settings) is refused with what changed. `--allow-changed` reuses it anyway and records the change.
- `--only` does not combine with `--from-run-id` and is not supported for agent DAGs. Retrying a failed `--only` run follows normal retry rules; use `dagu retry --step` to rerun one step. See [Run One Step with Earlier Outputs](/writing-workflows/outputs#running-one-step).
- `--reuse-from` reuses a step when its definition, the rest of the DAG, the base config, the parameters, the profile, and its upstream steps match that run, and it succeeded there or carried outputs into it. Every other step runs, with the steps after it and the steps that [share its browser](/step-types/browser#shared-browsers). It does not combine with `--only`, `--outputs-from`, `--output-from`, `--output`, or `--from-run-id`.
- `--node` does not combine with `--only` or `--from-run-id`. A `node: required` DAG takes exactly one `--node`.
:::

### `enqueue`

Add a run to its queue. The scheduler starts it when the queue has room.

```bash
dagu enqueue [flags] <DAG> [-- PARAMS...]
```

| Flag | Description |
| --- | --- |
| `-u, --queue` | Queue to use instead of the DAG's `queue` |
| `-p, --params`, `--params-stdin` | Parameters, as for [`start`](#start) |
| `-r, --run-id` | Run ID for the queued run |
| `-N, --name` | Override the DAG name |
| `--profile` | Runtime profile applied when the run starts |
| `--scheduled-at` | Schedule slot, as for `start` |
| `--labels` | Extra labels (`--tags` is a deprecated alias) |
| `--no-reuse` | Recompute build steps when the run starts |
| `--node` | Narrow the run to this node; repeatable |
| `--worker-label` | Worker label the run requires; repeatable |
| `--default-working-dir` | Working directory for a DAG without `working_dir` |

```bash
dagu enqueue --run-id batch-001 etl.yaml -- TYPE=daily
dagu enqueue --queue high-priority etl
```

Like `start`, it fails for a [service DAG](/writing-workflows/services#one-run-at-a-time) that has an active run.

### `exec`

Run a single command as a DAG run, with logs and history, without writing a YAML file.

```bash
dagu exec [flags] -- <command> [args...]
```

| Flag | Description |
| --- | --- |
| `-N, --name` | DAG name (default: `exec-<command>`) |
| `-r, --run-id` | Run ID |
| `-E, --env` | Environment variable `KEY=VALUE`; repeatable |
| `--dotenv` | Dotenv file to load; repeatable |
| `--workdir` | Working directory (default: the current directory) |
| `--shell` | Shell binary for the command |
| `--base` | Base DAG YAML whose defaults apply first |
| `--worker-label` | Worker label (`key=value`) for distributed execution; repeatable |

```bash
dagu exec --env DB_HOST=localhost -- python etl.py
```

### `dry`

Plan a run and print what would happen, without executing any step.

```bash
dagu dry [flags] <DAG> [-- PARAMS...]
```

| Flag | Description |
| --- | --- |
| `-p, --params` | Parameters, as for `start` |
| `-N, --name` | Override the DAG name |
| `--profile` | Runtime profile to plan with |
| `--scheduled-at` | Plan the run of a schedule slot, including a future one, and print the slot and its window |
| `--no-reuse` | Plan a build run with reuse turned off |
| `-f, --format` | `text` (default) or `json` |

```bash
dagu dry etl.yaml -- DATE=2026-01-01
dagu dry --scheduled-at 2026-11-30 etl
```

For a DAG with [`dates`](/writing-workflows/schedule-dates), the text output also lists the dates the slot's run loads.

### `stop`

Stop the active runs of a DAG, or one run by ID.

```bash
dagu stop [-r <run-id>] <DAG>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Run to stop. Without it, every active run of the DAG stops |

```bash
dagu stop etl
dagu stop --run-id 0358hGcngBQM7KuBv8W6h3 etl
```

With `--run-id`, it also cancels a pending automatic retry of that run, and ends a queued run of a DAG that runs on [workers](/server-admin/distributed/) that no worker has taken yet, as `aborted`. A root run that waits for an [approval](/writing-workflows/approval) or a [human task](/writing-workflows/human-tasks) ends as `aborted`, and its unstarted steps do not run. A [retry](#retry) of it opens its human tasks again.

### `restart`

Stop a running run and start it again with a new run ID.

```bash
dagu restart [flags] <DAG name>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Run to restart (default: the DAG's running run) |
| `--scheduled-at` | Slot for the new run (default: the slot of the restarted run) |

```bash
dagu restart --run-id 0358hGcngBQM7KuBv8W6h3 etl
```

A DAG with `restart_policy: always` or `unless-stopped` is refused, because the scheduler starts its runs. Stop the active run instead. See [Services](/writing-workflows/services#stopping-a-service).

### `retry`

Run a finished run again under the same run ID. Steps that failed, were aborted, or were rejected run again with every step after them; succeeded steps keep their results. With `--step`, a failed step can also be retried [while the run is going](/web-ui/fix-a-failed-run#retry-step); the steps that its failure blocked then follow.

```bash
dagu retry --run-id <run-id> [flags] <DAG>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Run to retry (required) |
| `--step` | Retry only this step |
| `--downstream` | With `--step`: also retry the steps after it. Without it, later steps keep their status |
| `-s, --sub-run-id` | With `--step`: the child run that holds the step, to retry a step inside a sub-DAG |
| `--bypass-preconditions` | With `--step`: skip step preconditions for the retried steps. Local context only |
| `--default-working-dir` | Working directory for a DAG without `working_dir` |

```bash
dagu retry --run-id 0358hGcngBQM7KuBv8W6h3 etl
dagu retry --run-id 0358hGcngBQM7KuBv8W6h3 --step upload --downstream etl
```

- A retry keeps the original run's profile and takes no `--profile`.
- `--step` alone leaves the later steps as they are. If one of them is `aborted`, for example because it never ran after the step failed, the run ends `aborted` instead of `succeeded` and the command exits with code 1:

  ```text
  Result: Aborted
  Error: the run is incomplete, steps not completed: c; to run them, retry the run, or retry a step together with its downstream steps (--downstream)
  ```

  To run them, retry the whole run, which keeps the succeeded steps, or add `--downstream`. A DAG-level `retry_policy` does not retry such a run.
- If another step stays `failed` after a `--step` retry and `continue_on` does not cover it, the run ends `failed` and the command exits with code 1.
- `--bypass-preconditions` applies to this retry only. DAG-level preconditions, handlers, and the steps inside child DAGs keep their checks. Use it when a step's precondition, such as a time window, no longer holds.
- A retried step with `nodes` runs again only on the nodes that did not succeed. See [Retry Failed Nodes](/writing-workflows/node-targeting#retry-failed-nodes).
- For a [service DAG](/writing-workflows/services#one-run-at-a-time), it fails while another run is active.

### `hold` and `release` {#hold}

Keep a step that has not started from starting, and let it start again. See [Hold a Step](/web-ui/hold-a-step).

```bash
dagu hold    --run-id <run-id> --step <step> <DAG>
dagu release --run-id <run-id> --step <step> <DAG>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Run that holds the step (required) |
| `--step` | Step to hold or release (required) |
| `-s, --sub-run-id` | The child run that has the step, under the run of `--run-id` |

The run must be running or waiting. `release` continues a waiting run in the foreground, or leaves it to the scheduler when the DAG uses a configured queue or the run goes to a worker.

### `dequeue`

Remove a queued run, or the addressed namespace's next run in a queue.

```bash
dagu dequeue [--dag-run <dag>:<run-id>] <queue>
```

| Flag | Description |
| --- | --- |
| `-d, --dag-run` | The run to remove, as `<dag-name>:<run-id>`. Without it, the next queued run of the addressed namespace is removed. A [remote context](#remote-contexts) looks for that run among the first 101 of the queue, and past them asks for this flag |

```bash
dagu dequeue default --dag-run etl:batch-001
```

A removed run that never started is deleted, so it leaves no entry in the run history. A dequeued retry leaves the run as its earlier attempt ended. A run that a [service's](/writing-workflows/services) restart policy queued stays in the history as `aborted`. An `unless-stopped` service then stays stopped, and an `always` service starts a new run after the wait. A queued run of a DAG that runs on [workers](/server-admin/distributed/) is dropped at the coordinator too, so no worker starts it later.

### `backfill`

Run a scheduled DAG once for each past slot that needs a run, oldest first. The scheduler starts the runs through the DAG's queue. See [Backfill](/writing-workflows/backfill).

```bash
dagu backfill start <DAG> --from <time> [--to <time>] [--by <entry>]
dagu backfill start <DAG> --slot <time> [--slot <time>...]
dagu backfill ls [<DAG>]
dagu backfill status <id> [--watch] [--format text|json]
dagu backfill cancel <id> [--stop-running]
dagu backfill resume <id> [flags]
```

| Subcommand | What it does |
| --- | --- |
| `start` | Plan the backfill, print the plan, and start it once confirmed |
| `ls` | List backfills, oldest first, with their status and slot count |
| `status` | Show each slot's state and run, and why an open backfill makes no progress. `--watch` follows it and exits `0` only when it succeeds |
| `cancel` | Withdraw queued runs and cancel unreached slots. `--stop-running` also stops running ones |
| `resume` | Plan the slots that have not succeeded again, with the current definition, and run them |

`start` flags:

| Flag | Default | Description |
| --- | --- | --- |
| `--from` | required without `--slot` | First slot, inclusive: a date, a time (`2006-01-02T15:04`), or RFC 3339 |
| `--to` | now | Last slot, inclusive |
| `--by` | | A [`dates`](/writing-workflows/schedule-dates) entry; `--from` and `--to` then name its dates instead of fire times |
| `--slot` | | One slot to run; repeatable. Excludes `--from`, `--to`, and `--rerun` |
| `--rerun` | `none` | Slots that already have a run to run again: `none`, `failed`, or `all` |
| `--max-concurrency` | `1` | Runs of the backfill at once |
| `--on-failure` | `stop` | `stop` or `continue` after a slot fails |
| `--params`, `--profile` | the DAG's | Params and runtime profile for every run |
| `--dry-run` | | Print the plan and start nothing |
| `--format` | `text` | `text` or `json` |
| `-y, --yes` | | Start without asking. Required without a terminal |

`resume` takes `--max-concurrency`, `--on-failure`, `--dry-run`, `--format`, and `--yes`; omitted values keep the backfill's.

```bash
dagu backfill start etl --from 2026-10-02 --to 2026-11-01
dagu backfill start etl --from 2026-10-02 --rerun failed --dry-run
dagu backfill start etl --slot 2026-10-05T02:00 --slot 2026-10-09T02:00 --yes
```

### `human-task complete`

Complete a waiting [`human.task`](/writing-workflows/human-tasks) step. A run that still runs other steps goes on by itself. A waiting run is queued when the completion unblocks a step or no other manual steps wait.

```bash
dagu human-task complete --run-id <run-id> --step <step-id> [flags] <DAG name>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Root run that holds the task (required) |
| `--step` | Step `id` of the task (required) |
| `--input` | Input as `key=value`, coerced by the form schema; repeatable |
| `--inputs-json` | Inputs as one JSON object with typed values |
| `--expected-iteration` | Fail unless the task is at this push-back iteration (`0` before the first) |

```bash
dagu human-task complete --run-id release-42 --step release_review \
  --input environment=production --input replicas=3 release
```

- `--input` and `--inputs-json` exclude each other. Without either, an empty object is submitted.
- The run is always queued, never started at once, so keep the scheduler running. The run itself may have executed on a distributed worker.
- Human tasks are not supported in sub-DAGs. See [Completing a Task](/writing-workflows/human-tasks#completing-a-task) for validation and recovery.

### `human-task push-back`

Send a waiting task that declares `with.push_back` back to its rewind target with feedback. The target and every step after it run again, then the task opens again. See [Requesting Changes](/writing-workflows/human-tasks#requesting-changes).

```bash
dagu human-task push-back --run-id <run-id> --step <step-id> [flags] <DAG name>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Root run that holds the task (required) |
| `--step` | Step `id` of the task (required) |
| `--input`, `--inputs-json` | Feedback, validated against `with.push_back.form`, up to 16 KiB as JSON |
| `--expected-iteration` | Fail unless the task is at this push-back iteration (`0` before the first) |

```bash
dagu human-task push-back --run-id review-42 --step review \
  --input feedback="Add a case for empty input" --expected-iteration 0 review-loop
```

The command prints `Pushed back human task <step> to <target>;` and whether the run was queued. The push-back is saved before the run is queued, so if queueing fails, run the same command again.

### `chat`

Read the conversation of a [chat step](/writing-workflows/chat-steps), send it a message, or end the chat.

```bash
dagu chat show --run-id <run-id> [--sub-run-id <id>] --step <step> <DAG name or file>
dagu chat send --run-id <run-id> [--sub-run-id <id>] --step <step> <DAG name or file> "<message>"
dagu chat end  --run-id <run-id> [--sub-run-id <id>] --step <step> <DAG name or file>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Run that holds the step (required) |
| `-s, --sub-run-id` | Sub DAG run under `--run-id` that holds the step. The DAG argument still names the root DAG. |
| `--step` | Name of the chat step (required) |

```text
$ dagu chat send --run-id "$RUN_ID" --step plan plan "Take plan B."
assistant:
Plan B: ...

Step plan waits for a message.
$ dagu chat end --run-id "$RUN_ID" --step plan plan
Ended the chat of step plan; DAG-run resumed.
```

- `show` prints the stored, masked messages as `user:` and `assistant:` blocks, then the state of the step: `Step <step> waits for a message.`, `The chat of step <step> has ended.`, or `Step <step> is <status>.`
- `send` and `end` accept and refuse what the [REST API](/web-ui/api#chat-step-endpoints) does, and write the same audit entries as the OS user when audit logging is on.
- When the run resumes, `send` and `end` run it in the foreground until it waits again or finishes. `send` then prints the reply of its turn. A run whose queue is configured, or that needs a worker, is left to the scheduler instead, and the command says so. While [no matching worker is up](/writing-workflows/chat-steps#no-worker), it also names the labels the run waits for.
- A resume that is left to the scheduler is refused when no scheduler runs, and the step stays as it was.
- A resumed run that fails makes the command exit non-zero after it prints the state of the step. A retry that fails to start leaves the step waiting, as it was.
- The commands read and change the runs on the host where they run, and need no server. They work in the local context only.

## Inspect Runs and DAGs

### `status`

Show a run's status, steps, log paths, and the tail of each step's output.

```bash
dagu status [flags] <DAG>
```

| Flag | Description |
| --- | --- |
| `-r, --run-id` | Run to show (default: the latest) |
| `-s, --sub-run-id` | A sub-DAG run of `--run-id` |
| `--recursive-output` | Expand each sub-DAG run with its steps and output |
| `-f, --format` | `text` (default) or `json`. `json` does not combine with `--recursive-output` |

```bash
dagu status hello
```

```text
Succeeded - 2026-12-04T15:15:04.416+09:00

dag: hello (151ms)
├─log: ~/.dagu/data/namespaces/default/logs/hello/dag-run_.../dag-run_....log
│
├─hello (60ms) [succeeded]
│ ├─echo "Hello from Dagu!"
│ │
│ └─stdout: ~/.dagu/data/namespaces/default/logs/hello/dag-run_.../hello....out
│     Hello from Dagu!
│
└─step_2 (29ms) [succeeded]
  ├─echo "Running step 2"
  │
  └─stdout: ~/.dagu/data/namespaces/default/logs/hello/dag-run_.../step_2....out
      Running step 2

Result: Succeeded
```

A step that [waits](/writing-workflows/wait-for#dagu-status) for its `wait_for` shows the condition and the reason after its status, such as `[running, waiting for the internet: dial tcp: lookup cp.cloudflare.com: no such host]`. A step that calls a sub-DAG lists each child run as `subdag: <run-id>`. `--recursive-output` expands up to 5 levels, 20 failed children, and 30 others, failed first; a notice after the tree counts the rest and prints the `--sub-run-id` command that shows one.

`--format json` writes one object to stdout, with no tree. It has the run's `name`, `dagRunId`, and `status`, and `steps` in the DAG's order, with the `init` handler first and the other lifecycle handlers last, each with `name`, `status`, `stdout` and `stderr` log paths, `error` when set, and [`waitingFor`](/writing-workflows/wait-for#api) while the step waits. It holds no log contents or params. The command exits `0` for a failed run too.

```bash
dagu status --format json --run-id abc123 hello
```

### `history`

List past runs, newest first, with filters and export formats.

```bash
dagu history [flags] [DAG name]
```

| Flag | Description |
| --- | --- |
| `--last` | Relative period such as `24h`, `7d`, or `1w` (default: the last 30 days) |
| `--from`, `--to` | UTC range, as `2006-01-02` or `2006-01-02T15:04:05Z`. Not with `--last` |
| `--status` | One status or a comma-separated list: `running`, `succeeded`, `failed`, `aborted`, `queued`, `waiting`, `rejected`, `not_started`, `partially_succeeded`. Aliases: `success`, `failure`, `canceled` |
| `--run-id` | Run ID, partial match |
| `--labels` | Label filter, comma-separated with AND logic: `key`, `key=value`, globs, and `!` to negate. See [Label Filters](/writing-workflows/labels#filter-syntax) |
| `-f, --format` | `table` (default), `json`, or `csv` |
| `-l, --limit` | Most results (default `100`, max `1000`) |

```bash
dagu history etl --status failed,aborted --last 7d
dagu history --labels 'critical,!env=dev' --format csv --limit 500 > runs.csv
```

```text
DAG NAME       RUN ID                  STATUS     STARTED (UTC)        DURATION  PARAMS
report-weekly  0358hGcngBQM7KuBv8W6h3  Failed     2026-12-04 06:23:30  < 1s      ARCHIVE=no
hello          0358h3mwbnYllsoYTjgbkm  Succeeded  2026-12-04 06:15:04  < 1s      -
```

Run IDs are never truncated. JSON output has `name`, `dagRunId`, `status`, `startedAt`, `finishedAt`, `duration`, and `workerId`, plus `params`, `labels`, and `error` when set. CSV follows RFC 4180.

### `ps`

List the runs in progress on this host, which are those whose process still reports that it is alive. The list has the runs of every namespace, and the runs of the [library](/web-ui/namespaces#library) DAGs that each namespace started. `--namespace` or `DAGU_NAMESPACE` narrows it to one namespace and its library runs; the current directory does not.

```bash
dagu ps [flags]
```

| Flag | Description |
| --- | --- |
| `-d, --dag` | Exact DAG name |
| `-r, --run-id` | Run ID, partial match |
| `-f, --format` | `table` (default) or `json` |

```bash
dagu ps --dag etl
```

The table has `NAMESPACE`, `DAG`, `RUN_ID`, `ATTEMPT`, `STARTED` (UTC), `GROUP`, and `FRESH`. A library DAG's run reads `<DAG> (library)`. The group is the DAG's queue, or the DAG name when it has none. With `--format json`, each item carries `namespace`, and `library: true` for a library DAG's run.

```text
NAMESPACE  DAG                RUN_ID                  ATTEMPT  STARTED               GROUP    FRESH
teamx      libslow (library)  035DKieC3lSC3b02ppCEpf  5ee8c2   2026-12-12T09:36:38Z  libslow  yes
weather    slow               035DKieC3lZFcHHct18jh7  7d73d7   2026-12-12T09:36:38Z  slow     yes
```

### `ls`

List the DAG definitions of the addressed namespace. A pattern filters by a substring of the name or file name.

```bash
dagu ls [flags] [pattern]
```

| Flag | Description |
| --- | --- |
| `-n, --next` | Show the next scheduled run, and sort by it |
| `--local-time` | Show the next run in the configured time zone instead of UTC |
| `-l, --last` | Show the latest run's status and start time |
| `-H, --history` | Show the five most recent statuses |
| `-t, --sort-last` | Sort by latest run, newest first |
| `-r, --reverse` | Reverse the sort |

```bash
dagu ls -n -l nightly
```

`NEXT_RUN` is when the scheduler plans to start the DAG next. It is `-` for a suspended DAG, a schedule inactive for the DAG's default profile, and every DAG while the [scheduler is paused](/writing-workflows/scheduling#pausing-the-scheduler).

### `validate`

Check DAG files for structure and reference errors without running them or evaluating variables.

```bash
dagu validate [flags] <file, DAG name, or directory>...
```

| Flag | Description |
| --- | --- |
| `-v, --verbose` | Also print notes, such as dependencies inferred from output references |
| `--show-unresolved` | Also report references whose value exists only during a run |
| `-q, --quiet` | Print errors only |

```bash
dagu validate workflows/
```

```text
ERROR  workflows/cleanup.yaml: Step "prune": unknown field "depnds". Did you mean "depends"?
WARN   workflows/legacy.yaml: Step "fetch": command is deprecated. Use run.

DAGs: 2 valid, 1 invalid, 1 with warnings
```

- A valid file with nothing to report prints nothing. Output goes to stderr.
- A directory validates the DAG files the server loads from it, following `dag_discovery`, and the child DAGs they call by name. Test files are skipped.
- Exit code: `0` when every file is valid, `1` when one is invalid, `2` for invalid arguments.

### `test`

Run [workflow tests](/writing-workflows/workflow-tests): each case runs the DAG through the same runner as `start`, with step actions replaced by mocks, in a temporary directory.

```bash
dagu test [flags] [<test file, DAG file, DAG name, or directory>...]
```

| Flag | Description |
| --- | --- |
| `--run` | Run only cases whose name matches this RE2 expression |
| `--timeout` | Longest a case may run (default `5m`) |
| `-f, --format` | `text` (default), `json`, or `junit` |
| `--keep` | Keep each case directory and print its path |
| `-v, --verbose` | Also print default mocks, automatic approvals, and notifications |
| `--init` | Write a test file for the one DAG file given, instead of running tests. See [Generate a Test File](/writing-workflows/workflow-tests#generate-a-test-file) |
| `--update` | Rerun the cases and rewrite their expected results. See [Update Expectations](/writing-workflows/workflow-tests#update-expectations-after-a-change) |

```bash
dagu test workflows/
dagu test --init workflows/release.yaml
dagu test --format junit workflows/ > dagu-test.xml
```

- A DAG file or name runs the `.test.yaml` or `.test.yml` file beside it. A directory runs every test file under it and also loads each DAG without tests, so a DAG that fails to load fails the command. Without arguments, the addressed namespace's DAG directory is used, with the test files beside its DAG files that run in place. Each test file runs in the namespace of the DAG it tests.
- Exit code: `0` when every case passed, `1` when a case failed, `2` when a test file, case, DAG without tests, or argument is invalid. With `--update`, a test file edited during the run is left unwritten and the command exits `1`.
- See [Running Tests in CI](/writing-workflows/workflow-tests#running-tests-in-ci).

### `calendar`

Check [business calendars](/writing-workflows/business-calendars) in `paths.calendars_dir` and preview the runs they allow.

```bash
dagu calendar check [calendar files...]
dagu calendar fires [--from <RFC 3339 time>] [--count <n>] <DAG>
```

`check` validates every `<name>.yaml` calendar, or the files given, and exits non-zero when one is invalid:

```text
ok   jp-banking: 2 holidays, through 2027-12-31
FAIL ops: [1:17] field 'weekdays[1]': unknown day FUN; use MON, TUE, WED, THU, FRI, SAT, or SUN
Error: 1 of 2 calendars are invalid
```

`fires` lists the next fires of a DAG's start schedules (default `10`), with the business day each matched and the holidays it skipped. For a DAG with [`dates`](/writing-workflows/schedule-dates), a `DATES` column shows each run's dates. `--from` sets where the list starts and may be in the past.

```bash
dagu calendar fires payroll --from 2027-01-01T00:00:00+09:00 --count 20
```

To check that the DAGs naming a calendar find it, run `dagu validate` on them.

## Run the Server

### `start-all`

Run the UI, the scheduler, and the coordinator in one process. This is how the installers and the container image run Dagu.

```bash
dagu start-all [flags]
```

| Flag | Description |
| --- | --- |
| `-s, --host` | UI bind address (default `127.0.0.1`) |
| `-p, --port` | UI port (default `8080`) |
| `-d, --dags` | DAGs directory of the default namespace |
| `--namespaces-dir` | Directory that holds the DAG directories of the other [namespaces](/web-ui/namespaces) |
| `--coordinator.host` | Coordinator bind address (default `127.0.0.1`) |
| `--coordinator.port` | Coordinator gRPC port (default `50055`) |
| `--coordinator.advertise` | Address workers use to reach the coordinator (default: the host name) |
| `--peer.*` | Peer TLS settings, as for [`coordinator`](#coordinator) |

```bash
dagu start-all --host 0.0.0.0 --port 8080 --dags ./workflows
DAGU_COORDINATOR_ENABLED=false dagu start-all   # without the coordinator
```

The coordinator listens on `127.0.0.1` by default. Bind it with `--coordinator.host 0.0.0.0` for workers on other hosts. Set `coordinator.enabled: false` to run without it.

### `server`

Run the UI and REST API without the scheduler. Scheduled runs need a separate [`scheduler`](#scheduler).

```bash
dagu server [flags]
```

| Flag | Description |
| --- | --- |
| `-s, --host` | Bind address (default `127.0.0.1`) |
| `-p, --port` | Port (default `8080`) |
| `-d, --dags` | DAGs directory of the default namespace |
| `--namespaces-dir` | Directory that holds the DAG directories of the other namespaces |
| `-t, --tunnel` | Turn on [tunnel mode](/server-admin/tunnel) for remote access |
| `--tunnel-token` | Tailscale auth key for headless sign-in |
| `--tunnel-https` | Use HTTPS on Tailscale (HTTPS must be enabled in the Tailscale admin console) |
| `--tunnel-funnel` | Expose the server to the internet with Tailscale Funnel |

```bash
dagu server --host 0.0.0.0 --port 9000
```

### `scheduler`

Run the scheduler in the foreground. It starts runs on their schedules, and starts the runs that wait in queues.

```bash
dagu scheduler [-d <dags-dir>] [--namespaces-dir <dir>]
```

| Flag | Description |
| --- | --- |
| `-d, --dags` | DAGs directory of the default namespace |
| `--namespaces-dir` | Directory that holds the DAG directories of the other namespaces |

### `coordinator`

Run the coordinator gRPC server that hands runs to distributed workers.

```bash
dagu coordinator [flags]
```

| Flag | Description |
| --- | --- |
| `--coordinator.host` | Bind address (default `127.0.0.1`) |
| `--coordinator.port` | gRPC port (default `50055`) |
| `--coordinator.advertise` | Address to register for workers (default: the host name) |
| `--coordinator.health-port` | HTTP port for `GET /health` (default `8091`; `0` turns it off) |
| `--peer.cert-file`, `--peer.key-file` | TLS certificate and key |
| `--peer.client-ca-file` | CA that verifies worker certificates (mutual TLS) |
| `--peer.ca-cert-file`, `--peer.ca-key-file` | Peer CA for built-in TLS, from [`peer init`](#peer-init) |
| `--peer.insecure` | How this process connects to a coordinator: `true` never uses TLS, `false` always does. Unset uses TLS when peer TLS files are set or the coordinator's CA is known, else plaintext |
| `--peer.skip-tls-verify` | Skip certificate verification |

```bash
dagu coordinator --coordinator.host 0.0.0.0 --coordinator.advertise dagu-server
dagu coordinator --peer.cert-file server.pem --peer.key-file server-key.pem --peer.client-ca-file ca.pem
```

Workers poll the coordinator for runs that match their labels, send heartbeats, and report status, logs, and artifacts over gRPC. Coordinators that workers fail over between must share server state. `--peer.insecure` does not change what the coordinator accepts; to refuse connections without TLS, set `coordinator.require_tls: true`. See [Transport Security](/server-admin/distributed/transport-security). `start-all` has no separate coordinator health port.

### `worker`

Run a worker that takes runs from coordinators.

```bash
dagu worker [flags]
```

| Flag | Description |
| --- | --- |
| `--worker.coordinators` | Coordinator addresses, `host1:port1,host2:port2` |
| `--worker.invite` | Invite from **Add worker** or [`worker invite`](#worker-invite), to join over built-in TLS |
| `-l, --worker.labels` | Labels for matching, `key=value,...`. Lowercased; an invalid label stops the worker |
| `--worker.id` | Worker ID (default `hostname@PID`) |
| `--worker.max-active-runs` | Most runs at once (default `100`) |
| `--worker.health-port` | HTTP port for `GET /health` and `GET /ready` (default `8092`; `0` turns it off) |
| `--worker.shutdown-timeout` | How long a stopping worker lets runs finish before canceling them (default `60s`; `0` waits) |
| `--check` | Check the connection to each coordinator and exit |
| `--peer.*` | TLS settings, as for `coordinator`, without `--peer.ca-key-file` |

```bash
dagu worker --worker.coordinators 192.168.1.20:50055 --worker.invite 'dagu1.<pin>.<secret>'
dagu worker --worker.coordinators coordinator-1:50055 --worker.labels gpu=true,region=us-east-1
```

`GET /ready` answers `503` until the first heartbeat succeeds. `--check` registers nothing and exits `0` when every coordinator passes. It fails a coordinator older than v3.0, from which the worker takes no task. See [Troubleshoot Worker Connections](/server-admin/distributed/troubleshooting#check-worker-connections).

### `worker invite`

Create an invite for a worker on another host and print the command to run there.

```bash
dagu worker invite --address <host:port> [--reusable] [--expires <duration>]
```

| Flag | Description |
| --- | --- |
| `--address` | The `host:port` workers dial (required). See [Address Format](/server-admin/distributed/workers/add-and-remove#the-address-rule) |
| `--reusable` | Let any number of workers join with the invite (default: single use) |
| `--expires` | Lifetime such as `72h` (default: `24h` for single use, none for reusable) |

```text
$ dagu worker invite --address 192.168.1.20:50055
Invite (single use, expires 2026-11-29T07:48:19Z):
  dagu1.<pin>.<secret>
Run on the worker host:
  dagu worker --worker.coordinators=192.168.1.20:50055 --worker.invite=dagu1.<pin>.<secret>
```

The invite is printed only once. The command calls the coordinators with the peer token, so run it on a host that has the coordinator's `peer.token`. When a coordinator cannot yet accept workers from other hosts, it prints the change to make and exits `1`. See [Add and Remove Workers](/server-admin/distributed/workers/add-and-remove).

### `peer init`

Create a peer CA and a peer token for coordinators that share one CA, such as replicas in Kubernetes.

```bash
dagu peer init --out <dir>
```

It writes `ca.crt`, `ca.key`, and `token`, and prints their paths. Set `peer.ca_cert_file`, `peer.ca_key_file`, and `peer.token` on the coordinators, and `peer.ca_cert_file` and `peer.token` on other peer processes. It needs no configuration or running server, and writes nothing when one of the files exists. See [Certificates](/server-admin/distributed/certificates#shared-ca).

## Manage an Installation

### `context`

Manage the [remote contexts](#remote-contexts) the CLI can target.

```bash
dagu context list
dagu context add <name> --server <url> [flags]
dagu context update <name> [flags]
dagu context use <name|local>
dagu context test <name|local>
dagu context remove <name>
```

| Flag (`add`, `update`) | Description |
| --- | --- |
| `--server` | API base URL, such as `https://dagu.example.com/api/v1` |
| `--api-key` | [API key](/server-admin/authentication/api-keys). In a terminal, `add` asks for it when omitted |
| `--description` | Text shown by `context list` |
| `--timeout` | HTTP timeout in seconds |
| `--skip-tls-verify` | Skip certificate verification |

```bash
dagu context add prod --server https://dagu.example.com/api/v1 --timeout 60
dagu context test prod
```

`add` and `use` change only local settings; `test` checks the URL, the key, and the network.

### `config`

Print the paths that Dagu uses, with those of the addressed namespace, or every setting with its value and source.

```bash
dagu config [--values [--format table|json]]
```

| Flag | Description |
| --- | --- |
| `--values` | Print each setting that has an environment variable, with its value and source: `default`, `file`, or `env:<NAME>`. Secrets are masked |
| `-f, --format` | With `--values`: `table` (default) or `json` |

```text
$ dagu config --dagu-home ~/.dagu
Config file:              ~/.dagu/config.yaml
Namespace:                default
Base config:              ~/.dagu/base.yaml
DAGs directory:           ~/.dagu/dags
Namespaces directory:     ~/.dagu/namespaces
Wiki directory:           ~/.dagu/dags/wiki
DAG runs:                 ~/.dagu/data/namespaces/default/runs
DAG-run work directory:   ~/.dagu/data/namespaces/default/state/dag-run-work
Data directory:           ~/.dagu/data
...
```

Values are shown before Dagu derives its own, so a derived setting can be empty. See [Check Effective Settings](/server-admin/configuration#check-effective-settings).

### `namespace`

Create, list, and delete [namespaces](/web-ui/namespaces) on this host's installation.

| Subcommand | What it does |
| --- | --- |
| `list` | List each namespace with its display name, state, and DAG directory. A `missing` namespace's DAG directory is gone; a `deleting` namespace's delete is running or stopped partway |
| `create <name>` | Register a namespace and create its DAG directory, `<paths.namespaces_dir>/<name>/`, when it does not exist. Every server, scheduler, and coordinator starts using it without a restart |
| `delete <name>` | Remove the namespace's DAG directory, runs, logs, settings, and role grants, and each API key and service account left with no role, once every server, scheduler, and coordinator has let go of it. It names what it removes and asks `Continue? [y/N]` first. `-y, --yes` deletes without asking, and is required without a terminal. Deleting a `deleting` namespace finishes its delete |

```bash
dagu namespace create billing
dagu namespace list
```

```text
NAME     DISPLAY NAME  STATE   DAG DIRECTORY
default  default       active  /var/lib/dagu/dags
billing  billing       active  /var/lib/dagu/namespaces/billing
```

In a script, pass `--yes`:

```bash
dagu namespace delete --yes billing
```

A name is 1 to 64 ASCII letters, digits, `-`, and `_`, starting with a letter or digit, and never changes. See [Names](/web-ui/namespaces#names). Delete is refused, changing nothing, for the default namespace and in the cases [Delete a Namespace](/web-ui/namespaces#delete-a-namespace) lists.

### `migrate workspaces`

Print what the first start of v3.0 does to a v2 install: the namespace each workspace becomes, the DAG files that run in place, the paths of state that move, and each item that needs attention, with what to do.

```bash
dagu migrate workspaces [--config <file>] [--dagu-home <dir>]
```

It changes nothing on disk and takes no lock, so it can run while v2 still serves the install, or against a copy of it. Once the install is migrated, it prints the report that the migration recorded, and until when [`migrate undo`](#migrate-undo) can be used. It exits `0` whether or not items need attention, and non-zero when it cannot read the install or a migration has started and not finished. See [Upgrade to v3.0](/server-admin/upgrade-to-v3#preview-the-migration).

### `migrate undo`

Give the state of an install that v3.0 migrated back to v2, with the runs that v3.0 made. It works for 30 days after the migration.

```bash
dagu migrate undo [--dry-run] [--yes] [--config <file>] [--dagu-home <dir>]
```

| Flag | Description |
| --- | --- |
| `--dry-run` | Show what goes back, and change nothing |
| `-y, --yes` | Do not ask. Without a terminal, `--yes` or `--dry-run` is required |

It changes nothing, and names what is active, while a server, scheduler, coordinator, or run on this host uses the state. It cannot detect a server on another host. If it stops partway, run it again. Afterwards, v3.0 commands leave the state alone until [`migrate redo`](#migrate-redo). See [Go Back to v2](/server-admin/upgrade-to-v3#roll-back) for the whole procedure and what goes back.

### `migrate redo`

After `migrate undo`, let the next start of v3.0 migrate the state again.

```bash
dagu migrate redo [--config <file>] [--dagu-home <dir>]
```

### `profile`

Manage the addressed namespace's [runtime profiles](/writing-workflows/runtime-profiles) in this host's data directory. For a remote server, use [Profiles in the UI](/web-ui/profiles) or the REST API.

| Subcommand | What it does |
| --- | --- |
| `list` | List profiles |
| `show <profile>` | Show a profile and its entries, with secrets masked |
| `create <profile>` | Create a profile. `--description` sets its text; `--protected` marks it [protected](/writing-workflows/runtime-profiles#protected-profiles) |
| `enable <profile>`, `disable <profile>` | Allow or block new runs with the profile |
| `delete <profile>` | Delete a profile |
| `set-var <profile> <key> <value>` | Set a plain variable |
| `set-secret <profile> <key>` | Set or rotate a secret. `--value-stdin` reads the value from stdin |
| `delete-key <profile> <key>` | Delete one entry |

```bash
dagu profile create prod --description "Production settings" --protected
printf '%s\n' "$PROD_API_TOKEN" | dagu profile set-secret prod API_TOKEN --value-stdin
```

### `secret`

Print the value of the addressed namespace's [secret ref](/web-ui/secrets) from this host's data directory, as the namespace's runs resolve it.

```bash
dagu secret resolve <ref>
```

```bash
export OPENAI_API_KEY="$(dagu secret resolve --namespace billing prod/openai-api-key)"
```

The value is printed without a trailing newline. The command fails for a disabled, missing, or empty secret. With [audit logging](/server-admin/server#audit-logging) on, each read is recorded, and the value is not printed if the entry cannot be written. The UI and REST API never return secret values.

### `nodes`

Manage [node inventories](/writing-workflows/node-inventory) and see the workers that set `worker.id`.

| Subcommand | What it does |
| --- | --- |
| `list [--labels <sel>] [--inventory <name>]` | Nodes in name order, with inventory defaults applied. Columns `NAME`, `INVENTORY`, `KIND`, `HOST`, `LABELS`, `STATUS` |
| `show <name>` | One node with its inventory, labels, and connection settings |
| `add <name> --host <host>` | Add a node. It tests the connection first and asks before trusting an unknown host key |
| `remove <name>` | Remove a node and forget its trusted host key |
| `forget <name>` | Forget an offline worker node until it connects again |
| `test [<name>...] [--labels <sel>]` | Test host key, authentication, and `true` on each node; exits non-zero when one fails |
| `import <file> [--replace] [--dry-run]` | Import a JSON array of inventories. `--replace` replaces those with the same name, keeping their IDs |
| `export [--inventory <name>]` | Print inventories as a JSON array, without IDs |

| Flag (`add`) | Description |
| --- | --- |
| `--host` | Host name, IP address, or `vsock/<CID>` (required) |
| `--inventory` | Inventory name or ID; optional when there is one |
| `--port`, `--user` | SSH port and user (default: the inventory's, port `22`) |
| `--key` or `--key-secret` | Key path, or the secret ref of the key. The path may name the public key of a key in ssh-agent |
| `--password-secret`, `--passphrase-secret` | Secret refs of the password and the key passphrase |
| `--bastion` | Node of the same inventory to connect through |
| `--labels`, `--description` | Labels (`key` or `key=value`, comma-separated) and description |
| `--no-test` | Add without testing the connection |

`list` and `show` take `-f, --format table|json`. A `--labels` selector is comma-separated with AND logic, such as `site=tokyo,web,!canary`.

```bash
dagu nodes import inventories.json --dry-run
dagu nodes add tokyo-web03 --inventory "Tokyo production" --host 10.0.1.13 --labels web
dagu nodes test --labels web
```

Without `--key`, `--key-secret`, or `--password-secret`, the node signs in with the default key files and ssh-agent of the host that connects. See [Authentication](/step-types/ssh#authentication). With a [remote context](#remote-contexts), `add` and `test` connect from the server, and `add --key` needs a path the server can read. Forgetting a worker node there needs the admin role.

### `sandbox`

Manage the named [sandboxes](/writing-workflows/sandbox/) of this host. In beta.

| Subcommand | What it does |
| --- | --- |
| `check` | Say whether this host can run a sandbox, and how to add what is missing. Exits with `1` when it cannot |
| `ls [--json]` | List the named sandboxes with state, image, size, and last use |
| `shell <name> [--image <image>] [-- <command>...]` | Open a shell, or run the command, in the sandbox. Makes it when there is none |
| `stop <name>` | Stop the sandbox and keep its files |
| `rm <name>` | Delete the sandbox with its files and sign-ins |
| `sign-in [<cli>]` | [Sign in](/writing-workflows/sandbox/agents#sign-in) to `claude` or `codex` for the agent steps on this host. Without a CLI, list which are signed in |
| `sign-out <cli>` | Delete that sign-in |

```bash
dagu sandbox check
dagu sandbox shell dev
dagu sandbox sign-in claude
```

See [Manage Sandboxes](/writing-workflows/sandbox/manage).

### `sync`

Pull and publish DAGs, Wiki pages, calendars, and other files tracked by [Git Sync](/server-admin/git-sync). It works on the Git Sync of the default namespace, which `git_sync` in `config.yaml` or the **Files** page of the UI turns on. When the addressed namespace is another one, the command fails: use the UI or REST API for that namespace.

| Subcommand | What it does |
| --- | --- |
| `status` | Repository, branch, last sync, counts per state, and the items not in sync |
| `pull` | Pull from the remote. Unchanged local items deleted remotely are removed; locally edited ones become conflicts. After a rename, the output names each suspended DAG that is not suspended under its new name, and each webhook that kept the old name |
| `publish <item> \| --all` | Commit and push an item, or every modified and untracked item, [new files](/server-admin/git-sync#new-files) such as scripts included. It never deletes a file from the remote. `-m` sets the message; `-f, --force` publishes over a conflict |
| `discard <item>` | Throw away local changes to an item |
| `forget <item>...` | Drop state entries of missing, untracked, or conflicting items. Files are not touched |
| `cleanup` | Drop every missing entry from the state. Files are not touched |
| `delete <item> \| --all-missing` | Delete items from the remote, the disk, and the state. Untracked items cannot be deleted; use `forget` |
| `mv <old> <new>` | Rename an item locally and in the remote. Both must be the same kind. A DAG [keeps its settings](/server-admin/git-sync#renamed-dags), webhook, and suspension, unless another DAG has the new file name |

`discard`, `forget`, `cleanup`, `delete`, and `mv` take `-y, --yes` to skip confirmation. `cleanup`, `delete`, and `mv` take `--dry-run`; `delete` and `mv` take `-m` and `--force`.

```bash
dagu sync status
dagu sync publish wiki/operations/runbook -m "Update runbook"
dagu sync publish --all -m "Batch update"
dagu sync mv scripts/report.py scripts/render.py -m "Rename report script"
```

### `rm`

Delete a DAG's run history, its YAML definition, or both. Pass at least one of `--history` and `--definition`.

```bash
dagu rm [flags] <DAG>
```

| Flag | Description |
| --- | --- |
| `-H, --history` | Delete run history, with each run's logs and artifacts |
| `-d, --definition` | Delete the YAML definition, by file name, stem, or path |
| `-t, --older-than` | With `--history`: only runs older than `10d`, `24h`, `1w`, and so on (default: all) |
| `--dry-run` | List what would be deleted |
| `-f, --force` | Skip the confirmation prompt. `--quiet` does not skip it |

```bash
dagu rm --history --older-than 30d --dry-run etl
dagu rm -H -d etl.yaml
```

Active runs are kept. Deleting a definition is refused while the DAG has an active run. Deleting all history, without `--older-than`, also clears the DAG's [browser](/step-types/browser#replay-cache), [computer](/step-types/computer#replay-cache), and xlsx replay caches on this host.

### `prune-artifacts`

Delete artifact directories and index records that no remaining run points to, such as those left after run records were deleted another way.

```bash
dagu prune-artifacts [flags]
```

| Flag | Description |
| --- | --- |
| `-t, --older-than` | Only entries older than this (default `24h`; at least `1h` is enforced) |
| `--root` | Artifact root to prune (default `paths.artifact_dir`), such as an old `<data_dir>/artifacts` or a DAG's `artifacts.dir`. Roots that hold run history or logs are refused |
| `--dry-run` | List what would be removed |
| `-y, --yes` | Skip the confirmation prompt |

```bash
dagu prune-artifacts -t 7d --dry-run
```

### `cleanup`

Deprecated alias for [`rm --history`](#rm). It does not clear the replay caches that `rm` clears.

```bash
dagu cleanup [--retention-days <n>] [--dry-run] [-y] <DAG name>
```

| `cleanup` | `rm` equivalent |
| --- | --- |
| `dagu cleanup etl` | `dagu rm --history etl` |
| `dagu cleanup --retention-days 30 etl` | `dagu rm -H --older-than 30d etl` |
| `dagu cleanup --dry-run etl` | `dagu rm -H --dry-run etl` |
| `dagu cleanup -y etl` | `dagu rm -H --force etl` |

### `license`

Connect this server to Dagu Console, and activate, check, or remove its license.

```bash
dagu license activate [key] [--report <level>] [--remote-access <role>]
dagu license check
dagu license deactivate
```

| Flag (`activate`) | Description |
| --- | --- |
| `--report` | What the server reports to Dagu Console: `runs`, `errors`, `health`, or `off`. Asked when omitted |
| `--remote-access` | Highest role MCP clients get through the Dagu Cloud MCP endpoint: `off`, `viewer`, `operator`, or `developer`. Unchanged when omitted |

- `activate` without a key prints a Console URL and a code, and waits up to an hour for a workspace owner to approve. Without a terminal, a key is required. See [Connect a Server](/overview/console-connect).
- `activate <key>` exchanges a server key or license key from Dagu Console.
- `check` prints the plan, features, expiry, workspace, server, and last check-in.
- `deactivate` frees the server's slot and returns to community mode. When Console cannot be reached, it deactivates locally and prints the page to disconnect it.

`activate` and `deactivate` write to the data directory. Restart a running server to load the change, or use **Administration** › **Plan & features** in the UI, which applies it at once.

### `upgrade`

Replace the `dagu` binary with the latest release, or a given version, after verifying its checksum.

```bash
dagu upgrade [flags]
```

| Flag | Description |
| --- | --- |
| `--check` | Only report whether an update is available |
| `-v, --version` | Version to install, such as `v3.0.0` |
| `--dry-run` | Show what would happen |
| `--backup` | Keep a copy of the current binary |
| `--pre-release` | Include pre-releases |
| `-f, --force` | Allow a downgrade |
| `-y, --yes` | Skip prompts. A new major version also needs `--version` |

```bash
dagu upgrade --check
dagu upgrade
```

It refuses Homebrew, Snap, `go install`, and container installs and prints their upgrade command instead. When Dagu runs as the service an installer set up, it offers to restart the service; with `--yes` it prints the commands. See [Upgrade](/server-admin/upgrades).

A new major version can convert the data so that the old version cannot read it. `dagu upgrade` then says what to do first, and `--yes` installs it only when `--version` names it.

### `version`

Print the version.

```text
$ dagu version
3.0.0
```

### `schema`

Print the field reference for DAG files, the server configuration, calendar files, or workflow test files. A dotted path narrows it to one field.

```bash
dagu schema <dag|config|calendar|test> [path]
```

```bash
dagu schema dag steps.retry_policy
dagu schema config server
dagu schema test > workflow-test.schema.json
```

### `example`

List the bundled example DAGs, or print one by number or name. Names stay stable; numbers can shift between releases.

```bash
dagu example [number|name]
```

```bash
dagu example
dagu example parallel-steps
```

### `completion`

Print a shell completion script for `bash`, `zsh`, `fish`, or `powershell`. `dagu completion <shell> --help` shows how to load it.

```bash
source <(dagu completion zsh)
```

## Browser, Desktop, and Spreadsheet Tools

These commands work with the state that [browser](/step-types/browser), [computer](/step-types/computer), and [xlsx](/step-types/xlsx) steps keep on the host that ran them. In distributed mode, run them on the worker. To give a coding tool the CLI reference, install the `dagu` [skill](/ai/skills).

### `browser session`

Work a site in a browser that stays open between commands, one operation at a time, then turn what worked into a [browser step](/step-types/browser#building-a-step-in-a-browser-session).

```bash
dagu browser session open [flags] [URL]
echo '{"act": "Click the Sign in button"}' | dagu browser session do <id>
dagu browser session describe <id>
dagu browser session export --dag <dag> --step <id> <session-id>
dagu browser session close <id>
```

Every command prints one JSON object. A failed command prints `{"error": {"code", "message"}}` and exits `1`. Sessions live on the host that runs the commands.

::: details Error codes
`invalid_input`, `session_not_found`, `session_busy`, `session_ended`, `model_required`, `profile_in_use`, `launch_failed`, `operation_failed`, `write_blocked`, `write_gate_lost` (the write gate stopped, closing the browser), `export_invalid`, and `failed`.
:::

#### `browser session open`

Open a browser, go to the URL if given, and wait for the session's commands.

| Flag | Description |
| --- | --- |
| `--provider`, `--model`, `--base-url`, `--api-key-name` | Model for acts, extracts, and judged conditions. The key is read from the named environment variable, or the provider's usual one, on every command |
| `--llm` | The model as a step's `llm` field, in YAML or JSON, such as `'{provider: openai, model: gpt-5-mini}'` |
| `--profile` | Keep cookies and storage under this profile, shared with browser steps that name it |
| `--headed` | Show the browser window |
| `--viewport` | Page size as `WIDTHxHEIGHT` |
| `--executable`, `--proxy` | Chrome binary and proxy, as in a step's `browser` options |
| `--allowed-domain` | Keep the browser on this host or `*.domain`; repeatable |
| `--idle-timeout` | Close the browser after this long without a command (default `30m`, at most `24h`) |
| `--outline-chars` | Most characters of the page outline (default `4000`; `0` leaves it out) |
| `--write-gate` | [Write gate](/step-types/browser#write-gate) mode. The flag can only tighten the host's `browser.write_gate` |
| `--write-policy` | [Write policy](/step-types/browser-reference#write-policy) file naming the sign-in endpoints whose writes are sent |

```bash
dagu browser session open --provider openai --model gpt-5-mini https://portal.example.com
```

The result has the session `id`, the page `url`, `title`, and `outline`, and `cdp_url`, the browser's DevTools address, where an application can show the page to a person. Without a model, only operations that need none run.

- With `--write-gate rehearse`, every write the page sends is blocked and reported under `writes`. With `record`, writes are blocked unless the `do` command allows the signature with `--allow-write`; a blocked write fails with `write_blocked`.
- Sessions use the host's `browser.client_certificates` and [`browser.trusted_cas`](/step-types/browser-reference#trusted-certificate-authorities). `tls_verified` is `true` when the certificate proxy verified the final HTTPS host, and `false` when no result is available; check `warnings` then.
- A page the site [refused](/step-types/browser-reference#refused-pages) is reported as `refused`, with the `host`, HTTP `status`, `bot_check` (such as `cloudflare`), and a `message`.

#### `browser session do`

Read one operation from stdin, in JSON or YAML, and run it.

| Flag | Description |
| --- | --- |
| `--outline-chars` | Most characters of the page outline (default `4000`) |
| `--allow-write` | In a `record` session, let the operation send the write of this signature; repeatable |

The operation is written like an item of a browser step's `with.do`: `goto`, `act`, `upload`, `extract`, `expect`, `wait`, or `screenshot`, with `when` and `timeout`. Give an act's variables under `variables`:

```json
{"act": "Type %password% into the Password field",
 "variables": {"password": {"env": "PORTAL_PASSWORD"}}}
```

- A variable given as `{"env": NAME}` is read from the environment on this and every later command, and masked like a secret. A plain string serves this command only. Values are never kept.
- An element the outline shows with its ID can be used without the model: `{"click": "0-131"}`, `{"type": {"into": "0-229", "text": "%user%"}}`, `{"select": {"in": "0-106", "option": "Pending"}}`, or `{"upload": {"into": "0-57", "files": "/path/to/invoice.pdf"}}`. The session keeps it as an act in words, such as `Click the "Sign in" button`.
- The result reports the operation's `index`, its `status` (`done`, `failed`, or `skipped`), the `actions` performed and whether an export replays them (`recorded`), `outputs`, saved files, `writes`, `tokens`, and the next page's `outline`. A failed operation exits `1`; the session stays open.
- An allowed write sends the values the form holds at that moment, so check them first.

#### `browser session describe`

Report what the page shows, without asking a model.

| Flag | Description |
| --- | --- |
| `--find` | Only outline entries containing this text, with their parents |
| `--max-chars` | Most characters of the outline (default `8000`) |
| `--tree` | Report the accessibility tree the model sees instead of the outline |
| `--screenshot` | Also save a screenshot under this name |
| `-f, --format` | `json` (default) or `text` |

The outline lists headings, labeled fields, selects with their options, file inputs, buttons, checkboxes, links, messages, and tables by columns and rows, the page's own content first. Each element `do` can target shows its ID in brackets. Text typed into fields is never shown.

#### `browser session export`

Build a `browser.run` step from the operations the session ran.

| Flag | Description |
| --- | --- |
| `--dag` | DAG the step goes in, by name or file path (required) |
| `--step` | ID of the step (required) |
| `--skip` | Leave out the operation with this index; repeatable |
| `--dry-run` | Build the step without writing its recordings |
| `--close` | Close the session afterwards |
| `-f, --format` | `json` (default), or `yaml` for the step alone |

The step keeps the operations that succeeded or were skipped by `when`, in order. An environment variable becomes `${NAME}`, which the DAG declares under its secrets; a literal becomes a parameter. The recordings go into the step's replay cache, so its first run replays them without the model. An upload keeps the session's files until you point `files` at what each run uploads. A closed session can still be exported for a day.

#### `browser session close`

```bash
dagu browser session close [--force] [--keep] <id>
```

Close the browser and delete the session. `--force` closes it while another command holds it. `--keep` ends it but keeps its history for export for a day.

#### `browser session gate`

```bash
dagu browser session gate (--person | --guard) <id>
```

`--person` tells the write gate a person holds the browser, in a `--headed` window or through `cdp_url`, so their writes are sent and still reported. `--guard` returns the session to its write gate mode.

#### `browser session list`

List this host's sessions, oldest first, after closing those idle past their timeout. Each has a `state`: `idle`, `busy`, or `ended`.

```json
{"sessions": [], "capabilities": ["trusted_cas", "write_gate"]}
```

`capabilities` names features this build supports: `trusted_cas` for [private CAs](/step-types/browser-reference#trusted-certificate-authorities) and `tls_verified`, and `write_gate` for the write gate flags and `writes` results.

### `browser writes`

List, approve, and revoke the [commit points](/step-types/browser-reference#commit-points) of a DAG's browser steps, the writes a step behind the [write gate](/step-types/browser#write-gate) may send. Each command prints JSON.

```bash
dagu browser writes list [--step <id>] <DAG>
dagu browser writes approve [flags] <DAG>
dagu browser writes revoke [flags] <DAG>
```

| Flag | Description |
| --- | --- |
| `--step` | Only this step, by ID, or by name when it has no ID |
| `--signature` | `approve`, `revoke`: only this write signature; repeatable |
| `--from-dag` | `approve`: copy the commit points of another DAG, such as the copy a rehearsal ran as, into steps of the same name, and approve them |

```bash
dagu browser writes approve books --from-dag books-trial
```

### `browser cache clear`

Forget the recorded `act` and `upload` operations that [browser steps replay](/step-types/browser#replay-cache), so the next run asks the model again.

```bash
dagu browser cache clear [--step <id>] <DAG>
```

Without `--step`, every step of the DAG is cleared.

### `computer check`

Check that [computer steps](/step-types/computer) can capture the screen and send input. Run it as the same user, in the same session, as the worker that runs them.

```bash
dagu computer check [-f text|json]
```

```text
System:  darwin
Display: 3024x1964 pixels
Ready:   computer steps can operate this desktop
```

When the desktop cannot be driven, it prints a `Problem:` line for each cause and exits non-zero. On macOS it also opens the Screen Recording and Accessibility prompts that are missing; grant both to the app that starts Dagu, such as Terminal. On Windows, the worker must run in a logged-in session, not as a service, with the screen unlocked. On Linux, it must run in an X11 session or on a virtual display, with a window manager.

::: details JSON output and problem codes
```json
{"os": "darwin", "width": 3024, "height": 1964, "ready": false,
 "problems": [{"code": "accessibility", "message": "Accessibility permission is missing; grant it in System Settings > Privacy & Security > Accessibility"}]}
```

| Code | Meaning |
| --- | --- |
| `unsupported` | The system is not macOS, Windows, or Linux, or the Linux session uses Wayland |
| `load_failed` | The macOS system frameworks could not be loaded |
| `no_session` | No graphical login session (macOS) |
| `other_session` | Another user's session has the display (macOS) |
| `service_session` | The process runs as a Windows service, in session 0 |
| `screen_locked` | The screen is locked, or a Windows secure prompt is shown |
| `screen_recording` | Screen Recording permission is missing (macOS) |
| `accessibility` | Accessibility permission is missing (macOS) |
| `no_display` | There is no display, or its size is unavailable |
| `no_window_manager` | The X display has no window manager (Linux) |
| `session_disconnected` | The Remote Desktop client disconnected, so the display does not draw (Windows) |

`width` and `height` are `0` when the size is unknown.
:::

### `computer elements`

List the accessible elements of the front window, to find the role and name an [exact check](/step-types/computer#exact-checks) or a [pinned step](/step-types/computer-reference#pinned-steps) selects. Works on macOS with the Accessibility permission, on 64-bit Windows, and on Linux with `at-spi2-core`.

```bash
dagu computer elements [flags]
```

| Flag | Description |
| --- | --- |
| `--at-pointer` | Report the element under the pointer instead |
| `--after` | With `--at-pointer`, wait this long first, such as `3s` |
| `--watch` | Report the element under the pointer whenever it changes, one JSON line each, until stdin closes |
| `--match` | Report the elements a JSON selector matches (`-` reads it from stdin); succeed only when exactly one does |
| `--limit` | Most elements to list (default `400`) |
| `-f, --format` | `text` (default) or `json` |

```bash
dagu computer elements --match '{"role": "button", "name": "Save", "in": {"role": "group", "name": "Payment"}}'
```

Each element has `role`, `name`, `id`, `value`, `label`, `bounds`, `window`, and `path`; JSON also marks `disabled` elements and, on macOS, an empty field's `placeholder`. Errors use the codes `invalid_input`, `unsupported`, `load_failed`, `no_elements`, `not_found`, `ambiguous`, `failed`, or a `computer check` code.

### `computer cache clear`

Forget the recorded `act` operations computer steps replay, so the next run asks the model again.

```bash
dagu computer cache clear [--step <id> [--op <n>]] <DAG>
```

`--step` clears one step; `--op` with it forgets only the task at that position in `with.do`, counted from 1.

### `computer cache show`

Show what a DAG's computer steps recorded on this host, written the way a step [pins](/step-types/computer-reference#pinned-steps) it: an act's `recorded` steps and an extract's `fields`, keyed by the system they were recorded on.

```bash
dagu computer cache show [--step <id> [--op <n>]] [-f text|json] <DAG>
```

```bash
dagu computer cache show invoices --step post --op 2
```

- Newest recordings come first; a task recorded with other parameters has one per variant.
- An action with no pinned form, such as a drag or a click near an element's edge, is listed with its reason instead.
- When an act did not use a variable that its instruction names, a comment says so. Steps pinned from it leave that field as it is.
- JSON output is `{"operations": [...]}`, each with `step`, `op`, `kind`, `system`, `saved_at`, `assumes`, `assumes_unknown`, and `recorded`, `fields`, or `unpinnable`.

### `xlsx inspect`

Describe every sheet of a workbook before writing [xlsx steps](/step-types/xlsx) for it, the same way `xlsx.info` does. Nothing is written and no run is created.

```bash
dagu xlsx inspect <path> [flags]
```

| Flag | Description |
| --- | --- |
| `--sheet` | Describe this sheet only |
| `-n, --rows` | Typed sample rows per sheet (default `5`) |
| `--password` | Password of a protected workbook. Prefer `DAGU_XLSX_PASSWORD`, which stays out of the process list |
| `-f, --format` | `text` (default) or `json` |

```bash
dagu xlsx inspect orders.xlsx --sheet Orders --rows 10
cat orders.xlsx | dagu xlsx inspect - --format json
```

For each sheet it reports the used range, the data block, the header row and column names, row count, tables, and sample rows. Each column gets a type and a profile from up to 5,000 rows: filled and blank cells, distinct values, the range, and the cells that do not read as the column's type:

```text
Columns: Status (string: done, open; 40 blank), Qty (number; 1..250; 1 odd: D300 "TBD")
```

`-` reads the workbook from stdin, up to 64 MiB. See [Looking at a Workbook First](/step-types/xlsx#looking-at-a-workbook-first) for the JSON fields.

### `xlsx read`

Print a sheet's rows the way `xlsx.read` publishes them: numbers stay numbers, dates become ISO 8601 text, text keeps leading zeros, and each row carries its sheet row number as `_row`.

```bash
dagu xlsx read <path> [flags]
```

| Flag | Description |
| --- | --- |
| `--sheet` | Sheet name (default: the first sheet) |
| `--range` | Cell range, `Sheet!A2:F` reference, named range, or table name |
| `--header` | `true` (default), `false`, a row number, or rows such as `3,4` |
| `--columns` | Columns to keep, comma-separated, with optional `name:alias` renames |
| `--types` | Column types to pin, as `name:type` pairs or a JSON object: `string`, `number`, `integer`, `boolean`, `date`, `datetime` |
| `--on-type-error` | For a cell that fails its type: `fail` (default), `warn` (read as null), or `keep` |
| `--skip-hidden` | Leave out hidden rows |
| `--max-rows` | Most rows to print (default `5000`) |
| `--password` | Password of a protected workbook. Prefer `DAGU_XLSX_PASSWORD` |
| `-f, --format` | `text` (tab-separated, default) or `json` |

```bash
dagu xlsx read orders.xlsx --columns "Invoice No,Amount" --types "Amount:number" --format json
```

JSON output has `rows`, `count`, `headers`, `sheet`, `range`, `warnings`, and `truncated`. `-` reads the workbook from stdin, up to 64 MiB.

### `xlsx cache clear`

Forget the cells an [`xlsx.extract`](/step-types/xlsx#extracting-fields-from-a-form) step cached by sheet layout, so its next run asks the model again.

```bash
dagu xlsx cache clear [--step <id>] <DAG>
```

It prints `Removed xlsx replay cache for step "<step>" of DAG "<dag>"` for each step cleared.

## Home Directory

Set `DAGU_HOME`, or pass `--dagu-home` to one command, to keep every file under one directory. This isolates a second instance or a CI job:

```bash
dagu --dagu-home /tmp/dagu-ci start etl.yaml
```

```text
$DAGU_HOME/
├── config.yaml   # server configuration
├── base.yaml     # base config of the default namespace
├── dags/         # DAG files of the default namespace
├── namespaces/   # DAG directories of the other namespaces
├── data/         # runs, logs, queues, and state
└── logs/         # admin logs
```

Settings resolve in this order: command-line flags, then environment variables, then the configuration file. Run [`dagu config`](#config) to see the result. Every setting and its variable is in [Configuration](/server-admin/configuration).
