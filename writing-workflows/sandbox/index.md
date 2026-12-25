---
description: Run command steps and coding agents in a Linux sandbox that changes only the step's working directory, with the sandbox field.
---

# Sandbox (Beta)

A sandbox is a Linux environment on the host that runs the DAG, with its own files, processes, and network. A step with `sandbox` runs its command there. Of the host's files, the command sees and changes only the working directory and the folders of its own run.

Use it for a coding agent that should run any command without asking, or for a build script that you do not want to trust with the host. No Docker or other container runtime is needed.

::: warning Beta
`sandbox` needs a version later than v2.31.1. The field and the `dagu sandbox` commands can still change.
:::

## Quick Start

First check that the host can run sandboxes. It needs Linux, or macOS on Apple silicon. See [Hosts](./manage#hosts).

```bash
dagu sandbox check
```

Then add `sandbox` to a step:

```yaml
working_dir: ~/src/shop

steps:
  - id: test
    sandbox: { name: dev, image: node:22 }
    run: npm ci && npm test
```

The first run pulls the image and makes the sandbox `dev`. Later runs use `dev` again, with the packages that earlier runs installed.

To run a coding agent in it, see [Agents in a Sandbox](./agents).

## How It Works

```mermaid
flowchart LR
  W[Working directory<br/>on the host] <-->|same files| C
  subgraph box[Sandbox]
    C[Command of the step] --- F[Its own files<br/>and tools]
  end
  C -->|TCP| I[Public Internet]
```

- The command starts in the working directory, at the same path as on the host. Its changes are on the host at once.
- Outputs, artifacts, logs, retries, and timeouts work as for a step on the host.
- On Linux the sandbox is a [gVisor](https://gvisor.dev) sandbox, on macOS a virtual machine.
- Dagu never runs a sandboxed step on the host instead. When the host cannot start a sandbox, the step fails and says what is missing.

See [Files and Network](./access) for what the command can reach.

## Set It on a DAG or a Step

On the DAG, `sandbox` is the default of every `run` and `harness.run` step. A step sets `sandbox: false` to run on the host:

```yaml
working_dir: ~/src/shop
sandbox: { name: dev, image: node:22 }

steps:
  - id: test
    run: npm ci && npm test

  - id: report
    depends: test
    sandbox: false
    run: uptime
```

| Value | Meaning |
| --- | --- |
| An object, such as `{ name: dev }` | Describes a sandbox |
| `true` | A sandbox with every default |
| A name, such as `dev` | The sandbox that an object in the same file describes |
| `false` | Runs the step on the host. On a step only |

A step's own `sandbox` replaces the whole value of the DAG. Run `dagu validate` after you add the field: it names each step that cannot have a sandbox. [Reference](./reference) lists every key and the steps that it applies to.

## Named or Temporary

| | With `name` | Without `name` |
| --- | --- | --- |
| Shared by | Every step, run, and DAG that uses the name on this host | Steps of one run with the same settings |
| Kept | Yes, installed tools included | Deleted when the run ends |
| Use it for | Projects that you run often, and agents that sign in | Clean builds, and steps that hold a secret |

- A named sandbox stops after one idle minute and keeps its files. The next step starts it again.
- Steps that share a sandbox can run at the same time, and see each other's processes and files.
- A named sandbox keeps the image that it was made from. A step that names another image fails until you run `dagu sandbox rm dev`.
- Dagu deletes a named sandbox that no step used for 14 days, or earlier when it needs the [disk space](./manage#limits).

## Sandbox or Container

| | `sandbox` | [`container`](/writing-workflows/container) |
| --- | --- | --- |
| Needs | Linux, or a Mac with Apple silicon | Docker or Podman |
| Working directory | Shared at the same path | You declare `volumes` |
| Agent CLI | Claude Code, Codex, and goose are downloaded when missing | Must be in the image |
| Network | A list of allowed destinations | The runtime's networks |
| Dagu itself in a container | Cannot run sandboxes | Works with access to a daemon |

A step cannot use both.

## Pages in This Section

| Page | Covers |
| --- | --- |
| [Agents in a Sandbox](./agents) | Run Claude Code, Codex, and other CLIs, and sign them in |
| [Files and Network](./access) | What a command can reach, and how to keep the host safe |
| [Manage Sandboxes](./manage) | Commands, the Sandboxes page, limits, hosts, and workers |
| [Reference](./reference) | Keys, which steps can have a sandbox, and errors |
