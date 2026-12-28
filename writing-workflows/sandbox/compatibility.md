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

Sandboxes do not work on Windows, on Macs with an Intel processor, or where Dagu itself runs in a container, such as the Docker image or a Kubernetes pod. There, send the steps to a [worker](./workers) on a host of the table, or use a [container](/writing-workflows/container), also [for agents](/step-types/harness/container/).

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
- The image needs a build for the CPU of the host, and a shell. There is no emulation of x86-64. See [What an Image Needs](./images#needs).
- Extended attributes are not kept, so a program that relies on file capabilities may need another setup.
- Agent CLIs that Dagu adds work with glibc and with musl images, such as Alpine. On Linux, they need kernel 5.12 or later on the host.

## Programs {#programs}

| In a sandbox | Works | Notes |
| --- | --- | --- |
| Compilers, package managers, test runners, agent CLIs | Yes | [Some agents](./agents#limits) cannot run in a sandbox |
| Git, with worktrees | Yes | Commits have the name of git on the host. See [Git](./git) |
| `apt`, `apk`, and other installs as root | Yes | Kept in a named sandbox. See [Install Tools](./tools) |
| Databases and servers for a test | Yes | On `localhost` of the sandbox. Nothing outside can connect to them |
| File locks and change events between the host and a sandbox, or between two sandboxes | No | See [File Locks and File Watchers](./files#locks) |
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
| Smaller `disk` than before | Works when the files fit | [Does not work](./resources#change-size) |
| Unix sockets that a command makes in the working directory | Work between programs of the sandbox | Do not rely on them |
| [Excluded folders](./files#exclude) by default | None: `node_modules` is shared with the host | `node_modules` and `.venv`, kept apart from the host's, and faster than a shared folder |

## Performance {#performance}

- **Start:** A running sandbox takes the next command at once. A stopped one starts in about a second or less. The first use of an image takes longer, because Dagu [downloads it](./images#errors).
- **Speed:** Commands that start many processes or use many small files are slower than on the host, in the worst case several times. Measure a large build before you move it.
- **Idle sandboxes:** A sandbox stops after one minute without a step or a terminal, and then uses only disk.
- **Other workflows:** A workflow without `sandbox` costs nothing more.
