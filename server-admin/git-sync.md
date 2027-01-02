---
description: Set up Git Sync on the Files page or in config.yaml, pull workflows, scripts, Wiki pages, calendars, and skills from a Git branch, review diffs, publish edits as commits, and resolve conflicts.
---

# Git Sync

Git Sync keeps the workflows of a [namespace](/web-ui/namespaces) in a branch of a Git repository. **Pull** copies the repository's files into Dagu, and **Publish** commits edits made in Dagu and pushes them. A pull never overwrites an edit made in Dagu: the file becomes a conflict for you to resolve.

![The Files page: files grouped into Conflicts, Modified, Untracked, Missing, and Synced on the left, with a commit message and Publish 4 files to main below them, and the conflict in nightly-etl.yaml compared side by side with the repository on the right](/git-sync.png)

Use it to review workflow changes in pull requests, to keep their history, or to give staging and production the same workflows. It syncs DAG files and the scripts they use, Wiki pages, calendars, skills, A2A publishing files, and the base config of a namespace. See [Repository Layout](#repository-layout).

## Set Up Git Sync {#set-up}

Each namespace has its own Git Sync, with its own repository, or its own folder of a shared one. An admin sets it up on the [**Files**](/web-ui/files) page, for the selected namespace:

1. Select **Set up Git sync**.
2. Enter the **Repository URL**, such as `https://github.com/acme/automation.git`, and the **Branch**.
3. Under **Authentication**, enter an access token, or paste an SSH key. On GitHub, use a fine-grained token with read and write access to the repository's **Contents**.
4. Select **Connect**, then **Pull** to copy the repository's files in.

![The Set up Git sync dialog with Git URL selected: the repository https://github.com/acme/automation.git on branch main, a token, publishing on, and under More options the folder workflows, a commit author, a pull every 300 seconds, and a pull when the server starts](/git-sync-setup.png)

- **More options** sets a folder of the repository, the commit author, and scheduled pulls.
- **Publish edits made in Dagu to the repository** stays on, unless the server should only follow the branch. See [Read-Only Servers](#read-only-servers).
- **The gear button** on the page reopens these settings. They take effect when you save, without a restart.
- **Credentials are stored encrypted** with the server's encryption key. Back the key up with the data directory; see [Backup and Restore](/server-admin/backup-restore).

To keep the settings of the default namespace in `config.yaml` instead, see [Set Up in `config.yaml`](#set-up-in-config-yaml). Settings there take precedence, and the dialog shows them read-only.

### Sync Through a GitHub Account {#github-account}

With **GitHub** selected instead of **Git URL**, the server signs in through the Dagu Cloud GitHub App and stores no token. It needs the server [connected to Dagu Cloud](/overview/console-connect#from-the-web-ui).

1. Select **GitHub**, then **Link a GitHub account** if none is linked yet. Dagu Console opens, where you link the account and choose the repositories the app may reach.
2. Back in Dagu, pick the account and the repository, and select **Connect**.

A repository missing from the list is out of the app's reach: **Choose repositories on GitHub** adds it. The account is saved as a [connection](/features/connections/) of the namespace, named `github-` and the account name, such as `github-acme`.

## Review Changes {#review-changes}

The **Changes** tab of the **Files** page lists files by status, and shows the diff of the file you select against the repository. The **All** tab shows and edits [every file](/web-ui/files) of the DAG directory.

| Status | Meaning |
| --- | --- |
| **Conflict** | Changed here and in the repository |
| **Modified** | Changed here since the last pull or publish |
| **Untracked** | Created here and never published |
| **Missing** | Deleted here, but still in the repository |
| **Synced** | Same as the repository |

## Pull {#pull}

Select **Pull**, or turn on scheduled pulls in the settings. A pull:

- updates the files that were not changed here
- keeps the edits made here, and marks a file **Conflict** when the repository changed it too
- keeps the files deleted here as **Missing**, until you [publish the deletion](#publish-a-deletion) or discard it
- copies every file back when the DAGs directory holds none of the synced files, as on a new volume
- treats a new DAG file with the content of one that left the repository as a rename: the DAG [keeps its settings](#renamed-dags), except its webhook

With publishing off, a pull copies every **Missing** file back.

## Publish {#publish}

1. Check the files to publish. **Modified** and **Untracked** files are checked already.
2. Type a commit message, or keep the one shown.
3. Select **Publish** *N* **files to** *branch*.

The files go out in one commit. If the push fails, the commit is rolled back.

### New Files {#new-files}

Every new file in the DAG directory and its subfolders appears as **Untracked**: a DAG, a Wiki page, a skill, and also a script, an SQL file, or a file that a run wrote there. **Publish** and `dagu sync publish --all` publish it with your other changes, so keep what does not belong in Git [out of it](#ignore).

These new files are not listed:

- a file that a `.gitignore` ignores, by the rules of Git
- a [hidden file](/web-ui/files#hidden), such as `.env`. To commit one on purpose, use Git.
- two files with the same [ID](#item-ids), such as `scripts/deploy.yaml` and `scripts/deploy`. The page names both. Rename one.
- files past the first 1,000 new ones, or past 2,000 folders. The page then says so: add large folders, such as `node_modules`, to `.gitignore`.

The page looks for new files at most every 30 seconds, so a file that a program wrote can take that long to appear.

### Keep Files Out of Git {#ignore}

Select an **Untracked** file and click **Ignore**, or ignore its folder. Dagu adds the path to the `.gitignore` at the top of the DAG directory. Publish that file too, so that every server ignores the same paths. You can also edit it under **All**, with any pattern that Git knows:

```text
# .gitignore
/output/
*.csv
```

A file that is already in the repository stays synced, also when a `.gitignore` names it.

### Publish a Deletion {#publish-a-deletion}

A file that you deleted here is under **Missing**, and the repository still has it. Check it to delete it from the repository in the same commit as your other changes. The page names each deletion above **Publish**.

A missing file is never checked for you, because a disk that is not mounted looks the same. `dagu sync publish --all` leaves deletions out too: use `dagu sync delete`.

## Resolve a Conflict {#resolve-a-conflict}

Open the file under **Conflicts** and compare the two versions. Then choose one:

- **Use the repository version** discards the edit made here.
- **Publish mine** replaces the repository's version with the one here.

To keep both changes, copy the lines you need from the repository's version into the file in Dagu, then select **Publish mine**.

## Rename, Delete, and Discard {#file-actions}

A file's **More actions** (`...`) menu has:

- **Discard changes:** replace the file here with the repository's version.
- **Move or rename:** rename the file here and in the repository, in one commit. A file keeps its [kind](#item-ids): a file of a skill, for example, can move only to a place where it is still a file of a skill.
- **Delete from the repository:** delete the file from the repository and from this server.
- **Stop tracking:** make Git Sync forget the file, without changing it here or in the repository.

The **Missing** section can delete or stop tracking all its files at once.

## Read-Only Servers {#read-only-servers}

A server that should only follow a branch, such as production, has publishing off:

```yaml
git_sync:
  enabled: true
  repository: github.com/acme/automation
  branch: production
  push_enabled: false
  auth:
    type: token
    token_file: /run/secrets/git-token
  auto_sync:
    enabled: true
    interval: 60
```

The namespace then refuses changes to its DAGs and skills from the UI and the API, and takes new commits only by pulling. With publishing off in the default namespace, the server also refuses changes to calendars. Every other namespace also refuses changes to its base config. Promote reviewed commits between branches as described in [Multi-Environment Deployments](/server-admin/deployment/multi-environment).

## Repository Layout {#repository-layout}

Dagu reads only the files under the folder that **Folder in the repository** or `git_sync.path` names, and places each one by its location:

```text
repository/
└── workflows/                    git_sync.path
    ├── daily-report.yaml         → paths.dags_dir
    ├── scripts/generate.py       → paths.dags_dir/scripts
    ├── calendars/jp-banking.yaml → paths.calendars_dir
    ├── a2a/summarize.yaml        → paths.a2a_dir
    ├── skills/refund-policy/     → paths.dags_dir/skills
    └── wiki/                     → paths.wiki_dir
        ├── operations/runbook.md
        └── .attachments/…
```

The right side shows the default namespace. The Git Sync of another namespace copies each file to the same place in the namespace's DAG directory, `<paths.namespaces_dir>/<name>/`.

- **DAGs:** `.yaml` and `.yml` files, except `base.yaml` at the top of the folder.
- **Base config:** `base.yaml` at the top of the folder is the [base config](/server-admin/base-config) of the namespace. The default namespace reads its base config from `paths.base_config`, so its Git Sync leaves `base.yaml` out.
- **Calendars:** `calendars/<name>.yaml` directly under the path. Deeper files under `calendars/` are DAGs or supporting files. Every namespace uses the calendars in `paths.calendars_dir`, so keep them in the repository of the default namespace.
- **A2A publishing files:** `a2a/<name>.yaml` directly under the path, the [publishing files](/ai/a2a/reference#publishing-file) of agents.
- **Skills:** `skills/<name>/SKILL.md`, and the files under a skill's `references/`, `assets/`, and `scripts/`. They are the [skills](/features/skills/) of the **Skills** page, which `chat.completion` and `harness.run` steps name. The executable bit is kept. Other files under `skills/` are DAGs or supporting files.
- **Wiki:** Markdown files under `wiki/`. A repository that has `docs/` and no `wiki/` keeps using `docs/`. A repository with both fails to pull.
- **Supporting files:** every other regular file, such as scripts, SQL, templates, certificates, and binaries. The executable bit is kept.
- **Not synced:** symlinks, submodules, and files outside the folder.

Two files with the same [ID](#item-ids), such as `report.yaml` and `report.yml`, fail the pull before anything is written.

::: warning Set the folder in a shared repository
A pull copies every supporting file under the folder into the DAG directory. In a repository that holds other code, set **Folder in the repository** to the workflows directory.
:::

## Supporting Files in Workflows

A step reaches the files beside its DAG through [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir):

```yaml
steps:
  - id: generate
    run: python "$DAG_DIR/scripts/generate.py" --template "$DAG_DIR/templates/summary.html"
```

On a [distributed worker](/server-admin/distributed/), the files are not there. List them under `dependencies` so the worker receives a copy. The command stays the same:

```yaml
steps:
  - id: generate
    run: python "$DAG_DIR/scripts/generate.py" --template "$DAG_DIR/templates/summary.html"
    dependencies:
      - scripts/generate.py
      - templates/summary.html
```

The worker still needs the runtime, such as Python. See [File Dependencies](/writing-workflows/file-dependencies).

## Node Inventories {#node-inventories}

Set **Node inventory file**, or `git_sync.inventory_path`, to keep the [node inventories](/writing-workflows/node-inventory) of the namespace in the repository. The path starts at the repository root, not at the synced folder. The file is a JSON array in the format that `dagu nodes export` prints.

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

After every pull, Dagu makes the inventories of the namespace match the file:

- An inventory in the file is created, or replaces the one with the same name. Upper and lower case do not matter.
- An inventory that is not in the file is deleted.
- An edit made on the **Nodes** page or with `dagu nodes` is undone, even when the repository has not changed. Edit the file instead. Dagu never writes it.

Dagu first checks the whole file, as `dagu nodes import` does. If the file is missing or invalid, the pull fails and no inventory changes. When a pull changed the inventories, `dagu sync pull` prints `Node inventories updated`. Without an inventory file, Git Sync leaves the inventories alone.

The file does not contain the host keys that you trusted on the server. To keep the key of a node in the repository, set its `host_key` in the file. See [Node Inventory](/writing-workflows/node-inventory).

## Permissions

Treat the repository as code that runs on the server. Review changes before they reach the synced branch, limit who can push to it, and keep secrets out of tracked files.

When authentication is on, a user needs:

- **To view** the status, diffs, and settings: a role in the namespace. The diff of `base.yaml`, and the text of a file that was never published, need the developer role or higher.
- **To pull:** the developer role or higher in the namespace.
- **To publish, discard, move, delete, or stop tracking:** the same as to pull, and publishing must be on.
- **To set up, change settings, or test the connection:** the server-wide admin role.

Every action but viewing and setup also needs [`permissions.write_dags`](/server-admin/server#permissions) on. This applies in every authentication mode, so with it off the UI and API refuse pulls even without authentication. Without the permission, **Pull** is disabled and the page offers no actions on files.

## What a Renamed DAG Keeps {#renamed-dags}

A renamed DAG keeps its default profile, notification settings, incident policy, and pin. If it was suspended, it stays suspended. Its past runs stay under the old name, unless the file sets `name`.

The webhook moves only when you rename the DAG in Dagu. When a pull finds the rename, the webhook stays with the old name, and the result of the pull says so. Create a webhook for the new DAG, give its URL to the senders, and delete the old one.

A renamed DAG can also lose its settings:

- **The file was renamed and edited before the pull.** Dagu recognizes a rename by the unchanged content, so it treats the file as a new DAG. The DAG starts active.
- **Several renamed DAGs have the same content.** Dagu cannot tell which of them got which new name, so the settings and the webhooks stay under the old names. If one of the DAGs was suspended, all the renamed ones are suspended.
- **Another DAG has the old file name,** in another folder. The settings and the webhook stay with that name.
- **Another DAG already has the new file name,** in any folder or in the [library](/web-ui/namespaces#library). The settings and the webhook stay under the old name. The two DAGs also share one suspension, so a suspended DAG can become active, or queued runs and retries of the other DAG can be held back. The result of the pull or rename says when this happens. Choose an unused file name to avoid it.

## Set Up in `config.yaml` {#set-up-in-config-yaml}

`git_sync` in `config.yaml` sets the same settings as the dialog, for the default namespace only, and reads credentials from files. While it sets the repository or turns Git Sync on, the dialog shows its settings read-only.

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

With `auto_sync.enabled`, the server pulls when it starts and then every `interval` seconds. Without it, pull from the **Files** page or with `dagu sync pull`.

### Authentication

`auth.type` is `token` unless you set `ssh`, so a sync in `config.yaml` always needs a token or an SSH key.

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

Set `ssh_passphrase_file` only for a key that has a passphrase. For an SSH user other than `git`, put it in the URL: `deploy@git.example.com:acme/automation.git`.

A repository on the server itself, given as a path such as `/srv/git/dags.git` or as a `file:///srv/git/dags.git` URL, is cloned as given. It needs `git` installed on the server, as the default Docker image has it. Only admins set a repository, so no namespace manager or developer can point a namespace at the server's disk.

`token_file` and `ssh_passphrase_file` read the secret from a file, such as a mounted Docker or Kubernetes secret. Do not set both forms of one secret. See [Secrets From Files](/server-admin/configuration#secrets-from-files).

### Keys in ssh-agent {#ssh-agent}

An SSH key can stay in ssh-agent, so that Git Sync needs neither the private key file nor its passphrase. Set `ssh_key_path` to the `.pub` file of the key.

The server finds the agent through `SSH_AUTH_SOCK` in its own environment. On Windows, the default is the OpenSSH Authentication Agent service. See [Keys in ssh-agent](/step-types/ssh#keys-in-ssh-agent) for how to run the server with an agent.

`ssh_key_path` can also name an encrypted private key in OpenSSH format. Without a passphrase in the configuration, the agent signs if it holds the key. An older PEM key works only through its `.pub` file. A key pasted in the **Set up Git sync** dialog never uses the agent.

### SSH Host Keys {#ssh-host-keys}

Over SSH, Git Sync connects only to a host whose key is in `~/.ssh/known_hosts` or `/etc/ssh/ssh_known_hosts` of the OS user that runs Dagu, or in the files that `SSH_KNOWN_HOSTS` lists. This applies to keys set in the dialog and in `config.yaml`. Add the Git host's key before the first pull:

```bash
ssh-keyscan github.com >> ~/.ssh/known_hosts
```

Check the added key against the fingerprints your Git host publishes.

### All Settings {#configuration}

The [Configuration Reference](/server-admin/reference#git-sync) lists every `git_sync` key with its default and its environment variable.

## CLI and REST API

```bash
dagu sync status
dagu sync pull
dagu sync publish daily-report -m "Update daily report"
dagu sync publish --all -m "Update automation files"   # also every new file
dagu sync discard scripts/generate.py
dagu sync mv scripts/generate.py scripts/render.py
dagu sync delete scripts/render.py -m "Remove report script"
dagu sync forget old-report   # stop tracking an item
dagu sync cleanup             # stop tracking all missing items
```

The commands work on the default namespace in the local server's directories, with the settings from `config.yaml` or, when it sets none, the settings saved on the **Files** page. Git Sync must be on. See [CLI Reference](/getting-started/cli#sync) for every flag, and [REST API](/web-ui/api#git-sync-endpoints) for the `/api/v1/sync/*` endpoints.

### Item IDs {#item-ids}

The commands, the REST API, and the UI name each synced file by an ID:

| Repository file | Kind | Item ID |
| --- | --- | --- |
| `daily-report.yaml` | `dag` | `daily-report` |
| `scripts/generate.py` | `file` | `scripts/generate.py` |
| `calendars/jp-banking.yaml` | `calendar` | `calendars/jp-banking` |
| `a2a/summarize.yaml` | `a2a-publishing` | `a2a/summarize` |
| `base.yaml`, except in the default namespace | `base-config` | `base` |
| `skills/refund-policy/SKILL.md` | `skill` | `skills/refund-policy/SKILL.md` |
| `wiki/operations/runbook.md` | `doc` | `wiki/operations/runbook` |
| `wiki/.attachments/operations/runbook/chart.png` | `doc-asset` | `wiki/.attachments/operations/runbook/chart.png` |

DAG, calendar, A2A publishing file, base config, and Wiki page IDs drop the `.yaml`, `.yml`, or `.md` extension. Other IDs keep the full path. In REST paths, URL-encode IDs: `scripts/report.py` becomes `scripts%2Freport.py`.

## Related

- [Files](/web-ui/files)
- [Wiki](/web-ui/wiki)
- [Business Calendars](/writing-workflows/business-calendars)
- [File Dependencies](/writing-workflows/file-dependencies)
- [Multi-Environment Deployments](/server-admin/deployment/multi-environment)
