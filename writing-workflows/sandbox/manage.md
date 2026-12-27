---
description: List, open, stop, and delete named sandboxes, and change the settings of a host.
---

# Manage Sandboxes

[Named sandboxes](./reuse#named-or-temporary) stay on the host between runs. Manage them on the **Sandboxes** page of the UI, with the `dagu sandbox` commands, or [from an agent](#mcp).

## The Sandboxes Page {#web-ui}

Select **Resources > Sandboxes**. The page lists the named sandboxes of the server's host, and of the hosts of its [workers](./workers), with the steps that use each now. It also shows the [settings of each host](#settings).

![The Sandboxes page with the memory, CPUs, and disk in use, and the sandbox dev with its state, image, size, and last use](/sandbox/ui-list.png)

When a host cannot run a sandbox, the page says what is missing and gives the commands to copy.

### Create a Sandbox {#create}

A step makes the sandbox that it names, so you rarely need this. Create one yourself to prepare it first, for example to [sign in to Copilot](./agents#sign-in-other):

1. Select **New sandbox**.
2. Enter a name. Leave **Image** empty for the [default image of the host](./resources#defaults). With workers, also choose the host.
3. Select **Create**. Dagu makes the sandbox with the default CPUs, memory, and disk of the host, and opens a terminal in it.

![The New sandbox dialog with the fields Name and Image, and the default CPUs, memory, and disk of the host](/sandbox/ui-new.png)

Then use it from a workflow: pick its name in the [form of a step](./quickstart#form), or copy the YAML from the page of the sandbox, under **Use it in a DAG**.

### Open, Stop, and Delete {#sandbox-page}

Select a sandbox to open its page. It shows the CPUs, memory, and disk that the sandbox has, its image, and the YAML that uses it.

![The page of the sandbox dev, with its image, CPUs, memory, disk, and size, and an open terminal in it](/sandbox/ui-terminal.png)

| Action | What it does | Needs |
| --- | --- | --- |
| **Open terminal** | Opens a shell as `root` in `/root` | The admin role, under the [built-in sign-in](/server-admin/authentication/), with both [permissions](/server-admin/server#permissions) of the server on |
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
| `dagu sandbox shell NAME [--image IMAGE] [-- COMMAND]` | Opens a shell, or runs the command, in the sandbox. Makes the sandbox with the [defaults of the host](./resources#defaults) when there is none |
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

## Settings of a Host {#settings}

Each host has settings for its sandboxes: how much memory, CPU, and disk they may take together, when Dagu deletes unused ones, and the image and size of a new sandbox. Change them on the **Sandboxes** page, or in the configuration of the host. [CPU, Memory, and Disk](./resources#host) explains them, and the [reference](./reference#host) lists every key with its variable.

### Destinations That No Sandbox Reaches {#deny-network}

This setting is only in the configuration of a host:

```yaml
# ~/.config/dagu/config.yaml
sandbox:
  deny_network: ["*.internal", "host.internal"]
```

`deny_network` lists destinations that no sandbox reaches, whatever a DAG allows. It applies to names and to the addresses that they lead to. An entry without a port means every port.

## Related Pages

- [Platforms and Compatibility](./compatibility): hosts and installs that can run sandboxes
- [Sandboxes on Workers](./workers)
- [Harden a Host](./security#harden)
