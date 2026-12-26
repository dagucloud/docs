---
description: Every key of the sandbox field, the steps that it applies to, and the errors of sandboxed steps.
---

# Sandbox Reference

The `sandbox` field is in [beta](./).

## Keys {#keys}

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `image` | string | `node:26` | OCI image of the sandbox's files. The default has Node.js, Python, git, and a C compiler |
| `name` | string | none | Name under which steps, runs, and DAGs share the sandbox. 1 to 63 lowercase letters, digits, and `-`, starting with a letter or a digit |
| `setup` | string | none | Script that [installs tools](./tools) as root, once in each sandbox |
| `exclude` | list | `[node_modules, .venv]` | Folders that the sandbox [keeps apart](./files#exclude), by name at any depth, or by path |
| `network` | list | every public address | The only destinations that it [reaches](./network) |
| `cpus` | int | `2` | CPUs that it can use |
| `memory` | size | `4GiB` | Memory that it can use, at least `64MiB` |
| `disk` | size | `20GiB` | Space for what it writes outside the working directory |

- A size is a whole number with `MiB` or `GiB`.
- `image` and `name` take `${...}` references. The other keys are literal.
- Two objects with the same `name` in one file must have the same settings.
- A named sandbox has the settings of the step that last started it. A step with another `network`, `cpus`, `memory`, or `disk` waits until the sandbox is idle. Dagu then restarts it and keeps its files.
- [`registry_auths`](/writing-workflows/container#private-registries) of the DAG applies to `image`.
- [Base Configuration](/server-admin/base-config) cannot set `sandbox`.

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
| The image cannot be pulled, or has no build for this CPU | Check the reference and `registry_auths` |
| The sandbox lacks the shell or the CLI | Use an image that has it, or install it with [`setup`](./tools) |
| `setup` failed | Read the end of its output in the error. The script runs again in the next run |
| `memory` is over `sandbox.max_memory` | Lower `memory`, or raise the [limit](./manage#limits) |
| A process went over `memory` | Raise `memory`. The step's log names the limit |
| A write went over `disk` | Raise `disk`, or delete files in the sandbox |
| `disk` is smaller than before on macOS | Set the former size, or delete the sandbox |
| An excluded folder is a file or a symbolic link on the host | Remove the file or the link, or [name other folders](./files#exclude) in `exclude` |
| The working directory passes through a link that a sandbox could have made | Remove the link that the error names |

If a sandbox ends while steps run in it, those steps fail and `retry_policy` applies. The next step starts it again. If Dagu or the host stopped without a clean shutdown, a named sandbox can come back without its latest changes, and the step's log says so. The working directory is not affected.
