---
description: List, open, stop, and delete named sandboxes, set the limits of a host, and see which hosts and workers can run sandboxes.
---

# Manage Sandboxes

[Named sandboxes](./#named-or-temporary) stay on the host between runs. Manage them on the command line or on the **Sandboxes** page.

## Commands {#commands}

| Command | What it does |
| --- | --- |
| `dagu sandbox check` | Says whether this host can run a sandbox. If not, it prints how to add what is missing and exits with `1` |
| `dagu sandbox ls [--json]` | Lists the named sandboxes with state, image, size, and last use |
| `dagu sandbox shell NAME [--image IMAGE] [-- COMMAND]` | Opens a shell, or runs the command, in the sandbox. Makes the sandbox when there is none |
| `dagu sandbox stop NAME` | Stops the sandbox and keeps its files |
| `dagu sandbox rm NAME` | Deletes the sandbox with its files, installed tools, and sign-ins |

```bash
dagu sandbox shell dev --image node:22      # a shell in dev
dagu sandbox shell dev -- npm install -g pnpm
dagu sandbox rm dev
```

- Run the commands as the user that runs Dagu, on the host where the sandbox is.
- `stop` and `rm` fail while a step or a shell uses the sandbox or waits for it.
- `shell` starts in `/root` and does not see the working directory of any step.
- After a person opened a shell in a sandbox, Dagu never deletes it by itself, since it can hold a sign-in.

## The Sandboxes Page {#web-ui}

**Sandboxes** in the navigation lists the named sandboxes of the server's host and of the hosts of its workers, with the steps that use each now. Select one to see its image and the `sandbox` field that uses it, and to open a terminal.

| Action | Needs |
| --- | --- |
| See the sandboxes | Permission to see workflows |
| Stop | Permission to run workflows |
| Delete | The admin role |
| **New sandbox** and **Open terminal** | The admin role, and [`terminal.enabled`](/server-admin/reference#server) |

The details of a step show its sandbox, the refused destinations, and the limits that it reached.

## Limits {#limits}

Set the limits of a host in its configuration file. Each worker uses its own:

```yaml
# ~/.config/dagu/config.yaml
sandbox:
  max_running: 4
  max_memory: 8GiB
  max_disk: 60GiB
  keep_unused: 336h
  deny_network: ["*.internal", "host.internal"]
```

| Key | Default | Meaning |
| --- | --- | --- |
| `max_running` | `4` | Sandboxes that run at once. Another step stops the one that is idle the longest, or waits |
| `max_memory` | `8GiB` | Largest `memory` that a DAG can ask for. A step that asks for more fails |
| `max_disk` | `60GiB` | Space for all images, downloaded CLIs, and sandboxes together |
| `keep_unused` | `336h` | How long an unused named sandbox, image, or CLI is kept |
| `deny_network` | none | Destinations that no sandbox reaches, whatever a DAG allows. An entry without a port means every port |

When `max_disk` is reached, Dagu deletes unused images and CLIs first, then stopped named sandboxes, those unused the longest first. It keeps sandboxes in which a person opened a shell. When that is not enough, the step fails and names the sandboxes to delete.

## Hosts {#hosts}

| Host | Needs |
| --- | --- |
| Linux on x86-64 or ARM64 | Unprivileged user namespaces, and a data directory that is not mounted `noexec`. No hardware virtualization |
| macOS on Apple silicon | The ARM64 build of Dagu, and hardware virtualization, which a Mac that is itself a VM can lack |

- On Ubuntu 23.10 and later, AppArmor restricts user namespaces. `dagu sandbox check` prints the commands that add the profile.
- The release archives, the installer script, Homebrew, the `.deb` and `.rpm` packages, and Dagu Desktop on macOS have the programs that sandboxes need. With the npm package, or Dagu Desktop on Linux, install Dagu in one of these ways to use sandboxes.
- When Dagu runs on another system or in a container, such as the Docker image or a Kubernetes pod, run the sandboxed steps on a [worker](#workers) whose host is in the table, or use a [container](/writing-workflows/container).

## Workers {#workers}

With [distributed workers](/server-admin/distributed/), a sandbox is on the host of the worker that takes the run.

- A run with a sandboxed step goes only to a worker whose host can run a sandbox. Without one, the run waits, and its reason says so.
- Run `dagu sandbox check` on the worker's host to see what it lacks. A running worker checks again each minute.
- A named sandbox belongs to one host. Use [`worker_selector`](/server-admin/distributed/worker-labels) to send runs to the worker that has it.
- A child DAG in another file needs its own `worker_selector` when it has sandboxed steps and its parent has none.
