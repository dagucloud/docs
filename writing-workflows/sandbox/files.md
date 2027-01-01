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

Dagu copies them to the work directory of the run, and the step starts in that directory. An agent that edits them changes only the copies. To let an agent work on a project, set `working_dir` to the project and list no `dependencies`.

A step with its own `working_dir` finds the copies in `$DAG_DIR`.

## Folder of the DAG {#dag-dir}

The sandbox does not share the folder of the DAG file by itself. A sandboxed step that names [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir) fails the run before its first step, unless one of these holds:

- **A step lists `dependencies`:** `DAG_DIR` then leads to the copies.
- **The working directory holds the DAG file:** for example with `working_dir: .` at the top of the DAG. The command can then change every file in that folder, the DAG too.

## Excluded Folders {#exclude}

An excluded folder is a folder in the working directory that the sandbox does not share with the host. It exists twice: the host has one, and the sandbox has another one at the same path. The command cannot see or change the one of the host.

This keeps packages for macOS apart from packages for Linux. The default depends on the host that runs the step:

| Host | Excluded by default | Why |
| --- | --- | --- |
| macOS | `node_modules` and `.venv`, in every folder of the project | The sandbox is Linux, and packages that the Mac installed do not run in it |
| Linux | Nothing | The same packages run on the host and in the sandbox |

The folder in the sandbox is empty at first. Install the packages once in the sandbox, for example with `npm ci`. The sandbox keeps them.

To exclude other folders, set `exclude`. It replaces the default on both systems, and `exclude: []` excludes nothing:

```yaml
sandbox:
  name: dev
  exclude: [node_modules, .venv, target, web/build]
```

| Entry | What it excludes |
| --- | --- |
| A name, such as `target` | Every folder with this name in the working directory, at any depth. At the top, also when the host has no such folder |
| A path with a slash, such as `web/build` or `./target` | Only this folder. `./` is the working directory |

`exclude` applies only to the step that has it. A step in the same sandbox that does not exclude the folder shares it with the host.

### Workspaces and Large Projects {#workspaces}

The name `node_modules` also covers the place beside each `package.json` that has dependencies or workspaces, and beside each `pnpm-workspace.yaml`, before anything is installed there. So `npm ci` in a workspace installs every package in the sandbox.

Dagu searches the project for the names each time a command starts. In a project with very many folders, commands start sooner with paths, such as `[./node_modules, ./.venv]`.

### Missing, Checked-In, and Removed Folders {#remove}

- **Missing:** If the host does not have the folder, Dagu creates an empty one there.
- **Checked in to Git:** A checked-in `node_modules` looks empty in the sandbox too. To use it, leave the name out of `exclude`.
- **Removed on a Mac:** `rm -rf node_modules` empties the folder of the sandbox, and an empty folder stays. A command can remove a parent folder, for example with `git worktree remove`, when its excluded folders are empty on the host. They are then removed on the host too. If one of them has packages on the host, the command fails, and those packages stay.
- **Removed on Linux:** `rm -rf` deletes the content of an excluded folder, and then fails with `Device or resource busy`. It fails in the same way for a folder that holds an excluded one.
- **Renamed or moved:** This fails on both systems.

When a folder with an excluded folder in it is gone from the host, such as a removed worktree, Dagu deletes what the sandbox kept there when the sandbox starts next. It keeps the content while the volume of the folder is not mounted.

## File Locks and File Watchers {#locks}

The host and its sandboxes share the content of a file, but not its locks and change events. Between programs of the same sandbox, both work as usual.

- **Locks:** A file lock, such as `flock`, works only within one sandbox. Programs on the host and in other sandboxes do not see it. Give steps that lock each other the same [sandbox name](./reuse). Do not write to the same SQLite database from the host and a sandbox, or from two sandboxes, at once, because changes can get lost. Close it on one side first.
- **Watchers:** A program in the sandbox that watches files, such as a test runner in watch mode, gets no event when a file changes on the host or in another sandbox. Set it to poll the files instead.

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

Give a step that uses such files a sandbox too. A precondition and the condition of a `repeat_policy` [always run on the host](./reference#steps), so do not run such files there. [Push What the Agent Changed](./git#push) shows a push.

## Variables {#variables}

The command gets these variables. When two groups have a variable of the same name, the later group wins:

1. the variables of the image
2. the variables that the DAG gives to the step: `env`, `dotenv`, `secrets`, and params
3. the [built-in variables](/writing-workflows/runtime-variables)
4. `IS_SANDBOX=1`

It gets no other variable of the Dagu process, and none of the programs of [`tools`](/writing-workflows/tools). [Install tools](./tools) with `setup`, or use an image that has them.
