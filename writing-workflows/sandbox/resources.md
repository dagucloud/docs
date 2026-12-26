---
description: How much memory, CPU, and disk the sandboxes of a host may take, how to change it, what happens when the host is full, and how to size one sandbox.
---

# CPU, Memory, and Disk

The [sandboxes](./) of a host share its memory, CPUs, and disk:

- **How much they may take.** By default, half of the memory of the host and 60 GiB of its disk, all sandboxes together. CPUs have no limit. See [Limits of the Host](#host).
- **How to change it.** On the **Sandboxes** page, for each host. See [Change the Limits](#change).
- **When the host is full.** Dagu stops idle sandboxes, or the step waits for room. See [When the Host Is Full](#full).
- **What Dagu deletes.** No named sandbox, unless you ask for it. See [Delete Unused Sandboxes](#keep-unused).

Each sandbox also has a [size](#size) of its own, which its workflow can set.

## Limits of the Host {#host}

| Limit | Default | What counts |
| --- | --- | --- |
| Memory, `max_memory` | Half of the memory of the host | The `memory` of each sandbox that runs |
| CPUs, `max_cpus` | No limit | The `cpus` of each sandbox that runs |
| Disk, `max_disk` | 60 GiB | Images, agent CLIs, and all sandboxes, also stopped ones |

- Dagu counts the size of each sandbox, not what its programs use at the moment.
- An idle sandbox stops after one minute. Then it counts only for disk.
- CPUs have no limit by default, since sandboxes share the CPUs of the host, and each stays within its own `cpus`. On Linux, to keep some CPUs free for other programs, limit Dagu itself, for example with `CPUAffinity=0-5` in its systemd unit.
- Dagu never deletes a named sandbox to free space. It deletes none by itself unless you [ask for it](#keep-unused).

### Example: A Host With 32 GiB {#example}

A host with 32 GiB of memory lets its sandboxes use 16 GiB together. The other 16 GiB stay for the system and its other programs. A sandbox has 4 GiB unless its workflow sets `memory`.

| Sandboxes that run | Memory together | Result |
| --- | --- | --- |
| Four with 4 GiB | 16 GiB | All four run |
| One with 8 GiB and two with 4 GiB | 16 GiB | All three run |
| Four with 4 GiB, and a step needs a fifth | 20 GiB | Dagu stops one of the four that is idle. If none is idle, the step waits |
| One with `memory: 20GiB` | 20 GiB | Never fits. Its step fails before its command starts |

### Change the Limits {#change}

Select **Resources > Sandboxes**. The page shows the limits of each host, and changes them.

- The page stores the values on that host. So `dagu start`, the server, and a worker on that host all use them. Each host has its own: a laptop needs other limits than a large server.
- A new value applies without a restart. It counts for what starts next, also for a step that waits already. A lower limit stops nothing that runs.

In the configuration file of a host, or in its environment:

```yaml
# ~/.config/dagu/config.yaml
sandbox:
  max_memory: 24GiB    # DAGU_SANDBOX_MAX_MEMORY
  max_cpus: 8          # DAGU_SANDBOX_MAX_CPUS, 0 means no limit
  max_disk: 100GiB     # DAGU_SANDBOX_MAX_DISK
  keep_unused: 720h    # DAGU_SANDBOX_KEEP_UNUSED, 0 means never
```

A value comes from the first of these that sets it: the environment, the configuration file, the **Sandboxes** page, the default. So a value in the configuration file or in a variable wins over the page. See [Sandbox](/server-admin/reference#sandbox) in the configuration reference.

### When the Host Is Full {#full}

**Memory and CPUs.** When a step needs a sandbox that does not fit:

1. Dagu stops idle sandboxes, the one that was idle the longest first, until it fits.
2. If it still does not fit, the step waits for its turn. Steps get their turn in the order in which they came, so many small sandboxes cannot keep a large one waiting. The log of the step says what it needs, what is in use, and the limit. Its timeout counts.
3. A sandbox that is larger than a limit by itself never fits. Its step fails before its command starts. The error names the size, the limit, and its key, such as `max_memory`.

A step that restarts a sandbox with another size gives back the old share, and waits for its turn for the new one.

**Disk.** Images and agent CLIs are a cache, which Dagu downloads again when a sandbox needs it:

- Dagu deletes an image or an agent CLI that no sandbox used for 14 days.
- When the disk limit is reached, Dagu deletes the images and agent CLIs that no sandbox uses, the one unused the longest first.
- When no cache is left to delete, the step fails. Its error lists the sandboxes of its namespace that are not in use, with their sizes, the largest first. Delete one on the [Sandboxes page](./manage#sandbox-page) or with `dagu sandbox rm NAME`, or raise the limit.

A running sandbox can still grow to its own `disk`, and a download can pass the limit for a short time. Leave room for both.

### Delete Unused Sandboxes {#keep-unused}

A named sandbox stays on the host, with its installed tools and sign-ins, until a person deletes it. To have Dagu delete the named sandboxes that no step and no shell used for some time, set `keep_unused` to that time, such as `720h` for 30 days.

A sandbox without a name is different: Dagu deletes it when its run ends.

### Several Hosts {#workers}

Each [worker](./workers) has limits of its own. Dagu does not choose a worker by its free memory or by its limits: send a large sandbox to a large host with `worker_selector`.

## Size of a Sandbox {#size}

A new sandbox has 2 CPUs, 4 GiB of memory, and 20 GiB of disk, but never more CPUs or memory than the [limits of the host](#host) allow. To change that in the UI, open the [form of the step](./quickstart#form). The three fields are under **Where it runs > More settings**:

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

Each value is an upper limit for the programs of the sandbox. The host gives them memory as they need it, but the limits of the host count the whole size of each sandbox that runs.

| Key | What counts | At the limit |
| --- | --- | --- |
| `cpus` | All programs of the sandbox together | They run slower. `nproc` shows this number, so build tools start as many jobs. With more CPUs than the host has, the sandbox uses all of them |
| `memory` | Programs, and files in `/dev/shm` | A process is killed, and its step usually fails with exit code 137. When that does not free enough, the sandbox ends with all its steps, and keeps its files |
| `disk` | What is written outside the working directory: installed packages, `/tmp`, and [excluded folders](./files#exclude), such as `node_modules` on a Mac | The write fails with `No space left on device`. The sandbox goes on |

- **Write a size once.** A step that leaves out a size takes the sandbox with the size that it has. So one DAG can give `dev` 40 GiB of disk, and the other DAGs that use `dev` do not repeat it.
- **Another size restarts the sandbox.** A step that writes another size waits until the sandbox is idle. Dagu then restarts it with that size, and keeps its files. A larger size can also wait for [room on the host](#full).
- **Steps in one sandbox share its size.** When two steps run in `dev` at once, one can be killed for memory that the other uses. Give a heavy step a sandbox with another name.
- **The working directory has no limit.** Its files are on the host, and count for neither `disk` nor the disk of the host.
- **On a Mac, `disk` can grow but not shrink.** To make it smaller, delete the sandbox. To grow it, Dagu needs its data directory on an APFS volume, which is the default of macOS.
- **Numbers that do not work change nothing.** The step fails, and the sandbox keeps its files and its former size.

On Linux, Dagu measures memory ten times a second, so a program that allocates quickly can pass `memory` for a moment.

## Many Runs in One Sandbox {#runs}

Any number of runs, also of different DAGs, can use one named sandbox at the same time. The limits of the host do not limit them: `dev` counts once, however many runs use it.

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

To keep runs from affecting each other, leave out `name`. Each run then has a sandbox of its own, and the [limits of the host](#host) decide how many run at once.

## Find the Right Size {#find}

The page of a named sandbox shows the CPUs, memory, and disk that it has. Open a terminal in it while the step runs: **Resources > Sandboxes**, the sandbox, then **Open terminal**. Then look at what is in use:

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
| The step fails before its command starts, and the error names a limit of the host, such as `max_memory` | The sandbox is larger than that limit by itself. Lower its size, or raise the [limit](#change) |
| The log says that the step waits for room on the host | Nothing: the step starts when there is room. Its timeout counts. Raise the [limit](#change) when this happens often |
| The step fails because the disk of the host is full | Delete a sandbox that the error lists, or raise the [limit](#change) |

## Related Pages

- [Manage Sandboxes](./manage): the page, the commands, and every host setting
- [Share and Reuse](./reuse): who shares a sandbox, and how long it lives
- [Linux and macOS Compared](./compatibility#differences)
