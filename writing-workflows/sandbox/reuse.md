---
description: How steps, runs, and DAGs share a sandbox by name, how long it lives, and what it keeps.
---

# Share and Reuse a Sandbox

The `name` of a [sandbox](./) decides who shares it and what it keeps. You choose it. Dagu does not guess.

## Named or Temporary {#named-or-temporary}

| | With `name` | Without `name` |
| --- | --- | --- |
| Shared by | Every step, run, and DAG of the namespace that uses the name on this host | Steps of one run with the same settings |
| Kept | Yes, with installed tools and sign-ins | Deleted when the run ends |
| Use it for | Projects that you run often | Clean builds, and steps that hold a secret |

## Share One Between DAGs

Each DAG describes the sandbox that it uses, so that it runs from its own file. The first one to run makes it:

```yaml
# test.yaml
working_dir: ~/src/shop
steps:
  - id: test
    sandbox: { name: dev }
    run: npm ci && npm test
```

```yaml
# lint.yaml
working_dir: ~/src/blog
steps:
  - id: lint
    sandbox: { name: dev }
    run: npm ci && npx eslint .
```

Both can run at the same time. Each command sees its own working directory, and both see the tools that either installed. There is no limit on how many runs share a sandbox, but they [share its CPUs, memory, and disk](./resources#runs).

Within one file, describe the sandbox once and use its name after that: `sandbox: dev`.

## Life of a Named Sandbox {#life}

```mermaid
stateDiagram-v2
  [*] --> Running: a step needs it
  Running --> Stopped: idle for one minute
  Stopped --> Running: the next step
  Stopped --> [*]: a person deletes it,<br/>or keep_unused
```

| State | Uses | Keeps |
| --- | --- | --- |
| Running | Memory and disk | Files and processes |
| Stopped | Disk | Files, with their owners and modes |
| Deleted | Nothing | Nothing. The next step makes it again from its image |

- When a step ends, Dagu ends the processes that it started. One that detached itself, such as a daemon, runs until the sandbox stops.
- A person deletes it with **Delete** on the [Sandboxes page](./manage#sandbox-page) or with `dagu sandbox rm`. Dagu never deletes it by itself, unless the host has [`keep_unused`](./resources#keep-unused).

::: tip Results belong in the working directory
Treat what a sandbox holds as a cache: anything a step can install again. If Dagu is killed or the host loses power, a sandbox can come back without its latest changes, and the step's log says so. Files in the working directory are on the host and are not affected.
:::

## When Settings Differ

| Two steps use one name, but another | Result |
| --- | --- |
| `image` | The step fails and names both images. Dagu does not delete tools and sign-ins because a DAG asks for another image. Use another name, or run `dagu sandbox rm NAME` |
| `cpus`, `memory`, or `disk` | A step that leaves the size out takes the sandbox as it is. A step that writes another size waits until the sandbox is idle. Dagu then restarts it with that size and keeps its files |
| `network` | The step waits until the sandbox is idle. Dagu then restarts it with the new list and keeps its files. A step without `network` asks for every public address |
| `exclude` | Both run. The setting belongs to the step |
| `setup` | Each [script](./tools#again) runs once, and both steps find all the tools |

A step without `image` takes the sandbox as it is. If the image tag moves in the registry, nothing changes: [give each version its own tag](./images#update).

## When to Keep Steps Apart

Steps that share a sandbox share its files, processes, and memory. Use another name, or none, when:

- a step holds a secret that the others must not read
- an agent reads text from strangers, such as issues or web pages, and another works on something private
- a build must not depend on what an earlier run installed

[Push What the Agent Changed](./git#push) shows a step with a sandbox of its own.
