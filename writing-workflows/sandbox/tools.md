---
description: Install command line tools and system packages in a sandbox with a setup script that Dagu runs once, and choose between an image, a setup, and a step.
---

# Install Tools in a Sandbox

A [sandbox](./) starts with the tools of its image. Write what else your steps need as its `setup`. Dagu runs the script before the first step that needs it, and not again.

## Add a Setup Script {#setup}

In the UI, open the step, then **Form**, then **Settings**. Under **Where it runs**, enter the script as **Setup script**. It is the `setup` of the sandbox:

```yaml
working_dir: ~/src/shop

steps:
  - id: search
    sandbox:
      name: dev
      setup: |
        apt-get update
        apt-get install -y ripgrep
    run: rg --count TODO
```

The first run installs `ripgrep`. The next one finds it in the sandbox and starts at once. On another host, or after somebody deleted the sandbox, the script runs again, so the workflow needs nothing but its YAML.

The log of the step, under **stderr**, shows the script while it runs, and how long it took.

## Image, Setup, or Step {#choose}

| Put it in | When | It runs |
| --- | --- | --- |
| [`image`](./reference#keys) | An image with your tools exists, or many hosts need the same large set | Never. Dagu downloads it once |
| `setup` | You need a few tools on top of an image | Once in each sandbox |
| A step, such as `npm ci` | The packages belong to the project and change with its lockfile | In each run |

`setup` does not see the working directory, so it cannot read a lockfile.

## What the Script Gets {#environment}

- It runs as root in `/bin/sh -e`, in `/root`, and stops at the first command that fails.
- It has the variables of the image, and no variable or secret of the workflow. A `$` in it belongs to the script.
- It sees no folder of the host.
- It reaches the [`network`](./network) of the sandbox. With a list of destinations, add those that it downloads from.

So its result depends only on the image and the script, whichever step runs it first.

## When It Runs Again {#again}

| Change | What Dagu does |
| --- | --- |
| None | Skips the script |
| You edit the script | Runs the new text on top of what is installed |
| Another DAG has the same `name` with another script | Runs each script once. Both DAGs find all the tools |
| The script failed, or its step was stopped | Runs it again for the next step that has it |
| The sandbox was deleted | Runs it in the new one |
| The sandbox has no `name` | Runs it once in each run |

- To remove a tool, delete the sandbox with `dagu sandbox rm NAME` or in the UI. The next step makes it again.
- When two steps need a script at the same time, one runs it and the other waits.
- The time of the script counts toward the `timeout_sec` of the step that runs it.
- When the script fails, the step fails before its command starts, and the error shows the end of the script's output.

## Install Something by Hand {#by-hand}

To try a tool first, open the [terminal](./quickstart#_4-look-inside) of the sandbox and install it there. It stays in this sandbox alone, so put it in `setup` once you keep it. The terminal does not run `setup`.
