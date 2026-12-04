---
description: Copyable workflows for shell scripts, pinned Python, sandboxed JavaScript, programs run without a shell, Nix packages, and script files sent to distributed workers.
---

# Scripts and Runtime Examples

Complete workflows that choose where and how a step's code runs. [Shell](/step-types/shell) explains how `run:` picks a shell.

| Example | Field |
| --- | --- |
| [Run a Bash script in a fixed directory](#shell-scripts) | `run`, `working_dir` |
| [Run Python with a pinned version](#python-scripts) | `tools`, `with.shell` |
| [Reshape JSON with JavaScript](#reshape-command-output) | `js.run` |
| [Pass arguments without a shell](#run-a-program-without-a-shell) | `exec` |
| [Get tools from Nix](#reproducible-env-with-nix-shell) | `shell_packages` |
| [Send script files to a worker](#distributed-script-files) | `dependencies` |

## Run a Bash Script in a Fixed Directory {#shell-scripts}

Archive the application logs and delete the ones older than a week.

```yaml
working_dir: /var/log/app

steps:
  - id: rotate_logs
    run: |
      set -euo pipefail
      tar czf "archive-$(date +%F).tar.gz" *.log
      find . -name '*.log' -mtime +7 -delete
```

A multi-line `run` is one script, so variables and `cd` carry across lines. A first line such as `#!/usr/bin/env python3` runs the script with that interpreter instead. A step-level `working_dir` overrides the DAG's. See [Run a Script](/step-types/shell#script-behavior).

## Run Python With a Pinned Version {#python-scripts}

Install `uv` for the run and execute an inline script with Python 3.13 and the `requests` package.

```yaml
tools:
  - astral-sh/uv@0.11.14

steps:
  - id: check_status
    run: |
      import requests
      r = requests.get("https://status.example.com/api/v2/status.json", timeout=10)
      r.raise_for_status()
      print(r.json()["status"]["description"])
    with:
      shell: uv run --python 3.13.9 --with requests python
```

`with.shell` names the interpreter, and Dagu passes it the script as a file. No Python needs to be installed on the host. See [Tools](/writing-workflows/tools).

## Reshape JSON With JavaScript {#reshape-command-output}

List pods whose containers are not ready, with their restart counts, without installing `jq` or Node.js.

```yaml
steps:
  - id: pods
    run: kubectl get pods -o json

  - id: unhealthy
    depends: [pods]
    action: js.run
    with:
      input_file: ${pods.stdout}
      script: |
        return input.items
          .filter((pod) => !pod.status.containerStatuses?.every((c) => c.ready))
          .map((pod) => ({
            name: pod.metadata.name,
            phase: pod.status.phase,
            restarts: (pod.status.containerStatuses ?? [])
              .reduce((sum, c) => sum + c.restartCount, 0),
          }));
    output: UNHEALTHY
```

`unhealthy` prints, and `UNHEALTHY` holds:

```json
[
  { "name": "worker-5c2b", "phase": "Running", "restarts": 5 },
  { "name": "cron-x1", "phase": "Pending", "restarts": 0 }
]
```

The script runs in a sandbox built into Dagu. `${pods.stdout}` is a file path and adds no dependency, so `depends` is required. See [JavaScript](/step-types/js).

## Pass Arguments Without a Shell {#run-a-program-without-a-shell}

Convert a video whose file name comes from a parameter. Each `args` item reaches `ffmpeg` as one argument, so spaces and quotes in the name cannot break the command.

```yaml
params:
  - name: INPUT
    default: "uploads/team meeting.mov"

steps:
  - id: convert
    action: exec
    with:
      command: ffmpeg
      args:
        - -i
        - ${params.INPUT}
        - -vf
        - scale=1280:-1
        - output.mp4
```

Use `exec` whenever an argument comes from a parameter or an earlier step. See [Run a Program Without a Shell](/step-types/shell#run-a-program-without-a-shell).

## Get Tools From Nix {#reproducible-env-with-nix-shell}

Run a step with exact packages from Nix, without installing them on the host. Requires `nix-shell` on the host.

```yaml
steps:
  - id: inspect
    run: |
      python3 --version
      jq --version
    with:
      shell: nix-shell
      shell_packages: [python3, jq]
```

Only `nix-shell` accepts `shell_packages`. See [nix-shell](/step-types/shell-unix#nix-shell).

## Send Script Files to a Worker {#distributed-script-files}

Run a script that lives beside the DAG file on a distributed worker.

```yaml
steps:
  - id: generate_report
    run: python scripts/generate.py --config config/report.yaml
    dependencies:
      - scripts/generate.py
      - config/report.yaml
      - templates/**
```

Dagu bundles the DAG and the listed files, transfers them to the worker, and keeps their relative paths. Files that are not listed are left out. See [File Dependencies](/writing-workflows/file-dependencies).
