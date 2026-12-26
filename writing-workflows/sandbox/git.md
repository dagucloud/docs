---
description: Commit under your own name in a sandbox, let several agents work on one repository at once with git worktrees, review their changes in the UI, and push without running what an agent wrote on the host.
---

# Git in a Sandbox

Git in a [sandbox](./) works on your real repository, so a commit that an agent makes is there on the host at once. The image must have git. The default image has it.

## Commit Under Your Name {#identity}

Commits get the name and email address of git on the host, those of the user that runs Dagu. You configure nothing in the sandbox:

```yaml
working_dir: ~/src/shop

steps:
  - id: fix
    sandbox: { name: dev }
    action: harness.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Fix the failing tests and commit the fix.
```

- **To use another name,** set it anywhere that git reads: the repository's configuration, `git config --global` in the sandbox, or `GIT_AUTHOR_NAME` and its like in the `env` of the step. Each wins over the name of the host.
- **Nothing else of your git configuration is there.** The sandbox has no credentials, no SSH key, and no signing key of the host.
- **If git still asks who you are,** set the name in the `env` of the step. Dagu reads the host's configuration outside any repository, so a name that you set for some folders only, with `includeIf`, does not count. Git that an image built from source can miss the name too.

## Run Several Agents at Once {#worktrees}

Two agents in one folder overwrite each other's changes. Give each a [worktree](https://git-scm.com/docs/git-worktree), which is a folder with a branch of its own:

```yaml
working_dir: ~/src/shop
sandbox: { name: dev }

steps:
  - id: branches
    run: |
      test -d .worktrees/fix-a || git worktree add -b fix-a .worktrees/fix-a
      test -d .worktrees/fix-b || git worktree add -b fix-b .worktrees/fix-b

  - id: fix_a
    depends: branches
    working_dir: .worktrees/fix-a
    action: harness.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Fix issue 12 and commit the fix.

  - id: fix_b
    depends: branches
    working_dir: .worktrees/fix-b
    action: harness.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Fix issue 13 and commit the fix.
```

Both agents run at the same time. When they end, your repository has the branches `fix-a` and `fix-b`. Put `.worktrees/` in `.gitignore`.

The files of a worktree refer to the repository that it belongs to. So Dagu shares that repository, the `.git` folder of your main checkout, with the step too, and the log says so:

```text
The sandbox also sees /home/me/src/shop/.git, the repository of this git worktree.
```

Each agent sees its own worktree and the history of all branches, but not the files of the other worktree. It can change that history, as you can.

`git worktree prune` in a sandbox takes the worktrees that it does not see for deleted ones, and removes them from the repository's list. Run it on the host, or protect a worktree with `git worktree lock`.

## Give Each Run Its Own Worktree {#worktree-per-run}

When several workflows, or several runs of one, let an agent work on the same repository, make a worktree for each run and remove it at the end:

```yaml
# claude-task.yaml
params:
  - name: prompt
    type: string
    required: true

working_dir: ~/src/shop
sandbox: { name: dev, exclude: [] }

steps:
  - id: worktree
    run: git worktree add -b "dagu/$DAG_RUN_ID" ".worktrees/$DAG_RUN_ID" main

  - id: claude
    depends: worktree
    working_dir: .worktrees/${context.run.id}
    action: harness.run
    with:
      provider: claude
      prompt: "${params.prompt} Commit your work."

handler_on:
  success:
    run: git worktree remove ".worktrees/$DAG_RUN_ID"
```

Put `.worktrees/` in `.gitignore`. This example uses your [sign-in](./agents#sign-in) to Claude Code. To use an API key instead, add a [`connection`](./agents#connection).

Other workflows call it with their own prompt:

```yaml
steps:
  - id: fix
    action: dag.run
    with:
      dag: claude-task
      params: { prompt: "Fix the failing tests." }
```

All runs work in the one sandbox `dev` at the same time, each on its own files. After a run, the worktree is gone, and your repository has the branch `dagu/<run ID>` with the commits.

- **Keep `exclude: []`.** By default the sandbox keeps a `node_modules` and a `.venv` [of its own](./files#exclude) for every folder. Git then cannot remove the worktree and says `Device or resource busy`, and the packages of each run stay in the sandbox. With `exclude: []` they are in the worktree and go with it.
- **Nothing is lost by accident.** When the agent left changes that it did not commit, git refuses to remove the worktree, and the run fails. Look at the changes, then remove the worktree yourself. `git worktree remove --force` deletes them.
- **A failed run keeps its worktree,** so that a retry goes on in it. To remove it after every run, use `exit` in place of `success`, with `--force`. A retry of the failed step then has no worktree.
- **To limit how many agents run at once,** use a [queue](./resources#runs). They share the size of the sandbox and the usage limit of your subscription.

## Review the Changes in the UI {#review}

Save the changes as a diff, and let a person look at it before the workflow goes on:

```yaml
working_dir: ~/src/shop
sandbox: { name: dev }

steps:
  - id: base
    run: git rev-parse HEAD
    output: BASE

  - id: fix
    depends: base
    action: harness.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Fix the failing tests.

  - id: diff
    depends: fix
    run: git add -N . && git diff "$BASE" > "$DAG_RUN_ARTIFACTS_DIR/changes.diff"

  - id: review
    depends: diff
    action: human.task
    with:
      prompt: Review the changes.
      artifacts: [changes.diff]
```

The run waits at `review`. Select **Open actions** to see the changes, and **Complete task** to go on:

![The step review waits for a person. Its Actions tab shows changes.diff with two changed files, and the changed lines of src/total.js](/sandbox/ui-review.png)

- **The diff starts at `$BASE`,** the commit before the agent, so it also has what the agent committed. A plain `git diff` would leave out commits and everything that is staged, such as the deleted files here.
- **`git add -N .` puts new files in the diff.** It marks them in the index of your repository, without their content.
- **Run git in the sandbox, not on the host,** for the reason [below](#push).
- **To send the work back to the agent,** add [`push_back`](/writing-workflows/human-tasks#requesting-changes) to the task.

The diff shows what git reports in a sandbox that the agent used before. An agent that wants to hide a change can do so, for example with an ignore rule.

## Push What the Agent Changed {#push}

Do not run git on the host after an agent worked in the repository. The agent could have changed the hooks and the configuration in `.git`, and git would run them with the rights of Dagu. Push from another sandbox:

```yaml
working_dir: ~/src/shop

secrets:
  - name: SHOP_TOKEN
    provider: env
    key: SHOP_TOKEN

steps:
  - id: fix
    sandbox: { name: dev }
    action: harness.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Fix the failing tests and commit the fix.

  - id: push
    depends: fix
    sandbox: { network: [github.com] }
    secrets: [SHOP_TOKEN]
    run: git push "https://x-access-token:$SHOP_TOKEN@github.com/acme/shop.git" HEAD
```

- Only `push` gets the token, and no other step uses its sandbox.
- Hooks that the agent wrote still run in `push` and can read `SHOP_TOKEN`. Use a token that gives access to this repository alone.
- The actions [`git.worktree.add` and `git.worktree.remove`](/step-types/git#linked-worktrees) run on the host, and so do the hooks that they start. Where agents work, make the worktrees in a sandbox, [as above](#worktrees).
- An agent in a worktree can change the hooks of your main checkout, since both have one repository. The same care applies to git that you run there by hand.

## Which Folder to Use {#folder}

| `working_dir` is | Git in the sandbox |
| --- | --- |
| The top of a repository | Works |
| A worktree | Works. Dagu shares its repository too |
| A folder below the top, or a submodule | Says `not a git repository`. The repository lies outside the folder, so the sandbox does not have it. Use the top as `working_dir`, and `cd` in the command |

Dagu shares the repository of a worktree only when the repository lists that worktree. An agent could otherwise write a `.git` file that names any folder of the host. When Dagu does not share it, the step runs without it, and its log says why.
