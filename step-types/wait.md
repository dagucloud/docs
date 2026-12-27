---
description: Pause a step for a duration, until a time of day, until a file appears or disappears, or until an HTTP endpoint returns the expected status.
---

# Wait

The wait actions block a step until a condition holds, then succeed. They replace `sleep` and hand-written polling loops in `run:` steps.

To start a whole DAG when a file arrives, use [Watched Folders](/writing-workflows/watched-folders) instead of a step that waits.

| Action | Waits for | Required field |
| --- | --- | --- |
| `wait.duration` | A fixed length of time | `duration` |
| `wait.until` | A timestamp or a time of day | `until` |
| `wait.file` | A path to exist, or to disappear | `path` |
| `wait.http` | An HTTP endpoint to return a status | `url` |

Durations use Go syntax: `500ms`, `30s`, `5m`, `1h30m`.

## Wait for a Duration

```yaml
working_dir: .

steps:
  - id: deploy
    run: ./deploy.sh

  - id: settle
    depends: deploy
    action: wait.duration
    with:
      duration: 30s
```

`settle` runs for 30 seconds and succeeds. The step writes nothing to stdout.

## Wait Until a Time

`until` is an RFC3339 timestamp or a time of day as `HH:MM[:SS]`.

```yaml
steps:
  - id: market_open
    action: wait.until
    with:
      until: "09:30"
      timezone: America/New_York
```

A time of day has no date, so Dagu takes the date from the run:

- **A scheduled run** uses the date of its scheduled time, `context.run.scheduled_at`. A retry keeps that date.
- **Any other run** uses the date on which the current attempt started.

`timezone` applies to both the time and the date. Without it, Dagu uses the server's [`tz`](/server-admin/reference).

A time that is already over never moves to the next day; add `offset: 24h` to wait for that time tomorrow. See [Past Deadlines](#past-deadlines) for what the step does instead.

### Shift the Deadline

`offset` moves the deadline earlier or later, so several steps can count back from one time:

```yaml
steps:
  - id: gate_3h
    action: wait.until
    with:
      until: "16:30"
      offset: -3h
      timezone: Europe/London

  - id: gate_1h
    depends: gate_3h
    action: wait.until
    with:
      until: "16:30"
      offset: -1h
      timezone: Europe/London
```

The step writes the exact deadline to stderr, for example `wait: deadline 2030-01-02T16:30:00Z (zone GMT, if_past fail)`.

### Past Deadlines

`if_past` decides what happens when the deadline, after `offset`, has already passed when the step starts:

```mermaid
flowchart LR
  S{"Deadline passed?"} -->|no| W["Wait, then succeed"]
  S -->|yes| P{"if_past"}
  P -->|"continue (default)<br/>window, inside window"| OK["Succeed now"]
  P -->|"fail<br/>window, window closed"| F["Fail"]
```

```yaml
steps:
  - id: start_window
    action: wait.until
    with:
      until: "11:30"
      if_past: window
      window: 1h
```

This step waits until 11:30, succeeds at once between 11:30 and 12:30, and fails after 12:30.

### Daylight Saving Time

When clocks change, a time of day can be missing or occur twice:

- **Missing**: on the night New York moves its clocks forward, there is no `02:30`. The step waits until 03:30 summer time.
- **Twice**: the step waits until the first one.

`offset` adds hours, not days. When the clocks change in between, `offset: 24h` gives a time that is an hour earlier or later.

## Wait for a File

`wait.file` waits until the path exists. `state: missing` waits until it is gone. A relative path resolves against the step working directory.

```yaml
steps:
  - id: wait_for_export
    action: wait.file
    with:
      path: /data/incoming/export.done
      poll_interval: 5s

  - id: wait_for_unlock
    action: wait.file
    with:
      path: /data/deploy.lock
      state: missing
```

The path can be a file or a directory.

## Wait for HTTP Readiness

`wait.http` sends a request every `poll_interval` until the response status equals `status`.

```yaml
steps:
  - id: wait_for_api
    action: wait.http
    with:
      url: https://api.example.com/health
      status: 204
      poll_interval: 3s
      request_timeout: 5s
```

- Connection errors, timeouts, failed certificate checks, and other statuses count as "not ready" and are retried.
- Redirects are not followed, so you can wait for a `3xx` status.
- After a non-matching poll, the step writes one stderr line with the error or the status received. It repeats the line only when the result changes. The URL and response text are not logged.

Send headers and a body for endpoints that need them:

```yaml
steps:
  - id: wait_for_index
    action: wait.http
    with:
      method: POST
      url: https://search.example.com/ready
      headers:
        Authorization: "Bearer ${env.SEARCH_TOKEN}"
        Content-Type: application/json
      body: '{"index":"customers"}'
```

Headers and body are sent as given. Use an `https://` URL when they carry credentials.

A server with a self-signed or private-CA certificate fails the certificate check on every poll. `skip_tls_verify: true` accepts any server certificate, including one from an attacker on the network path, so use it only on a network you trust.

## Limit the Wait

No wait action has its own overall timeout. Set `timeout_sec` on the step: when it elapses, or when the run is stopped, the wait ends with the normal timeout or abort result.

```yaml
steps:
  - id: wait_for_export
    action: wait.file
    timeout_sec: 3600
    with:
      path: /data/incoming/export.done
```

## Configuration

| Field | Action | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `duration` | `wait.duration` | Yes | | Time to wait. Greater than zero. |
| `until` | `wait.until` | Yes | | RFC3339 timestamp or `HH:MM[:SS]`. |
| `offset` | `wait.until` | No | None | Signed duration added to the deadline, such as `-3h`. |
| `timezone` | `wait.until` | No | Server `tz` | IANA zone for a time of day. Ignored for timestamps. |
| `if_past` | `wait.until` | No | `continue` | `continue`, `fail`, or `window`. |
| `window` | `wait.until` | With `if_past: window` | | How long after the deadline still counts as on time. |
| `path` | `wait.file` | Yes | | File or directory path. |
| `state` | `wait.file` | No | `exists` | `exists` or `missing`. |
| `url` | `wait.http` | Yes | | Absolute `http://` or `https://` URL. |
| `method` | `wait.http` | No | `GET` | HTTP method. |
| `status` | `wait.http` | No | `200` | Expected status code, 100 to 599. |
| `headers` | `wait.http` | No | None | Request headers. |
| `body` | `wait.http` | No | None | Request body. |
| `poll_interval` | `wait.file`, `wait.http` | No | `1s` | Time between checks. |
| `request_timeout` | `wait.http` | No | `10s` | Timeout for each request. |
| `skip_tls_verify` | `wait.http` | No | `false` | Accept any server certificate. |

## Value References

Every field except `skip_tls_verify` accepts [value references](/writing-workflows/template-variables) such as `${params.deadline}` or `${env.BASE_URL}/health`. Dagu fills them in when the step starts.

```yaml
params:
  - deadline: "2030-01-02T03:04:05Z"

steps:
  - id: wait_for_deadline
    action: wait.until
    with:
      until: ${params.deadline}
```

A literal value is checked when the DAG loads. A value with a reference is checked when the step starts, so a bad value fails the step. The error says when a reference had no value. Escape a literal `$` as `\$`.

## Errors

Validation rejects these values before the run starts (or at step start for values with references):

- `duration` that is empty, unparsable, or not greater than zero.
- `until` that is neither RFC3339 nor `HH:MM[:SS]`; a `timezone` that is not an IANA name; an `offset` that is not a duration.
- `if_past` other than `continue`, `fail`, or `window`; `window` without `if_past: window`, or missing with it.
- `offset`, `timezone`, `if_past`, or `window` on any action other than `wait.until`.
- `state` other than `exists` or `missing`; an empty `path`.
- `url` that is not an absolute `http://` or `https://` URL; `status` outside 100 to 599.

At run time, `wait.until` fails when the deadline has passed and `if_past` is `fail`, or `window` and the window has closed.
