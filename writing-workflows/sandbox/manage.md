---
description: List, open, stop, and delete named sandboxes, and set the limits of a host.
---

# Manage Sandboxes

[Named sandboxes](./reuse#named-or-temporary) stay on the host between runs. Manage them on the **Sandboxes** page of the UI, with the `dagu sandbox` commands, or [from an agent](#mcp).

## The Sandboxes Page {#web-ui}

Select **Resources > Sandboxes**. The page lists the named sandboxes of the server's host, and of the hosts of its [workers](./workers), with the steps that use each now.

![The Sandboxes page with the sandbox dev, its state, image, size, and last use](/sandbox/ui-list.png)

When a host cannot run a sandbox, the page says what is missing and gives the commands to copy.

### Create a Sandbox {#create}

A step makes the sandbox that it names, so you rarely need this. Create one yourself to prepare it first, for example to [sign in to Copilot](./agents#sign-in-other):

1. Select **New sandbox**.
2. Enter a name. Leave **Image** empty for the default image. With workers, also choose the host.
3. Select **Create**. Dagu makes the sandbox and opens a terminal in it.

![The New sandbox dialog with the fields Name and Image](/sandbox/ui-new.png)

Then use it from a workflow: pick its name in the [form of a step](./quickstart#form), or copy the YAML from the page of the sandbox, under **Use it in a DAG**.

### Open, Stop, and Delete {#sandbox-page}

Select a sandbox to open its page.

![The page of the sandbox dev with an open terminal in it, its image and size, and the YAML that uses it](/sandbox/ui-terminal.png)

| Action | What it does | Needs |
| --- | --- | --- |
| **Open terminal** | Opens a shell as `root` in `/root`. Dagu then never deletes the sandbox by itself, since it can hold a sign-in | The admin role, under the [built-in sign-in](/server-admin/authentication/), with both [permissions](/server-admin/server#permissions) of the server on |
| **Stop** | Ends its processes and keeps its files. The next step that names it starts it again | Permission to run workflows |
| **Delete** | Deletes its files, installed tools, and sign-ins. The next step that names it makes it anew | The admin role |

A sandbox saves its files before it stops, which can take minutes when it wrote many gigabytes. Meanwhile it shows as **Stopping**. You can leave the page, and a step that needs the sandbox waits and then starts it again.

A stopped sandbox with the mark **May lack changes** ended before its files were saved, for example because the disk of the host was full or Dagu was killed. It can come back with older files. Its page says why, and so does `dagu sandbox ls`.

You cannot stop or delete a sandbox while a step or a terminal uses it. **New sandbox** needs the same as **Open terminal**. With another sign-in, the UI shows a command to run on the host instead.

The setting [`terminal.enabled`](/server-admin/reference#server) is for the shell of the server itself. A sandbox does not need it.

### Agent Sign-ins {#sign-ins}

Below the sandboxes, the page lists the [sign-ins of Claude Code and Codex](./agents#sign-in) on each host. **Sign in** needs the same as **Open terminal**, and **Sign out** the admin role.

### In a Run {#run}

Select a step in a run. Its **Details** name the sandbox and its image, the destinations that were refused, and the memory or disk limit that it reached:

![A step of a run with its details: the sandbox dev, its image, and two refused destinations](/sandbox/ui-run.png)

## Commands {#commands}

| Command | What it does |
| --- | --- |
| `dagu sandbox check` | Says whether this host can run a sandbox. If not, it prints how to add what is missing and exits with `1` |
| `dagu sandbox ls [--json]` | Lists the named sandboxes with state, image, size, and last use |
| `dagu sandbox shell NAME [--image IMAGE] [-- COMMAND]` | Opens a shell, or runs the command, in the sandbox. Makes the sandbox when there is none |
| `dagu sandbox stop NAME` | Stops the sandbox and keeps its files. Waits until they are saved |
| `dagu sandbox rm NAME` | Deletes the sandbox with its files, installed tools, and sign-ins |
| `dagu sandbox sign-in [CLI]` | [Signs in](./agents#sign-in) to `claude` or `codex` for the agent steps on this host. Without a CLI, lists which are signed in |
| `dagu sandbox sign-out CLI` | Deletes that sign-in |

```bash
dagu sandbox shell dev                       # a shell in dev
dagu sandbox shell dev -- npm install -g pnpm
dagu sandbox rm dev
```

Run the commands as the user that runs Dagu, on the host where the sandbox is.

## From an Agent {#mcp}

An agent connected [over MCP](/mcp/) can list the sandboxes, check whether a host can run one, and stop or delete one. Ask it, for example, "Which sandboxes were not used this month? Delete them." See [Manage Sandboxes](/mcp/tools#sandboxes) in the MCP tools for the calls and the roles.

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
| `max_running` | `4` | Sandboxes that run at once, not the [runs that share one](./resources#runs). Another step stops the one that is idle the longest, or waits |
| `max_memory` | `8GiB` | Largest `memory` that a DAG can ask for. A step that asks for more fails |
| `max_disk` | `60GiB` | Space for all images, downloaded CLIs, and sandboxes together |
| `keep_unused` | `336h` | How long an unused named sandbox, image, or CLI is kept |
| `deny_network` | none | Destinations that no sandbox reaches, whatever a DAG allows. It applies to names and to the addresses that they lead to. An entry without a port means every port |

[Size the Host](./resources#host) says how to choose the first three, and what Dagu deletes when `max_disk` is reached.

## Related Pages

- [Platforms and Compatibility](./compatibility): hosts and installs that can run sandboxes
- [Sandboxes on Workers](./workers)
- [Harden a Host](./security#harden)
