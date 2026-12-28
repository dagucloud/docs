---
description: Clone or update a Git repository with git.checkout, and create or remove linked worktrees in a local repository with git.worktree.add and git.worktree.remove.
---

# Git

Three built-in actions bring Git repositories into a workflow:

| Action | Use it to |
| --- | --- |
| `git.checkout` | Clone a repository, or update an existing checkout, to a branch, tag, or commit. |
| `git.worktree.add` | Create or reuse a linked worktree in a local repository. |
| `git.worktree.remove` | Remove a linked worktree, and optionally its local branch. |

To sync the server's own DAG files with a repository, use [Git Sync](/server-admin/git-sync). For Git commands outside these actions, run `git` in a [shell step](/step-types/shell).

## Clone or Update a Repository

`git.checkout` clones the repository when `path` holds no repository, or fetches `origin` and checks out again when it does:

```yaml
steps:
  - id: checkout_source
    action: git.checkout
    with:
      repository: https://github.com/example/app.git
      ref: main
      path: ./workspace/app
    output: CHECKOUT

  - id: print_commit
    depends: checkout_source
    run: echo "Checked out ${CHECKOUT.commit}"
```

The step writes one JSON object to stdout; `output: CHECKOUT` captures it:

```json
{"operation": "checkout", "path": "/srv/dagu/workspace/app", "ref": "main", "commit": "4f8e4d4a9d81c4f4a7300a2d8e1a1c4f7e3c2b10", "cloned": true, "changed": true}
```

| Field | Description |
| --- | --- |
| `path` | Absolute checkout path. |
| `ref` | The requested `ref`. Absent when `ref` is not set. |
| `commit` | The checked-out commit. |
| `cloned` | `true` only on a fresh clone. |
| `changed` | `true` when the commit differs from the one checked out before, or on a fresh clone. |

`git.checkout` needs no `git` executable on the host.

### Pick a Branch, Tag, or Commit

`ref` takes a branch, a tag, or a full commit hash:

```yaml
steps:
  - id: checkout_release
    action: git.checkout
    with:
      repository: https://github.com/example/app.git
      ref: v1.4.2
      path: ./repos/app
      depth: 1
```

- A branch is read from `origin` on every run, so a later run picks up new commits.
- Without `ref`, the step checks out the repository's default HEAD, resolved again on every run.
- `depth: 1` makes a shallow clone and fetch. `0` or no `depth` fetches full history.

### Authenticate

Use one method: a token, a username and password, or an SSH key. Read secrets from the [secret registry](/writing-workflows/secrets):

::: code-group

```yaml [HTTPS token]
secrets:
  - name: GITHUB_TOKEN
    ref: git/github-token

steps:
  - id: checkout_private
    action: git.checkout
    with:
      repository: https://github.com/example/private-repo.git
      path: ./repos/private-repo
      token: ${env.GITHUB_TOKEN}
```

```yaml [Username and password]
secrets:
  - name: GIT_PASSWORD
    ref: git/password

steps:
  - id: checkout_private
    action: git.checkout
    with:
      repository: https://git.example.com/team/repo.git
      path: ./repos/repo
      username: deploy
      password: ${env.GIT_PASSWORD}
```

```yaml [SSH key]
steps:
  - id: checkout_private
    action: git.checkout
    with:
      repository: git@github.com:example/private-repo.git
      path: ./repos/private-repo
      ssh_key_path: /home/dagu/.ssh/deploy_key
```

:::

- `token` cannot be combined with `username` or `password`. `ssh_key_path` cannot be combined with `token` or `password`.
- For SSH, the server's host key must be in `~/.ssh/known_hosts`, or in the files that `SSH_KNOWN_HOSTS` lists.
- With `ssh_key_path`, the SSH user is `username` when set, then the user in the URL, such as `git` in `git@github.com:...`, then `git`.

#### Keys in ssh-agent

The step can also sign in with a key that ssh-agent holds:

- **Any key of the agent**: use an SSH URL and set no `ssh_key_path`, `token`, or `password`. The SSH user comes from the URL.
- **One key of the agent**: point `ssh_key_path` at its public key (`.pub`). Only that key is offered, which helps when the agent holds several, such as keys for two GitHub accounts.
- **An encrypted key file in `ssh_key_path`, without `ssh_passphrase`**: the agent signs when it holds the key. The file must be in OpenSSH format.

Dagu uses the agent that `SSH_AUTH_SOCK` names in the environment of the Dagu process. On Windows, a step with `ssh_key_path` uses the OpenSSH Authentication Agent service, and a step without it uses that service or Pageant.

### Existing Checkouts

- A `path` that is a repository is fetched and checked out in place.
- A `path` that exists but is not a repository must be an empty directory. Otherwise the step fails rather than overwrite unrelated files.
- Uncommitted changes in the checkout fail the step with `unstaged changes`. Set `force: true` only when the workflow may discard them.

### Checkout Fields

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `repository` | Yes | | Repository URL or local repository path. |
| `path` | Yes | | Checkout directory. Relative paths resolve from the step's working directory. Missing parents are created. |
| `ref` | No | Default HEAD | Branch, tag, or full commit hash. |
| `depth` | No | `0` | Shallow clone and fetch depth. `0` means full history. |
| `force` | No | `false` | Discard local changes in an existing checkout. |
| `token` | No | | HTTPS token. |
| `username` | No | `git` | HTTPS user for `password`, or SSH user for `ssh_key_path`. |
| `password` | No | | HTTPS password. |
| `ssh_key_path` | No | | Path to an SSH private key, or to the `.pub` file of a key in ssh-agent. Relative paths resolve from the step's working directory. |
| `ssh_passphrase` | No | | Passphrase of an encrypted `ssh_key_path`. Without it, ssh-agent signs if it holds the key. |

A missing `repository` or `path`, a negative `depth`, a conflicting credential, or a field that belongs to another Git action fails validation. A `ref` that resolves to nothing fails with `not found`, and a repository that cannot be cloned fails with `clone failed`.

## Linked Worktrees

A linked worktree gives a branch its own directory while sharing the repository's Git data. Use one when a run needs an isolated checkout for tests, builds, or code changes without cloning again.

```mermaid
flowchart LR
    A[git.worktree.add] -->|outputs: path, branch| B[Steps in the worktree]
    B --> C[git.worktree.remove]
```

- Both actions find the repository from the step's `working_dir`: the repository root, a directory inside it, a linked worktree, or a bare repository. They have no `repository` field.
- They run the local `git` executable, and never fetch, push, or contact a remote.
- Changes to the worktrees of one repository run one at a time, across DAG runs. Git commands run outside Dagu are not part of this.
- The default worktree directory is `<repository root>.worktrees/<branch>`, so `/work/repo` with branch `feature/auth` gets `/work/repo.worktrees/feature/auth`.

### Create a Worktree for This Run

Omit `branch` and Dagu generates one that starts with `dagu/`. A retry of the same step in the same run gets the same branch:

```yaml
working_dir: ./repo

steps:
  - id: worktree
    action: git.worktree.add

  - id: test
    depends: worktree
    working_dir: ${steps.worktree.outputs.path}
    run: go test ./...

  - id: remove_worktree
    depends: test
    action: git.worktree.remove
    with:
      path: ${steps.worktree.outputs.path}
      branch: ${steps.worktree.outputs.branch}
      delete_branch: true
```

Worktree actions publish fixed outputs, read as `${steps.<id>.outputs.<field>}`, so the step declares no `output` or `outputs`. Passing both `path` and `branch` to the remove step makes Dagu check that they name the same worktree.

### Create a Named Branch

`create_branch: true` lets the action create an explicitly named branch. `base` sets its starting point: a commit, a local branch, a branch of the remote `origin` (written without `origin/`), or a tag. It defaults to the repository's `HEAD`:

```yaml
working_dir: ./repo

steps:
  - id: feature_worktree
    action: git.worktree.add
    with:
      branch: feature/api
      create_branch: true
      base: main
      path: ../worktrees/feature-api
```

- A relative `path` resolves from the repository root, even when `working_dir` points to a subdirectory.
- When the branch already exists, the action checks it out and ignores `base`.
- The add action is safe to retry: a worktree that already exists for the branch at the path is reused as it is, with its commits and changes.
- When Git still lists a worktree whose directory is gone, the action fails. Run `git.worktree.remove` with its branch or path, then add again.

### Remove a Worktree

A worktree stays until `git.worktree.remove`, or a Git command outside Dagu, removes it. Pass `path`, `branch`, or both, as in [Create a Worktree for This Run](#create-a-worktree-for-this-run). Removing a worktree that is already gone succeeds with `worktree_removed: false`, so remove steps are safe to retry.

The branch stays unless `delete_branch: true` is set. When work would be lost, the step fails and deletes nothing, unless you allow the loss:

- **Uncommitted or untracked changes** in the worktree need `force: true`. Files that Git ignores, such as `.env`, do not count and are deleted with the worktree.
- **A branch that is not merged** into the repository's `HEAD` needs `force_delete_branch: true` as well as `delete_branch: true`.

It never removes the repository's primary working tree, and never deletes a branch that is checked out there or in another worktree.

### `git.worktree.add` Fields {#add-fields}

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `branch` | No | Generated | Local branch checked out in the worktree. |
| `path` | No | `<repository root>.worktrees/<branch>` | Worktree directory. Relative paths resolve from the repository root. |
| `create_branch` | No | `false` | Allow creating an explicitly named branch. A generated branch is always created. |
| `base` | No | Repository `HEAD` | Revision a new branch starts from. With an explicit `branch`, requires `create_branch: true`. |

### `git.worktree.remove` Fields {#remove-fields}

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `branch` | One of `branch`, `path` | | Branch whose worktree is removed. |
| `path` | One of `branch`, `path` | | Worktree directory to remove. |
| `force` | No | `false` | Remove a worktree with uncommitted or untracked changes. |
| `delete_branch` | No | `false` | Delete the local branch after removing the worktree. Requires `branch`. |
| `force_delete_branch` | No | `false` | Delete the branch even when it is not merged. Requires `delete_branch: true`. |

### Worktree Outputs

`git.worktree.add`:

| Output | Description |
| --- | --- |
| `path` | Absolute worktree path. |
| `branch` | The branch, including a generated name. |
| `commit` | The commit checked out in the worktree after the action. |
| `worktree_created` | Whether this step created the worktree. |
| `branch_created` | Whether this step created the branch. |

`git.worktree.remove`:

| Output | Description |
| --- | --- |
| `path` | Path of the worktree. When no worktree exists, the given `path`, or empty. |
| `branch` | Branch of the worktree, or the given `branch` when no worktree exists. |
| `worktree_removed` | Whether this step removed a worktree. |
| `branch_deleted` | Whether this step deleted the branch. |

A failed step publishes no outputs.
