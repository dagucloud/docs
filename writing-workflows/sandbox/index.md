---
description: Give a coding agent or a script a full Linux to work in, while the host shows it only the step's working directory. What a sandbox is, what it guarantees, and where it ends.
---

# Sandbox (Beta)

A coding agent is most useful when it can run any command without asking. On your machine, that means any command with your rights: it can read `~/.ssh`, delete a neighboring project, or run the install script of a package that nobody reviewed.

A sandbox removes that trade-off. Add one field to a step, and its command gets a Linux of its own, in which it may do anything. Of your host it sees the step's working directory and the folders of its run, and nothing else.

```yaml
working_dir: ~/src/shop

steps:
  - id: test
    sandbox: { name: dev }   # the only line that changes
    run: npm ci && npm test
```

There is no daemon to install, no image to build, and no volume to declare. It works the same on a Linux server and on a Mac.

In the UI, choose **In a sandbox** in the [form of the step](./quickstart#form), start the run, and open a terminal in the same sandbox:

![The page of the sandbox dev in the Dagu UI with an open terminal in it, its image and size, and the YAML that uses it](/sandbox/ui-terminal.png)

::: warning Beta
The `sandbox` field, the `dagu sandbox` commands, and the REST API can still change.
:::

## What the Command Can Reach

<picture>
  <source media="(max-width: 640px)" srcset="/sandbox/sandbox-boundary-portrait.svg" width="400" height="760">
  <img src="/sandbox/sandbox-boundary.svg" width="720" height="500" alt="The working directory is shared between the host and the sandbox, at the same path. The home folder and keys, Dagu itself, and other projects are not visible. The sandbox has its own files, processes, and users. Its TCP connections are each checked by Dagu before they reach the Internet." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

| | In the sandbox | On the host |
| --- | --- | --- |
| **Working directory** | Read and write, at the same path | The same files. Nothing is copied |
| **Every other file** | Not there | Unchanged |
| **Installed tools** | Stay in the sandbox, also for the next run | Nothing is installed |
| **Variables and secrets** | Those that the DAG gives the step | Dagu's own never leave it |
| **Network** | Public addresses, or only those that you list | The host and private networks are refused |
| **Root** | Yes, so it can install packages | No rights beyond the user that runs Dagu |

## Why It Holds

A container shares the kernel of the host: one flaw in that kernel, and a command is out. A sandboxed command never makes a system call to the kernel of the host. Another kernel answers it.

<picture>
  <source media="(max-width: 640px)" srcset="/sandbox/sandbox-layers-portrait.svg" width="400" height="832">
  <img src="/sandbox/sandbox-layers.svg" width="720" height="456" alt="In a container, system calls of the command reach the kernel of the host. In a sandbox on Linux, the gVisor kernel answers them, and a system call filter limits gVisor itself. In a sandbox on macOS, a Linux kernel in a virtual machine answers them." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

- **On Linux**, it is [gVisor](https://gvisor.dev), a kernel that runs as an ordinary program. It needs neither root nor `/dev/kvm`, so it also works on a cloud VM.
- **On a Mac** with Apple silicon, it is a small Linux virtual machine on Apple's Virtualization framework. It has no network card at all.
- **On both**, a connection leaves only through Dagu, which checks the address that it is about to dial.
- **It fails closed.** When a host cannot start a sandbox, the step fails and says what is missing. Dagu never runs it on the host instead.

[Architecture](./architecture) shows the parts and how they work together. [Security Model](./security) states each guarantee, what enforces it, and how to check it yourself.

## What It Does Not Protect

A boundary is only useful when you know where it ends:

- **The working directory is the agent's.** It can change or delete every file in it, `.git` included. Commit what you must not lose.
- **Later steps on the host can be tricked.** A `Makefile`, a script, or a git hook that the agent wrote runs with your rights when a host step runs it. Run such steps in a sandbox too.
- **The Internet is open unless you close it.** The agent can send the working directory and its secrets anywhere. List the destinations in [`network`](./network) to limit this.
- **Steps that share a sandbox trust each other.** Give a step that must stay apart a sandbox of its own.

The [full list](./security#limits) has the rest, with what to do about each.

## Choose Where a Step Runs

| | Host | [`container`](/writing-workflows/container) | `sandbox` |
| --- | --- | --- | --- |
| Boundary | None | Namespaces on the host's kernel | A kernel of its own |
| Needs | Nothing | Docker or Podman | Linux, or a Mac with Apple silicon |
| Project files | All of the host | You declare `volumes` | The working directory, at the same path |
| Tools that a step installs | On the host | Lost with the container, unless you manage one | Kept, with a `name` |
| Limits on the network | None | The runtime's networks | A list of destinations |
| Agent CLIs | You install them | In an image that you build | Claude Code, Codex, Copilot, goose, and OpenCode are added for you |
| When Dagu itself runs in a container | Works | Works, with access to a daemon | [Not supported](./compatibility#hosts) |

Use a sandbox for an agent that works without asking, and for code that you did not write: dependencies, build scripts, pull requests. Use a container when a step needs a service image, a GPU, or your existing images and volumes.

## Where to Go Next

| | Page | Read it to |
| --- | --- | --- |
| **Start** | [Quickstart](./quickstart) | Run a first workflow from the UI, and let it try to break out |
| **Use** | [Agents in a Sandbox](./agents) | Run Claude Code or Codex without permission prompts |
| | [Git](./git) | Commit under your name, run several agents at once, and push safely |
| | [Images](./images) | Choose the image, also from a private registry |
| | [Install Tools](./tools) | Add what the image lacks, once |
| | [Share and Reuse](./reuse) | Keep installed tools between steps, runs, and DAGs |
| | [Files](./files) | Know what is shared, and keep the host safe from the results |
| | [Network](./network) | Limit where a command can connect |
| | [CPU, Memory, and Disk](./resources) | Set how much of a host sandboxes may take and what a new one gets, size one, and act when a step reaches a limit |
| **Understand** | [Architecture](./architecture) | See the parts, and follow a step through them |
| | [Security Model](./security) | Judge the boundary: guarantees, attacks, and limits |
| | [Platforms and Compatibility](./compatibility) | Check your host, your install, and your programs |
| **Operate** | [Sandboxes on Workers](./workers) | Send sandboxed steps to another machine |
| | [Manage Sandboxes](./manage) | Create, open, stop, and delete them in the UI, and change the settings of a host |
| | [Reference](./reference) | Look up a key, a rule, or an error |
