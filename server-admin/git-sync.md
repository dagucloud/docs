---
description: Set up Git Sync on the Git Sync page or in config.yaml, pull workflows, scripts, Wiki pages, calendars, and skills from a Git branch, review diffs, publish edits as commits, and resolve conflicts.
---

# Git Sync

Git Sync keeps the server's workflows in a Git repository. A pull copies DAG files, the scripts and templates they use, Wiki pages, Wiki attachments, business calendars, A2A publishing files, and skills from a branch into Dagu. A publish commits edits made in Dagu and pushes them to the same branch.

![The Git Sync page: files grouped into Conflicts, Modified, Untracked, Missing, and Synced on the left, with a commit message and Publish 3 files to main below them, and the conflict in nightly-etl.yaml compared side by side with the repository on the right](/git-sync.png)

Open **Git Sync** under **Resources** in the navigation. An admin sets it up there, and users who can edit DAGs pull and publish there. To keep the settings with the server's configuration instead, see [Set Up in `config.yaml`](#set-up-in-config-yaml).

```mermaid
flowchart LR
    R[(Remote repository<br/>branch)] <-- "pull / push" --> C["Local clone in<br/>data/gitsync"]
    C <-- "copy / publish" --> L["DAGs, Wiki, and<br/>calendar directories"]
```

A pull never overwrites a file that was changed in Dagu. That file becomes a conflict for you to resolve.

## Set Up Git Sync {#set-up}

1. Open **Git Sync** and select **Set up Git sync**. Only admins see the button.
2. Keep **Git URL** selected. To sign in with a GitHub account instead of a token, see [Sync Through a GitHub Account](#github-account).
3. Enter the **Repository URL**, such as `https://github.com/acme/automation.git`, and the **Branch**.
4. Under **Authentication**, choose how the server signs in to the repository:
   - **Access token over HTTPS**: enter the **Token**. On GitHub, use a fine-grained personal access token with read and write access to the repository's **Contents**.
   - **SSH key**: paste the **SSH private key**, and fill in **Passphrase of the SSH key** if the key has one. Use the SSH form of the URL, such as `git@github.com:acme/automation.git`, and see [SSH Host Keys](#ssh-host-keys).
5. Leave **Publish edits made in Dagu to the repository** on, unless the server should only follow the branch. See [Read-Only Servers](#read-only-servers).
6. To sync one folder of the repository, set the commit author, or pull on a schedule, open **More options**.
7. Select **Connect**.

![The Set up Git sync dialog with Git URL selected: the repository https://github.com/acme/automation.git on branch main, a token, publishing on, and under More options the folder workflows, a commit author, a pull every 300 seconds, and a pull when the server starts](/git-sync-setup.png)

The settings take effect when you save, without a restart. Select **Pull** on the page to copy the repository's files in. With **Pull when the server starts** on, the save pulls at once.

### Settings {#settings}

Later, the gear button on the page, **Git sync settings**, opens the same dialog. Each field sets one key of [`git_sync` in `config.yaml`](#configuration):

| Field | Description | Key |
| --- | --- | --- |
| **GitHub**, **Git URL** | Sign in through a [GitHub account linked in Dagu Cloud](#github-account), or with a token or SSH key. | none |
| **Repository URL** | `github.com/org/repo`, or an `https://`, `http://`, `ssh://`, or `git@` URL. A host and path without a scheme is cloned over HTTPS. | `repository` |
| **Branch** | Branch to pull from and push to. Starts as `main`. | `branch` |
| **Authentication** | **Access token over HTTPS** or **SSH key**. | `auth.type` |
| **Token** | Access token for HTTPS. | `auth.token` |
| **SSH private key** | The private key itself, such as one that starts with `-----BEGIN OPENSSH PRIVATE KEY-----`. | none: `config.yaml` names a key file in `auth.ssh_key_path` |
| **Passphrase of the SSH key** | Only for a key that has one. | `auth.ssh_passphrase` |
| **Publish edits made in Dagu to the repository** | Off makes the server [read-only](#read-only-servers). On by default. | `push_enabled` |
| **Folder in the repository** | Subdirectory that holds the Dagu files. Empty syncs the whole repository. See [Repository Layout](#repository-layout). | `path` |
| **Commit author name**, **Commit author email** | Author of published commits. Empty uses `Dagu` and `dagu@localhost`. | `commit.author_name`, `commit.author_email` |
| **Pull from the repository on a schedule** | Pulls every **Interval in seconds**: a whole number from 1 to 31536000, one year. Starts at 300. | `auto_sync.enabled`, `auto_sync.interval` |
| **Pull when the server starts** | Pulls when the server starts, and when you save the settings. | `auto_sync.on_startup` |
| **Node inventory file** | JSON file of [node inventories](#node-inventories) that each pull applies, from the repository root. Empty leaves the inventories alone. | `inventory_path` |
| **Sync with a Git repository** | Shown after setup. Off keeps the settings and stops pulls and publishes. | `enabled` |

- **Only admins** can open the dialog, save it, and select **Test connection**. Other users do not see the gear button. While Git Sync is off, they see **An admin can sync DAGs and Wiki pages with a Git repository in the Git sync settings.**
- **The dialog checks the form** before it saves: a repository, a branch, and a token or SSH key are required, and the interval must be a whole number of seconds from 1 to one year. The server also refuses an HTTPS URL that has a user name or token in it, such as `https://user:token@github.com/acme/automation.git`. Put the token in **Token**.
- **Credentials are write-only.** After a save, the dialog shows only **Set. Leave it empty to keep it, or enter a new one.** **Remove** deletes the stored value when you save, and **Keep it** undoes that.
- **Credentials are stored encrypted** in `<data_dir>/git-sync/config.json`, with the server's encryption key. Without the key, they cannot be read, so back it up with the data directory. See [Backup and Restore](/server-admin/backup-restore).
- **Test connection** checks the saved settings, not unsaved edits in the form. On success it shows **The saved settings reach the repository.**
- **A new repository or branch** takes effect at the next pull, which clones it again.
- **A new folder** is pulled at once. Until that pull finishes, the page shows **Switching to the folder** *path*, and publishing, deleting, and moving wait.
- **`git_sync` in `config.yaml` takes precedence.** When `config.yaml` or the `DAGU_GITSYNC_*` environment variables set the repository or turn Git Sync on, the dialog shows those settings read-only and offers no **Save**. Change them there, or remove them to manage the settings on the page.

### Sync Through a GitHub Account {#github-account}

With **GitHub** selected, the server signs in through the Dagu Cloud GitHub App instead of a token. You pick the repository from a list, and Dagu Cloud hands the server a token for that repository when it pulls or pushes. No personal access token is stored on the server.

It needs:

- **The server connected to Dagu Cloud.** Until it is, the dialog shows **Connect this server to Dagu Cloud in Settings to sync with a GitHub account without keeping a token here.** See [Connect a Server](/overview/self-host-license#from-the-web-ui). A server that is connected starts a new setup on **GitHub**.
- **[Connections](/features/connections/) turned on**, as they are by default. Without them, the dialog has no **GitHub** choice.

To set it up:

1. In **Set up Git sync**, select **GitHub**.
2. If no account is linked yet, select **Link a GitHub account**. Dagu Console opens in a new tab, where you link the account and choose the repositories the GitHub App may reach. Then return to the Dagu window: the dialog reads the accounts again.
3. Pick the **GitHub account**. **Link another GitHub account** adds one more.
4. Under **Repository**, pick the repository. Type in the box to filter the list. A lock marks a private repository, and the default branch shown beside it fills **Branch**.
5. Select **Connect**.

- **A repository that is not listed** is out of the GitHub App's reach. **Choose repositories on GitHub** opens the app's settings on GitHub, where you add it, or **Choose repositories in Dagu Console** when GitHub's page is not known. The list reloads when you return to the window.
- **The account becomes a connection.** On save, Dagu adds it as a connection named `github-` followed by the account name in lowercase, such as `github-acme`, in the `global` workspace. It gets write access when publishing is on; with publishing off, read access is enough.
- **An account that needs attention** shows as *login* **(needs reconnect)**, with a note to reconnect it in Dagu Console. **The GitHub App no longer reaches** *repository* means the saved repository was removed from the app's reach.

## Review Changes on the Git Sync Page {#review-changes}

The header shows the repository and folder, the branch, when the last sync ran and its commit, **Pulls every** *interval* when a schedule is on, and **Read-only** when publishing is off. Its buttons are **Refresh status**, **Git sync settings** for admins, and **Pull**. The page reads the status again every 30 seconds.

The file list groups files by status, with what needs a decision first. **Synced** stays folded while there are changes; select a section's name to fold or unfold it. To narrow the list, type in **Filter files**, or press `/` to jump there, or pick a type in the **File type** menu: **DAGs**, **Calendars**, **A2A publishing files**, **Wiki pages**, **Attachments**, **Skills**, or **Supporting files**. The menu lists only the types present, with their counts.

| Status | Meaning | CLI and API |
| --- | --- | --- |
| **Conflict** | Changed here and in the repository. Also: changed here and deleted in the repository, or never synced and different from the repository's file at the same path. | `conflict` |
| **Modified** | Changed here since the last pull or publish. | `modified` |
| **Untracked** | Created here and never published. | `untracked` |
| **Missing** | Deleted here. The repository still has it. | `missing` |
| **Synced** | Same as the repository. | `synced` |

Select a file to see how it differs from the repository. The line under its name says what its status means, such as who changed a conflicting file in the repository, at which commit, and with what commit message.

- **Side by side** shows the repository's version, **Repository at** *commit*, beside **This server**. **Inline** shows one column. The buttons appear for a **Modified** or **Conflict** text file that the repository still has, and the browser remembers the choice.
- A **Synced** file shows its content. An **Untracked** file shows every line as added, and a **Missing** file every line as removed.
- Unchanged lines fold into **Show** *N* **unchanged lines**.
- A binary file shows the size of each version. A change of the executable bit shows as **Mode: remote executable, local regular**, or the other way around.
- In a narrow window, the file opens in a dialog.

In the list, the arrow keys or `j` and `k` move between files and show each one, `Space` checks a file, and `Enter` opens it.

## Pull {#pull}

Select **Pull**. A message reports how many files were pulled and removed. With a schedule or **Pull when the server starts**, the server also pulls on its own.

What a pull does with each file:

- **Synced** files take the repository's version.
- **Modified** files keep the edit made here. If the repository changed them too, they become **Conflict**.
- A file deleted in the repository is deleted here when it is unchanged, and becomes **Conflict** when it was edited. Empty directories left behind are removed.
- **Missing** files are copied back from the repository. To remove one for good, [delete it from the repository](#file-actions).
- A file that Git Sync never tracked, such as one created before Git Sync was set up, keeps its content. When the repository has a different file at the same path, it becomes **Conflict**. A local `etl.yaml` counts as the repository's `etl.yml` when no local `etl.yml` exists, and the other way around; the conflict then takes the repository's extension.

When a pull fails, the page shows **The last sync failed** with the error.

## Publish Edits {#publish}

The publish box at the bottom of the file list commits the checked files and pushes them in one commit. It appears for users who can [publish](#permissions), while publishing is on and some file is **Modified** or **Untracked**.

1. Check the files to publish. **Modified** and **Untracked** files are checked as they appear, and a section's checkbox checks all of its files. **Conflict** and **Missing** files are not published from here.
2. Type a **Commit message**, or leave it empty to use the one shown, such as `Update invoice-sync, payroll-export`.
3. Select **Publish** *N* **files to** *branch*, or press `Ctrl`+`Enter` (`Cmd`+`Enter` on a Mac) in the message.

Dagu commits as the commit author in the settings and pushes to the branch. If the push fails, the commit is rolled back. When some files fail, the others are still published, **Some files were not published** lists the failures, and the failed files stay checked.

To publish one file, open it and select **Publish**, then enter a **Commit message** or keep `Update` *item*, and select **Publish**.

Dagu finds new DAG files at the top of the DAGs directory, and new Wiki pages, attachments, calendars, skill files, and A2A publishing files created on the server. It does not find new supporting files. Commit those to the repository and pull.

## Resolve a Conflict {#resolve-a-conflict}

Open the file under **Conflicts** and compare the two versions side by side. Then choose one:

- **Use the repository version** discards the edit made here and takes the repository's version. It asks first, and it cannot be undone.
- **Publish mine** replaces the repository's version with the one here. The dialog says **The repository changed this file too. Publishing replaces its version with the one here.** Enter a **Commit message** and select **Replace and publish**.

To keep both changes, copy the lines you need from the repository's version into the file in Dagu, then select **Publish mine**.

## Move, Delete, and Stop Tracking Files {#file-actions}

A file's header has buttons for its usual actions, and **More actions** (`...`) for the rest:

| Status | Buttons | More actions |
| --- | --- | --- |
| **Conflict** | **Use the repository version**, **Publish mine** | **Move or rename**, **Delete from the repository**, **Stop tracking** |
| **Modified** | **Discard changes**, **Publish** | **Move or rename**, **Delete from the repository** |
| **Untracked** | **Publish** | **Stop tracking** |
| **Missing** | **Stop tracking**, **Delete from the repository** | **Move or rename** |
| **Synced** | none | **Move or rename**, **Delete from the repository** |

| Action | Effect |
| --- | --- |
| **Discard changes** | Replaces the file here with the repository's version. Asks first, and cannot be undone. |
| **Move or rename** | Renames the file here and in the repository in one commit. Enter the **New Item ID**, such as `scripts/render_report.py`, or `backup-postgres` for a DAG, and a **Commit Message**, or keep `Move` *old* `to` *new*. The file keeps its type, and the edits of a **Modified** file are published with it. A **Conflict** file moves only with **Force move (override conflicts)** checked. |
| **Delete from the repository** | Deletes the file from the repository and from this server, in a commit named `Delete` *item*. Edits made here are lost. Asks first. |
| **Stop tracking** | Drops Git Sync's record of the file, and changes nothing on disk or in the repository. From then on, Git Sync treats the file as one it never tracked. A DAG, Wiki page, calendar, skill file, or A2A publishing file still on the server shows as **Untracked**. The next pull copies in a file that the repository has and the server does not, and marks it **Conflict** when both have it and they differ. |

To act on many files at once:

- **The Missing section** has **Stop tracking all missing files**, and **Delete all missing files from the repository**, which asks for a **Commit Message** and deletes them in one commit.
- **The selection menu** (`...`) beside the publish button has **Clear selection** and **Delete** *N* **files from the repository…**. It deletes the checked files, except **Untracked** ones, from the repository and the server in one commit, and warns when edits made here will be lost.

Publishing, moving, and deleting need publishing on. **Discard changes** and **Stop tracking** do not change the repository, but the server still refuses them on a [read-only server](#read-only-servers).

## Read-Only Servers {#read-only-servers}

A server that should only follow a branch, such as production, has **Publish edits made in Dagu to the repository** off, or `push_enabled: false` in `config.yaml`:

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

The server then refuses every change to DAGs, calendars, and skills from the UI and API, and every Git Sync action there except pull. The page shows **Read-only** in the header and **Publishing is off: this server pulls from the repository and changes nothing in it.** under the file list. Admins can select **Turn on publishing** there to open the settings, unless `config.yaml` sets them.

The server takes new commits through scheduled pulls. `dagu sync pull` on the server host pulls on demand. **Pull** on the **Git Sync** page and `POST /api/v1/sync/pull` do too, but only with `permissions.write_dags` on; with it off, only scheduled pulls and the CLI pull. Promote reviewed commits between branches as described in [Multi-Environment Deployments](/server-admin/deployment/multi-environment).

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

Each synced file is an item with an ID and a kind. The UI, `dagu sync`, and the REST API name items by ID:

| Repository file | Kind | Item ID |
| --- | --- | --- |
| `daily-report.yaml` | `dag` | `daily-report` |
| `scripts/generate.py` | `file` | `scripts/generate.py` |
| `calendars/jp-banking.yaml` | `calendar` | `calendars/jp-banking` |
| `a2a/summarize.yaml` | `a2a-publishing` | `a2a/summarize` |
| `skills/refund-policy/SKILL.md` | `skill` | `skills/refund-policy/SKILL.md` |
| `wiki/operations/runbook.md` | `doc` | `wiki/operations/runbook` |
| `wiki/.attachments/operations/runbook/chart.png` | `doc-asset` | `wiki/.attachments/operations/runbook/chart.png` |

DAG, calendar, A2A publishing file, and Wiki page IDs drop the `.yaml`, `.yml`, or `.md` extension. Other IDs keep the full path.

- **DAGs:** `.yaml` and `.yml` files, except `base.yaml`, which is never synced.
- **Calendars:** `calendars/<name>.yaml` directly under the path. Deeper files under `calendars/` are DAGs or supporting files.
- **A2A publishing files:** `a2a/<name>.yaml` directly under the path, the [publishing files](/ai/a2a-agents#publishing-file) of agents.
- **Skills:** `skills/<name>/SKILL.md`, and the files under a skill's `references/`, `assets/`, and `scripts/`. They are the [skills](/features/skills) of the **Skills** page, which `chat.completion`, `agent.run`, and `harness.run` steps name. The executable bit is kept. A move keeps a skill file a skill file, and a supporting file a supporting file. Other files under `skills/` are DAGs or supporting files.
- **Wiki:** Markdown files under `wiki/`. A repository that has `docs/` and no `wiki/` keeps using `docs/`. A repository with both fails to pull.
- **Supporting files:** every other regular file, such as scripts, SQL, templates, certificates, and binaries. The executable bit is kept.
- **Not synced:** symlinks, submodules, and files outside the folder.

Two files that map to the same ID, such as `report.yaml` and `report.yml`, fail the pull before anything is written.

::: warning Set the folder in a shared repository
A pull copies every supporting file under the folder into `paths.dags_dir`. In a repository that holds other code, set **Folder in the repository** to the workflows directory.
:::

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

Set **Node inventory file**, or `git_sync.inventory_path`, to keep the server's [node inventories](/writing-workflows/node-inventory) in the repository. The path starts at the repository root, not at the synced folder. The file is a JSON array in the format that `dagu nodes export` prints.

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

`dagu sync pull` prints `Node inventories updated` when a pull changed them. Without an inventory file, Git Sync leaves the inventories alone.

## Set Up in `config.yaml` {#set-up-in-config-yaml}

`git_sync` in `config.yaml` sets the same settings as the dialog, and reads credentials from files. While it sets the repository or turns Git Sync on, the dialog shows its settings read-only.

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

To keep the private key off disk, set `ssh_key_path` to the `.pub` file of a key in ssh-agent. An encrypted key without a passphrase also signs through the agent when the agent holds it; this needs a key in OpenSSH format, and for an older PEM key, point `ssh_key_path` at its `.pub` file. The server uses the agent that `SSH_AUTH_SOCK` names in its environment, or on Windows, the OpenSSH Authentication Agent service. See [Keys in ssh-agent](/step-types/ssh#keys-in-ssh-agent) for running the server with an agent. A key pasted in the dialog never signs through the agent.

`token_file` and `ssh_passphrase_file` read the secret from a file, such as a mounted Docker or Kubernetes secret. Do not set both forms of one secret. See [Secrets From Files](/server-admin/configuration#secrets-from-files).

### SSH Host Keys {#ssh-host-keys}

Over SSH, Git Sync connects only to a host whose key is in `~/.ssh/known_hosts` or `/etc/ssh/ssh_known_hosts` of the OS user that runs Dagu, or in the files that `SSH_KNOWN_HOSTS` lists. This applies to keys set in the dialog and in `config.yaml`. Add the Git host's key before the first pull:

```bash
ssh-keyscan github.com >> ~/.ssh/known_hosts
```

Check the added key against the fingerprints your Git host publishes.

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
| `auth.type` | `token` | `token` or `ssh`. |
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
| Open the **Git Sync** page, view status, diffs, and settings | Access to all workspaces |
| Pull | The above, the developer role or higher, and `permissions.write_dags` |
| Publish, discard, move, delete, stop tracking | The above, the developer role or higher, `permissions.write_dags`, and publishing on |
| Set up, change settings, or test the connection | Admin role |

`permissions.write_dags` applies in every authentication mode, so with it off the UI and API refuse pulls even without authentication. Without the permission, **Pull** is disabled and the page offers no actions on files.

## CLI and REST API

```bash
dagu sync status
dagu sync pull
dagu sync publish daily-report -m "Update daily report"
dagu sync publish --all -m "Update automation files"
dagu sync discard scripts/generate.py
dagu sync mv scripts/generate.py scripts/render.py
dagu sync delete scripts/render.py -m "Remove report script"
dagu sync forget old-report   # stop tracking an item
dagu sync cleanup             # stop tracking all missing items
```

The commands work on the local server's directories, with the settings from `config.yaml` or, when it sets none, the settings saved on the **Git Sync** page. Git Sync must be on. See [CLI Reference](/getting-started/cli#sync) for every flag, and [REST API](/web-ui/api#git-sync-endpoints) for the `/api/v1/sync/*` endpoints. In REST paths, URL-encode item IDs: `scripts/report.py` becomes `scripts%2Freport.py`.

## Related

- [Wiki](/web-ui/wiki)
- [Business Calendars](/writing-workflows/business-calendars)
- [File Dependencies](/writing-workflows/file-dependencies)
- [Multi-Environment Deployments](/server-admin/deployment/multi-environment)
