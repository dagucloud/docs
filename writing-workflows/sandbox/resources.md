---
description: Set the CPUs, memory, and disk of a sandbox, see what happens when a step reaches a limit, and set how much all sandboxes of a host can use together.
---

# CPU, Memory, and Disk

Each [sandbox](./) has a limit for its CPUs, its memory, and its disk. A new sandbox has 2 CPUs, 4 GiB of memory, and 20 GiB of disk, unless its workflow or its host sets other values.

The sandboxes of a host also share [limits](#host): by default half of its memory, and 60 GiB of its disk. When there is not enough memory for another sandbox, its step waits.

## Size of a Sandbox {#size}

In the UI, open the [form of the step](./quickstart#form). The three fields are under **Where it runs > More settings**:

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

All programs in the sandbox share these values, also when several steps run in it at once:

| Key | What counts | At the limit |
| --- | --- | --- |
| `cpus` | The work of all programs | The programs run slower |
| `memory` | The memory of all programs, and files in `/dev/shm` | A process is killed, and its step usually fails with exit code 137 |
| `disk` | The files that the sandbox keeps for itself, such as installed packages, `/tmp`, and [excluded folders](./files#exclude) | The write fails with `No space left on device` |

A sandbox never uses more CPUs than the host has, also when `cpus` is higher. The working directory is a folder of the host, so its files do not count toward `disk`.

### Change the Size {#change-size}

A named sandbox keeps its size. A step that sets no size uses the sandbox as it is, so only one workflow has to set it.

When a step sets another size, it waits until no other step and no terminal uses the sandbox. Dagu then restarts the sandbox with the new size and keeps its files. For a larger size, the step can also wait for [room on the host](#full). If the sandbox cannot start with the new size, the step fails, and the sandbox keeps its former size.

A smaller `disk` works on Linux when the files fit. On a Mac, `disk` can only grow, and Dagu needs its data directory on an APFS volume for that, which is the default of macOS. To get a smaller disk on a Mac, delete the sandbox.

### Find the Right Size {#find}

Start with the defaults, and raise a value when a step reaches it. To see what a step uses, open a terminal in its named sandbox while it runs: select **Resources > Sandboxes**, the sandbox, then **Open terminal**.

```bash
free -m    # memory: "available" is what is left
df -h /    # disk
nproc      # CPUs
```

## When a Step Reaches a Limit {#reached}

The **Details** of the step and its log name the limit:

<div style="max-width: 560px">

![The details of a failed step: exit code 137, the sandbox ran out of memory at its limit of 1GiB, and the badge Reached its memory limit](/sandbox/ui-limit.png)

</div>

| You see | What to do |
| --- | --- |
| **Reached its memory limit** | Raise `memory`, or run fewer steps or jobs at once |
| **Reached its disk limit** | Raise `disk`, or delete files in the sandbox |
| An out-of-memory error of the program, without a badge | Raise `memory`. A Mac refuses a request for more memory than the sandbox has. The program can also have a limit of its own, such as the heap of Node.js |
| `No space left on device` for a file in `/dev/shm` | Raise `memory`. This folder holds at most half of it |

If killing one process does not free enough memory, the whole sandbox ends. All steps in it fail, and its files are kept.

On Linux, a program that allocates memory quickly can pass `memory` for a moment.

## Many Runs in One Sandbox {#runs}

Any number of runs can use a [named sandbox](./reuse) at the same time. They share its size, so one run can fail because another one uses too much memory.

To limit how many runs use the sandbox at once, put their workflows in one [queue](/writing-workflows/queues):

```yaml
# config.yaml of the server
queues:
  config:
    - name: dev-sandbox
      max_concurrency: 3
```

```yaml
# each workflow that uses the sandbox dev
queue: dev-sandbox
```

The queue counts runs, not the parallel steps in them. It applies to scheduled and enqueued runs. A run that you start directly, with **Start** or `dagu start`, [does not wait](/writing-workflows/queues#which-runs-wait).

To keep runs from affecting each other, leave out `name`. Each run then gets a sandbox of its own.

## Limits and Defaults of a Host {#host}

Each host limits what its sandboxes use together:

| Limit | Default | What counts |
| --- | --- | --- |
| Memory, `max_memory` | Half of the memory of the host | The `memory` of each running sandbox |
| CPUs, `max_cpus` | No limit | The `cpus` of each running sandbox |
| Disk, `max_disk` | 60 GiB | Images, agent CLIs, and all sandboxes, also stopped ones |

A running sandbox counts with its whole `memory`, whatever its programs use at the moment. For example, on a host with 32 GiB, the sandboxes have 16 GiB together. That is enough for four sandboxes of the default size, and a fifth has to wait while all four are in use. On a host with 8 GiB, only one sandbox of the default size runs at a time.

A sandbox stops after one minute without a step or a terminal. From then on, it counts only for disk.

By default, the sandboxes of a host have no CPU limit together, so no step waits for CPUs. On Linux, you can still keep CPUs free for other programs: limit Dagu itself, for example with `CPUAffinity` in its systemd unit.

### When the Host Is Full {#full}

**Memory and CPUs.** Dagu first stops sandboxes that nobody uses, beginning with the one that was idle the longest. If that does not make enough room, the step waits until another sandbox stops. Waiting steps get their turn in the order in which they came. The log says what the step waits for, and the wait counts toward the timeout of the step.

A sandbox that alone is larger than a limit never fits. Its step fails before its command starts, and the error names the limit. Lower the size, or [raise the limit](#change).

**Disk.** Dagu deletes images and agent CLIs that nothing used for 14 days, and earlier when the disk limit is reached. It downloads them again when a sandbox needs them. It never deletes a named sandbox to make room.

If there is still no room, the step fails. The error lists the unused sandboxes of its namespace, the largest first. Delete one on the [Sandboxes page](./manage#sandbox-page) or with `dagu sandbox rm NAME`, or [raise the limit](#change).

The space in use can pass the limit. A running sandbox can still grow to its own `disk`, and a download can pass the limit for a short time. Leave disk space free for both.

### Defaults for New Sandboxes {#defaults}

The host sets the image, CPUs, memory, and disk of a new sandbox when the workflow does not. The built-in image is `node:26`, and the [reference](./reference#host) lists the built-in sizes. An administrator can [change all four](#change).

- The defaults can differ between hosts. If a workflow needs a certain image or size, set it in the workflow.
- A sandbox that exists keeps its image and size when a default changes.
- If the default for CPUs or memory is above the limit of the host, a new sandbox gets the limit.

### Change the Settings {#change}

Select **Resources > Sandboxes**. A line above the sandboxes of each host shows how much of its limits they use:

![The line of a host on the Sandboxes page: Memory 4 of 24 GiB, CPUs 2 of 8, Disk 0 of 60 GiB, Unused sandboxes deleted after 14 days, and the button Settings](/sandbox/host-settings.png)

As an administrator, select **Settings** at the end of the line:

![The dialog Sandbox settings, with the groups All sandboxes together, New sandboxes, and Deletion. The field CPUs is read-only and says Set by DAGU_SANDBOX_MAX_CPUS](/sandbox/host-settings-dialog.png)

An empty field takes its default. The values from this dialog apply to all Dagu processes on that host, without a restart. A new limit counts for what starts next, also for a step that waits already. It does not stop a sandbox that runs.

You can also set the values in the configuration file of the host:

```yaml
# ~/.config/dagu/config.yaml
sandbox:
  max_memory: 24GiB
  max_disk: 100GiB
  default_memory: 8GiB
```

The page then shows these fields as read-only. The [reference](./reference#host) lists every setting with its environment variable.

### Delete Unused Sandboxes {#keep-unused}

Dagu keeps a named sandbox until a person deletes it. To have Dagu delete named sandboxes that no step and no terminal used for some time, set **Delete an unused sandbox after** in the [settings](#change), or `keep_unused` in the configuration file, such as `30d`. Their installed tools and sign-ins are deleted too.

### Several Hosts {#workers}

The host of each [worker](./workers) has its own limits and defaults. Dagu considers neither these limits nor the free memory of a host when it chooses a worker for a run. To run a large sandbox on a large host, select its worker with `worker_selector`.
