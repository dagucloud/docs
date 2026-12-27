---
description: Run a command or a coding agent in a small Linux system of its own, so that it can change its working directory but not the rest of your machine. What it can access, how the isolation works, and where its limits are.
---

# Sandbox (Beta)

A sandbox runs the command of a step in a small, separate Linux system on your machine, the host. The command can change the files in its working directory. It cannot read your other files, and by default it cannot reach your private network.

Use a sandbox for commands that you would not trust with your own account:

- a coding agent that works without asking for permission
- a build or a package install that runs code from the Internet
- the tests of a pull request from someone else

This step runs its command in a sandbox with the name `dev`:

```yaml
working_dir: ~/src/shop

steps:
  - id: test
    sandbox: { name: dev }
    run: npm ci && npm test
```

In the Web UI, choose **In a sandbox** when you [edit a step](./quickstart#form). The [Sandboxes page](./manage#web-ui) lists the sandboxes with a name and opens a terminal in them:

![The page of the sandbox dev in the Dagu UI, with its image, CPUs, memory, disk, and size, and an open terminal in it](/sandbox/ui-terminal.png)

::: warning Beta
The `sandbox` field, the `dagu sandbox` commands, and the REST API can still change.
:::

## What a Command Can Access

Without further settings, a command in a sandbox has this access:

| Resource | Access |
| --- | --- |
| [Files of the host](./files) | It reads and writes its working directory and the folders of its run. It sees no other files. |
| [Programs](./images) | It uses the programs of a container image, not those of the host. It is root in the sandbox and can install more. |
| Environment variables | It gets those of the image and those that the workflow sets. It does not get the variables of Dagu itself. |
| [Network](./network) | It connects to public addresses. It cannot connect to the host, to private networks, or to the service where a cloud machine gets its credentials. |
| [CPU, memory, and disk](./resources) | It uses them up to the limits of the sandbox. |

You can change the image and the limits. You can also give a sandbox a list of allowed hosts, and Dagu then refuses every other connection.

## How the Isolation Works

### A Separate Kernel

A program asks the kernel, the core of the operating system, for every file, process, and connection. These requests are system calls. In a container, they go to the kernel of the host, so a flaw in it can expose the whole machine. In a sandbox, a different kernel answers them:

<picture>
  <source media="(max-width: 640px)" srcset="/sandbox/sandbox-layers-portrait.svg" width="400" height="832">
  <img src="/sandbox/sandbox-layers.svg" width="720" height="456" alt="In a container, system calls of the command reach the kernel of the host. In a sandbox on Linux, the gVisor kernel answers them, and a system call filter limits gVisor itself. In a sandbox on macOS, a Linux kernel in a virtual machine answers them." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

- **On Linux,** it is [gVisor](https://gvisor.dev), a kernel that runs as an ordinary process without root.
- **On macOS,** it is a Linux kernel in a virtual machine, which uses Apple's Virtualization framework.

### Connections Through Dagu

A sandbox is not attached to a network. For each connection, it asks a Dagu process outside the sandbox. That process checks the destination and opens the connection. Programs in the sandbox cannot go around this check, because there is no other way out.

### When a Sandbox Cannot Start

If the host cannot start a sandbox, the step fails. Dagu never runs the command on the host instead.

[Architecture](./architecture) describes the parts in detail.

## What a Sandbox Does Not Protect

- **The working directory.** The command can change or delete everything in it, including the Git history. Push the work that you want to keep.
- **Data that the command can read.** It can send its files and the secrets of its step to every host that it can connect to. A short list of allowed hosts limits this.
- **Later steps on the host.** The command can change a script or a Git hook. If a step on the host runs that file later, the changed code has all the rights of Dagu. Run such a step in a sandbox too.
- **Steps in the same sandbox.** They can read and change each other's files and processes. Use separate sandboxes for steps that must not affect each other.
- **Flaws in the isolation itself.** Through a flaw in gVisor or in Apple's virtualization, an attacker could act on the host as the user that runs Dagu. Do not rely on sandboxes to separate customers on one machine.

The [Security Model](./security) explains each guarantee and how to protect a host further.

## How Long a Sandbox Lives

Dagu starts a sandbox when a step needs it, and stops it soon after the last command ends. What happens to its files depends on the name:

- **With a name,** the sandbox keeps its files, such as installed tools. Later runs and other workflows on the same machine can use it again.
- **Without a name,** the sandbox belongs to one run. Dagu deletes it when the run ends.

Save results in the working directory, which is a folder of the host. A sandbox can lose its latest changes when the machine loses power or Dagu is killed. See [Share and Reuse](./reuse).

## Performance

- **Start:** A running sandbox takes the next command at once. A stopped one starts in about a second or less. The first use of an image takes longer, because Dagu downloads it.
- **Speed:** Commands that start many processes or use many small files are slower than on the host, in the worst case several times. Measure a large build before you move it.
- **Shared limits:** All sandboxes of a machine share a limit for memory and disk. When there is not enough memory for another one, its step waits. A stopped sandbox uses only disk.

## Where Sandboxes Work

Sandboxes work on Linux and on Macs with Apple silicon. They need no Docker, no background service, and no root. To test a machine, run `dagu sandbox check`.

They do not work on Windows, on Macs with an Intel processor, or when Dagu itself runs in a container. In these cases, a [worker](./workers) on another machine can run the sandboxed steps.

Commands in a sandbox cannot use Docker, virtual machines, GPUs, or UDP connections. See [Platforms and Compatibility](./compatibility).

## Sandbox, Container, or Host

- **Host,** the default: for commands that you trust and that use the tools of the machine.
- **[Container](/writing-workflows/container):** for commands that need a GPU, a service image, or your existing images and volumes. It needs Docker or Podman, and also works when Dagu itself runs in a container.
- **Sandbox:** for commands that must be isolated from the rest of the machine. Dagu adds coding agents such as Claude Code and Codex to it, so the image does not need them.

## Next Steps

| You want to | Read |
| --- | --- |
| Run a first sandbox and check its isolation | [Quickstart](./quickstart) |
| Run a coding agent and sign it in | [Agents in a Sandbox](./agents) |
| Let agents commit, and push their work safely | [Git](./git) |
| Add tools that the image lacks | [Install Tools](./tools) |
| Stop or delete sandboxes, and change the settings of a machine | [Manage Sandboxes](./manage) |
| Look up a setting or an error | [Reference](./reference) |
