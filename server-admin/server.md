---
description: Configure the Dagu web server, including listen address, public URL, reverse-proxy path, network checks, permissions, timezone, UI, terminal, and audit logs.
---

# Server Configuration

These settings control the web server that `dagu server` and `dagu start-all` run: where it listens, how a reverse proxy reaches it, which requests it accepts, and the admin features of the UI.

How `config.yaml`, `DAGU_*` variables, and flags combine is explained in [Configuration](/server-admin/configuration). Every key with its variable and default is in the [Configuration Reference](/server-admin/reference).

## Minimal Example

A server reachable from other machines at `https://dagu.example.com` through a reverse proxy that terminates TLS:

```yaml
host: 0.0.0.0
port: 8080
public_url: https://dagu.example.com
tz: Europe/Berlin

auth:
  mode: builtin

ip_access:
  trusted_proxies: [10.0.0.5]   # the reverse proxy
```

## Listen Address and Port

| Key | Variable | Flag | Default |
| --- | --- | --- | --- |
| `host` | `DAGU_HOST` | `--host`, `-s` | `127.0.0.1` |
| `port` | `DAGU_PORT` | `--port`, `-p` | `8080` |

The default accepts connections from the same machine only. Set `host: 0.0.0.0` to accept them from other machines, as a container requires.

To serve HTTPS from Dagu itself, set `tls.cert_file` and `tls.key_file`. See [TLS/HTTPS](/server-admin/authentication/tls).

## Public URL

`public_url` (`DAGU_PUBLIC_URL`) is the address users open in a browser, such as `https://dagu.example.com`. Dagu uses it to:

- build links in notifications, incidents, and public webhook URLs
- accept that host name in the [host name check](#allowed-host-names)
- treat requests from that origin as same-origin in the [origin check](#cross-origin-browser-access)

Set it whenever users reach Dagu through a different name or port than `host` and `port`.

## Serve Under a Base Path

To serve Dagu at a path such as `https://example.com/dagu/`, set `base_path`:

```yaml
base_path: /dagu
public_url: https://example.com/dagu
```

Every route moves under the base path: the UI at `/dagu/`, the REST API at `/dagu/api/v1`, and MCP at `/dagu/mcp`. The reverse proxy must forward the path unchanged, so `proxy_pass` has no trailing path:

```nginx
location /dagu/ {
    proxy_pass http://127.0.0.1:8080;          # keeps the /dagu prefix
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;    # drops what the client sent
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;    # web terminal
    proxy_set_header Connection "upgrade";
}
```

`/dagu/mcp` needs a location of its own, with a longer read timeout and no buffering. See [Run Behind a Reverse Proxy](/mcp/architecture#reverse-proxy).

Live updates use server-sent events. Dagu sends `X-Accel-Buffering: no`, so nginx does not buffer them.

`api_base_path` (default `/api/v1`) changes the API path inside the base path. Leave it at the default unless a client requires another path.

## Restrict Network Access {#restrict-network-access}

Three network checks run before sign-in. Use them together with [authentication](#authentication). A request stops at the first check it fails:

```mermaid
flowchart LR
    R["Request"] --> N["Network checks<br/>IP, host name, origin"] --> U["User checks<br/>sign-in, role, permissions"] --> UI["UI and API"]

    style N stroke:#f59e0b,stroke-width:1.6px
    style U stroke:#3b82f6,stroke-width:1.6px
    style UI stroke:#22c55e,stroke-width:1.6px
```

| Check | Key | Rejects with |
| --- | --- | --- |
| Client IP address | `ip_access.allowed_ips` | `403 access denied` |
| `Host` header | `allowed_hosts` | `400 host "<name>" is not allowed; add it to allowed_hosts or set public_url` |
| Browser `Origin` header | `cors_allowed_origins` | `403 cross-origin request denied` |

### IP Access Allowlist

`ip_access.allowed_ips` limits the server to clients at the listed addresses. It covers every route: UI, API, health, metrics, webhooks, live updates, terminal, and MCP. An empty list, the default, allows every address.

```yaml
ip_access:
  allowed_ips:          # DAGU_IP_ACCESS_ALLOWED_IPS
    - 203.0.113.10
    - 10.0.0.0/8
    - 2001:db8:1234::/48
```

Clients of the [Tailscale tunnel](/server-admin/tunnel#limit-access) are checked too. If `tunnel.allowed_ips` is set, that list replaces this one for them.

#### Behind a Reverse Proxy {#trusted-proxies}

Behind a proxy, every connection comes from the address of the proxy. List the proxy in `trusted_proxies`, so that Dagu checks the client address that the proxy sends in `X-Forwarded-For` or `X-Real-IP`:

```yaml
ip_access:
  allowed_ips:
    - 203.0.113.10
  trusted_proxies:      # DAGU_IP_ACCESS_TRUSTED_PROXIES
    - 10.0.0.5
```

Dagu believes these headers on every request from an address in `trusted_proxies`. A client that can write them can claim an allowed address, so set up the list and the proxies as follows:

- **List only proxies.** Use a range only if every address in it belongs to a proxy. A client with a listed address can claim any other address.
- **Drop what the client sent.** The proxy that clients connect to must set `X-Forwarded-For` to the client address and discard the value that the client sent. In nginx, use `proxy_set_header X-Forwarded-For $remote_addr;`. A proxy that does not set the header can pass on the one from the client.
- **List every proxy in a chain.** Each proxy after the first must append the address that it received the request from to `X-Forwarded-For`. Dagu takes the last address in the header that is not in `trusted_proxies`.
- **`X-Real-IP` instead:** a proxy that sends the client address only in `X-Real-IP` must set that header itself. It must also remove `X-Forwarded-For`, because Dagu reads that header first.

With `allowed_ips` set, the address that Dagu checks depends on who sends the request:

| Request | What Dagu checks |
| --- | --- |
| From an address in `trusted_proxies`, with a client address in the header | That client address. If it is not a valid address, Dagu refuses the request. |
| From an address in `trusted_proxies`, with neither header | The address of the proxy. If `allowed_ips` includes it, every client of the proxy is admitted. |
| From any other address | The address that connects. Dagu ignores the headers. |

**A proxy on the same host** connects from `127.0.0.1`. Unless it is in `trusted_proxies`, `allowed_ips: [127.0.0.1]` admits every client of that proxy. To check those clients, list `127.0.0.1` in `trusted_proxies`, and have the proxy set the header as described above. Any program on that host can then claim any address.

`trusted_proxies` also affects:

- **The [limit on failed sign-ins](/server-admin/authentication/builtin) and the audit log.** They use the same client address. For them, a proxy on the same host is trusted even when it is not listed.
- **[Proxy authentication](/server-admin/authentication/proxy#trusted-proxy-addresses).** The list decides which proxies may send identity headers.

### Allowed Host Names

The host name check blocks DNS rebinding, where a web page points its own domain at Dagu so the browser treats Dagu as the page's own site. It checks the `Host` header of:

- every request when `auth.mode: none`
- the first-admin setup endpoint, `/api/v1/auth/setup`, in every mode

These names always pass:

- IP addresses and single-label names, such as `localhost` or `dagu`
- names under `localhost`, `local`, `internal`, `test`, `example`, `invalid`, `alt`, `home.arpa`, and `service.arpa`, such as `dagu.dagu.svc.cluster.local`
- the `host` setting, the `public_url` host, and the machine's hostname
- the name of a connected [Tailscale tunnel](/server-admin/tunnel)

List any other name in `allowed_hosts` (`DAGU_ALLOWED_HOSTS`):

```yaml
allowed_hosts:
  - dagu.example.com
  - .corp.example.com   # the domain and all its subdomains
```

Matching ignores case and port. Behind a reverse proxy, Dagu checks the `Host` header the proxy sends; with `proxy_set_header Host $host`, that is the public name.

`"*"` accepts every name and turns the check off, with a warning at startup. Any website can then reach first-admin setup on a fresh install through a visitor's browser, and, with `auth.mode: none`, run workflows. Use it only when no browser can reach Dagu.

### Cross-Origin Browser Access

Browser requests from another origin are refused. Same-origin UI requests, and clients that send no `Origin` header, such as the CLI and `curl`, are not affected.

To let another web application call Dagu with the user's credentials, list its origin:

```yaml
cors_allowed_origins:         # DAGU_CORS_ALLOWED_ORIGINS
  - https://app.example.com
  - https://*.tools.example.com
```

- An entry is `scheme://host[:port]`. `*` in the host matches subdomains.
- `"*"` alone allows every origin without credentials and logs a warning. With `auth.mode: none`, any website can then run workflows through a visitor's browser.
- The first-admin setup endpoint never accepts cross-origin requests.

## Authentication {#authentication}

`auth.mode` (`DAGU_AUTH_MODE`) selects how users sign in. A server with no `auth.mode` uses `builtin` and shows the setup page, where the first visitor creates the admin account.

| Mode | Use it for | Page |
| --- | --- | --- |
| `builtin` | Users, roles, API keys, and SSO | [Builtin Auth (RBAC)](/server-admin/authentication/builtin) |
| `builtin` with `auth.oidc` | Sign-in through an OpenID Connect provider | [OIDC](/server-admin/authentication/oidc) |
| `builtin` with `auth.proxy` | Sign-in through an authenticating reverse proxy | [Proxy Authentication](/server-admin/authentication/proxy) |
| `basic` | One shared username and password | [Basic Auth](/server-admin/authentication/basic) |
| `none` | A local machine with no other users | [Authentication](/server-admin/authentication/) |

To create the admin at startup instead of on the setup page, set `auth.builtin.initial_admin.username` and `auth.builtin.initial_admin.password`. Passwords and secrets can come from files; see [Secrets From Files](/server-admin/configuration#secrets-from-files).

## Permissions

Two server-wide switches turn off editing and running for everyone, whatever their role:

```yaml
permissions:
  write_dags: false   # no creating, editing, renaming, or deleting DAGs
  run_dags: true      # starting, retrying, stopping, and approving runs
```

Both default to `true` and have no environment variable. When a switch is off, the UI hides the matching controls and the API answers `403 Permission denied`. Notification channels that run a command need both switches on.

Roles from builtin auth apply on top of these switches. See [Roles](/server-admin/authentication/#roles).

## Timezone

`tz` (`DAGU_TZ`) sets the timezone for schedules and for times shown in the UI. It takes an IANA name:

```yaml
tz: Europe/Berlin
```

Every step gets the same timezone in the variable `TZ`, in place of any `TZ` in Dagu's own environment.

Without `tz`, Dagu uses the host's local time, and steps get only a `TZ` that is already in Dagu's environment. On Linux and macOS, the local time is UTC when `TZ` is unset and `/etc/localtime` is missing.

To set a zone for one schedule only, use [`CRON_TZ`](/writing-workflows/scheduling#timezone-support).

### Hosts Without Timezone Data

Dagu has its own timezone data, but most programs that steps start use the data of the host. If the host lacks the zone, these programs run in UTC. To check, run `TZ=Europe/Berlin date` on the host. It must print `CET` or `CEST`, not `UTC` or `Europe`.

On such a host, remove `tz`, or unset `TZ` for the programs that need the default of the host:

```yaml
steps:
  - id: restart_service
    run: env -u TZ /usr/local/bin/restart-service
```

`TZ: ""` in the `env` of a DAG does not help, because most programs treat an empty `TZ` as UTC.

## UI {#web-ui}

| Key | Variable | Default | Effect |
| --- | --- | --- | --- |
| `ui.navbar_title` | `DAGU_UI_NAVBAR_TITLE` | `Dagu` | Title in the navigation bar |
| `ui.navbar_color` | `DAGU_UI_NAVBAR_COLOR` | none | Navigation bar color, such as `#b91c1c` for production |
| `ui.dags.sort_field` | `DAGU_UI_DAGS_SORT_FIELD` | `name` | Default sort of the Workflows list: `name`, `nextRun`, `status`, or `lastRun` |
| `ui.dags.sort_order` | `DAGU_UI_DAGS_SORT_ORDER` | `asc` | `asc` or `desc` |
| `ui.max_dashboard_page_limit` | `DAGU_UI_MAX_DASHBOARD_PAGE_LIMIT` | `100` | Most items the dashboard requests per page |
| `headless` | `DAGU_HEADLESS` | `false` | Serve the API without the UI |

A distinct title and color per environment help users tell servers apart:

```yaml
ui:
  navbar_title: Production
  navbar_color: "#b91c1c"
```

### Log Encoding

`ui.log_encoding_charset` (`DAGU_UI_LOG_ENCODING_CHARSET`) is the charset the UI and API use for log lines that are not valid UTF-8, such as output from `cmd.exe` or Windows programs that write in the system code page.

```yaml
ui:
  log_encoding_charset: shift_jis
```

- Each line is decoded on its own: a valid UTF-8 line is shown as is, and only the other lines use the charset. A log that mixes both reads correctly.
- `utf-16`, `iso-2022-jp`, and `hz-gb-2312` are decoded for the whole log, because their lines cannot be judged one at a time.
- Without the key, the default comes from the system: the ANSI code page on Windows, such as `shift_jis` on Japanese Windows, and the `LC_ALL` or `LANG` charset on Linux and macOS, falling back to `utf-8`.
- Log downloads return the file unchanged.

See [Supported Log Encodings](/server-admin/reference#supported-log-encodings) for every accepted name.

## Terminal

The web terminal opens a shell on the server host in the browser. It is off by default.

```yaml
terminal:
  enabled: true      # DAGU_TERMINAL_ENABLED
  max_sessions: 5    # DAGU_TERMINAL_MAX_SESSIONS
```

- It requires `auth.mode: builtin` and is open to the admin role only.
- The shell runs as the Dagu process user, so terminal access equals shell access to the host.
- The shell is `default_shell`, else `$SHELL`, else `/bin/sh`.
- A session beyond `max_sessions` is refused with `429`, and a session requested during shutdown with `503`.
- Sessions are recorded in the [audit log](#audit-logging).

Behind nginx, forward the WebSocket upgrade headers, as in the [base path example](#serve-under-a-base-path).

## Audit Logging

The audit log records who did what: sign-ins, changes to users, API keys, webhooks, DAGs, secrets, namespaces, remote nodes, Git Sync, Wiki pages, notifications and incidents, MCP and agent actions, and the start and end of terminal sessions, without what was typed. Managers and admins read it on the **Audit Logs** tab of **Events** in the UI. See [Events and Audit Logs](/web-ui/events#audit-logs). It requires a [self-host license](/overview/self-host-license) that includes audit logs.

```yaml
audit:
  enabled: true        # DAGU_AUDIT_ENABLED, default true
  retention_days: 90   # DAGU_AUDIT_RETENTION_DAYS, default 7
```

- Entries are daily JSON Lines files at `{paths.admin_logs_dir}/audit/YYYY-MM-DD.jsonl`. Keep that directory on persistent storage.
- A cleaner runs at startup and every 24 hours. It keeps today plus `retention_days` previous days, by UTC date. `0` keeps every file.
- Secret values from Dagu's own store, and GitHub, AWS, and Slack token formats, are masked in every entry when it is written. Values from external providers such as Vault are not.
- To forward entries to a SIEM, tail the files with a log shipper such as Fluent Bit.

To keep a copy off the server, set `cloud.audit` to send entries to Dagu Console. See [Audit Logs in Dagu Console](/overview/console-audit-logs).

## Event Store

The event store keeps the status changes of every run for the **Events** page and `/api/v1/event-logs`. It is on by default. To read them in the UI, see [Events and Audit Logs](/web-ui/events).

```yaml
event_store:
  enabled: true        # DAGU_EVENT_STORE_ENABLED
  retention_days: 3    # DAGU_EVENT_STORE_RETENTION_DAYS, default 1; 0 keeps all
```

Each namespace keeps its events in `<paths.data_dir>/namespaces/<name>/state/events/`. Put `paths.data_dir` on persistent storage to keep the history across restarts.

## Webhook Payload Limits

`webhooks.max_payload_size` (`DAGU_WEBHOOKS_MAX_PAYLOAD_SIZE`) caps the body of a webhook trigger request, checked before authentication. The default is `1048576` bytes (1 MiB).

```yaml
webhooks:
  max_payload_size: 2097152
```

The same limit applies to the payload passed to the run. Steps get it as `WEBHOOK_PAYLOAD` and as a file named by `WEBHOOK_PAYLOAD_FILE`; a payload too large for one variable comes only as the file. See [Payload Handling](/server-admin/authentication/webhooks#payload-handling).

## Cache

`cache` (`DAGU_CACHE`) sets how many parsed DAGs, run statuses, and credentials the server keeps in memory:

| Preset | DAGs (12 h) | Run statuses (1 h) | Users, API keys, webhooks (15 min) | Event store |
| --- | --- | --- | --- | --- |
| `low` | 500 | 1,000 | 100 each | 8 MiB |
| `normal` (default) | 1,000 | 2,000 | 500 each | 16 MiB |
| `high` | 5,000 | 5,000 | 1,000 each | 32 MiB |

Times in parentheses are how long an entry stays cached. An unknown value uses `normal` and logs a warning. Watch `dagu_cache_entries_total` to size it; see [Cache Metrics](/server-admin/prometheus-metrics#cache-metrics).

## Shutdown {#graceful-shutdown}

`dagu start-all`, `dagu server`, `dagu scheduler`, and `dagu worker` shut down on `SIGTERM` or `SIGINT`. By default, the first three then exit, and the runs that they started keep going unless the service manager ends them. Two settings change what happens to those runs:

```mermaid
flowchart LR
    S[SIGTERM<br/>or SIGINT] --> D{drain_timeout?}
    D -- set --> W[Start no new runs,<br/>wait for running ones]
    D -- 0 --> P
    W --> P{enable_propagation?}
    P -- true --> F[Signal remaining runs,<br/>wait for cleanup, exit]
    P -- false --> X[Exit, remaining<br/>runs keep going]
```

```yaml
# config.yaml
signal_handling:
  drain_timeout: 5m          # DAGU_SIGNAL_DRAIN_TIMEOUT
  enable_propagation: true   # DAGU_SIGNAL_PROPAGATION
```

- **`drain_timeout`** (default `0`, no wait) lets runs finish before Dagu stops. Set it in containers, where stopping the container ends every run inside it.
- **`enable_propagation`** (default `false`) stops the remaining runs cleanly. Each run stops its steps within its [cleanup time](/writing-workflows/execution-control#cleanup-timeout), runs its `abort` and `exit` handlers, and records its final status. Runs that start after the signal arrives are not included.

**`dagu worker` always stops its runs** in this clean way, once `drain_timeout` has passed. It waits up to `worker.shutdown_timeout` (default `60s`) for them to end, then cancels them.

While Dagu waits, a repeated `SIGTERM` is ignored, because container runtimes and service managers can send it more than once. A second `SIGINT`, such as pressing Ctrl+C again, exits immediately.

```text
level=INFO msg="Waiting for running DAG processes to finish" processes=1 timeout=5m0s
level=INFO msg="Running DAG processes finished"
```

When the timeout passes first, Dagu logs `DAG processes still running after the drain timeout`.

Give the service manager more time than the drain plus the slowest cleanup: raise `TimeoutStopSec` in a systemd unit, or `stop_grace_period` in Docker Compose. `docker stop` waits only 10 seconds by default.

## Logs and Metrics

- `debug`, `log_format`, and `access_log_mode` control application and HTTP access logs. See [Logs](/server-admin/logs).
- `metrics` (`DAGU_SERVER_METRICS`) is `private` by default, so `/api/v1/metrics` requires credentials. See [Prometheus Metrics](/server-admin/prometheus-metrics).

## Hardening Checklist

Before other people or networks can reach the server:

- **Sign-in.** Use `auth.mode: builtin`, with OIDC or proxy authentication for SSO.
- **HTTPS.** Terminate TLS at a reverse proxy, or set `tls.cert_file` and `tls.key_file`.
- **Network checks.** Set `public_url`, list extra names in `allowed_hosts`, and limit `ip_access.allowed_ips` where clients are known.
- **Metrics.** Keep `metrics: private`.
- **Write access.** Set `permissions.write_dags: false` on servers where DAGs change only through Git Sync or deployment.
- **Terminal.** Keep `terminal.enabled: false` unless admins need a shell on the server's host. A terminal in a [sandbox](/writing-workflows/sandbox/manage#sandbox-page) does not need it.
- **Workers.** Secure coordinator and worker traffic with TLS. See [Transport Security](/server-admin/distributed/transport-security).
- **Step privileges.** Treat a mounted Docker socket, a root container, or a host bind mount as administrative access to the host.

## Related

- [Configuration](/server-admin/configuration): config files, variables, and paths
- [Configuration Reference](/server-admin/reference): every key and variable
- [Authentication](/server-admin/authentication/): sign-in modes and roles
- [Observability](/server-admin/observability): server health, logs, and alerts
- [Remote Nodes](/server-admin/remote-nodes): manage several servers from one UI
