---
description: Let a step wait for the internet, a service, a file, or a network drive before each attempt, with a longest wait, defaults for every step, and what the UI, dagu status, and the API show meanwhile.
---

# Wait Before Each Attempt

A step with `wait_for` waits until what it needs is there, before each of its attempts: the internet, a service, or a file. A workflow on a laptop then gets through sleep, a lost Wi-Fi connection, or a missing network drive without using up the retries of its steps.

## Example: A Laptop That Goes Offline {#example}

```yaml
working_dir: .
schedule: "*/10 * * * *"

steps:
  - id: backup
    run: ./backup.sh

  - id: upload
    depends: backup
    run: ./upload.sh
    timeout_sec: 300
    retry_policy:
      limit: 3
      interval_sec: 60
    wait_for: internet
    wait_timeout_sec: 60
    on_wait_timeout: skip

handler_on:
  failure:
    run: ./notify.sh
    wait_for: https://hooks.slack.com
    wait_timeout_sec: 120
```

- **Online,** each step starts at once, and `wait_for` has no effect that you see.
- **Offline,** `backup` runs every ten minutes as usual. `upload` waits for a minute, and is then skipped. The run succeeds, and the next run tries again.
- **When the connection drops during `upload`** and the script fails, the retry waits for the internet before it starts. The waits use up neither the `limit` of the retries nor the `timeout_sec` of the step.
- **The handler** waits for Slack for two minutes at most.

## What a Step Can Wait For {#conditions}

| `wait_for` | The step waits until |
| --- | --- |
| `internet` | The [internet](#the-internet) can be reached |
| A URL that starts with `https://`, `http://`, or `tcp://` | The [service](#a-service) at this address answers |
| A path that starts with `/`, `~/`, `./`, or `../` | The [file or folder](#a-file-or-a-network-drive) exists |
| `none` | It does not wait. This turns off a [default](#defaults-for-every-step). |

Any other text is an error, so a typing mistake such as `internt` does not become a file that never exists. On Windows, a path can also start with a drive, such as `C:\` or `C:/`.

### The Internet {#the-internet}

Dagu asks `https://cp.cloudflare.com/generate_204`, and `https://www.gstatic.com/generate_204` when the first does not answer. One answer is enough. The login page of a Wi-Fi network does not count as the internet.

The internet can be there while the service of the step is down, or needs a VPN. For such a step, wait for the [service](#a-service) itself.

In a network that blocks these addresses, set `internet_check_urls` in the [configuration](/server-admin/reference#execution) of the host that executes the run, or `DAGU_INTERNET_CHECK_URLS`. Each address must start with `https://`. A worker uses its own setting.

### A Service {#a-service}

| URL | The service answers when |
| --- | --- |
| `https://host[:port][/path]` | It returns an HTTP response with any status but `502`, `503`, and `504` |
| `http://host[:port][/path]` | The same |
| `tcp://host:port` | It accepts a TCP connection. Use this for SSH, databases, and mail servers. |

- **Any other status counts,** such as `401`, `404`, or a redirect.
- **`502`, `503`, and `504` do not count.** A proxy or a load balancer sends them when it cannot reach the service behind it, and a service sends `503` while it starts. To wait for one certain status, use [`wait.http`](/step-types/wait#wait-for-http-readiness).
- **Prefer `https://`.** A Wi-Fi login page or a proxy can answer an `http://` address in place of the service, but cannot show its certificate. With `http://`, a wait can end while the service is still out of reach.
- **Proxy.** An HTTP check uses the proxy that `HTTPS_PROXY`, `HTTP_PROXY`, and `NO_PROXY` of the Dagu process name. A TCP check uses none.

### A File or a Network Drive {#a-file-or-a-network-drive}

The wait ends when a file or a folder exists at the path.

- **Network drives.** Name a file or a folder on the drive, such as `/Volumes/nas/reports`, not the folder at which the drive is mounted. On many systems, that folder also exists while the drive is missing.
- **Paths.** A relative path starts at the [working directory](/writing-workflows/basics#working-directory) of the step, and `~/` is the home folder of the user that runs Dagu. Dagu does not expand a pattern such as `*.csv`.
- **Unfinished files.** The wait ends as soon as the path exists, even while a program still writes the file.

Use [`wait.file`](/step-types/wait#wait-for-a-file) when the wait is a step of its own, such as for the export of another program, or to wait until a file is gone.

### Several Conditions {#several-conditions}

In a list, all conditions must be met before the attempt starts:

```yaml
steps:
  - id: report
    run: ./report.sh
    wait_for:
      - internet
      - tcp://db.example.com:5432
      - /Volumes/nas/reports
    wait_timeout_sec: 3600
```

### References {#references}

A condition can hold references. They resolve before each wait, and a reference without a value fails the step.

```yaml
params:
  - api_url: https://api.example.com

steps:
  - id: publish
    run: ./publish.sh
    wait_for: ${params.api_url}/health
```

## When a Step Waits {#when-a-step-waits}

A step waits before every attempt: the first, each retry of its [`retry_policy`](/writing-workflows/durable-execution#step-retry-policy), and each repetition of its [`repeat_policy`](/writing-workflows/control-flow#repeat). It waits after its dependencies, its preconditions, and the interval before a retry. Its `timeout_sec` starts to count only once the attempt starts. When all conditions are met at once, the attempt starts at once, and nothing shows.

While it waits, the step and its run are `running`. The run keeps its place in its [queue](/writing-workflows/queues), the step counts toward `max_active_steps`, and steps that do not depend on it go on.

Dagu checks on the host that executes the run, also for a step in a container, in a sandbox, or over SSH. So `localhost` is this host, and a file must be visible on it. On a worker, the worker checks.

## Longest Wait {#longest-wait}

Without `wait_timeout_sec`, or with `0`, a step waits without limit. `wait_timeout_sec` limits each wait, in seconds, and `on_wait_timeout` decides what follows, as in the [example](#example):

| `on_wait_timeout` | Before the first attempt | Before a retry or a repetition |
| --- | --- | --- |
| `fail` (default) | The step is `failed`. | The step is `failed`. |
| `skip` | The step is `skipped`. | The step keeps the result of its last attempt. |

- **Failed** counts as any failed step, and [`continue_on`](/writing-workflows/continue-on) applies.
- **Skipped** counts as a step whose precondition is not met. The run can still succeed. The steps after it are skipped too, unless the step has `continue_on: skipped`.
- **`skip` never hides a failure.** A step whose attempt failed stays `failed` when the wait before its retry takes too long.
- **No further attempt.** The `retry_policy`, `repeat_policy`, and `on_timeout` of the step do not run it again.

The step names the condition that was not met, and the reason of the last check:

```text
wait_for: the internet was not reachable within 1m0s: dial tcp: lookup cp.cloudflare.com: no such host
```

A stop of the run, or the `timeout_sec` of the DAG, ends a wait at once, and the step is `aborted`. A handler [checks once first](#a-handler-after-a-stop).

### Waits Without Limit and a Schedule {#schedule-warning}

A wait without limit can keep the schedule from starting a DAG, for example after a mistake in an address. No step fails, so no handler runs and no mail goes out. `dagu validate` and the editor warn when the DAG has a `schedule` and no `timeout_sec`, and a step can wait without limit:

```text
The steps fetch and upload can wait without limit, and the schedule starts no other run meanwhile; set wait_timeout_sec, or 0 when this is intended.
```

### Schedules and Missed Slots {#schedules}

While a step waits, the schedule starts no other run of the DAG, as during any run:

- **The skipped runs do not run their local steps either.** For a DAG that runs often, set a `wait_timeout_sec` shorter than the time between two slots. Use `on_wait_timeout: skip` when the next run can do the work, as in the [example](#example).
- **After an outage,** only the run that waited goes on, not one for each skipped slot.
- **A backfill can run the skipped slots.** For a DAG that reads its slot, such as one with `dates`, they count as [missed](/writing-workflows/backfill#missed-slots), and the page of the DAG offers to backfill them.
- **DAGs that wait for the same condition** go on together. To limit how many run at once, give them a shared [queue](/writing-workflows/queues).

## Defaults for Every Step {#defaults-for-every-step}

The three fields can stand under `defaults`. Each one applies to every step that does not set the same field itself:

```yaml
working_dir: .
defaults:
  wait_for: internet
  wait_timeout_sec: 3600

steps:
  - id: build
    run: ./build.sh
    wait_for: none

  - id: archive
    depends: build
    run: cp report.pdf /Volumes/nas/reports/
    wait_for: /Volumes/nas/reports
```

- `build` does not wait.
- `archive` waits for the drive and not for the internet, since its `wait_for` replaces the one of `defaults`. It still waits for an hour at most.
- The defaults apply to [handlers](#handlers) and to the steps in a `foreach`. A human task ignores them.
- A field in `defaults` of the DAG replaces the same field of the [base configuration](/server-admin/base-config), also with `none` or `0`.
- An `on_wait_timeout` from `defaults` needs a `wait_timeout_sec`: on the step, in `defaults`, or in the base configuration. `0` says that a wait without limit is intended.

## Handlers {#handlers}

A step under [`handler_on`](/writing-workflows/lifecycle-handlers) can wait too. Without `wait_timeout_sec`, it waits for an hour at most, so that it does not keep a run from ending for days. A skipped handler does not change the status of the run.

### A Handler After a Stop {#a-handler-after-a-stop}

A stop of the run does not end a handler, but it ends its wait after one full round of checks, also in `init`, `abort`, and `exit`. So a stopped run does not go on for an hour. When a condition is not met, `on_wait_timeout` decides, and there is no further attempt. The error reads `when the run was stopped`:

```text
wait_for: hooks.slack.com was not available when the run was stopped: dial tcp: lookup hooks.slack.com: no such host
```

## What You See {#what-you-see}

In the web UI, the step reads **Running · Waiting for the internet** in the graph and in its panel, or names the service or the path, such as **Waiting for api.github.com**. The panel also shows the reason of the last check and how long the step has waited, so a mistake in an address, such as `api.githb.com`, does not look like a lost connection. Lists of runs and the header of a run show the wait once every step of the run that works waits.

### Log of the Step {#log}

The step writes a line to its standard error when a wait begins, when the reason changes, and when the wait ends:

```text
wait_for: waiting for /Volumes/nas/reports: does not exist
wait_for: /Volumes/nas/reports exists after 2m15s
```

### `dagu status` {#dagu-status}

[`dagu status`](/getting-started/cli#status) shows the condition and the reason behind the status of the step:

```text
[running, waiting for the internet: dial tcp: lookup cp.cloudflare.com: no such host]
```

### API and MCP {#api}

While a step waits, it has `waitingFor`: in `nodes` of the [run details](/web-ui/api#check-run-status), in `steps` of the MCP tool `dagu_read`, and in `steps` of `dagu status --format json`. A run in which every step that works waits has it too, in lists of runs and in the run details.

```json
"waitingFor": {
  "kind": "service",
  "target": "api.github.com",
  "reason": "dial tcp: lookup api.github.com: no such host",
  "since": "2026-12-04T06:16:54Z"
}
```

| Field | Meaning |
| --- | --- |
| `kind` | `internet`, `service`, or `file` |
| `target` | The host of a service, with the port when its URL has one, or the path of a file. Absent for `internet`. |
| `reason` | Why the last check failed, at most 200 characters. Secrets are masked. |
| `since` | When the wait began |

## What a Wait Costs {#what-a-wait-costs}

A waiting step checks its conditions every 5 seconds, from the host that runs it, and a check of the internet is one small request. Dagu writes the run status only when a wait begins, ends, or changes its reason. Conditions that are met at once cost one check for each attempt, so `defaults.wait_for: internet` sends one request for each attempt of each step.

## Which Steps Can Wait {#which-steps-can-wait}

Any step can wait, whatever runs in it, and any handler. A human task cannot. A `dag.run` step with `nodes` cannot either: put `wait_for` on the steps of the called DAG. `dagu dry` and [workflow tests](/writing-workflows/workflow-tests) do not wait.

## Errors {#errors}

A wrong value fails when the DAG loads, and one with a reference when the step starts. No error repeats a condition, since a URL can hold a token.

## Related Pages

- [Automatic Retries](/writing-workflows/durable-execution)
- [Step Defaults](/writing-workflows/step-defaults)
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers)
- [Wait](/step-types/wait)
- [Backfill](/writing-workflows/backfill#missed-slots)
