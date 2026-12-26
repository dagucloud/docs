---
description: The files and variables that a sandboxed step sees, folders that it keeps apart from the host, and which later steps need a sandbox too.
---

# Files in a Sandbox

A command in a [sandbox](./) works on your real project, not on a copy.

## What It Sees {#files}

| Visible to the command | Access |
| --- | --- |
| The step's working directory | Read and write, except [excluded folders](#exclude) |
| The run's folders, `DAG_RUN_ARTIFACTS_DIR` and `DAG_RUN_WORK_DIR` | Read and write |
| Files that the DAG lists in [`dependencies`](#dependencies) | Read and write, as copies |
| The step's output file, `DAGU_OUTPUT_FILE`, and its script | Read and write |
| The repository of a [git worktree](./git#worktrees) that is the working directory | Read and write |
| Files of the step's [workload identities](/features/identity/) | Read-only, except the folder where a tool keeps its login |
| Every other file of the host | Not visible |

- Each shared path is the same as on the host. Files that the command creates there belong to the user that runs Dagu.
- What the command writes elsewhere, such as an installed package, stays in the sandbox.
- A symbolic link in the working directory leads to a path in the sandbox, not on the host.
- Set `working_dir` to the project. `dagu validate` warns when it is the home folder, the root folder, or holds Dagu's data directory.
- Everything in the working directory is readable, a `.env` file too.

## Files From `dependencies` {#dependencies}

Scripts and folders that a DAG lists in [`dependencies`](/writing-workflows/file-dependencies) are in the sandbox without further settings, at the same relative paths as on the host:

```yaml
steps:
  - id: report
    sandbox: { name: dev }
    dependencies: [scripts/generate.py, config]
    run: python3 scripts/generate.py --config config/report.yaml
```

They are copies in the run's work directory, which is then the working directory. An agent that edits them does not change the originals. To let an agent work on a project, set `working_dir` to it and list no `dependencies`.

A step with its own `working_dir` finds them in `$DAG_RUN_WORK_DIR`.

## Excluded Folders {#exclude}

An excluded folder of the working directory is the sandbox's own. The host keeps its own folder at the same path, and the command can neither see nor change it. Which folders are excluded by default depends on the host that runs the step:

| Host | Excluded by default | Why |
| --- | --- | --- |
| macOS | `node_modules` and `.venv`, in every folder of the project | Packages that the Mac installed are built for macOS, and do not run in the sandbox, which is Linux. The sandbox installs its own |
| Linux | Nothing | The packages are for Linux on both sides, so these folders are shared like any other |

Set `exclude` to choose the folders on both. It replaces the default, and `exclude: []` excludes nothing:

```yaml
sandbox:
  name: dev
  exclude: [node_modules, .venv, target, web/build]
```

| Entry | Means |
| --- | --- |
| A name, such as `target` | Each folder of that name, at any depth, and the one at the top |
| `node_modules` | The same, and the one beside each `package.json` that has dependencies or workspaces, and beside each `pnpm-workspace.yaml`, before anything is installed there |
| A path with a slash, such as `web/build` or `./target` | That folder alone. `./` is the working directory |

- The command sees an empty folder at first, so install the packages once in the sandbox, such as with `npm ci`. They are kept with it.
- If one of these folders does not exist on the host, Dagu creates an empty one there.
- A `node_modules` that is checked in to git looks empty too. Leave the name out of `exclude` to see it.
- In a project with a great many folders, paths such as `[./node_modules, ./.venv]` start each command sooner, since Dagu does not have to look for names.
- When the folder that held an excluded one is gone from the host, such as a worktree that was removed, Dagu deletes what the sandbox kept for it. It does so at the latest when the sandbox starts next. A folder on a volume that is not mounted at the moment does not count as gone.
- `exclude` belongs to the step. Another step in the same sandbox that does not exclude the folder shares it.

### Remove an Excluded Folder {#remove}

On a Mac, `rm -rf node_modules` and `git worktree remove` work as on the host:

- `rm -rf` deletes what the sandbox has in the folder. An empty folder stays at its place, and it is still the sandbox's.
- A folder that holds nothing but excluded folders, empty in the sandbox and on the host, can be removed. They go with it, on the host too.
- The host's own packages are never removed. A folder that holds them stays, and the command gets an error.
- Moving an excluded folder fails.

On Linux, a command cannot remove a folder that `exclude` names, or a folder that holds one: `rm -rf` deletes what is in it, then fails with `Device or resource busy`.

## Keep the Host Safe {#keep-the-host-safe}

A sandbox does not check what a command writes in the working directory. A later step on the host that runs a file from there does what the file says, with the rights of Dagu:

```mermaid
flowchart LR
  A[Agent in a sandbox] -->|writes| W[Makefile, script,<br/>.git/hooks, .env]
  W -->|read by| H[Step on the host]
  H --> R[Runs with<br/>Dagu's rights]
  W -->|read by| S[Step in a sandbox]
  S --> K[Stays inside]
```

This includes:

- scripts and a `Makefile`
- the scripts of `package.json`
- the hooks and the configuration in `.git`, which `git commit` and `git push` run. For a [worktree](./git#worktrees), they are those of the main checkout
- a `.env` file that the DAG loads, which sets variables for the steps of the next run

Give a step that uses such files a sandbox too. [Push What the Agent Changed](./git#push) shows a push.

## Variables {#variables}

The command gets, each replacing the one before:

1. the variables of the image
2. the variables that the DAG gives to the step: `env`, `dotenv`, `secrets`, and params
3. the [built-in variables](/writing-workflows/runtime-variables)
4. `IS_SANDBOX=1`

It gets no other variable of the Dagu process, and none of the programs of [`tools`](/writing-workflows/tools). [Install tools](./tools) with `setup`, or use an image that has them.

The command runs as root of the sandbox, which gives it no rights on the host. A `run` step uses the shell that it chooses, or `/bin/sh`. The image must have it.
