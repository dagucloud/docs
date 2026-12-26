---
description: The parts of a sandbox on Linux and macOS, what happens when a sandboxed step runs, and how files, connections, and saved state move between the host and the sandbox.
---

# Sandbox Architecture

This page explains how a [sandbox](./) works inside. You do not need it to use one. Read it to judge the design, or to understand what you see in a log.

## The Parts

<picture>
  <source media="(max-width: 640px)" srcset="/sandbox/sandbox-components-portrait.svg" width="400" height="830">
  <img src="/sandbox/sandbox-components.svg" width="720" height="500" alt="On the host, the DAG run sends the command to the sandbox owner. The owner starts the sandbox, keeps its image and files in the data directory, and makes connections to the Internet. A private channel joins the owner with init, the first process in the sandbox, which starts the commands. The working directory is mounted in the sandbox at the same path." style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

| Part | Where | What it does |
| --- | --- | --- |
| **DAG run** | Host | Schedules steps, retries, approvals, logs, and outputs, as for any step. It never enters the sandbox |
| **Owner** | Host | One process for each running sandbox. It starts the sandbox, shares folders with it, makes its connections, saves it, and stops it |
| **Init** | Sandbox | The first process. It starts each command with its own view of the shared folders, and carries connections to the owner |
| **Command** | Sandbox | The shell, script, or agent CLI of the step |

Only the command moves into the sandbox. That is why outputs, retries, and approvals work the same with and without one.

There is no daemon. The first step that needs a sandbox starts its owner, later steps connect to it, also from other runs, and it ends with the sandbox. If the owner is killed, the sandbox ends with it, so nothing is left running.

## A Step, from Start to End

```mermaid
sequenceDiagram
  participant R as DAG run
  participant O as Owner
  participant I as Init
  participant C as Command
  R->>O: open sandbox "dev"
  Note over O: no sandbox yet:<br/>pull the image, start it
  O->>I: start
  R->>O: run "npm ci && npm test"
  O->>I: share the working directory
  I->>C: start, with only the folders of this step
  C-->>R: output, through init and the owner
  C->>I: connect to registry.npmjs.org:443
  I->>O: name and port
  Note over O: check, look up,<br/>check the address, dial
  O-->>C: bytes, both ways
  C-->>R: exit code
  I->>I: end what the command started
  Note over O: idle: save after 30 s,<br/>stop after 60 s
```

A step that finds the sandbox running skips the first part. Starting a stopped sandbox takes about a second or less. Making one for the first time takes as long as the image needs to download and unpack.

## The Boundary {#boundary}

The same init and the same owner work on both systems. What differs is the kernel under the command, and what holds it.

| | Linux | macOS |
| --- | --- | --- |
| Sandbox | [gVisor](https://gvisor.dev/docs/) (`runsc`), rootless | A virtual machine of Apple's Virtualization framework |
| Kernel under the command | gVisor's, written in Go, in an ordinary process | Linux, built by Dagu from upstream sources with a minimal configuration |
| Around it | A user namespace of the Dagu user, and gVisor's system call filter on its own process | The hypervisor |
| Devices | None of the host | Two disks, one channel to the owner, the folder shares, and a source of random numbers. No network card, and no console device |
| Channel between init and owner | One Unix socket that the owner passes in | vsock |
| Shared folders | Bind mounts | virtio-fs |

Commands run as root of the sandbox, with the capabilities that a container runtime gives by default and `CAP_NET_ADMIN`. They do not have `CAP_SYS_ADMIN` or `CAP_SYS_PTRACE`, so they cannot undo the mounts that keep the folders of steps apart, nor trace init to take its channel to the owner.

## Files {#files}

```text
 /                     image, read-only  +  what the sandbox wrote
 |- /root, /usr, ...   kept with the sandbox
 '- /home/me/src/shop            <-- the host's folder, live
     '- node_modules             <-- if excluded, the sandbox's own folder
```

- **Image.** Dagu pulls it itself, without a container runtime, checks each layer against its digest, and unpacks it into one read-only file (EROFS). Sandboxes of one image share that file. No program of the image runs on the host.
- **What the sandbox writes** goes to a layer of its own: on Linux an overlay that gVisor keeps, on macOS an ext4 disk.
- **The working directory** is the host's folder itself. A change on one side is there on the other at once.
- **Each command has its own view.** Two steps with different working directories can use one sandbox at the same time, and each finds only its own at its path.
- **Links cannot widen a share.** A program could replace a folder with a link to `~/.ssh` and hope that the next step shares it. Dagu records the folders that it shared, and refuses a path through a link that lies in one of them.

## Network {#network}

The sandbox has one virtual interface, and init is at its other end:

```text
 program -> virtual interface -> init ==channel==> owner -> check -> Internet
                                  |
                                  '- answers name lookups itself
```

1. A program asks for `registry.npmjs.org`. Init answers with an address that stands for the name. Nothing leaves the sandbox.
2. The program connects to that address. Init sends the name and the port to the owner.
3. The owner checks them against the [rules](./network#rules), looks the name up, checks each address, and dials the one that passed.

An [agent](./agents#services) also reaches what Dagu serves its step: its model connection, its MCP servers, and the receiver of its token usage. Init listens at their ports of `127.0.0.1` while the CLI runs, and carries each connection over the same channel. The owner dials only the ports that a running step named.

The rules are applied on the host, by a process that the sandbox cannot reach other than through this channel. Programs cannot go around them with another resolver or a fixed address, because no other way out exists.

## Saving and Limits {#saving}

| | Linux | macOS |
| --- | --- | --- |
| Save | gVisor writes the files that the sandbox changed | The guest writes to its disk what it still holds in memory |
| When | Before a stop, when it ends at its memory limit, and for a named sandbox after 30 idle seconds | The same |
| After a crash | The state of the last save | The state of the disk, as after a power loss |
| `memory` | Dagu watches it and kills the largest process | The memory of the virtual machine, enforced by its kernel |
| `disk` | A limit on the writable layer | The size of the disk |

## What Dagu Ships {#programs}

| Host | Beside `dagu`, in `dagu-sandbox` |
| --- | --- |
| Linux | gVisor and init |
| macOS | A signed helper that starts the virtual machine, a Linux kernel, and a RAM disk with init |

Dagu runs only the versions of its own release. It checks their digests before it uses them, and never takes a `runsc` from your `PATH`.

## The Page in the UI {#ui}

The [Sandboxes page](./manage#web-ui) also shows sandboxes on workers, although a worker accepts no connection. The request waits at the coordinator, and the worker picks it up:

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  participant C as Coordinator
  participant W as Worker
  B->>S: list sandboxes, or open a terminal
  S->>C: request for this host
  W->>C: heartbeat, about once a second
  C-->>W: a request waits for you
  W->>C: open a stream (gRPC)
  Note over S,W: the coordinator joins both ends
  W-->>B: answer, or the terminal
```

The server stores none of this. A sandbox and its data stay on the host where it runs.

The complete design and its alternatives are in [RFC 039](https://github.com/dagucloud/dagu/blob/main/rfcs/039-sandboxed-steps.md), the exact behavior in [Spec 117](https://github.com/dagucloud/dagu/blob/main/specs/117-sandbox.md), and the code in [`internal/sandbox`](https://github.com/dagucloud/dagu/tree/main/internal/sandbox).
