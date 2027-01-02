---
description: Every Dagu config.yaml key with its DAGU_ environment variable, type, and default, grouped by section, plus environment-only variables and legacy names.
---

# Configuration Reference

This page lists every key of `config.yaml` with its environment variable, type, and default. How the file, variables, and flags combine is explained in [Configuration](/server-admin/configuration); the server settings are explained by task in [Server Configuration](/server-admin/server).

| Section | Covers |
| --- | --- |
| [Server](#server) | Listen address, base path, TLS, permissions, terminal, webhooks, cache |
| [Network Access](#network-access) | Host names, origins, client IPs |
| [Logging and Updates](#logging-and-updates) | Log format, access logs, update checks |
| [Execution](#execution) | Execution mode, shell, timezone, environment passed to steps, internet check |
| [UI](#ui) | Navigation bar, DAG list, log charset |
| [Authentication](#authentication) | Auth mode, builtin and basic auth, [OIDC](#oidc-auth), [proxy](#proxy-authentication) |
| [Paths](#paths) | Every directory and file location, DAG discovery |
| [Queues](#queues) | Global queues |
| [Scheduler](#scheduler) | Locks, zombie detection, failover, backfill, run retention |
| [Process Liveness and Shutdown](#process-liveness-and-shutdown) | Heartbeats, signal handling |
| [Coordinator](#coordinator), [Worker](#worker), [Peer Connections](#peer-connections) | Distributed execution |
| [Remote Nodes](#remote-nodes) | Other Dagu servers in the UI |
| [Audit, Events, and Monitoring](#event-store) | Audit log, event store, resource history, live updates |
| [Git Sync](#git-sync), [Tunnel](#tunnel) | Repository sync, Tailscale |
| [License and Dagu Console](#license-and-dagu-console) | License, Console reports, Remote MCP |
| [Secret Providers](#secret-providers) | Defaults for Vault, Kubernetes, AWS, GCP, Azure, Alibaba |
| [Browser](#browser), [Sandbox](#sandbox), [Agent Tools](#agent-tools), [AI](#ai), [Conversations](#conversations), [OpenCode](#opencode) | Browsers, sandboxes, models, and agents that steps use on this host |
| [Environment Variables](#environment-variables) | Variables outside `config.yaml`, legacy names |

## Configuration File {#configuration-file}

Dagu reads `config.yaml` from its config directory, `~/.config/dagu` or `$DAGU_HOME`, or from the file given with `--config`. See [File Locations](/server-admin/configuration#file-locations).

```yaml
# ~/.config/dagu/config.yaml
host: 0.0.0.0
port: 8080
auth:
  mode: builtin
paths:
  data_dir: /var/lib/dagu/data
queues:
  config:
    - name: batch
      max_concurrency: 2
```

How to read the tables:

- **Key** is the YAML path, such as `auth.mode` for `mode` under `auth:`. `[]` marks a list item.
- The variable below a key sets the same value, and wins over the file. A key without a variable is set in the file only.
- In defaults, `<config dir>` and `<data dir>` are the directories from [File Locations](/server-admin/configuration#file-locations), and `{data_dir}` is the value of `paths.data_dir`.
- A list variable takes comma-separated values, such as `DAGU_ALLOWED_HOSTS=a.example.com,b.example.com`.

`dagu config --values` prints the value and source of each setting that has a variable. `dagu schema config` prints the JSON schema of the file.

## Server

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `host`<br>`DAGU_HOST` | string | `127.0.0.1` | Bind address. Flag `--host`. |
| `port`<br>`DAGU_PORT` | int | `8080` | HTTP port. Flag `--port`. |
| `public_url`<br>`DAGU_PUBLIC_URL` | string | none | URL users open, used in generated links and host checks. |
| `base_path`<br>`DAGU_BASE_PATH` | string | none | Path prefix of every route, such as `/dagu`. See [Serve Under a Base Path](/server-admin/server#serve-under-a-base-path). |
| `api_base_path`<br>`DAGU_API_BASE_PATH` | string | `/api/v1` | API path inside `base_path`. |
| `headless`<br>`DAGU_HEADLESS` | bool | `false` | Serve the API without the UI. |
| `tls.cert_file`<br>`DAGU_CERT_FILE` | path | none | TLS certificate. With `tls.key_file`, the server serves HTTPS. |
| `tls.key_file`<br>`DAGU_KEY_FILE` | path | none | TLS private key. |
| `tls.ca_file` | path | none | CA certificate that `dagu connection` commands trust when they call this server over HTTPS. |
| `metrics`<br>`DAGU_SERVER_METRICS` | string | `private` | `private` requires credentials for `/api/v1/metrics`; `public` does not. |
| `cache`<br>`DAGU_CACHE` | string | `normal` | In-memory cache size: `low`, `normal`, or `high`. See [Cache](/server-admin/server#cache). |
| `permissions.write_dags` | bool | `true` | Allow creating, editing, and deleting DAGs. |
| `permissions.run_dags` | bool | `true` | Allow starting, retrying, stopping, and approving runs. |
| `a2a.enabled`<br>`DAGU_A2A_ENABLED` | bool | `false` | Serve published DAGs as A2A agents. Requires `public_url`. See [A2A](/ai/a2a/). |
| `a2a.max_wait`<br>`DAGU_A2A_MAX_WAIT` | duration | `30s` | Longest time an A2A `SendMessage` waits after its run is queued. It returns sooner when the run ends or waits for a person. |
| `terminal.enabled`<br>`DAGU_TERMINAL_ENABLED` | bool | `false` | Shell on the server's host for admins, with the rights of the OS user that runs Dagu. Requires builtin auth. The terminal of a [sandbox](/writing-workflows/sandbox/manage#sandbox-page) does not need it. |
| `terminal.max_sessions`<br>`DAGU_TERMINAL_MAX_SESSIONS` | int | `5` | Concurrent terminal sessions, those in sandboxes included. |
| `webhooks.max_payload_size`<br>`DAGU_WEBHOOKS_MAX_PAYLOAD_SIZE` | int | `1048576` | Largest webhook request body, in bytes. |

## Network Access

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `allowed_hosts`<br>`DAGU_ALLOWED_HOSTS` | list | none | Extra host names accepted where no login is needed. `.example.com` matches subdomains; `*` turns the check off. See [Allowed Host Names](/server-admin/server#allowed-host-names). |
| `cors_allowed_origins`<br>`DAGU_CORS_ALLOWED_ORIGINS` | list | none | Origins allowed to call the server from a browser. `*` allows any origin without credentials. |
| `ip_access.allowed_ips`<br>`DAGU_IP_ACCESS_ALLOWED_IPS` | list | none | Addresses and CIDR ranges allowed to reach the server. Empty allows all. |
| `ip_access.trusted_proxies`<br>`DAGU_IP_ACCESS_TRUSTED_PROXIES` | list | none | Proxies whose forwarded client IP and identity headers are trusted. When empty, proxy authentication trusts loopback only. |

## Logging and Updates

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `debug`<br>`DAGU_DEBUG` | bool | `false` | Debug logs, and request headers in access logs. |
| `log_format`<br>`DAGU_LOG_FORMAT` | string | `text` | `text` or `json`. |
| `access_log_mode`<br>`DAGU_ACCESS_LOG_MODE` | string | `none` | `all`, `non-public` (skips health, login, and setup), or `none`. See [HTTP Access Logs](/server-admin/logs#http-access-logs). |
| `check_updates`<br>`DAGU_CHECK_UPDATES` | bool | `true` | Check for new releases and notify admins in the UI. |
| `allow_web_upgrade`<br>`DAGU_ALLOW_WEB_UPGRADE` | bool | `true` | Let admins upgrade from the UI or MCP, for installer-managed services. The default is `false` in v2.32.1 and earlier. See [Upgrade From the UI](/server-admin/upgrade-from-ui). |

## Execution

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `default_execution_mode`<br>`DAGU_DEFAULT_EXECUTION_MODE` | string | `local` | `distributed` sends every DAG to workers unless it sets `worker_selector: local`. |
| `default_shell`<br>`DAGU_DEFAULT_SHELL` | string | `$SHELL`, else `sh` | Shell for command steps. On Windows: `pwsh`, `powershell`, `cmd`, then `$SHELL`. |
| `login_shell_path`<br>`DAGU_LOGIN_SHELL_PATH` | string | `auto` | Give launched runs the `PATH` of the user's login shell: `always`, `never`, or `auto` (when launchd or systemd started Dagu). |
| `tz`<br>`DAGU_TZ` | string | host time | IANA timezone for schedules and display, exported to steps as `TZ`. See [Timezone](/server-admin/server#timezone). |
| `env_passthrough`<br>`DAGU_ENV_PASSTHROUGH` | list | none | Extra variable names passed from Dagu's environment to steps. See [Host Variables](/writing-workflows/environment-variables#host-variables). |
| `env_passthrough_prefixes`<br>`DAGU_ENV_PASSTHROUGH_PREFIXES` | list | none | Extra variable prefixes passed to steps, such as `AWS_`. |
| `internet_check_urls`<br>`DAGU_INTERNET_CHECK_URLS` | list | `https://cp.cloudflare.com/generate_204`, `https://www.gstatic.com/generate_204` | Addresses that a step with [`wait_for: internet`](/writing-workflows/wait-for#the-internet) asks, in this order. One answer is enough. Each must start with `https://`. The host that executes the run uses its own. |
| `skip_examples`<br>`DAGU_SKIP_EXAMPLES` | bool | `false` | Do not create example DAGs and the default `base.yaml` on first start. |

The container runtime has no key: set `DAGU_CONTAINER_RUNTIME` and `DAGU_PODMAN_HOST` in the process environment. See [Environment Variables](#environment-variables).

## UI

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `ui.navbar_title`<br>`DAGU_UI_NAVBAR_TITLE` | string | `Dagu` | Navigation bar title. |
| `ui.navbar_color`<br>`DAGU_UI_NAVBAR_COLOR` | string | none | Navigation bar color, a CSS color. |
| `ui.log_encoding_charset`<br>`DAGU_UI_LOG_ENCODING_CHARSET` | string | system charset | Charset for log lines that are not UTF-8. See [Supported Log Encodings](#supported-log-encodings). |
| `ui.max_dashboard_page_limit`<br>`DAGU_UI_MAX_DASHBOARD_PAGE_LIMIT` | int | `100` | Items per dashboard page. |
| `ui.dags.sort_field`<br>`DAGU_UI_DAGS_SORT_FIELD` | string | `name` | Default sort of the DAG list: `name`, `nextRun`, `status`, or `lastRun`. |
| `ui.dags.sort_order`<br>`DAGU_UI_DAGS_SORT_ORDER` | string | `asc` | `asc` or `desc`. |

## Authentication

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `auth.mode`<br>`DAGU_AUTH_MODE` | string | `builtin` | `builtin`, `basic`, or `none`. See [Authentication](/server-admin/authentication/). |
| `auth.builtin.token.secret`<br>`DAGU_AUTH_TOKEN_SECRET` | string | generated | Session signing secret. When unset, Dagu generates one and keeps it in the data directory. |
| `auth.builtin.token.secret_file`<br>`DAGU_AUTH_TOKEN_SECRET_FILE` | path | none | File holding the signing secret. |
| `auth.builtin.token.ttl`<br>`DAGU_AUTH_TOKEN_TTL` | duration | `24h` | Session lifetime, at most `8760h`. |
| `auth.builtin.initial_admin.username`<br>`DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME` | string | none | Admin created at startup when no user exists. Needs the password too. |
| `auth.builtin.initial_admin.password`<br>`DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD` | string | none | Password of that admin, at least 8 characters. |
| `auth.builtin.initial_admin.password_file`<br>`DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD_FILE` | path | none | File holding that password. |
| `auth.builtin.service_accounts` | list | none | Service accounts that each start creates, changes, and deletes to match the list, each with the key in its `api_key_file`. No environment variable. See [Declare Accounts in the Configuration](/server-admin/authentication/service-accounts#declare-accounts-in-the-configuration). |
| `auth.basic.username`<br>`DAGU_AUTH_BASIC_USERNAME` | string | none | Username for `auth.mode: basic`. |
| `auth.basic.password`<br>`DAGU_AUTH_BASIC_PASSWORD` | string | none | Password for `auth.mode: basic`. |
| `auth.basic.password_file`<br>`DAGU_AUTH_BASIC_PASSWORD_FILE` | path | none | File holding the basic auth password. |

A `_file` key and its plain key cannot both be set. See [Secrets From Files](/server-admin/configuration#secrets-from-files).

### OIDC {#oidc-auth}

OIDC adds single sign-on to `auth.mode: builtin`. It turns on when `client_id`, `client_secret`, `client_url`, and `issuer` are all set. See [OIDC](/server-admin/authentication/oidc) and [OIDC Namespace Access](/server-admin/authentication/oidc-workspace-access).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `auth.oidc.client_id`<br>`DAGU_AUTH_OIDC_CLIENT_ID` | string | none | OAuth client ID. |
| `auth.oidc.client_secret`<br>`DAGU_AUTH_OIDC_CLIENT_SECRET` | string | none | OAuth client secret. |
| `auth.oidc.client_secret_file`<br>`DAGU_AUTH_OIDC_CLIENT_SECRET_FILE` | path | none | File holding the client secret. |
| `auth.oidc.client_url`<br>`DAGU_AUTH_OIDC_CLIENT_URL` | string | none | Base URL of this server, for the callback. |
| `auth.oidc.issuer`<br>`DAGU_AUTH_OIDC_ISSUER` | string | none | Issuer URL of the provider. |
| `auth.oidc.scopes`<br>`DAGU_AUTH_OIDC_SCOPES` | list | `openid`, `profile`, `email` | Scopes to request. |
| `auth.oidc.whitelist`<br>`DAGU_AUTH_OIDC_WHITELIST` | list | none | Email addresses allowed to sign in. |
| `auth.oidc.allowed_domains`<br>`DAGU_AUTH_OIDC_ALLOWED_DOMAINS` | list | none | Email domains allowed to sign in. |
| `auth.oidc.auto_signup`<br>`DAGU_AUTH_OIDC_AUTO_SIGNUP` | bool | `true` | Create a user at the first sign-in. |
| `auth.oidc.button_label`<br>`DAGU_AUTH_OIDC_BUTTON_LABEL` | string | `Login with SSO` | Sign-in button text. |
| `auth.oidc.role_mapping.default_role`<br>`DAGU_AUTH_OIDC_DEFAULT_ROLE` | string | `viewer` | Server-wide role when no mapping matches and `default_namespace_access` is `all`. |
| `auth.oidc.role_mapping.groups_claim`<br>`DAGU_AUTH_OIDC_GROUPS_CLAIM` | string | `groups` | Claim that holds group names. |
| `auth.oidc.role_mapping.group_mappings` | map | none | Group name to role. Set it in the file: any value of `DAGU_AUTH_OIDC_GROUP_MAPPINGS` stops startup. |
| `auth.oidc.role_mapping.namespace_mappings`<br>`DAGU_AUTH_OIDC_NAMESPACE_MAPPINGS` | map | none | Group name to a list of `namespace` and `role` grants. The variable takes a JSON object. `workspace_mappings` is read as this key until v3.1. |
| `auth.oidc.role_mapping.default_namespace_access`<br>`DAGU_AUTH_OIDC_DEFAULT_NAMESPACE_ACCESS` | string | `all` | Access of an unmatched user: `all` gives `default_role` server-wide, `none` no role in any namespace. Required with `namespace_mappings`. `default_workspace_access` is read as this key until v3.1; its `none` gives `viewer` in the default namespace, as in v2. |
| `auth.oidc.role_mapping.role_attribute_path`<br>`DAGU_AUTH_OIDC_ROLE_ATTRIBUTE_PATH` | string | none | jq expression that reads the role from the claims. |
| `auth.oidc.role_mapping.role_attribute_strict`<br>`DAGU_AUTH_OIDC_ROLE_ATTRIBUTE_STRICT` | bool | `false` | Deny sign-in when no mapping matches. |
| `auth.oidc.role_mapping.skip_org_role_sync`<br>`DAGU_AUTH_OIDC_SKIP_ORG_ROLE_SYNC` | bool | `false` | Set role and namespace access at the first sign-in only. |

### Proxy Authentication

Proxy authentication adds sign-in through an authenticating reverse proxy to `auth.mode: builtin`. See [Proxy Authentication](/server-admin/authentication/proxy).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `auth.proxy.enabled`<br>`DAGU_AUTH_PROXY_ENABLED` | bool | `false` | Turn on proxy sign-in. |
| `auth.proxy.source`<br>`DAGU_AUTH_PROXY_SOURCE` | string | none | Identity namespace, when several login systems send users. |
| `auth.proxy.button_label`<br>`DAGU_AUTH_PROXY_BUTTON_LABEL` | string | `Continue with SSO` | Sign-in option text. |
| `auth.proxy.headers.user`<br>`DAGU_AUTH_PROXY_HEADERS_USER` | string | none | Header with the stable user ID. Required when enabled. |
| `auth.proxy.headers.groups`<br>`DAGU_AUTH_PROXY_HEADERS_GROUPS` | string | none | Header with comma-separated groups. Required with mappings. |
| `auth.proxy.auto_signup`<br>`DAGU_AUTH_PROXY_AUTO_SIGNUP` | bool | `true` | Create a user at the first sign-in. |
| `auth.proxy.role_mapping.default_role`<br>`DAGU_AUTH_PROXY_DEFAULT_ROLE` | string | `viewer` | Server-wide role when no mapping matches and `default_namespace_access` is `all`. |
| `auth.proxy.role_mapping.group_mappings`<br>`DAGU_AUTH_PROXY_GROUP_MAPPINGS` | map | none | Group name to role. The variable takes a JSON object. |
| `auth.proxy.role_mapping.namespace_mappings`<br>`DAGU_AUTH_PROXY_NAMESPACE_MAPPINGS` | map | none | Group name to a list of `namespace` and `role` grants. The variable takes a JSON object. `workspace_mappings` is read as this key until v3.1. |
| `auth.proxy.role_mapping.default_namespace_access`<br>`DAGU_AUTH_PROXY_DEFAULT_NAMESPACE_ACCESS` | string | `none` | Access of an unmatched user: `all` gives `default_role` server-wide, `none` no role in any namespace. `default_workspace_access` is read as this key until v3.1; its `none` gives `viewer` in the default namespace, as in v2. |
| `auth.proxy.role_mapping.require_mapping`<br>`DAGU_AUTH_PROXY_REQUIRE_MAPPING` | bool | `false` | Deny sign-in when no mapping matches. |
| `auth.proxy.role_mapping.skip_org_role_sync`<br>`DAGU_AUTH_PROXY_SKIP_ORG_ROLE_SYNC` | bool | `false` | Keep the stored role and access on later sign-ins. |

### External Authorization

External authorization verifies a gateway's identity token and asks an AuthZEN policy decision point before each API, live-update, and MCP request, with `auth.mode: none`. Some requests skip the check; see [What the Hook Covers](/server-admin/authentication/external-authorization#what-the-hook-covers). The keys have no environment variables. See [External Authorization](/server-admin/authentication/external-authorization).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `auth.external.enabled` | bool | `false` | Turn the hook on. |
| `auth.external.token.header` | string | none | Header that carries the identity token. Required when enabled. |
| `auth.external.token.issuer` | string | none | Required `iss` claim. Required when enabled. |
| `auth.external.token.audience` | string | none | Required `aud` value. Required when enabled. |
| `auth.external.token.max_age` | duration | `60s` | Oldest token accepted, from its `iat` claim. |
| `auth.external.token.public_keys_file` | path | none | PEM or JWKS file of Ed25519 or P-256 keys. Required when enabled. |
| `auth.external.authzen.base_url` | string | none | PDP base URL. Required when enabled. |
| `auth.external.authzen.timeout` | duration | `2s` | Time limit of each PDP request. |
| `auth.external.authzen.cache_ttl` | duration | `0` | How long to keep a decision. `0` keeps none. |
| `auth.external.authzen.token_file` | path | none | File holding a bearer token for the PDP. |

## Paths

A relative path is resolved against the directory Dagu starts in. See [Paths](/server-admin/configuration#paths) for which paths follow `paths.data_dir`.

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `paths.dags_dir`<br>`DAGU_DAGS_DIR` | path | `<config dir>/dags` | DAG files of the default namespace. Flag `--dags`. |
| `paths.namespaces_dir`<br>`DAGU_NAMESPACES_DIR` | path | `<config dir>/namespaces` | DAG directories of the other [namespaces](/web-ui/namespaces), one per namespace. Flag `--namespaces-dir`. |
| `paths.alt_dags_dir`<br>`DAGU_ALT_DAGS_DIR` | path | none | The [library](/web-ui/namespaces#library): DAGs that every namespace can call, not listed or scheduled. |
| `paths.a2a_dir`<br>`DAGU_A2A_DIR` | path | `{dags_dir}/a2a` | The default namespace's [A2A publishing files](/ai/a2a/reference#namespaces). Other namespaces keep theirs in `a2a` in their DAG directory. Must differ from `dags_dir` and `alt_dags_dir`. |
| `paths.wiki_dir`<br>`DAGU_WIKI_DIR` | path | `{dags_dir}/wiki` | The default namespace's Wiki pages. See [Wiki Directory](/server-admin/configuration#wiki-directory). |
| `paths.docs_dir`<br>`DAGU_DOCS_DIR` | path | none | Deprecated name of `paths.wiki_dir`. |
| `paths.base_config`<br>`DAGU_BASE_CONFIG` | path | `<config dir>/base.yaml` | The default namespace's [base configuration](/server-admin/base-config). |
| `paths.calendars_dir`<br>`DAGU_CALENDARS_DIR` | path | `<config dir>/calendars` | [Business calendars](/writing-workflows/business-calendars). |
| `paths.executable`<br>`DAGU_EXECUTABLE` | path | this binary | Binary that runs DAGs. |
| `paths.log_dir`<br>`DAGU_LOG_DIR` | path | each namespace's state directory | Run logs. When set, each namespace's are in `namespaces/<name>/` under it, and those of the library DAGs it runs in `namespaces/<name>.library/`. |
| `paths.admin_logs_dir`<br>`DAGU_ADMIN_LOG_DIR` | path | `<data dir>/logs/admin` | Audit logs. |
| `paths.event_store_dir`<br>`DAGU_EVENT_STORE_DIR` | path | `<data dir>/logs/admin/events` | Where v2 kept its event store. Read only by the [upgrade from v2](/server-admin/upgrade-to-v3). |
| `paths.data_dir`<br>`DAGU_DATA_DIR` | path | `<data dir>/data` | Runtime data: the list of namespaces, each namespace's state in `namespaces/<name>/`, and server-wide state. The paths below default under it. |
| `paths.artifact_dir`<br>`DAGU_ARTIFACT_DIR` | path | each namespace's state directory | Run artifacts. When set, each namespace's are in `namespaces/<name>/` under it, and those of the library DAGs it runs in `namespaces/<name>.library/`. |
| `paths.dag_runs_dir`<br>`DAGU_DAG_RUNS_DIR` | path | each namespace's state directory | Run history. When set, each namespace's is in `namespaces/<name>/` under it, and that of the library DAGs it runs in `namespaces/<name>.library/`. |
| `paths.dag_run_work_dir`<br>`DAGU_DAG_RUN_WORK_DIR` | path | each namespace's state directory | Per-run working directories. When set, each namespace's are in `namespaces/<name>/` under it, and those of the library DAGs it runs in `namespaces/<name>.library/`. |
| `paths.dag_state_dir`<br>`DAGU_DAG_STATE_DIR` | path | `{data_dir}/dag-state` | Where v2 kept [persistent state](/writing-workflows/persistent-state). Read only by the upgrade from v2. |
| `paths.queue_dir`<br>`DAGU_QUEUE_DIR` | path | `{data_dir}/queue` | Where v2 kept queued runs. Read only by the upgrade from v2. |
| `paths.proc_dir`<br>`DAGU_PROC_DIR` | path | `{data_dir}/proc` | Where v2 kept heartbeats of running runs. Read only by the upgrade from v2. |
| `paths.suspend_flags_dir`<br>`DAGU_SUSPEND_FLAGS_DIR` | path | `{data_dir}/suspend` | Where v2 kept suspended DAGs. Read only by the upgrade from v2. |
| `paths.service_registry_dir`<br>`DAGU_SERVICE_REGISTRY_DIR` | path | `{data_dir}/service-registry` | Coordinator and worker registry. |
| `paths.tools_dir`<br>`DAGU_TOOLS_DIR` | path | `{data_dir}/tools` | Managed tool cache. |
| `paths.users_dir`<br>`DAGU_USERS_DIR` | path | `{data_dir}/users` | Builtin auth users. |
| `paths.workspaces_dir`<br>`DAGU_WORKSPACES_DIR` | path | `{data_dir}/workspaces` | Where v2 kept workspaces. Read only by the upgrade from v2. |
| `paths.contexts_dir`<br>`DAGU_CONTEXTS_DIR` | path | `{data_dir}/contexts` | CLI contexts. |
| `paths.api_keys_dir` | path | `{data_dir}/apikeys` | API keys. |
| `paths.webhooks_dir` | path | `{data_dir}/webhooks` | Where v2 kept webhooks. Read only by the upgrade from v2. |
| `paths.remote_nodes_dir` | path | `{data_dir}/remote-nodes` | Remote nodes added in the UI. |
| `paths.views_dir` | path | `{data_dir}/views` | Where v2 kept saved views. Read only by the upgrade from v2. |

### DAG Discovery

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `dag_discovery.recursive`<br>`DAGU_DAG_DISCOVERY_RECURSIVE` | bool | `false` | Load DAGs from subdirectories. See [DAGs in Subdirectories](/server-admin/configuration#recursive-dag-discovery). |
| `dag_discovery.symlinks`<br>`DAGU_DAG_DISCOVERY_SYMLINKS` | bool | `false` | Include file symlinks. Discovery never follows one out of a namespace's DAG directory or the library. |
| `dag_discovery.skip_directories`<br>`DAGU_DAG_DISCOVERY_SKIP_DIRECTORIES` | list | none | Top-level directories that recursive discovery skips. |

## Queues

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `queues.enabled`<br>`DAGU_QUEUE_ENABLED` | bool | `true` | Queue system. Required for catch-up runs and `dag.enqueue`. |
| `queues.config[].name` | string | none | Queue name that DAGs set in `queue:`. |
| `queues.config[].max_concurrency` | int | `1` | Runs of the queue that execute at once. |

Runs that wait in a queue of `config.yaml` are kept in `{data_dir}/server/queues`, and those of any other queue in its namespace's state directory. See [Queues](/server-admin/queues).

## Scheduler

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `scheduler.port`<br>`DAGU_SCHEDULER_PORT` | int | `8090` | Health check port. |
| `scheduler.lock_stale_threshold`<br>`DAGU_SCHEDULER_LOCK_STALE_THRESHOLD` | duration | `30s` | Age after which another scheduler may take the leader lock. |
| `scheduler.lock_retry_interval`<br>`DAGU_SCHEDULER_LOCK_RETRY_INTERVAL` | duration | `5s` | How often a standby scheduler tries the lock. |
| `scheduler.failover_recovery_window`<br>`DAGU_SCHEDULER_FAILOVER_RECOVERY_WINDOW` | duration | `2m` | How far back a new leader replays missed schedule slots. `0` turns it off. Requires queues. |
| `scheduler.zombie_detection_interval`<br>`DAGU_SCHEDULER_ZOMBIE_DETECTION_INTERVAL` | duration | `45s` | How often runs with stale heartbeats are checked. `0` turns off the scheduler's check. |
| `scheduler.failure_threshold`<br>`DAGU_SCHEDULER_FAILURE_THRESHOLD` | int | `3` | Stale checks in a row before a run counts as dead. |
| `scheduler.retry_failure_window`<br>`DAGU_SCHEDULER_RETRY_FAILURE_WINDOW` | duration | `24h` | How far back failed runs are scanned for automatic retry, by the run's original date. `0` turns scanning off. |
| `scheduler.wake_hold`<br>`DAGU_SCHEDULER_WAKE_HOLD` | duration | `0` | Longest hold of ticks after the host wakes from sleep. See [Wait After the Host Wakes From Sleep](/writing-workflows/scheduling#wake-hold). |
| `scheduler.backfill_max_slots`<br>`DAGU_SCHEDULER_BACKFILL_MAX_SLOTS` | int | `10000` | Most slots one backfill may cover. |
| `dag_runs.retention_days`<br>`DAGU_DAG_RUNS_RETENTION_DAYS` | int | `0` | Least days a finished run is kept by a DAG that keeps days of runs, including a DAG that no longer runs. The scheduler removes older runs every 24 hours. `0` turns it off. See [Limit the History of the Whole Server](/server-admin/delete-old-runs#server-wide-retention). |

## Process Liveness and Shutdown

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `proc.heartbeat_interval`<br>`DAGU_PROC_HEARTBEAT_INTERVAL` | duration | `5s` | How often a running run writes its heartbeat. |
| `proc.stale_threshold`<br>`DAGU_PROC_STALE_THRESHOLD` | duration | `90s` | Heartbeat age after which a run counts as stale. |
| `signal_handling.drain_timeout`<br>`DAGU_SIGNAL_DRAIN_TIMEOUT` | duration | `0` | How long a stopping process waits for its runs to finish. See [Shutdown](/server-admin/server#graceful-shutdown). |
| `signal_handling.enable_propagation`<br>`DAGU_SIGNAL_PROPAGATION` | bool | `false` | Forward `SIGINT` and `SIGTERM` to the runs the process started. |

## Coordinator

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `coordinator.enabled`<br>`DAGU_COORDINATOR_ENABLED` | bool | `true` | `false` keeps `start-all` from running a coordinator and other processes from calling one. |
| `coordinator.host`<br>`DAGU_COORDINATOR_HOST` | string | `127.0.0.1` | gRPC bind address. Flag `--coordinator.host`. |
| `coordinator.port`<br>`DAGU_COORDINATOR_PORT` | int | `50055` | gRPC port. Flag `--coordinator.port`. |
| `coordinator.advertise`<br>`DAGU_COORDINATOR_ADVERTISE` | string | hostname | Address workers use to reach it. Flag `--coordinator.advertise`. |
| `coordinator.health_port`<br>`DAGU_COORDINATOR_HEALTH_PORT` | int | `8091` | Health check port. `0` turns it off. |
| `coordinator.worker_wait_timeout`<br>`DAGU_COORDINATOR_WORKER_WAIT_TIMEOUT` | duration | `2m` | How long a run waits, shown as queued, for a matching worker before it fails. `0` fails at once. An enqueued or scheduled run waits without a limit, and so does a run that [resumes after a person acted](/writing-workflows/human-in-the-loop#no-worker). |
| `coordinator.require_token`<br>`DAGU_COORDINATOR_REQUIRE_TOKEN` | bool | `false` | Reject calls without the peer token or an eligible client certificate. |
| `coordinator.require_tls`<br>`DAGU_COORDINATOR_REQUIRE_TLS` | bool | `false` | Refuse plaintext calls, except health checks, when serving built-in TLS. |

See [Distributed Execution](/server-admin/distributed/) and [Transport Security](/server-admin/distributed/transport-security).

## Worker

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `worker.id`<br>`DAGU_WORKER_ID` | string | `hostname@PID` | Worker ID. |
| `worker.coordinators`<br>`DAGU_WORKER_COORDINATORS` | list | none | Coordinator addresses, `host:port`. Required for `dagu worker`. |
| `worker.invite`<br>`DAGU_WORKER_INVITE` | string | none | Invite from `dagu worker invite` to join over built-in TLS. |
| `worker.labels`<br>`DAGU_WORKER_LABELS` | string, list, or map | none | Labels that `worker_selector` matches, such as `gpu=true,region=eu`. |
| `worker.max_active_runs`<br>`DAGU_WORKER_MAX_ACTIVE_RUNS` | int | `100` | Runs the worker executes at once. |
| `worker.health_port`<br>`DAGU_WORKER_HEALTH_PORT` | int | `8092` | Health check port. `0` turns it off. |
| `worker.shutdown_timeout`<br>`DAGU_WORKER_SHUTDOWN_TIMEOUT` | duration | `60s` | How long a stopping worker waits for its runs to stop before it cancels them. `0` waits without a limit. |
| `worker.postgres_pool.max_open_conns`<br>`DAGU_WORKER_POSTGRES_POOL_MAX_OPEN_CONNS` | int | `25` | PostgreSQL connections the worker's steps share. |
| `worker.postgres_pool.max_idle_conns`<br>`DAGU_WORKER_POSTGRES_POOL_MAX_IDLE_CONNS` | int | `5` | Idle PostgreSQL connections kept. |
| `worker.postgres_pool.conn_max_lifetime`<br>`DAGU_WORKER_POSTGRES_POOL_CONN_MAX_LIFETIME` | int | `300` | Connection lifetime, in seconds. |
| `worker.postgres_pool.conn_max_idle_time`<br>`DAGU_WORKER_POSTGRES_POOL_CONN_MAX_IDLE_TIME` | int | `60` | Idle time before a connection closes, in seconds. |

## Peer Connections

Peer settings secure calls between the coordinator, workers, and the processes that dispatch runs.

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `peer.insecure`<br>`DAGU_PEER_INSECURE` | bool | unset | `true` uses plaintext, `false` TLS only. Unset uses TLS when peer TLS files are set or the coordinator's CA is known, else plaintext. |
| `peer.cert_file`<br>`DAGU_PEER_CERT_FILE` | path | none | TLS certificate. |
| `peer.key_file`<br>`DAGU_PEER_KEY_FILE` | path | none | TLS private key. |
| `peer.client_ca_file`<br>`DAGU_PEER_CLIENT_CA_FILE` | path | none | CA that verifies the other side, for mutual TLS. |
| `peer.ca_cert_file`<br>`DAGU_PEER_CA_CERT_FILE` | path | none | Built-in TLS CA. On a coordinator it signs peer certificates; elsewhere it verifies the coordinator. |
| `peer.ca_key_file`<br>`DAGU_PEER_CA_KEY_FILE` | path | none | Private key of `ca_cert_file`, read by a coordinator only. |
| `peer.skip_tls_verify`<br>`DAGU_PEER_SKIP_TLS_VERIFY` | bool | `false` | Skip certificate verification. |
| `peer.token`<br>`DAGU_PEER_TOKEN` | string | generated | Shared token peers send. When empty, peers use the one the coordinator generates in `{data_dir}/coordinator/peer-token`. |
| `peer.max_retries` | int | `3` | Retries of a call to a coordinator; `50` when dispatching runs. |
| `peer.retry_interval` | duration | `1s` | Wait between retries. |

## Remote Nodes

Remote nodes are other Dagu servers that this UI can switch to. See [Remote Nodes](/server-admin/remote-nodes).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `remote_nodes[].name` | string | none | Name shown in the node selector. |
| `remote_nodes[].description` | string | none | Description. |
| `remote_nodes[].api_base_url` | string | none | API URL of the node, such as `https://prod.example.com/api/v1`. |
| `remote_nodes[].auth_type` | string | `none` | `none`, `basic`, or `token`. |
| `remote_nodes[].basic_auth_username` | string | none | Username for `basic`. |
| `remote_nodes[].basic_auth_password` | string | none | Password for `basic`. |
| `remote_nodes[].basic_auth_password_file` | path | none | File holding that password. |
| `remote_nodes[].auth_token` | string | none | API token for `token`. |
| `remote_nodes[].auth_token_file` | path | none | File holding that token. |
| `remote_nodes[].skip_tls_verify` | bool | `false` | Skip certificate verification. |
| `remote_nodes[].timeout` | int | `0` | Timeout in seconds stored with the node. Requests the UI forwards use 30 seconds. |

## Audit, Events, and Monitoring {#event-store}

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `audit.enabled`<br>`DAGU_AUDIT_ENABLED` | bool | `true` | Audit log. Requires a license with audit logs. See [Audit Logging](/server-admin/server#audit-logging). |
| `audit.retention_days`<br>`DAGU_AUDIT_RETENTION_DAYS` | int | `7` | Days of audit files kept. `0` keeps all. |
| `event_store.enabled`<br>`DAGU_EVENT_STORE_ENABLED` | bool | `true` | Event store behind the Events page and Dagu Console run reports. |
| `event_store.retention_days`<br>`DAGU_EVENT_STORE_RETENTION_DAYS` | int | `1` | Days of events kept. `0` keeps all. |
| `monitoring.retention`<br>`DAGU_MONITORING_RETENTION` | duration | `24h` | Resource history kept for System Status. |
| `monitoring.interval`<br>`DAGU_MONITORING_INTERVAL` | duration | `5s` | Resource sampling interval. |
| `sse.max_clients`<br>`DAGU_SSE_MAX_CLIENTS` | int | `1000` | Concurrent live-update connections. |
| `sse.max_topics_per_connection`<br>`DAGU_SSE_MAX_TOPICS_PER_CONNECTION` | int | `20` | Topics one connection may follow. |
| `sse.heartbeat_interval`<br>`DAGU_SSE_HEARTBEAT_INTERVAL` | duration | `10s` | Keep-alive interval. |
| `sse.write_buffer_size`<br>`DAGU_SSE_WRITE_BUFFER_SIZE` | int | `65536` | Write buffer per connection, in bytes. |
| `sse.slow_client_timeout`<br>`DAGU_SSE_SLOW_CLIENT_TIMEOUT` | duration | `30s` | Time before a client that does not read is disconnected. |

## Git Sync

These keys set the Git Sync of the default namespace. The other namespaces set theirs on the **Files** page. See [Git Sync](/server-admin/git-sync).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `git_sync.enabled`<br>`DAGU_GITSYNC_ENABLED` | bool | `false` | Turn Git Sync on. |
| `git_sync.repository`<br>`DAGU_GITSYNC_REPOSITORY` | string | none | `github.com/org/repo`; an `https://`, `http://`, `ssh://`, `git://`, or `file://` URL; an SSH address such as `git@host:org/repo.git` or `deploy@host:org/repo.git`; or a path on the server. |
| `git_sync.branch`<br>`DAGU_GITSYNC_BRANCH` | string | `main` | Branch to pull from and push to. |
| `git_sync.path`<br>`DAGU_GITSYNC_PATH` | string | repository root | Subdirectory that holds the Dagu files. |
| `git_sync.inventory_path`<br>`DAGU_GITSYNC_INVENTORY_PATH` | string | none | JSON file of node inventories, from the repository root, applied on each pull. See [Node Inventories](/server-admin/git-sync#node-inventories). |
| `git_sync.push_enabled`<br>`DAGU_GITSYNC_PUSH_ENABLED` | bool | `true` | Publish edits to the repository. `false` makes the server [read-only](/server-admin/git-sync#read-only-servers). |
| `git_sync.auth.type`<br>`DAGU_GITSYNC_AUTH_TYPE` | string | `token` | `token` or `ssh`. |
| `git_sync.auth.token`<br>`DAGU_GITSYNC_AUTH_TOKEN` | string | none | Access token for HTTPS. |
| `git_sync.auth.token_file`<br>`DAGU_GITSYNC_AUTH_TOKEN_FILE` | path | none | File holding the token. |
| `git_sync.auth.ssh_key_path`<br>`DAGU_GITSYNC_AUTH_SSH_KEY_PATH` | path | none | SSH private key, or the `.pub` file of a key in ssh-agent. |
| `git_sync.auth.ssh_passphrase`<br>`DAGU_GITSYNC_AUTH_SSH_PASSPHRASE` | string | none | SSH key passphrase. Not needed for a key in [ssh-agent](/server-admin/git-sync#ssh-agent). |
| `git_sync.auth.ssh_passphrase_file`<br>`DAGU_GITSYNC_AUTH_SSH_PASSPHRASE_FILE` | path | none | File holding the passphrase. |
| `git_sync.auto_sync.enabled`<br>`DAGU_GITSYNC_AUTOSYNC_ENABLED` | bool | `false` | Pull in the background while the server runs. |
| `git_sync.auto_sync.on_startup`<br>`DAGU_GITSYNC_AUTOSYNC_ON_STARTUP` | bool | `true` | With `auto_sync.enabled`, pull when the server starts. |
| `git_sync.auto_sync.interval`<br>`DAGU_GITSYNC_AUTOSYNC_INTERVAL` | int | `300` | Seconds between background pulls. `0` pulls only at startup. |
| `git_sync.commit.author_name`<br>`DAGU_GITSYNC_COMMIT_AUTHOR_NAME` | string | `Dagu` | Author of published commits. |
| `git_sync.commit.author_email`<br>`DAGU_GITSYNC_COMMIT_AUTHOR_EMAIL` | string | `dagu@localhost` | Author email of published commits. |

## Tunnel

Read by `dagu server` only: `dagu start-all` does not start the tunnel. See [Tunnel (Tailscale)](/server-admin/tunnel). For the access settings, see [Limit Access Through the Tunnel](/server-admin/tunnel#limit-access).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `tunnel.enabled`<br>`DAGU_TUNNEL_ENABLED` | bool | `false` | Serve through Tailscale. Flag `--tunnel`. |
| `tunnel.tailscale.auth_key`<br>`DAGU_TUNNEL_TAILSCALE_AUTH_KEY` | string | none | Tailscale auth key. |
| `tunnel.tailscale.hostname`<br>`DAGU_TUNNEL_TAILSCALE_HOSTNAME` | string | `dagu` | Machine name in the tailnet. |
| `tunnel.tailscale.funnel`<br>`DAGU_TUNNEL_TAILSCALE_FUNNEL` | bool | `false` | Expose to the internet with Funnel. |
| `tunnel.tailscale.https`<br>`DAGU_TUNNEL_TAILSCALE_HTTPS` | bool | `false` | HTTPS inside the tailnet. |
| `tunnel.tailscale.state_dir`<br>`DAGU_TUNNEL_TAILSCALE_STATE_DIR` | path | `{data_dir}/tailscale` | Tailscale state. |
| `tunnel.allow_terminal`<br>`DAGU_TUNNEL_ALLOW_TERMINAL` | bool | `false` | Let an administrator open a shell on the server's host through the tunnel. Needs `terminal.enabled` too. |
| `tunnel.allowed_ips`<br>`DAGU_TUNNEL_ALLOWED_IPS` | list | none | Addresses and CIDR ranges that may connect through the tunnel. Empty: `ip_access.allowed_ips` applies. |
| `tunnel.rate_limiting.enabled`<br>`DAGU_TUNNEL_RATE_LIMITING_ENABLED` | bool | `false` | Limit the failed sign-ins of each client of the tunnel. Needs `auth.mode: builtin`. |
| `tunnel.rate_limiting.login_attempts`<br>`DAGU_TUNNEL_RATE_LIMITING_LOGIN_ATTEMPTS` | int | `5` | Failed sign-ins that block a client. |
| `tunnel.rate_limiting.window_seconds`<br>`DAGU_TUNNEL_RATE_LIMITING_WINDOW_SECONDS` | int | `300` | Seconds over which failures count. |
| `tunnel.rate_limiting.block_duration_seconds`<br>`DAGU_TUNNEL_RATE_LIMITING_BLOCK_DURATION_SECONDS` | int | `900` | Seconds a client stays blocked, at least. |

## License and Dagu Console

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `license.key`<br>`DAGU_LICENSE_KEY` | string | none | Server key or license key from Dagu Console. See [Self-Host License](/overview/self-host-license). |
| `license.cloud_url`<br>`DAGU_LICENSE_CLOUD_URL` | string | `https://console.dagu.sh` | License service URL. |
| `license.server_name`<br>`DAGU_LICENSE_SERVER_NAME` | string | hostname | Name this server reports to Dagu Console. |
| `cloud.report`<br>`DAGU_CLOUD_REPORT` | string | unset | What the server reports: `off`, `health`, `runs`, or `errors`. Unset leaves the choice to admins in the UI. See [Monitoring](/overview/console-monitoring). |
| `cloud.audit`<br>`DAGU_CLOUD_AUDIT` | string | `off` | Audit entries sent to Dagu Console: `off`, `changes`, or `all`. See [Audit Logs in Dagu Console](/overview/console-audit-logs). |
| `cloud.audit_drain_timeout`<br>`DAGU_CLOUD_AUDIT_DRAIN_TIMEOUT` | duration | `25s` | Time a stopping server spends sending remaining audit entries. `0` stops at once; other values are at least `5s`. |
| `cloud.remote_access`<br>`DAGU_CLOUD_REMOTE_ACCESS` | string | unset | Highest role of Dagu Cloud users on this server: `off`, `viewer`, `operator`, or `developer`. Unset leaves the choice to the UI. See [Remote MCP](/overview/cloud-remote-access). |
| `cloud.remote_approvals`<br>`DAGU_CLOUD_REMOTE_APPROVALS` | bool | unset | Whether those users may approve, reject, or push back waiting steps, release held steps, and set the status of a step. |
| `cloud.run_key`<br>`DAGU_CLOUD_RUN_KEY` | string | none | Run key (`drk_...`) that makes top-level CLI runs report as job runs. See [Job Runs](/overview/console-job-runs). |

## Secret Providers

Defaults for [secret providers](/writing-workflows/secrets). A DAG's `secrets:` entry can override them.

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `secrets.vault.address`<br>`DAGU_SECRETS_VAULT_ADDRESS` | string | none | Vault address. |
| `secrets.vault.token`<br>`DAGU_SECRETS_VAULT_TOKEN` | string | none | Vault token. |
| `secrets.vault.token_file`<br>`DAGU_SECRETS_VAULT_TOKEN_FILE` | path | none | File holding the Vault token. |
| `secrets.vault.ca_cert`<br>`DAGU_SECRETS_VAULT_CA_CERT` | path | none | CA that verifies a private Vault endpoint. |
| `secrets.vault.client_cert`<br>`DAGU_SECRETS_VAULT_CLIENT_CERT` | path | none | Client certificate for Vault mutual TLS. |
| `secrets.vault.client_key`<br>`DAGU_SECRETS_VAULT_CLIENT_KEY` | path | none | Key of that certificate. |
| `secrets.kubernetes.namespace`<br>`DAGU_SECRETS_KUBERNETES_NAMESPACE` | string | none | Kubernetes namespace. |
| `secrets.kubernetes.kubeconfig`<br>`DAGU_SECRETS_KUBERNETES_KUBECONFIG` | path | none | Kubeconfig file. |
| `secrets.kubernetes.context`<br>`DAGU_SECRETS_KUBERNETES_CONTEXT` | string | none | Kubeconfig context. |
| `secrets.aws.region`<br>`DAGU_SECRETS_AWS_REGION` | string | none | AWS Secrets Manager region. |
| `secrets.gcp.project_id`<br>`DAGU_SECRETS_GCP_PROJECT_ID` | string | none | Google Cloud project. |
| `secrets.gcp.location`<br>`DAGU_SECRETS_GCP_LOCATION` | string | none | Location for regional secrets. |
| `secrets.azure.vault_url`<br>`DAGU_SECRETS_AZURE_VAULT_URL` | string | none | Azure Key Vault URL. |
| `secrets.alibaba.region`<br>`DAGU_SECRETS_ALIBABA_REGION` | string | none | Alibaba Cloud KMS region. |
| `secrets.alibaba.endpoint`<br>`DAGU_SECRETS_ALIBABA_ENDPOINT` | string | none | KMS gateway host name, without `https://`. |
| `secrets.alibaba.ca_file`<br>`DAGU_SECRETS_ALIBABA_CA_FILE` | path | none | CA of a dedicated KMS gateway. |

## Browser

Settings for every browser that [browser steps](/step-types/browser) start on this host.

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `browser.sandbox`<br>`DAGU_BROWSER_SANDBOX` | bool | `true` | Chromium sandbox. Set `false` only where it cannot start; see [Requirements](/step-types/browser-reference#chrome-sandbox). |
| `browser.max_open`<br>`DAGU_BROWSER_MAX_OPEN` | int | `0` | Most browsers open at once; `0` means no limit. See [Limiting Open Browsers](/step-types/browser-reference#limiting-open-browsers). |
| `browser.slots_dir`<br>`DAGU_BROWSER_SLOTS_DIR` | path | `<user cache dir>/dagu/browser-slots` | Where browsers are counted toward `max_open`. Processes sharing it share the limit. |
| `browser.write_gate`<br>`DAGU_BROWSER_WRITE_GATE` | string | `off` | Least strict [write gate](/step-types/browser#write-gate): `off`, `record`, `ask`, or `rehearse`. |
| `browser.write_policy`<br>`DAGU_BROWSER_WRITE_POLICY` | path | none | [Write policy](/step-types/browser-reference#write-policy) file. |
| `browser.guard_client_certificates`<br>`DAGU_BROWSER_GUARD_CLIENT_CERTIFICATES` | bool | `true` with client certificates | Keep the browser from prompting for a client certificate. |
| `browser.client_certificates[].hosts` | list | none | Hosts the certificate is presented to: a name, `*.example.com`, or `*`. |
| `browser.client_certificates[].pfx_file` | path | none | PKCS#12 file with certificate and key. |
| `browser.client_certificates[].cert_file` | path | none | PEM certificate and chain, with `key_file`. |
| `browser.client_certificates[].key_file` | path | none | Unencrypted PEM key. |
| `browser.client_certificates[].ca_file` | path | none | Extra CAs trusted for these hosts. |
| `browser.client_certificates[].passphrase` | string | none | Passphrase of `pfx_file`. |
| `browser.client_certificates[].passphrase_file` | path | none | File holding that passphrase. |
| `browser.trusted_cas[].hosts` | list | none | Hosts the CA is trusted for: a name, `*.example.com`, or `*`. |
| `browser.trusted_cas[].ca_file` | path | none | PEM file of CAs or self-signed server certificates. |

### Browser Certificate Trust

`browser.trusted_cas` adds private CAs for named sites, on each machine that runs browsers. Trust is only added: the system CAs and every `client_certificates[].ca_file` stay trusted. Hosts listed in `trusted_cas` always go through Dagu's certificate proxy. For an HTTPS upstream proxy with a private CA, add an entry for the proxy's host name. See [Trusted Certificate Authorities](/step-types/browser-reference#trusted-certificate-authorities).

`browser.guard_client_certificates` keeps Chrome from asking the user to pick a client certificate. Dagu checks each other HTTPS site once with its own TLS handshake:

- A site that uses TLS 1.3, asks for no client certificate, and has a publicly trusted certificate keeps Chrome's own connection.
- Other sites go through Dagu's proxy, which presents no client certificate.
- Under TLS 1.3 a certificate request is encrypted, so a site that asks Chrome but did not ask during the check can still reach Chrome's certificate prompt.

The guard also trusts the `client_certificates[].ca_file` CAs for other hosts. Use `trusted_cas` to limit a CA to named hosts.

## Sandbox

Settings of the [sandboxes](/writing-workflows/sandbox/) (beta) on this host. Each host has its own, also the host of each worker. The **Sandboxes** page sets all but `deny_network` for each host, without a restart. A variable or this file wins over the page. A size is a whole number with `MiB` or `GiB`. See [CPU, Memory, and Disk](/writing-workflows/sandbox/resources#host).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `sandbox.max_memory`<br>`DAGU_SANDBOX_MAX_MEMORY` | size | half of the host's memory, rounded to the nearest GiB, at least `512MiB` | Memory of all sandboxes that run at once, as the sum of their `memory`. |
| `sandbox.max_cpus`<br>`DAGU_SANDBOX_MAX_CPUS` | int | no limit | CPUs of all sandboxes that run at once, as the sum of their `cpus`. `0` means no limit. |
| `sandbox.max_disk`<br>`DAGU_SANDBOX_MAX_DISK` | size | `60GiB` | Space for all images, downloaded agent CLIs, and sandboxes together. |
| `sandbox.keep_unused`<br>`DAGU_SANDBOX_KEEP_UNUSED` | duration | never | Delete a named sandbox that no step and no shell used for this long, such as `30d`. `0` means never. |
| `sandbox.default_image`<br>`DAGU_SANDBOX_DEFAULT_IMAGE` | string | `node:26` | Image of a new sandbox whose workflow sets no `image`. |
| `sandbox.default_cpus`<br>`DAGU_SANDBOX_DEFAULT_CPUS` | int | `2` | CPUs of a new sandbox whose workflow sets no `cpus`, never more than `max_cpus`. |
| `sandbox.default_memory`<br>`DAGU_SANDBOX_DEFAULT_MEMORY` | size | `4GiB` | Memory of a new sandbox whose workflow sets no `memory`, never more than `max_memory`. |
| `sandbox.default_disk`<br>`DAGU_SANDBOX_DEFAULT_DISK` | size | `20GiB` | Disk of a new sandbox whose workflow sets no `disk`. |
| `sandbox.deny_network`<br>`DAGU_SANDBOX_DENY_NETWORK` | list | none | Destinations that no sandbox reaches. See [Destinations That No Sandbox Reaches](/writing-workflows/sandbox/manage#deny-network). |

## Agent Tools

File only: setting `DAGU_AGENT_TOOLS` stops startup, and so does an unknown key in the block. See [Tool Calling](/features/chat/tool-calling#configuration).

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `agent_tools.max_tools` | int | `64` | Most tools in a step's catalog. A larger catalog fails the step. |
| `agent_tools.tool_result_max_bytes` | int | `524288` | Largest tool result sent to the model. `0` means no limit. |

## AI

The model lists of [model connections](/features/connections/models), and whether model steps must use one. File only: no environment variable sets the block. A wrong type or a value out of range stops startup, and an unknown key in the block is logged as a warning and ignored.

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `ai.models_refresh_hours` | int | `24` | Age of a model list after which a reader starts a new read in the background, `0` to `720`. `0` reads a list only on a create, a change, or a Reload. |
| `ai.models_timeout_sec` | int | `20` | Time limit of one model list read, `1` to `300`. A value above `20` can make `dagu connection test` exceed its 30-second timeout. |
| `ai.require_connections` | bool | `false` | Fail a `chat.completion` step on provider keys, and a `harness.run` attempt on a CLI's own sign-in, with `connection_required`. See [Require Connections](/features/connections/models#require-connections). |

## Conversations

The conversations of [chat steps](/writing-workflows/chat-steps#where-conversations-are-stored). On distributed workers, the coordinator's host applies it.

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `conversations.max_size`<br>`DAGU_CONVERSATIONS_MAX_SIZE` | int | `268435456` | Largest size of the files of one agent conversation, in bytes (256 MiB). A turn that would pass it keeps nothing and fails. Must be above `0`. |

## OpenCode

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `opencode.executable`<br>`DAGU_OPENCODE_EXECUTABLE` | string | `opencode` | OpenCode binary for the managed service. |
| `opencode.env_passthrough`<br>`DAGU_OPENCODE_ENV_PASSTHROUGH` | list | none | Variable names passed to the OpenCode service. See [Service Setup](/step-types/harness/opencode#service-setup). |

## Environment Variables

Every variable in the tables above has the `DAGU_` prefix and a fixed name. Names that are not listed are ignored: `DAGU_PATHS_DAGS_DIR` does nothing. Dagu's own credential variables never reach steps.

These variables have no `config.yaml` key:

| Variable | Description |
| --- | --- |
| `DAGU_HOME` | Application home for config, DAGs, and data. Flag `--dagu-home`. See [`DAGU_HOME`](/server-admin/configuration#dagu-home). |
| `DAGU_LICENSE` | License token, inline. Checked before `DAGU_LICENSE_KEY` and `license.key`. |
| `DAGU_LICENSE_FILE` | Offline license file. |
| `DAGU_ENCRYPTION_KEY` | Key that encrypts stored secrets. When unset, Dagu uses `{data_dir}/auth/encryption_key`, created when first needed. |
| `DAGU_CONTAINER_RUNTIME` | `docker` (default) or `podman`, for `container:`, `docker.run`, and containerized harness steps. |
| `DAGU_PODMAN_HOST` | Podman API socket. Default `unix:///run/podman/podman.sock`. |

`DAGU_CONTAINER_RUNTIME` and `DAGU_PODMAN_HOST` are read from the Dagu process environment. A DAG's or step's `env:` cannot change them.

### Legacy Names

Old names still load. The current name wins when both are set.

| Legacy variable | Use instead |
| --- | --- |
| `DAGU_DAGS` | `DAGU_DAGS_DIR` |
| `DAGU_TUNNEL` | `DAGU_TUNNEL_ENABLED` |
| `DAGU_NAVBAR_COLOR`, `DAGU__ADMIN_NAVBAR_COLOR` | `DAGU_UI_NAVBAR_COLOR` |
| `DAGU_NAVBAR_TITLE`, `DAGU__ADMIN_NAVBAR_TITLE` | `DAGU_UI_NAVBAR_TITLE` |
| `DAGU_LOG_ENCODING_CHARSET` | `DAGU_UI_LOG_ENCODING_CHARSET` |
| `DAGU_MAX_DASHBOARD_PAGE_LIMIT` | `DAGU_UI_MAX_DASHBOARD_PAGE_LIMIT` |
| `DAGU__ADMIN_HOST`, `DAGU__ADMIN_PORT` | `DAGU_HOST`, `DAGU_PORT` |
| `DAGU__DATA` | `DAGU_DATA_DIR` |
| `DAGU__SUSPEND_FLAGS_DIR` | `DAGU_SUSPEND_FLAGS_DIR` |
| `DAGU__ADMIN_LOGS_DIR` | `DAGU_ADMIN_LOG_DIR` |
| `DAGU__EVENT_STORE_DIR` | `DAGU_EVENT_STORE_DIR` |
| `DAGU_DOCS_DIR` | `DAGU_WIKI_DIR` |
| `DAGU_API_BASE_URL` | `DAGU_API_BASE_PATH` |
| `DAGU_LATEST_STATUS_TODAY` | none; deprecated |
| `DAGU_SCHEDULER_HEARTBEAT_INTERVAL` | `DAGU_PROC_HEARTBEAT_INTERVAL` |
| `DAGU_SCHEDULER_STALE_THRESHOLD` | `DAGU_PROC_STALE_THRESHOLD` |

| Legacy key | Use instead |
| --- | --- |
| `dags`, `dags_dir`, `executable`, `log_dir`, `artifact_dir`, `data_dir`, `suspend_flags_dir`, `admin_logs_dir`, `event_store_dir`, `base_config` | The same key under `paths.` |
| `navbar_color`, `navbar_title`, `log_encoding_charset`, `max_dashboard_page_limit` | The same key under `ui.` |
| `permission_write_dags`, `permission_run_dags` | `permissions.write_dags`, `permissions.run_dags` |
| `api_base_url` | `api_base_path` |
| `latest_status_today` | none; deprecated |
| `queues.config[].max_active_runs` | `queues.config[].max_concurrency`; the old key wins when both are set |
| `scheduler.heartbeat_interval`, `scheduler.stale_threshold` | `proc.heartbeat_interval`, `proc.stale_threshold`; `proc.*` wins |
| `proc.heartbeat_sync_interval`, `scheduler.heartbeat_sync_interval` | none; accepted and ignored |

## Supported Log Encodings

`ui.log_encoding_charset` accepts these names, in any case, with `_` or `-`. An unknown name leaves lines as they are. See [Log Encoding](/server-admin/server#log-encoding) for how lines are decoded.

| Script | Names (aliases) |
| --- | --- |
| Unicode | `utf-8`; `utf-16` (follows a byte-order mark, else little-endian), `utf-16le`, `utf-16be` |
| Japanese | `shift_jis` (`sjis`, `ms-kanji`), `euc-jp`, `iso-2022-jp` |
| Chinese | `gbk` (`gb2312`, `cp936`), `gb18030`, `hz-gb-2312`, `big5` |
| Korean | `euc-kr` (`korean`) |
| ISO-8859 | `iso-8859-1` to `iso-8859-10`, `iso-8859-13` to `iso-8859-16` (`latin1` to `latin10`, `cyrillic`, `arabic`, `greek`, `hebrew`) |
| Windows | `windows-1250` to `windows-1258` (`cp1250` to `cp1258`; `ansi` is `windows-1252`) |
| DOS | `ibm437`, `ibm850`, `ibm852`, `ibm855`, `ibm858`, `ibm860`, `ibm862`, `ibm863`, `ibm865`, `ibm866` (`cp437` and so on) |
| Other | `koi8-r`, `koi8-u`, `macintosh` (`macroman`) |
