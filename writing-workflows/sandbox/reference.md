---
description: Every key of the sandbox field and every setting of a host, the steps that the field applies to, and the errors of sandboxed steps.
---

# Sandbox Reference

The `sandbox` field is in [beta](./).

## Keys {#keys}

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `image` | string | `node:26` | [OCI image](./images) of the sandbox's files. `node:26` has Node.js, Python, git, and a C compiler |
| `name` | string | none | Name under which steps, runs, and DAGs share the sandbox. 1 to 63 lowercase letters, digits, and `-`, starting with a letter or a digit |
| `setup` | string | none | Script that [installs tools](./tools) as root, once in each sandbox |
| `exclude` | list | `[node_modules, .venv]` on macOS, none on Linux | Folders that the sandbox [keeps apart](./files#exclude), by name at any depth, or by path |
| `network` | list | every public address | The only destinations that it [reaches](./network) |
| `cpus` | int | `2` | [CPUs](./resources#size) that it can use |
| `memory` | size | `4GiB` | [Memory](./resources#size) that it can use, at least `64MiB` |
| `disk` | size | `20GiB` | [Space](./resources#size) for what it writes outside the working directory |

- A size is a whole number with `MiB` or `GiB`.
- `image` and `name` take `${...}` references. The other keys are literal.
- The defaults of `image`, `cpus`, `memory`, and `disk` count only when Dagu makes a sandbox. A host can [change them](./resources#defaults), and a new sandbox never gets more CPUs or memory by default than the [limits of the host](./resources#host) allow.
- A step that leaves out `image`, `cpus`, `memory`, or `disk` takes the named sandbox with the value that it has. A step that writes another size, or another `network`, waits until the sandbox is idle. Dagu then restarts it and keeps its files. Without `network`, a step asks for every public address.
- Two objects with the same `name` in one file must have the same settings. A size that one of them leaves out agrees with any.
- `image` can come from a [private registry](./images#private).
- [Base Configuration](/server-admin/base-config) cannot set `sandbox`.

## Settings of a Host {#host}

Each host has these settings for all its sandboxes. Set them on the [Sandboxes page](./resources#change), under `sandbox` in the configuration file, or in the variable.

| Key | Variable | Default | Meaning |
| --- | --- | --- | --- |
| `max_memory` | `DAGU_SANDBOX_MAX_MEMORY` | Half of the memory of the host | [Memory](./resources#host) of all sandboxes that run, together |
| `max_cpus` | `DAGU_SANDBOX_MAX_CPUS` | No limit | [CPUs](./resources#host) of all sandboxes that run, together. `0` means no limit |
| `max_disk` | `DAGU_SANDBOX_MAX_DISK` | `60GiB` | [Space](./resources#full) for all images, agent CLIs, and sandboxes |
| `keep_unused` | `DAGU_SANDBOX_KEEP_UNUSED` | Never | [Delete](./resources#keep-unused) a named sandbox that no step and no shell used for this long, such as `720h`. `0` means never |
| `default_image` | `DAGU_SANDBOX_DEFAULT_IMAGE` | `node:26` | `image` of a [new sandbox](./resources#defaults) |
| `default_cpus` | `DAGU_SANDBOX_DEFAULT_CPUS` | `2` | `cpus` of a new sandbox |
| `default_memory` | `DAGU_SANDBOX_DEFAULT_MEMORY` | `4GiB` | `memory` of a new sandbox |
| `default_disk` | `DAGU_SANDBOX_DEFAULT_DISK` | `20GiB` | `disk` of a new sandbox |
| `deny_network` | `DAGU_SANDBOX_DENY_NETWORK` | None | [Destinations](./manage#deny-network) that no sandbox reaches. Not on the page |

- A value comes from the first of these that sets it: the variable, the configuration file, the page, the default.
- A value set on the page applies without a restart. It is stored on the host, so `dagu start`, the server, and a worker there all use it.

## Which Steps Run in a Sandbox {#steps}

| Step | With `sandbox` on the DAG | With `sandbox` on the step |
| --- | --- | --- |
| `run`, also in `foreach` and `handler_on` | Runs in it | Runs in it |
| `harness.run` | Runs in it | Runs in it |
| `harness.run` with an option that [cannot have a sandbox](./agents#limits), and `agent.run` | Error, unless `sandbox: false` | Error |
| A step with `container` | Error, unless `sandbox: false` | Error |
| A step with `nodes`, a `run` step of a DAG with `ssh` or `node: required`, or a `harness.run` step whose agents are all remote | Runs on the other host, without a sandbox | Error |
| Any other action | Runs as without it | Error |

These always run on the host: preconditions, `repeat_policy` conditions, command substitution, and `params[].eval`. A child DAG does not take the sandbox of its parent.

## Errors {#errors}

| The step fails because | What to do |
| --- | --- |
| The host cannot start a sandbox | Run `dagu sandbox check` on the host. See [Hosts](./compatibility#hosts) |
| The named sandbox was made from another image | Remove `image` from the step, or run `dagu sandbox rm NAME` |
| The image cannot be pulled, or has no build for this CPU | See [When the Pull Fails](./images#errors) |
| The sandbox lacks the shell or the CLI | Use an image that has it, or install it with [`setup`](./tools) |
| `setup` failed | Read the end of its output in the error. The script runs again in the next run |
| The sandbox is larger than a limit of the host by itself | Lower its size, or raise the [limit](./resources#change) |
| The disk of the host is full, and no unused image or agent CLI is left to delete | Delete a sandbox that the error lists, or raise `max_disk`. See [When the Host Is Full](./resources#full) |
| It reached `memory` or `disk` | See [When a Step Reaches a Limit](./resources#reached) |
| `disk` is smaller than before on macOS | Set the former size, or delete the sandbox |
| An excluded folder is a file or a symbolic link on the host | Remove the file or the link, or [name other folders](./files#exclude) in `exclude` |
| The working directory passes through a link that a sandbox could have made | Remove the link that the error names |

If a sandbox ends while steps run in it, those steps fail and `retry_policy` applies. The next step starts it again. If Dagu or the host stopped without a clean shutdown, a named sandbox can come back without its latest changes, and the step's log says so. The working directory is not affected.
