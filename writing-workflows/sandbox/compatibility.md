---
description: The hosts, installs, images, and programs that work with sandboxed steps, what differs between Linux and macOS, and what to use where they do not work.
---

# Platforms and Compatibility

Check here whether your host, your install, and your programs work in a [sandbox](./). `dagu sandbox check` answers the first two for the host that it runs on.

## Hosts {#hosts}

| Host | Sandbox | Needs |
| --- | --- | --- |
| Linux on x86-64 or ARM64 | gVisor | Unprivileged user namespaces, and a data directory that is not mounted `noexec`. No root, and no hardware virtualization, so cloud VMs work |
| macOS on Apple silicon | Linux virtual machine | The ARM64 build of Dagu, not the x86-64 one under Rosetta. Hardware virtualization, which a Mac that is itself a VM can lack |
| macOS on Intel | Not supported | |
| Windows | Not supported | |
| Dagu in a container, such as the Docker image or a Kubernetes pod | Not supported, whatever the container allows | |

Where it is not supported, send the steps to a [worker](./workers) on a host that is, or use a [container](/writing-workflows/container), also [for agents](/step-types/harness/container/). The Dagu server itself can run anywhere.

### Settings on Linux {#linux}

| `dagu sandbox check` says | Seen on | Fix |
| --- | --- | --- |
| AppArmor restricts unprivileged user namespaces | Ubuntu 23.10 and later | It prints a profile for `dagu` and the command that loads it. [What this allows](./security#harden) |
| Unprivileged user namespaces are off, or the kernel allows none | Hardened hosts | It prints the `sysctl` commands |
| The data directory is mounted `noexec` | Hardened hosts | Mount it without `noexec`, or move `paths.data_dir` |

## Installs {#installs}

Sandboxes need a few programs beside `dagu`. Not every package has them:

| Install | Has them |
| --- | --- |
| Installer script, release archives, `dagu upgrade` | Yes |
| Homebrew | Yes |
| `.deb` and `.rpm` packages | Yes |
| Dagu Desktop on macOS | Yes |
| Dagu Desktop on Linux | No |
| npm package | No |
| A `dagu` binary copied alone | No. Copy the folder `dagu-sandbox` beside it too |

After an upgrade, restart Dagu. A process that still runs the old version opens no new sandbox and says so.

## Images {#images}

- Any OCI image for Linux works, from any registry over HTTPS. No container runtime is needed.
- The image must have a build for the CPU of the host: ARM64 on a Mac. There is no emulation of x86-64.
- It needs the shell that the step uses, `/bin/sh` by default. Its `ENTRYPOINT`, `CMD`, `USER`, and `WORKDIR` are not used.
- Extended attributes are not kept, so a program that relies on file capabilities may need another setup.
- Agent CLIs that Dagu adds work with glibc and with musl images, such as Alpine. On Linux, they need kernel 5.12 or later on the host.

## Programs {#programs}

| In a sandbox | Works | Notes |
| --- | --- | --- |
| Compilers, package managers, test runners, agent CLIs | Yes | |
| Git, with worktrees | Yes | Commits have the name of git on the host. See [Git](./git) |
| `apt`, `apk`, and other installs as root | Yes | Kept in a named sandbox. See [Install Tools](./tools) |
| Databases and servers for a test | Yes | On `localhost` of the sandbox. Nothing outside can connect to them |
| TCP to public addresses | Yes | At most 1024 connections at once |
| UDP, such as HTTP/3 | No | Name lookup works |
| `ping` and other ICMP | No | |
| Lookups of other records than addresses, such as `SRV`, `MX`, or `TXT` | No | For example `mongodb+srv://`. Use a form of the address without them |
| Docker, Podman, or a virtual machine inside | No | Use [`docker.run`](/step-types/docker) or a container step on the host |
| GPUs and other devices | No | |
| macOS programs, such as Xcode | No | The sandbox is Linux, on a Mac too |
| `mount` | Only in a user namespace of its own | |

gVisor does not have every feature of Linux. Its [compatibility guide](https://gvisor.dev/docs/user_guide/compatibility/) lists what is missing. A program can work on a Mac and fail on Linux for this reason, so test on the system that you deploy to.

## Linux and macOS Compared {#differences}

The YAML is the same on both. These things differ:

| | Linux | macOS |
| --- | --- | --- |
| Memory | Used as programs need it | Grows as needed. macOS gets it back when the sandbox stops |
| Smaller `disk` than before | Works when the files fit | The step fails. Delete the sandbox, or set the former size |
| Unix sockets that a command makes in the working directory | Work between programs of the sandbox | Do not rely on them |
| [Excluded folders](./files#exclude) by default | None: `node_modules` is shared with the host | `node_modules` and `.venv`, kept apart from the host's, and faster than a shared folder |

## Performance {#performance}

- **A DAG without `sandbox`** costs nothing more.
- **Start.** About a second or less for a stopped sandbox, and no wait for a running one. The first use of an image downloads it, and the step's log shows how far it is.
- **Downloads.** One image at a time on each host. A step that waits for its turn says so in its log; a step whose image is already there does not wait. A slow download goes on, but a registry that sends nothing for a minute fails the step, and the error names it.
- **Work.** Starting many processes and touching many small files is slower than on the host, several times in the worst case. Measure your own build before you move a large one.
- **Idle.** A sandbox stops after a minute and then uses only disk. The total stays within the [disk limit of the host](./resources#host), however many runs there are.

## Maturity {#maturity}

Sandboxes are in beta. For each change to them, CI runs real sandboxes on Ubuntu 24.04 (x86-64). Hosted Mac runners cannot start virtual machines, so macOS is tested by hand on Apple silicon.

Not supported yet: [some agents and options](./agents#limits), and sandboxes where Dagu runs in a container.
