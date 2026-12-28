---
description: Share env, handlers, email, timeouts, and connection defaults across every workflow of a namespace with base.yaml, and see how DAG files override them.
---

# Base Configuration

`base.yaml` holds DAG fields that every workflow of a [namespace](/web-ui/namespaces) inherits, such as `env`, failure handlers, SMTP, timeouts, and SSH or Kubernetes defaults. A DAG file overrides what it sets and inherits the rest. Server settings such as `port` or `auth` belong in [`config.yaml`](/server-admin/configuration#what-goes-where).

```mermaid
flowchart LR
    G["Namespace<br/>base.yaml"] --> D["DAG file"] --> P["Run parameters<br/>CLI, API, UI"]

    style G stroke:#3b82f6,stroke-width:1.6px
    style D stroke:#22c55e,stroke-width:1.6px
    style P stroke:#f59e0b,stroke-width:1.6px
```

Each layer overrides the one before it. A field that no layer sets takes its built-in default.

## Minimal Example

```yaml
# base.yaml
env:
  - TZ: UTC
timeout_sec: 3600
handler_on:
  failure:
    run: echo "${context.dag.name} failed in run ${context.run.id}"
```

```yaml
# etl-daily.yaml
env:
  - TARGET: warehouse
steps:
  - id: load
    run: echo "Loading into ${TARGET}"
```

`etl-daily` runs with both `TZ` and `TARGET`, stops after one hour, and runs the failure handler when a step fails. Edits to `base.yaml` apply at the next DAG load, with no restart.

## Edit in the UI {#edit-in-the-web-ui}

![Base Configuration editor](/base-config-editor.png)

Open **Base Config** under **Configure** in the sidebar. It edits the selected namespace's file. **Save** validates the YAML before it writes the file, and **Revert** discards unsaved edits.

Saving needs the developer role or above in the namespace. With [`permissions.write_dags: false`](/server-admin/server#permissions), the editor is read-only.

The [Git Sync](/server-admin/git-sync) of a namespace other than the default one keeps its `base.yaml` in the repository. When publishing is off there, a save is refused, and the file changes only with a pull.

## File Location

| File | Path | Applies to |
| --- | --- | --- |
| Default namespace | `base.yaml` in the config directory, such as `$DAGU_HOME/base.yaml` or `~/.config/dagu/base.yaml`. Move it with `paths.base_config` or `DAGU_BASE_CONFIG`. | DAGs of the default namespace |
| Other namespace | `base.yaml` in the namespace's DAG directory, `{paths.namespaces_dir}/<name>/base.yaml` | DAGs of that namespace |

`dagu config` prints the path of the default namespace's file on the `Base config:` line, and `dagu config --namespace <name>` that of another namespace. See [File Locations](/server-admin/configuration#file-locations) for how Dagu finds its config directory.

When the default namespace's file is missing, the first `dagu` command writes a default one, unless `skip_examples: true`. It sets `type: graph`, `overlap_policy: skip`, `log_output: separate`, `hist_retention_days: 30`, `max_clean_up_time_sec: 5`, `max_active_steps: 10`, `max_output_size: 1048576`, and `catchup_window: "6h"`, and lists other fields, such as `retry_policy`, as comments.

The file accepts DAG fields only. A server key such as `auth` makes every DAG fail to load with `unknown field`.

## Namespaces

A DAG inherits only its own namespace's base config. No server-wide file applies to other namespaces, and a namespace without a `base.yaml` has no base config. A child started with `dag.run`, a [library](/web-ui/namespaces#library) DAG included, gets its caller's namespace's base config.

For a namespace made from a v2 workspace, the upgrade writes a `base.yaml` with the settings that the workspace's DAGs had on v2. See [`copied-base-config`](/server-admin/upgrade-to-v3#copied-base-config).

## What a DAG File Overrides {#how-inheritance-works}

A field that the DAG sets replaces the inherited value. A field that the DAG leaves out is inherited. These fields follow their own rules:

| Field | Rule |
| --- | --- |
| `env`, `dotenv`, `shell` arguments | Combined, base entries first. For `env`, a DAG entry with the same name wins. |
| `params` | Inherited params first. A DAG param with the same name replaces it. |
| `handler_on` | Merged per event, field by field. A DAG `failure` handler keeps the inherited fields it leaves out, such as `env` and `timeout_sec`. |
| `mail_on`, `retry_policy`, `webhook` | Replaced whole. `mail_on: {failure: true}` drops an inherited `success: true`. `retry_policy: {limit: 0}` turns inherited retries off. |
| `skip_if_successful`, `catchup_window`, `queue` | The DAG's value wins, even `false` or `""`. |
| `hist_retention_days`, `hist_retention_runs` | Setting one in the DAG drops the inherited other. |
| `smtp` | Merged field by field, unless either side uses `oauth` or `connection`. Then the DAG's block replaces it whole. |
| `mail_accounts` | Merged per address, case-insensitive. See [Mail Accounts](#mail-accounts). |
| `ssh` | Merged field by field, with special credential rules. See [SSH Configuration](#ssh-configuration). |
| `kubernetes` | Objects merge by key. `kubernetes: {}` clears the inherited block. |
| `harnesses` | Merged per name. `<name>: null` removes an inherited definition. |
| `actions` | A name defined in both files fails the load as a duplicate. |

In three cases, a part of the base file does not apply:

- **`restart_policy`** cannot be set in `base.yaml`. A DAG that sets it in its own file is a [service](/writing-workflows/services) and drops the inherited schedules, DAG-level `retry_policy`, and `hist_retention_days`.
- **Sub-DAG runs** skip the base `handler_on`, so a parent and its child do not both alert. See [Sub-DAG Handler Isolation](/writing-workflows/lifecycle-handlers#sub-dag-handler-isolation).
- **Run parameters** from the CLI, API, or UI override `params` from every file.

### Retries Keep the Settings of Their Run {#saved-runs}

A run stores the base settings it started with. Its retries and restarts reuse them, except `smtp`, which they reload from the namespace's current base config before the DAG's own `smtp` applies. A run with no stored base settings uses the current files in full.

See [Which Settings a Retry Uses](/writing-workflows/email-notifications#run-snapshots-and-retries) for credential storage.

## Common Defaults

### Failure Email

```yaml
# base.yaml
secrets:
  - name: SMTP_PASSWORD
    provider: env
    key: SENDGRID_API_KEY
smtp:
  host: smtp.sendgrid.net
  port: 587
  username: apikey
  password: ${SMTP_PASSWORD}
mail_on:
  failure: true
error_mail:
  from: dagu@example.com
  to: [ops-team@example.com]
  prefix: "[DAGU]"
  attach_logs: true
```

A DAG that sets `mail_on` replaces the whole block. See [Email Notifications](/writing-workflows/email-notifications) for OAuth providers, `info_mail`, and `wait_mail`.

### Mail Accounts

`mail_accounts` defines the mailboxes that `mail.search`, `mail.organize`, and `mail.send` with `mailbox` can use in every DAG:

```yaml
# base.yaml
secrets:
  - name: SUPPORT_MAIL_TOKEN
    ref: mail/support-token
mail_accounts:
  support@example.com:
    provider: microsoft
    oauth:
      provider: microsoft_refresh
      client_id: 00000000-0000-0000-0000-000000000000
      refresh_token: ${SUPPORT_MAIL_TOKEN}
```

A DAG entry for the same address, compared case-insensitively, replaces the whole base entry. Other base entries stay. Notifications keep using `smtp`. See [Mailbox](/step-types/mailbox#mail-accounts) for every field.

### SSH Configuration

```yaml
# base.yaml
ssh:
  user: deploy
  key: ~/.ssh/deploy_key
  strict_host_key: true
  known_host_file: ~/.ssh/known_hosts
```

A credential (`key`, `password`, or `passphrase`) set in a DAG replaces the inherited one, whatever the form of either. Setting `key` also drops the inherited `passphrase`. Setting `password` replaces only the password. See [SSH](/step-types/ssh#credentials-from-secrets) for credentials stored as secrets.

### Kubernetes Configuration

```yaml
# base.yaml
kubernetes:
  context: production
  namespace: batch
  service_account: dagu-runner
```

The block applies only to `k8s.run` and `kubernetes.run` steps. It takes the same fields as the step's `with`, and `image` may come from any layer. Precedence is `base.yaml`, then the DAG `kubernetes:`, then step `with`. See [Kubernetes](/step-types/kubernetes#share-defaults-across-steps).

### Other Fields

Any top-level DAG field works in `base.yaml`. These are common choices:

| Field | Shared default | Details |
| --- | --- | --- |
| `shell`, `working_dir`, `timeout_sec`, `max_active_steps` | How steps run | [YAML Specification](/writing-workflows/yaml-specification) |
| `defaults` | Retry, timeout, and `continue_on` for every step | [Step Defaults](/writing-workflows/step-defaults) |
| `secrets` | Registry or provider secrets | [Secrets](/writing-workflows/secrets) |
| `container`, `registry_auths` | Image and registry login for container DAGs | [Container](/writing-workflows/container) |
| `s3`, `redis`, `llm` | Connection settings for those actions | [S3](/step-types/s3), [Redis](/step-types/redis), [LLM](/step-types/llm/) |
| `log_output`, `artifacts` | Log files and per-run artifact storage | [Artifacts](/writing-workflows/artifacts) |
| `worker_selector` | Worker labels for distributed runs | [Worker Labels](/server-admin/distributed/worker-labels) |
| `otel` | Trace export | [OpenTelemetry](/server-admin/opentelemetry) |
| `actions` | Custom actions shared by every DAG | [Custom Actions](/dagu-actions/custom) |

## Related

- [Configuration](/server-admin/configuration): where `base.yaml` sits among server settings.
- [Environment Variables](/writing-workflows/environment-variables): how `env` layers resolve.
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers): handler events and context values.
- [Namespaces](/web-ui/namespaces): what else each namespace owns.
