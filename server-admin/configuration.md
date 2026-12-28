---
description: How Dagu reads its settings from config.yaml, DAGU_ environment variables, and flags, where it keeps its files, and how to check what is in effect.
---

# Configuration

A Dagu process takes its settings from four sources: built-in defaults, `config.yaml`, `DAGU_*` environment variables, and command-line flags. Each source overrides the ones before it. This page explains how the sources combine and where Dagu keeps its files.

Every key is listed in the [Configuration Reference](/server-admin/reference). Defaults shared by the workflows of a [namespace](/web-ui/namespaces), such as `env` and failure handlers, go in its `base.yaml`; see [Base Configuration](/server-admin/base-config).

```mermaid
flowchart LR
    D["1. Built-in<br/>defaults"] --> C["2. config.yaml"] --> E["3. DAGU_*<br/>variables"] --> F["4. Command-line<br/>flags"]

    style D stroke:#94a3b8,stroke-width:1.6px
    style C stroke:#3b82f6,stroke-width:1.6px
    style E stroke:#f59e0b,stroke-width:1.6px
    style F stroke:#22c55e,stroke-width:1.6px
```

## Minimal Example

```yaml
# /etc/dagu/config.yaml
host: 0.0.0.0
port: 8080
public_url: https://dagu.example.com

auth:
  mode: builtin

paths:
  dags_dir: /opt/dagu/dags
  data_dir: /var/lib/dagu/data
  log_dir: /var/log/dagu
```

```bash
dagu start-all --config /etc/dagu/config.yaml
```

Dagu reads `config.yaml` once when a process starts. Restart the process after you edit it. Keys are `snake_case`; a file with legacy `camelCase` keys, such as `basePath`, stops startup with a message that names the new key.

## What Goes Where

| Setting | Put it in |
| --- | --- |
| Listen address, authentication, paths, queues, scheduler, coordinator, workers | `config.yaml` |
| One value that differs per host or container, or a secret | A `DAGU_*` environment variable |
| A value for one command invocation | A command-line flag |
| `env`, handlers, SMTP, timeouts, and other defaults inherited by every DAG of a namespace | [`base.yaml`](/server-admin/base-config) |
| Steps and settings of one workflow | The DAG file |

`base.yaml` accepts DAG fields only. A server key such as `paths` or `auth` in `base.yaml` is an unknown field, and every DAG then fails to load.

## Which Value Wins {#precedence}

A flag wins over a variable, and a variable wins over the file:

```bash
# config.yaml contains: port: 7000
export DAGU_PORT=8080
dagu start-all --port 9000   # listens on 9000
```

Without the flag, the server listens on `8080`; without the variable too, on `7000`; with nothing set, on the default `8080`.

Only a few settings have flags: `--host`, `--port`, `--dags`, `--namespaces-dir`, and the `--coordinator.*`, `--peer.*`, `--worker.*`, and `--tunnel*` flags of the commands that use them. See the [CLI Reference](/getting-started/cli).

### Check Effective Settings

`dagu config --values` prints each setting that has an environment variable, with its value and the source that supplied it: `default`, `file`, or `env:<NAME>`.

```bash
DAGU_PORT=9000 dagu config --values
```

```text
KEY              VALUE      SOURCE
host             0.0.0.0    file
port             9000       env:DAGU_PORT
auth.mode        builtin    default
paths.wiki_dir              default
...
```

- Values are shown as read, before Dagu derives its own values. A derived path, such as `paths.wiki_dir`, can show as empty.
- `auth.mode` shows the mode the server runs in.
- Secret values are masked as `********`.
- `--format json` prints the same rows as JSON objects with `key`, `value`, and `source`.
- The keys of the [`ai` block](/server-admin/reference#ai) have no environment variable. They are listed too, with the source `file` or `default`.

`dagu config` without `--values` prints the resolved paths: config file, DAGs, Wiki, data, logs, queue, and others. They are those of the default namespace, or of the one given with `--namespace`.

## File Locations

The first of these conditions that holds decides where Dagu keeps its configuration and its data:

| Condition | Config directory | Data directory |
| --- | --- | --- |
| `--dagu-home <dir>` flag | `<dir>` | `<dir>` |
| `DAGU_HOME=<dir>` | `<dir>` | `<dir>` |
| `~/.dagu` exists | `~/.dagu` | `~/.dagu` |
| Otherwise | `~/.config/dagu` | `$XDG_DATA_HOME/dagu` |

With the last row, `$XDG_DATA_HOME` defaults to `~/.local/share` on Linux, `~/Library/Application Support` on macOS, and `%LOCALAPPDATA%` on Windows.

| File or directory | Default |
| --- | --- |
| `config.yaml` | `<config dir>/config.yaml`, or the file given with `--config` |
| `base.yaml` of the default namespace | `<config dir>/base.yaml` |
| DAG definitions of the default namespace | `<config dir>/dags` |
| DAG definitions and `base.yaml` of the other namespaces | `<config dir>/namespaces/<name>` |
| Audit logs | `<data dir>/logs/admin` |
| Runtime data: runs, run logs, artifacts, queues, users, state | `<data dir>/data` |

### `DAGU_HOME`

`DAGU_HOME` puts everything under one directory, which suits a container volume or a dedicated service account:

```bash
export DAGU_HOME=/var/lib/dagu
dagu start-all
```

```text
/var/lib/dagu/
|-- config.yaml
|-- base.yaml
|-- calendars/
|-- dags/
|   |-- etl-daily.yaml
|   |-- scripts/
|   `-- wiki/
|-- namespaces/
|   `-- billing/        # DAG files of namespace billing
|-- logs/
|   `-- admin/          # audit logs
`-- data/
    |-- namespaces/
    |   |-- default/    # each namespace's runs, logs, artifacts, and state
    |   `-- billing/
    |-- namespaces.json
    |-- server/
    |   `-- queues/
    `-- users/
```

When some of these directories need their own disk, retention, or backup policy, set their own keys instead. See [Paths](#paths).

## Paths

Each key under `paths:` sets the place of one directory or file. These are the ones that servers most often set:

| Key | Default | Holds |
| --- | --- | --- |
| `paths.dags_dir` | `<config dir>/dags` | The default namespace's DAG files, and the scripts and templates next to them |
| `paths.namespaces_dir` | `<config dir>/namespaces` | The DAG directory of each other [namespace](/web-ui/namespaces), in `<name>/` |
| `paths.alt_dags_dir` | none | The [library](/web-ui/namespaces#library) of DAGs that every namespace can call |
| `paths.data_dir` | `<data dir>/data` | The state of each namespace, in `namespaces/<name>/`, and server-wide data, such as users |
| `paths.log_dir` | in the state of each namespace | Run logs |
| `paths.artifact_dir` | in the state of each namespace | Run artifacts |
| `paths.dag_runs_dir` | in the state of each namespace | Run status and history |
| `paths.dag_run_work_dir` | in the state of each namespace | Per-run work directories |
| `paths.admin_logs_dir` | `<data dir>/logs/admin` | Audit logs |

- **What moves with `paths.data_dir`:** all runtime data, but not the audit logs. Set `paths.admin_logs_dir` too, to move them.
- **One kind of run data elsewhere:** when you set `paths.log_dir`, `paths.artifact_dir`, `paths.dag_runs_dir`, or `paths.dag_run_work_dir`, each namespace uses `namespaces/<name>/` in that directory. The runs of library DAGs in a namespace go to `namespaces/<name>.library/` there.
- **DAG directories hold no state:** Dagu refuses to start when `paths.dags_dir`, `paths.namespaces_dir`, or `paths.alt_dags_dir` is or contains `paths.data_dir`, overlaps a state directory, or is another of them. When `paths.data_dir` is the Dagu home, set `paths.namespaces_dir` outside `<data_dir>/namespaces`.

The [Configuration Reference](/server-admin/reference#paths) lists every path key with its variable and default, including those that only the [upgrade from v2](/server-admin/upgrade-to-v3) reads.

**Per-run work directories.** A step runs in its run's directory under `paths.dag_run_work_dir` when its DAG sets no `working_dir`. The directory is removed with its run, so its size is bounded by history retention. Put it on fast local storage when steps write large intermediate files. See [Per-Run Work Directory](/writing-workflows/runtime-variables#per-run-work-directory-dag-run-work-dir).

**Backups.** Back up `paths.dag_runs_dir` and `paths.dag_run_work_dir` together: a retry can need files that an earlier attempt wrote. See [Backup and Restore](/server-admin/backup-restore).

### Wiki Directory

`paths.wiki_dir` (`DAGU_WIKI_DIR`) is the root of the default namespace's Markdown pages, which the Wiki and Git Sync manage. Every other namespace keeps its pages in `wiki/` in its DAG directory:

```text
/srv/dagu/dags/wiki/
`-- shared-runbook.md          # default namespace
/srv/dagu/namespaces/finance/wiki/
`-- month-end-close.md         # finance namespace
```

A namespace made from a v2 workspace reads its pages from `<paths.wiki_dir>/<workspace>/` until its own `wiki/` exists. See [Upgrade to v3.0](/server-admin/upgrade-to-v3#after-the-upgrade).

- When `paths.wiki_dir` is not set, a fresh installation uses `{dags_dir}/wiki`.
- An existing `{dags_dir}/docs` directory is used as the root when `wiki` does not exist. Startup fails when both exist, so the two are never merged.
- `paths.docs_dir` and `DAGU_DOCS_DIR` are deprecated aliases. `paths.wiki_dir` wins when both are set.

Workflows get the per-DAG Wiki path as `${context.paths.wiki_dir}` and `DAG_WIKI_DIR`. See [Wiki](/web-ui/wiki).

### Persistent State Directory

Each namespace keeps the values that its workflows store between runs with `state.get`, `state.set`, `state.list`, `state.diff`, and `state.delete` in its state directory, `<paths.data_dir>/namespaces/<name>/`.

Runs on distributed workers reach persistent state through the coordinator, which stores it under its own `paths.data_dir`. Put that directory on persistent storage when the coordinator can be replaced. See [Persistent State](/writing-workflows/persistent-state) and [Worker Deployment](/server-admin/distributed/workers/shared-nothing#persistent-state).

## Environment Variables

Most keys also have a variable, with the `DAGU_` prefix and a fixed name. For a top-level key, it usually follows the key, such as `DAGU_PORT` for `port`. For a nested key, look the name up in the [Configuration Reference](/server-admin/reference), because it does not always follow the key path:

| Key | Variable |
| --- | --- |
| `port` | `DAGU_PORT` |
| `paths.dags_dir` | `DAGU_DAGS_DIR` |
| `auth.builtin.token.ttl` | `DAGU_AUTH_TOKEN_TTL` |
| `metrics` | `DAGU_SERVER_METRICS` |
| `queues.enabled` | `DAGU_QUEUE_ENABLED` |

Names that the reference does not list, such as `DAGU_PATHS_DAGS_DIR`, are ignored. List values, such as `DAGU_CORS_ALLOWED_ORIGINS`, are comma-separated. A relative path in a path variable is resolved against the directory Dagu starts in.

Steps do not inherit Dagu's own credential variables, such as `DAGU_AUTH_BASIC_PASSWORD`. See [Environment Variables That Reach Steps](/server-admin/operations#environment-variable-filtering).

Some variables have no key in `config.yaml`, such as `DAGU_HOME`. See [Environment Variables](/server-admin/reference#environment-variables) in the reference.

### Secrets From Files

Credentials can come from files, such as mounted Docker or Kubernetes secrets. Each key below names the file that holds the secret, in place of the secret itself:

| Key | Variable | Reads the file into |
| --- | --- | --- |
| `auth.basic.password_file` | `DAGU_AUTH_BASIC_PASSWORD_FILE` | `auth.basic.password` |
| `auth.builtin.token.secret_file` | `DAGU_AUTH_TOKEN_SECRET_FILE` | `auth.builtin.token.secret` |
| `auth.builtin.initial_admin.password_file` | `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD_FILE` | `auth.builtin.initial_admin.password` |
| `auth.builtin.service_accounts[].api_key_file` | none | The account's API key, which has no inline form. See [Declare Accounts in the Configuration](/server-admin/authentication/service-accounts#declare-accounts-in-the-configuration). |
| `auth.oidc.client_secret_file` | `DAGU_AUTH_OIDC_CLIENT_SECRET_FILE` | `auth.oidc.client_secret` |
| `remote_nodes[].basic_auth_password_file` | none | `remote_nodes[].basic_auth_password` |
| `remote_nodes[].auth_token_file` | none | `remote_nodes[].auth_token` |
| `git_sync.auth.token_file` | `DAGU_GITSYNC_AUTH_TOKEN_FILE` | `git_sync.auth.token` |
| `git_sync.auth.ssh_passphrase_file` | `DAGU_GITSYNC_AUTH_SSH_PASSPHRASE_FILE` | `git_sync.auth.ssh_passphrase` |
| `secrets.vault.token_file` | `DAGU_SECRETS_VAULT_TOKEN_FILE` | `secrets.vault.token` |

- Dagu reads the file once at startup. Restart after the file changes.
- Trailing line breaks are removed. Use an absolute path; a relative one is read from the directory Dagu starts in.
- Startup stops when the file cannot be read, is empty, or holds only whitespace.
- Startup also stops when a non-empty secret and its `_file` form are both set. An empty secret counts as unset.
- Only the keys above have a `_file` form.

With Docker Compose secrets:

```yaml
services:
  dagu:
    image: ghcr.io/dagucloud/dagu:latest
    command: ["dagu", "start-all"]
    environment:
      - DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME=admin
      - DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD_FILE=/run/secrets/dagu_admin_password
    secrets:
      - dagu_admin_password

secrets:
  dagu_admin_password:
    file: ./admin-password.txt
```

## DAGs in Subdirectories {#recursive-dag-discovery}

By default, Dagu loads DAG files only from the top level of `paths.dags_dir`. To organize `.yaml` and `.yml` files in subdirectories, turn on recursive discovery:

```yaml
dag_discovery:
  recursive: true   # DAGU_DAG_DISCOVERY_RECURSIVE=true
```

- Discovery skips directories whose name starts with a dot, the top-level `skills/` directory, the top-level `workspaces/` directory that v2 used, and symlinked directories.
- The setting applies to the DAG directory of every namespace.
- File names without the extension must be unique across the DAG directory, and so must DAG names. Comparison is case-sensitive.
- When names conflict, every DAG in the conflict is left out of the Workflows page and the scheduler, and the Workflows page shows an error with the conflicting paths. Renaming or removing a file brings the remaining DAG back.

### DAG File Symlinks

```yaml
dag_discovery:
  symlinks: true    # DAGU_DAG_DISCOVERY_SYMLINKS=true
```

With `symlinks: true`, recursive discovery includes YAML file symlinks. Discovery never follows a symlink out of a namespace's DAG directory or out of the library, whatever this setting says.

Without it, top-level file symlinks whose targets stay inside the DAG directory still work in non-recursive mode, and recursive discovery skips file symlinks. Symlinked directories are never traversed. `paths.dags_dir` itself can be a symlink.

### Skipped Directories

Keep directories directly under a DAG directory, such as child DAGs or build output, out of recursive discovery:

```yaml
dag_discovery:
  recursive: true
  skip_directories: [jobs, build]   # DAGU_DAG_DISCOVERY_SKIP_DIRECTORIES=jobs,build
```

DAGs in a skipped directory are not listed, scheduled, or watched, and do not count toward the uniqueness rules. A parent DAG can still run one by path, such as `call: jobs/child`. Entries are case-sensitive names of top-level directories: `jobs` skips `jobs/` but not `team/jobs/`. Changing the list rebuilds the DAG index once.

## How Runs and Workers Get the Configuration {#which-process-reads-what}

A run that the server or scheduler starts is a separate `dagu start` process, which receives the same `--config` file. A worker reads the `config.yaml` and variables on its own host.

```mermaid
flowchart LR
    subgraph H1["Server host"]
        C1["config.yaml<br/>DAGU_*"] --> SA["dagu start-all<br/>UI, scheduler, coordinator"]
        SA -->|"--config"| R1["dagu start<br/>one per run"]
        B["base.yaml"] --> R1
    end
    subgraph H2["Worker host"]
        C2["config.yaml<br/>DAGU_*"] --> W["dagu worker"]
    end
    SA -->|"run + base config"| W

    style SA stroke:#3b82f6,stroke-width:1.6px
    style W stroke:#3b82f6,stroke-width:1.6px
    style R1 stroke:#22c55e,stroke-width:1.6px
    style B stroke:#f59e0b,stroke-width:1.6px
```

- `base.yaml` is read each time a DAG is loaded, so edits apply to the next run without a restart. A run that goes to a worker takes its base configuration along.
- `dagu server`, `dagu scheduler`, `dagu coordinator`, and `dagu worker` each load only the sections they use. `dagu start-all` loads all of them.
- Workers need their own coordinator and peer settings. See [Worker Deployment](/server-admin/distributed/workers/shared-nothing#configuration).

## Related

- [Server Configuration](/server-admin/server): listen address, base path, host checks, UI, and audit settings
- [Configuration Reference](/server-admin/reference): every key, variable, and default
- [Base Configuration](/server-admin/base-config): defaults inherited by a namespace's DAGs
- [CLI Reference](/getting-started/cli#config): `dagu config` and global flags
