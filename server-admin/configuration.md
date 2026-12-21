---
description: How Dagu reads its settings from config.yaml, DAGU_ environment variables, and flags, where it keeps its files, and how to check what is in effect.
---

# Configuration

A Dagu process takes its settings from four sources: built-in defaults, `config.yaml`, `DAGU_*` environment variables, and command-line flags. Each source overrides the ones before it. This page explains how the sources combine and where Dagu keeps its files.

Every key is listed in the [Configuration Reference](/server-admin/reference). Defaults shared by all workflows, such as `env` and failure handlers, go in `base.yaml`; see [Base Configuration](/server-admin/base-config).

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
| `env`, handlers, SMTP, timeouts, and other defaults inherited by every DAG | [`base.yaml`](/server-admin/base-config) |
| Steps and settings of one workflow | The DAG file |

`base.yaml` accepts DAG fields only. A server key such as `paths` or `auth` in `base.yaml` is an unknown field, and every DAG then fails to load.

## Precedence

When a setting is given in more than one place, the highest source wins:

```bash
# config.yaml contains: port: 7000
export DAGU_PORT=8080
dagu start-all --port 9000   # listens on 9000
```

Without the flag, the server listens on `8080`; without the variable too, on `7000`; with nothing set, on the default `8080`.

Only a few settings have flags: `--host`, `--port`, `--dags`, and the `--coordinator.*`, `--peer.*`, `--worker.*`, and `--tunnel*` flags of the commands that use them. See the [CLI Reference](/getting-started/cli).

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

`dagu config` without `--values` prints the resolved paths: config file, DAGs, Wiki, data, logs, queue, and others.

## File Locations

Dagu picks one application home and derives every default path from it. The first match wins:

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
| `base.yaml` | `<config dir>/base.yaml` |
| DAG definitions | `<config dir>/dags` |
| Logs | `<data dir>/logs` |
| Runtime data: run history, queue, users, state | `<data dir>/data` |

Each path can be moved with its own key. See [Paths](#paths).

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
|   `-- admin/          # audit and event logs
`-- data/
    |-- namespaces/
    |   |-- default/    # each namespace's runs, logs, artifacts, and state
    |   `-- billing/
    |-- namespaces.json
    |-- server/
    |   `-- queues/
    `-- users/
```

Use explicit `paths.*` keys instead when stores need different mounts, retention, or backup policies.

## Which Process Reads What

Every Dagu process loads the configuration when it starts. A run that the server or scheduler starts is a separate `dagu start` process, which receives the same `--config` file. A worker reads the `config.yaml` and variables on its own host.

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

- `base.yaml` is read each time a DAG is loaded, so edits apply to the next run without a restart. A dispatched run carries its base configuration to the worker.
- `dagu server`, `dagu scheduler`, `dagu coordinator`, and `dagu worker` each load only the sections they use. `dagu start-all` loads all of them.
- Workers need their own coordinator and peer settings. See [Worker Deployment](/server-admin/distributed/workers/shared-nothing#configuration).

## Environment Variables

Each key has a fixed variable name with the `DAGU_` prefix. Top-level keys follow the key name, such as `port` and `DAGU_PORT`. Nested keys use the name listed in the reference, which does not always follow the key path:

| Key | Variable |
| --- | --- |
| `port` | `DAGU_PORT` |
| `paths.dags_dir` | `DAGU_DAGS_DIR` |
| `auth.builtin.token.ttl` | `DAGU_AUTH_TOKEN_TTL` |
| `metrics` | `DAGU_SERVER_METRICS` |
| `queues.enabled` | `DAGU_QUEUE_ENABLED` |

Names that the reference does not list, such as `DAGU_PATHS_DAGS_DIR`, are ignored. List values, such as `DAGU_CORS_ALLOWED_ORIGINS`, are comma-separated. A relative path in a path variable is resolved against the directory Dagu starts in.

Steps do not inherit Dagu's own credential variables, such as `DAGU_AUTH_BASIC_PASSWORD`. See [Operations - Security](/server-admin/operations#security) for which variables reach steps.

For every variable, see the [Configuration Reference](/server-admin/reference#environment-variables).

### Secrets From Files

Credentials can come from files, such as mounted Docker or Kubernetes secrets. Each key below names the file that holds the secret, in place of the secret itself:

| Key | Variable | Reads the file into |
| --- | --- | --- |
| `auth.basic.password_file` | `DAGU_AUTH_BASIC_PASSWORD_FILE` | `auth.basic.password` |
| `auth.builtin.token.secret_file` | `DAGU_AUTH_TOKEN_SECRET_FILE` | `auth.builtin.token.secret` |
| `auth.builtin.initial_admin.password_file` | `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD_FILE` | `auth.builtin.initial_admin.password` |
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

## Paths

Every path has its own key under `paths:` and its own variable. Paths derived from `paths.data_dir` follow it when you move it.

| Key | Default | Holds |
| --- | --- | --- |
| `paths.dags_dir` | `<config dir>/dags` | The default namespace's DAG files and the scripts and templates next to them |
| `paths.namespaces_dir` | `<config dir>/namespaces` | The DAG directory of each other [namespace](/web-ui/namespaces), in `<name>/` |
| `paths.wiki_dir` | `{dags_dir}/wiki` | The default namespace's [Wiki](/web-ui/wiki) pages |
| `paths.calendars_dir` | `<config dir>/calendars` | [Business calendars](/writing-workflows/business-calendars) |
| `paths.base_config` | `<config dir>/base.yaml` | The default namespace's DAG defaults |
| `paths.alt_dags_dir` | none | The [library](/web-ui/namespaces#library) of DAGs that every namespace can call |
| `paths.admin_logs_dir` | `<data dir>/logs/admin` | Audit logs |
| `paths.data_dir` | `<data dir>/data` | The list of namespaces, each namespace's state in `namespaces/<name>/`, and the server-wide data below |
| `paths.tools_dir` | `{data_dir}/tools` | Managed tool cache |
| `paths.users_dir` | `{data_dir}/users` | Builtin auth users |
| `paths.service_registry_dir` | `{data_dir}/service-registry` | Coordinator and worker registry |

A namespace's state directory, `<paths.data_dir>/namespaces/<name>/`, holds its runs, logs, artifacts, per-run work directories, settings, and other state. To keep one kind elsewhere, set its path:

| Key | Holds, in `.namespaces/<name>/` for each namespace |
| --- | --- |
| `paths.log_dir` | Run logs |
| `paths.artifact_dir` | Run artifacts |
| `paths.dag_runs_dir` | Run status and history |
| `paths.dag_run_work_dir` | Per-run working directories |

The runs of library DAGs in a namespace go to `.namespaces/<name>.library/` there.

A DAG directory never shares a directory with state: Dagu refuses to start when `paths.dags_dir`, `paths.namespaces_dir`, or `paths.alt_dags_dir` is or contains `paths.data_dir`, overlaps a state directory, or is another of them. When `paths.data_dir` is the Dagu home, set `paths.namespaces_dir` outside `<data_dir>/namespaces`. The [Configuration Reference](/server-admin/reference#paths) lists the remaining path keys, including those that only the [upgrade from v2](/server-admin/upgrade-to-v3) reads.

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

Each namespace keeps the values that `state.get`, `state.set`, `state.list`, `state.diff`, and `state.delete` read and write in its state directory. `paths.dag_state_dir` (`DAGU_DAG_STATE_DIR`) only tells the [upgrade from v2](/server-admin/upgrade-to-v3) where v2 kept them.

Runs on distributed workers reach persistent state through the coordinator, which stores it in the namespace's state directory under its own `paths.data_dir`. Put that directory on persistent storage when the coordinator can be replaced. See [Persistent State](/writing-workflows/persistent-state) and [Worker Deployment](/server-admin/distributed/workers/shared-nothing#persistent-state).

## Recursive DAG Discovery

By default, Dagu loads DAG files only from the top level of `paths.dags_dir`. Turn on recursive discovery to organize `.yaml` and `.yml` files in subdirectories:

```yaml
dag_discovery:
  recursive: true   # DAGU_DAG_DISCOVERY_RECURSIVE=true
```

- Discovery skips dot-directories, the top-level `workspaces/` directory, and symlinked directories.
- `paths.alt_dags_dir` is searched by name but not listed.
- File names without the extension must be unique across the tree, and so must DAG names. Comparison is case-sensitive.
- When names conflict, every DAG in the conflict is left out of the Workflows page and the scheduler, and the Workflows page shows an error with the conflicting paths. Renaming or removing a file brings the remaining DAG back.

### DAG File Symlinks

```yaml
dag_discovery:
  symlinks: true    # DAGU_DAG_DISCOVERY_SYMLINKS=true
```

With `symlinks: true`, recursive discovery includes YAML file symlinks. Discovery never follows a symlink out of a namespace's DAG directory or out of the library, whatever this setting says.

Without it, top-level file symlinks whose targets stay inside the DAG directory still work in non-recursive mode, and recursive discovery skips file symlinks. Symlinked directories are never traversed. `paths.dags_dir` itself can be a symlink.

### Skipped Directories

Keep directories directly under `paths.dags_dir`, such as child DAGs or build output, out of recursive discovery:

```yaml
dag_discovery:
  recursive: true
  skip_directories: [jobs, build]   # DAGU_DAG_DISCOVERY_SKIP_DIRECTORIES=jobs,build
```

DAGs in a skipped directory are not listed, scheduled, or watched, and do not count toward the uniqueness rules. A parent DAG can still run one by path, such as `call: jobs/child`. Entries are case-sensitive names of top-level directories: `jobs` skips `jobs/` but not `team/jobs/`. Changing the list rebuilds the DAG index once.

## Related

- [Server Configuration](/server-admin/server): listen address, base path, host checks, UI, and audit settings
- [Configuration Reference](/server-admin/reference): every key, variable, and default
- [Base Configuration](/server-admin/base-config): defaults inherited by all DAGs
- [CLI Reference](/getting-started/cli#config): `dagu config` and global flags
