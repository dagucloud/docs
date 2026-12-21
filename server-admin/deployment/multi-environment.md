---
description: Run one Dagu deployment per environment, promote workflows between them through Git branches, and keep credentials, profiles, and workers separate.
---

# Multi-Environment Deployments

Give development, staging, and production each their own Dagu deployment. Git carries reviewed workflows from one to the next, while each deployment keeps its own scheduler, workers, data, and credentials.

::: warning Namespaces are not environments
[Namespaces](/web-ui/namespaces) organize and authorize workflows inside one installation. They share its scheduler, workers, storage, and encryption key, and do not isolate workflow code.
:::

```mermaid
flowchart LR
  D["development branch"] --> DD["Development Dagu"] --> DX[("Development data")]
  S["staging branch"] --> SD["Staging Dagu"] --> SX[("Staging data")]
  P["production branch"] --> PD["Production Dagu"] --> PX[("Production data")]
```

A deployment can be one `dagu start-all` process or a [distributed installation](/server-admin/distributed/). Either way, it is the boundary between environments.

## Keep Each Deployment Separate

Give every deployment its own:

- Configuration and `DAGU_HOME`
- Scheduler, queues, and, for distributed execution, coordinator and workers
- Run history, logs, artifacts, and DAG state
- Users, API keys, and secrets
- Runtime profiles
- Git Sync settings and repository credentials
- URL and network policy

Never mount one writable data directory into two environments. Shared storage is for the processes of one distributed deployment only.

## Promote Workflows With Git Sync

[Git Sync](/server-admin/git-sync) pulls DAG files, Wiki pages, and supporting files from a repository branch. Promote a change by moving it from branch to branch:

1. Write and test the workflow in development.
2. Review the change in Git.
3. Merge it into the `staging` branch and test it on staging.
4. Merge the same commit into the `production` branch.

Point staging at its branch, with pushes off:

```yaml
# Staging config.yaml
git_sync:
  enabled: true
  repository: github.com/acme/workflows
  branch: staging
  push_enabled: false
  auth:
    type: token
    token_file: /etc/dagu/git-token
  auto_sync:
    enabled: true
    interval: 300
```

Production uses the same settings with `branch: production`.

- **`push_enabled: false`** stops the server from publishing edits to the repository, so every change reaches it through review. A read-only deploy token is enough.
- **`token_file`** keeps the token out of the configuration. `DAGU_GITSYNC_AUTH_TOKEN` also works. Give each deployment its own least-privilege token.
- **Separate branches** are the promotion gate. If staging and production track one branch, a change reaches both in the same sync.
- **Hosts per environment:** give each deployment its own [node inventory](/server-admin/git-sync#node-inventories), such as `inventory_path: inventories/production.json`. Workflows select nodes by label, so one workflow reaches each environment's hosts.

## Keep Runtime Settings in Each Deployment

Git Sync copies files from the repository. It does not copy secrets, runtime profiles, run history, or server-side DAG settings. Create those in each deployment:

- A `staging` profile on staging, and a protected `prod` profile on production.
- Each environment's credentials, stored only in that deployment.
- The default runtime profile for scheduled DAGs, in that deployment's DAG or namespace settings.

[Runtime profiles](/writing-workflows/runtime-profiles) inject variables and secrets into a run, so one DAG file works everywhere. They do not isolate the scheduler, the host, or workers.

## Schedule Per Environment

One DAG file can carry a schedule for each environment:

```yaml
schedule:
  - expression: "30 */2 * * *"
    profile: staging
  - expression: "0 2 * * *"
    profile: prod
working_dir: .

steps:
  - run: ./sync-data.sh
```

- An entry with `profile` is active only where the DAG's default runtime profile matches it. It does not choose the profile the run uses.
- A DAG with no default runtime profile ignores profile-scoped entries.
- An entry without `profile` is active in every deployment that syncs the file.

See [Profile-Scoped Schedules](/writing-workflows/scheduling#profile-scoped-schedules).

## Workers

Choose local or distributed execution per deployment with `default_execution_mode`. In distributed deployments, label workers by capability or location and route workflows with [`worker_selector`](/server-admin/distributed/worker-labels).

A production worker should share no cloud credentials, database access, or writable file systems with development or staging workers.

## See Every Environment From One UI

[Remote nodes](/server-admin/remote-nodes) add the other deployments to one Web UI's environment selector. Each deployment still runs, authenticates, and stores its own runs.

```yaml
remote_nodes:
  - name: staging
    api_base_url: https://staging.example.com/api/v1
    auth_type: token
    auth_token_file: /etc/dagu/staging-api-key
  - name: production
    api_base_url: https://prod.example.com/api/v1
    auth_type: token
    auth_token_file: /etc/dagu/production-api-key
```

Use one [API key](/server-admin/authentication/api-keys) per connection, with the lowest role that works. To watch health, runs, and alerts of every deployment together, connect each to [Dagu Console](/overview/console-monitoring).

## Before Production

- Production has its own storage and credentials.
- Git Sync tracks the production branch with `push_enabled: false`.
- Profiles and secrets exist on production, and scheduled DAGs have the intended default profile.
- Worker labels, network access, and credentials belong to production only.
- [Authentication](/server-admin/authentication/) and [TLS](/server-admin/authentication/tls) protect the production URL.
- [Backups](/server-admin/backup-restore) cover production run data and DAG state.
