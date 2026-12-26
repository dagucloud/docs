---
description: Set how much CPU, memory, and disk a sandbox can use, find the right size, and size a host for several sandboxes.
---

# CPU, Memory, and Disk

Two places decide what a [sandbox](./) can use:

| | Set in | Applies to |
| --- | --- | --- |
| [Size](#size) | The workflow: `cpus`, `memory`, and `disk` | One sandbox |
| [Limits of the host](#host) | Dagu's configuration: `max_running`, `max_memory`, and `max_disk` | All sandboxes of that host |

## Size of a Sandbox {#size}

A sandbox has 2 CPUs, 4 GiB of memory, and 20 GiB of disk. To change that in the UI, open the [form of the step](./quickstart#form). The three fields are under **Where it runs > More settings**:

![The fields CPUs, Memory, and Disk under More settings, with the values 4, 8GiB, and 40GiB](/sandbox/ui-resources.png)

In YAML:

```yaml
steps:
  - id: build
    sandbox:
      name: dev
      cpus: 4
      memory: 8GiB
      disk: 40GiB
    run: npm ci && npm run build
```

Each value is an upper limit. Dagu reserves nothing: a sandbox that does little takes little from the host.

| Key | What counts | At the limit |
| --- | --- | --- |
| `cpus` | All programs of the sandbox together | They run slower. `nproc` shows this number, so build tools start as many jobs. With more CPUs than the host has, the sandbox uses all of them |
| `memory` | Programs, and files in `/dev/shm` | A process is killed, and its step usually fails with exit code 137. When that does not free enough, the sandbox ends with all its steps, and keeps its files |
| `disk` | What is written outside the working directory: installed packages, `/tmp`, and [excluded folders](./files#exclude) such as `node_modules` | The write fails with `No space left on device`. The sandbox goes on |

- **Steps in one sandbox share its size.** When two steps run in `dev` at once, one can be killed for memory that the other uses. Give a heavy step a sandbox with another name.
- **The working directory has no limit.** Its files are on the host, and count for neither `disk` nor `max_disk`.
- **Use the same numbers in every DAG that shares a sandbox.** With other numbers, a step [waits until the sandbox is idle](./reuse#when-settings-differ), and Dagu restarts it.
- **On a Mac, `disk` can grow but not shrink.** To make it smaller, delete the sandbox. To grow it, Dagu needs its data directory on an APFS volume, which is the default of macOS.
- **Numbers that do not work change nothing.** The step fails, and the sandbox keeps its files and its former size.

## Many Runs in One Sandbox {#runs}

Any number of runs, also of different DAGs, can use one named sandbox at the same time. `max_running` does not limit them: it counts sandboxes, and `dev` is one, however many runs use it.

What limits them is the size, which they all share:

- When memory runs out, the process that is killed can belong to another run than the one that caused it.
- When the sandbox ends at its memory limit, the steps of every run in it fail.

To limit the runs, put the DAGs that use the sandbox in one [queue](/writing-workflows/queues):

```yaml
# config.yaml of the server
queues:
  config:
    - name: dev-sandbox
      max_concurrency: 3
```

```yaml
# each DAG that uses the sandbox dev
queue: dev-sandbox
```

Three runs then use `dev` at once, and the others wait in the queue. This holds for scheduled and enqueued runs. A run that you start directly, with **Start** or `dagu start`, [does not wait](/writing-workflows/queues#which-runs-wait). The queue counts runs, not the parallel steps in them.

To keep runs from affecting each other, leave out `name`. Each run then has a sandbox of its own, and `max_running` limits how many run at once.

## Find the Right Size {#find}

Open a terminal in a named sandbox while the step runs: **Resources > Sandboxes**, the sandbox, then **Open terminal**. Then look at what is in use:

```bash
free -m    # "available" is what is left of memory
df -h /    # disk
nproc      # CPUs
```

Start with the defaults, and raise a value when a step reaches it.

## When a Step Reaches a Limit {#reached}

The **Details** of the step and its log name the limit:

<div style="max-width: 560px">

![The details of a failed step: exit code 137, the sandbox ran out of memory at its limit of 1GiB, and the badge Reached its memory limit](/sandbox/ui-limit.png)

</div>

| You see | What to do |
| --- | --- |
| **Reached its memory limit** | Raise `memory`, or run fewer steps or jobs at once |
| An out-of-memory error of the program, without that badge | Raise `memory`. A Mac refuses a single request that cannot fit, before the limit is reached. Some programs also have a limit of their own, such as the heap of Node.js |
| **Reached its disk limit** | Raise `disk`, or delete files in the sandbox |
| `No space left on device` for a file in `/dev/shm` | Raise `memory`. This folder holds at most half of it. Its files take memory until they are deleted or the sandbox stops |
| `the sandbox asks for 16GiB of memory, over the 8GiB of sandbox.max_memory` | Lower `memory`, or raise [`max_memory`](#host) on that host |
| `sandbox.max_running is 4, and no place … is free` | Nothing: the step starts when a sandbox is idle. Its timeout counts. Raise [`max_running`](#host) when this happens often |
| `the images, builds of agent CLIs, and sandboxes of this host take …` | Delete sandboxes on the [Sandboxes page](./manage#web-ui), or raise [`max_disk`](#host) |

## Size the Host {#host}

An operator sets the limits of a host in its [configuration](./manage#limits):

```yaml
# ~/.config/dagu/config.yaml
sandbox:
  max_running: 3
  max_memory: 4GiB
  max_disk: 60GiB
```

### Memory {#host-memory}

Dagu does not add up the memory of the sandboxes. Choose the numbers so that the worst case fits:

> `max_running` × `max_memory` + what the host itself needs ≤ memory of the host

The example above takes at most 12 GiB, which leaves 4 GiB of a host with 16 GiB. The defaults, 4 sandboxes of up to 8 GiB, can take 32 GiB: lower them on a smaller host.

An idle sandbox stops after a minute and gives its memory back. On Linux, Dagu measures memory ten times a second, so a program that allocates quickly can pass its limit for a moment.

### CPU {#host-cpu}

There is no host limit for `cpus`. Sandboxes that ask for more than the host has share it, and all get slower. On Linux, sandboxes use only the CPUs that Dagu may use. To keep some free for other programs, limit Dagu, for example with `CPUAffinity=0-5` in its systemd unit.

### Disk {#host-disk}

`max_disk` counts images, downloaded agent CLIs, and the files of all sandboxes. Before Dagu makes a sandbox or downloads an image, it frees space in this order:

1. Images and CLIs that no sandbox uses, those unused the longest first.
2. Stopped named sandboxes, those unused the longest first.

It never deletes a sandbox that is in use, or one in which a person opened a shell. When the space is still not enough, the step fails and names the sandboxes to delete.

A sandbox that already runs can grow to its own `disk`, and a download can pass `max_disk` for a short time. Leave room for both.

### Several Hosts {#workers}

Each [worker](./workers) has limits of its own. Dagu does not choose a worker by its free memory or its `max_memory`: send a large sandbox to a large host with `worker_selector`.

## Related Pages

- [Manage Sandboxes](./manage): the page, the commands, and every host setting
- [Share and Reuse](./reuse): who shares a sandbox, and how long it lives
- [Linux and macOS Compared](./compatibility#differences)
