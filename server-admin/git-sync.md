---
description: Keep workflows, scripts, Wiki pages, business calendars, and skills in a Git repository. Pull them into Dagu, publish edits back as commits, or run a read-only server that only follows a branch.
---

# Git Sync

Git Sync keeps the server's workflows in a Git repository. A pull copies DAG files, the scripts and templates they use, Wiki pages, Wiki attachments, business calendars, and skills from a branch into Dagu. A publish commits edits made in Dagu and pushes them to the same branch.

```mermaid
flowchart LR
    R[(Remote repository<br/>branch)] <-- "pull / push" --> C["Local clone in<br/>data/gitsync"]
    C <-- "copy / publish" --> L["DAGs, Wiki, and<br/>calendar directories"]
```

A pull never overwrites a file that was changed in Dagu. That file becomes a conflict for you to resolve.

![Git Sync page with DAGs, calendars, Wiki pages, attachments, and supporting files](/git-sync.png)

## Set Up

1. Add `git_sync` to `config.yaml`:

   ```yaml
   git_sync:
     enabled: true
     repository: github.com/acme/automation
     branch: main
     path: workflows        # omit to use the repository root
     auth:
       type: token
       token_file: /run/secrets/git-token
     auto_sync:
       enabled: true
       interval: 300        # seconds
   ```

2. Restart the server.

3. Pull once and check the result:

   ```bash
   dagu sync pull
   dagu sync status
   ```

With `auto_sync.enabled`, the server pulls when it starts and then every `interval` seconds. Without it, pull from the **Git Sync** page or with `dagu sync pull`.

## Repository Layout {#repository-layout}

Dagu reads only the files under `git_sync.path` and places each one by its location:

```text
repository/
└── workflows/                    git_sync.path
    ├── daily-report.yaml         → paths.dags_dir
    ├── scripts/generate.py       → paths.dags_dir/scripts
    ├── calendars/jp-banking.yaml → paths.calendars_dir
    ├── skills/refund-policy/     → paths.dags_dir/skills
    └── wiki/                     → paths.wiki_dir
        ├── operations/runbook.md
        └── .attachments/…
```

Each synced file is an item with an ID and a kind. The web UI, `dagu sync`, and the REST API name items by ID:

| Repository file | Kind | Item ID |
| --- | --- | --- |
| `daily-report.yaml` | `dag` | `daily-report` |
| `scripts/generate.py` | `file` | `scripts/generate.py` |
| `calendars/jp-banking.yaml` | `calendar` | `calendars/jp-banking` |
| `skills/refund-policy/SKILL.md` | `skill` | `skills/refund-policy/SKILL.md` |
| `wiki/operations/runbook.md` | `doc` | `wiki/operations/runbook` |
| `wiki/.attachments/operations/runbook/chart.png` | `doc-asset` | `wiki/.attachments/operations/runbook/chart.png` |

DAG, calendar, and Wiki page IDs drop the `.yaml`, `.yml`, or `.md` extension. Other IDs keep the full path.

- **DAGs:** `.yaml` and `.yml` files, except `base.yaml`, which is never synced.
- **Calendars:** `calendars/<name>.yaml` directly under the path. Deeper files under `calendars/` are DAGs or supporting files.
- **Skills:** `skills/<name>/SKILL.md`, and the files under a skill's `references/`, `assets/`, and `scripts/`. They are the [skills](/features/skills) of the **Skills** page, which `chat.completion`, `agent.run`, and `harness.run` steps name. The executable bit is kept. A move keeps a skill file a skill file, and a supporting file a supporting file. Other files under `skills/` are DAGs or supporting files.
- **Wiki:** Markdown files under `wiki/`. A repository that has `docs/` and no `wiki/` keeps using `docs/`. A repository with both fails to pull.
- **Supporting files:** every other regular file, such as scripts, SQL, templates, certificates, and binaries. The executable bit is kept.
- **Not synced:** symlinks, submodules, and files outside `git_sync.path`.

Two files that map to the same ID, such as `report.yaml` and `report.yml`, fail the pull before anything is written.

::: warning Set the path in a shared repository
A pull copies every supporting file under `git_sync.path` into `paths.dags_dir`. In a repository that holds other code, set `path` to the workflows directory.
:::

## Pull, Edit, and Publish

| Status | Meaning |
| --- | --- |
| `synced` | Matches the last pulled or published version. |
| `modified` | Changed in Dagu since then. |
| `untracked` | Created in Dagu and never published. |
| `conflict` | Changed in Dagu and in the repository, changed in Dagu and deleted in the repository, or never synced and different from the repository's file at the same path. |
| `missing` | Tracked, but the local file is gone. |

**On a pull:**

- Files that are `synced` take the repository's version.
- `modified` files keep the local edit. If the repository also changed them, they become `conflict`.
- A file deleted in the repository is deleted locally when it is unchanged, and becomes `conflict` when it was edited. Empty directories left behind are removed.
- A file the sync never tracked, such as one created in Dagu before `git_sync` was turned on, keeps its content. When the repository has a different file at the same path, it becomes `conflict`. A local `etl.yaml` counts as the repository's `etl.yml` when no local `etl.yml` exists, and the other way around; the conflict then takes the repository's extension.

**To publish,** select items on the **Git Sync** page, or run `dagu sync publish`. Dagu commits them as `commit.author_name` and pushes to `branch`. If the push fails, the commit is rolled back.

**To resolve a conflict,** compare the two versions in the diff view, then either discard the local copy to take the repository's version, or publish with force to replace the repository's version.

Dagu finds new DAG files, Wiki pages, attachments, calendars, and skill files created on the server. It does not find new supporting files. Commit those to the repository and pull.

## Read-Only Servers {#read-only-servers}

Set `push_enabled: false` on a server that should only follow a branch, such as production:

```yaml
git_sync:
  enabled: true
  repository: github.com/acme/automation
  branch: production
  push_enabled: false
  auto_sync:
    enabled: true
    interval: 60
```

The server then refuses every change to DAGs and calendars from the web UI and API, and every Git Sync action there except pull. It takes new commits through auto-sync. `dagu sync pull` on the server host pulls on demand. **Pull** on the **Git Sync** page and `POST /api/v1/sync/pull` do too, but only with `permissions.write_dags` on; with it off, only auto-sync and the CLI pull. Promote reviewed commits between branches as described in [Multi-Environment Deployments](/server-admin/deployment/multi-environment).

## Supporting Files in Workflows

Set `working_dir: .` so a step runs from the directory that holds the DAG file:

```yaml
working_dir: .

steps:
  - id: generate
    run: python scripts/generate.py --template templates/summary.html
```

On a [distributed worker](/server-admin/distributed/), the files are not there. List them under `dependencies` so the worker receives a copy:

```yaml
steps:
  - id: generate
    run: python scripts/generate.py --template templates/summary.html
    dependencies:
      - scripts/generate.py
      - templates/summary.html
```

The worker still needs the runtime, such as Python. See [File Dependencies](/writing-workflows/file-dependencies).

## Node Inventories {#node-inventories}

Set `git_sync.inventory_path` to keep the server's [node inventories](/writing-workflows/node-inventory) in the repository. The path starts at the repository root, not at `git_sync.path`. The file is a JSON array in the format that `dagu nodes export` prints.

```text
repository/
├── workflows/              git_sync.path
│   └── deploy.yaml
└── inventories/
    ├── staging.json        inventory_path on the staging server
    └── production.json     inventory_path on the production server
```

Each server names its own file, so staging and production run the same workflows against different hosts. To start, export the current inventories and commit the file:

```bash
dagu nodes export > inventories/production.json
```

After every pull, Dagu makes the inventories match the file:

- An inventory in the file replaces the one with the same name, compared without case, and keeps its ID. A new name creates an inventory.
- An inventory that is not in the file is deleted.
- The whole file is checked first, as `dagu nodes import` checks it. If the file is invalid or missing, the pull fails and no inventory changes.
- The check runs even when the repository has not changed, so the next pull undoes edits made on the **Nodes** page or with `dagu nodes`. Edit the file instead.
- Dagu never writes the file, and it is not a sync item.
- Trusted host keys are not part of an inventory. Pin each node's key with `host_key` in the file. A node that keeps its name keeps any key already trusted for it.

`dagu sync pull` prints `Node inventories updated` when a pull changed them. Without `inventory_path`, Git Sync leaves the inventories alone.

## Authentication

::: code-group

```yaml [HTTPS token]
git_sync:
  repository: github.com/acme/automation
  auth:
    type: token
    token_file: /run/secrets/git-token   # or token: ${GITHUB_TOKEN}
```

```yaml [SSH key]
git_sync:
  repository: git@github.com:acme/automation.git
  auth:
    type: ssh
    ssh_key_path: /home/dagu/.ssh/id_ed25519
    ssh_passphrase_file: /run/secrets/ssh-passphrase
```

:::

A `repository` without a scheme, such as `github.com/acme/automation`, is cloned over HTTPS. Set `ssh_passphrase_file` only for a key that has a passphrase. For an SSH user other than `git`, put it in the URL: `deploy@git.example.com:acme/automation.git`.

To keep the private key off disk, set `ssh_key_path` to the `.pub` file of a key in ssh-agent. An encrypted key without a passphrase also signs through the agent when the agent holds it; this needs a key in OpenSSH format, and for an older PEM key, point `ssh_key_path` at its `.pub` file. The server uses the agent that `SSH_AUTH_SOCK` names in its environment, or on Windows, the OpenSSH Authentication Agent service. See [Keys in ssh-agent](/step-types/ssh#keys-in-ssh-agent) for running the server with an agent.

`token_file` and `ssh_passphrase_file` read the secret from a file, such as a mounted Docker or Kubernetes secret. Do not set both forms of one secret. See [Secrets From Files](/server-admin/configuration#secrets-from-files).

## Configuration Reference {#configuration}

Every key has an environment variable: `git_sync.auto_sync.interval` is `DAGU_GITSYNC_AUTOSYNC_INTERVAL`, and `git_sync.auth.token_file` is `DAGU_GITSYNC_AUTH_TOKEN_FILE`.

| Key | Default | Description |
| --- | --- | --- |
| `enabled` | `false` | Turns on Git Sync. |
| `repository` | none | `github.com/org/repo`, or an `https://`, `http://`, `ssh://`, or `git@` URL. |
| `branch` | `main` | Branch to pull from and push to. |
| `path` | repository root | Subdirectory that holds the Dagu files. |
| `inventory_path` | none | JSON file of [node inventories](#node-inventories), from the repository root. |
| `push_enabled` | `true` | `false` makes the server [read-only](#read-only-servers). |
| `auth.type` | none | `token` or `ssh`. |
| `auth.token`, `auth.token_file` | none | Access token, or a file that holds it. |
| `auth.ssh_key_path` | none | SSH private key, or the `.pub` file of a key in ssh-agent. |
| `auth.ssh_passphrase`, `auth.ssh_passphrase_file` | none | Passphrase of the key, or a file that holds it. Without one, ssh-agent signs an encrypted key in OpenSSH format that it holds. |
| `auto_sync.enabled` | `false` | Pull in the background while the server runs. |
| `auto_sync.on_startup` | `true` | With auto-sync, pull when the server starts. |
| `auto_sync.interval` | `300` | Seconds between background pulls. `0` pulls only at startup. |
| `commit.author_name` | `Dagu` | Author of published commits. |
| `commit.author_email` | `dagu@localhost` | Author email of published commits. |

## Permissions

Treat the repository as code that runs on the server. Review changes before they reach the synced branch, limit who can push to it, and keep secrets out of tracked files.

| Action | Requires, when authentication is on |
| --- | --- |
| View status, diffs, and settings | Access to all workspaces |
| Pull | The above, the developer role or higher, and `permissions.write_dags` |
| Publish, discard, move, delete, forget, clean up | The above, the developer role or higher, `permissions.write_dags`, and `push_enabled: true` |
| Change settings or test the connection | Admin role |

`permissions.write_dags` applies in every authentication mode, so with it off the web UI and API refuse pulls even without authentication.

## CLI and REST API

```bash
dagu sync status
dagu sync pull
dagu sync publish daily-report -m "Update daily report"
dagu sync publish --all -m "Update automation files"
dagu sync discard scripts/generate.py
dagu sync mv scripts/generate.py scripts/render.py
dagu sync delete scripts/render.py -m "Remove report script"
dagu sync forget old-report   # drop the record of a missing item
dagu sync cleanup             # drop the records of all missing items
```

The commands work on the local server's directories and need `git_sync.enabled`. See [CLI Reference](/getting-started/cli#sync) for every flag, and [REST API](/web-ui/api#git-sync-endpoints) for the `/api/v1/sync/*` endpoints. In REST paths, URL-encode item IDs: `scripts/report.py` becomes `scripts%2Freport.py`.

## Related

- [Wiki](/web-ui/wiki)
- [Business Calendars](/writing-workflows/business-calendars)
- [File Dependencies](/writing-workflows/file-dependencies)
- [Multi-Environment Deployments](/server-admin/deployment/multi-environment)
