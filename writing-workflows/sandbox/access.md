---
description: The files, variables, and network destinations that a sandboxed step can reach, and which later steps need a sandbox too.
---

# Files and Network

This page describes what a command in a [sandbox](./) can reach.

## Files {#files}

| Visible to the command | Access |
| --- | --- |
| The step's working directory | Read and write, except [excluded folders](#exclude) |
| The run's folders, `DAG_RUN_ARTIFACTS_DIR` and `DAG_RUN_WORK_DIR` | Read and write |
| The step's output file, `DAGU_OUTPUT_FILE`, and its script | Read and write |
| Files of the step's [workload identities](/features/identity/) | Read-only, except the folder where a tool keeps its login |
| Every other file of the host | Not visible |

- Each shared path is the same as on the host. Files that the command creates there belong to the user that runs Dagu.
- What the command writes elsewhere, such as an installed package, stays in the sandbox.
- A symbolic link in the working directory leads to a path in the sandbox, not on the host.
- Set `working_dir` to the project. `dagu validate` warns when it is the home folder, the root folder, or holds Dagu's data directory.

### Excluded Folders {#exclude}

The sandbox has its own version of some folders of the working directory, since packages built for Linux do not run on a Mac. The defaults are `node_modules` and `.venv`:

```yaml
sandbox:
  name: dev
  exclude: [node_modules, .venv, web/node_modules]
```

- An entry is a path relative to the working directory. A name without a slash means the top folder only.
- The command sees an empty folder at first. What it installs there is kept with the sandbox.
- Do not rely on `exclude` to hide a folder from a command that sets out to reach it. See the [open issue](https://github.com/dagucloud/dagu/issues/5668).

## Keep the Host Safe {#keep-the-host-safe}

A sandbox does not check what a command writes in the working directory. A later step on the host that runs a file from there does what the file says, with the rights of Dagu. This includes:

- scripts and a `Makefile`
- the scripts of `package.json`
- the hooks and the configuration in `.git`, which `git commit` and `git push` run

Give such a step a sandbox too. [Push What the Agent Changed](./agents#push-what-the-agent-changed) shows a push.

Steps that must not reach each other's folders need different sandboxes: a program in a shared sandbox can reach the folders of another step through that step's processes.

## Variables {#variables}

The command gets, each replacing the one before:

1. the variables of the image
2. the variables that the DAG gives to the step: `env`, `dotenv`, `secrets`, and params
3. the [built-in variables](/writing-workflows/runtime-variables)
4. `IS_SANDBOX=1`

It gets no other variable of the Dagu process, and none of the programs of [`tools`](/writing-workflows/tools). Install tools in the image, or once in a named sandbox.

The command runs as root of the sandbox, which gives it no rights on the host. A `run` step uses the shell that it chooses, or `/bin/sh`. The image must have it.

## Network {#network}

Without `network`, a command can open TCP connections to every public address. Private addresses, such as `10.0.0.5`, are refused.

With `network`, it reaches only what the list names:

```yaml
sandbox:
  image: python:3.13
  network:
    - pypi.org
    - "*.pythonhosted.org"
    - 10.0.0.5:8443
```

| Entry | Reaches |
| --- | --- |
| `pypi.org` | The host, on port 443 |
| `db.example.com:5432` | The host, on this port. A host or address named exactly can be a private one |
| `"*.pythonhosted.org"` | Every name below it, not the name itself. Public addresses only |
| `"*"` | Every public address on every port |
| `host.internal:5432` | This port on the loopback of the host |
| `[]` | Nothing |

To use the Internet and a database on the host:

```yaml
sandbox:
  network: ["*", "host.internal:5432"]
```

The command then connects to `host.internal:5432`. In the sandbox, `localhost` is the sandbox itself.

- These are always refused: loopback and link-local addresses, the addresses of the host, and the metadata addresses of cloud providers. Only `host.internal` leads to the host.
- Programs need no proxy setting. Name lookup works. Other UDP and ICMP, such as `ping`, do not.
- Nothing outside can connect to the sandbox.
- A refused connection fails at once, and the step's log names the host, the port, and the reason.
- An operator can refuse destinations for every sandbox with [`sandbox.deny_network`](./manage#limits).
