---
description: Ship scripts, configuration, and templates stored beside a DAG to the worker that runs it by declaring them under a step's dependencies field.
---

# File Dependencies

A step's `dependencies` field lists files stored beside the DAG, such as scripts, configuration, and templates, that the step needs at run time. Dagu copies them into the run's work directory, on the local host or on a distributed worker, so relative paths work wherever the step runs.

```mermaid
flowchart LR
    A["DAG directory"] -->|"declared files"| B["bundle"]
    B -->|"run on this host"| C["work directory on the host"]
    B -->|"run on a worker"| D["work directory on the worker"]
    style A stroke:#60a5fa,stroke-width:1.6px
    style B stroke:#a78bfa,stroke-width:1.6px
    style C stroke:#34d399,stroke-width:1.6px
    style D stroke:#34d399,stroke-width:1.6px
```

File dependencies are inputs to a run. To keep files a run produces, use [artifacts](/writing-workflows/artifacts). To install a command on the worker, use [`tools`](/writing-workflows/tools).

## Quick Start

Given this directory:

```text
daily-report/
├── report.yaml
├── config/
│   └── report.yaml
├── scripts/
│   └── generate.py
└── templates/
    └── summary.html
```

Declare what the step reads:

```yaml
steps:
  - id: generate_report
    run: python scripts/generate.py --config config/report.yaml
    dependencies:
      - scripts/generate.py
      - config/report.yaml
      - templates/**
```

Before the run starts, Dagu looks for the files in the directory of `report.yaml`, packs them with the DAG into one archive, the **bundle**, and unpacks it into the run's work directory with the same relative paths. A file that you did not declare is missing there, also when the run stays on the same host. So you notice a forgotten file before you use a worker.

## `depends` vs. `dependencies`

| You need to | Use |
| --- | --- |
| Run a step after another step | `depends` |
| Copy files beside the DAG into the run's work directory | `dependencies` |
| Reuse a file-producing step when its inputs have not changed | [Build workflow](/writing-workflows/incremental-workflows) `inputs` and `outputs` |
| Keep a file after the run | [Artifacts](/writing-workflows/artifacts) |
| Install a command on the worker | [`tools`](/writing-workflows/tools) |

Both can appear on one step:

```yaml
steps:
  - id: prepare
    run: echo "ready"

  - id: process
    depends: prepare
    dependencies: scripts/process.py
    run: python scripts/process.py
```

## Declaring Files

`dependencies` takes one string or a list. Use forward slashes on every operating system; a leading `./` is optional.

| Declaration | Selects |
| --- | --- |
| `scripts/import.py` | One file |
| `scripts` | The directory and everything below it |
| `scripts/*.py` | Python files directly inside `scripts` |
| `templates/**/*.html` | HTML files at any depth below `templates` |
| `config/[a-z]*.yaml` | YAML files whose names start with a lowercase letter |

Globs support `*`, `?`, character classes, and `**`. Overlapping declarations include each file once. Every declaration must match at least one file when the run starts.

Paths start from the DAG's `working_dir`, or from the DAG file's directory when `working_dir` is not set. They must be literal paths: no `${...}` references, absolute paths, `..`, or paths into `.git`. Only regular files and directories are copied; symbolic links and special files are rejected. A `.git` directory inside a selected directory is left out.

A [`params.schema`](/writing-workflows/parameters) file is a file like any other. When a DAG that declares files runs on a worker, list its schema too:

<!-- dagu-example: no-validate; deploy-params.json must exist beside the DAG -->
```yaml
params:
  schema: ./deploy-params.json
steps:
  - run: ./deploy.sh ${params.env}
    dependencies: [deploy.sh, deploy-params.json]
```

`dependencies` copies scripts, not the runtimes that execute them. A worker running a PowerShell or Node.js script still needs PowerShell or Node.js installed.

## Where Files Land

The bundle is extracted into the run's work directory, available as `$DAG_RUN_WORK_DIR` and `${context.paths.work_dir}`. That directory becomes the DAG's working directory, so commands use the same relative paths as in the source directory. A DAG-level `working_dir` only tells Dagu where to find the declared files; steps still run in the work directory.

[`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir) holds the same path. So a step that runs `sh "$DAG_DIR/scripts/load.sh"` works on the Dagu host without `dependencies`, and on a worker or in a sandbox once you add `dependencies: [scripts]`. The command stays the same.

A step with its own `working_dir` keeps it. Address a dependency through `$DAG_DIR`:

```yaml
steps:
  - id: generate
    working_dir: /tmp
    dependencies: scripts/generate.sh
    run: bash "$DAG_DIR/scripts/generate.sh"
```

Treat the work directory as scratch space for one run. A distributed worker deletes its copy when the task ends. Write files that people need after the run to [artifacts](/writing-workflows/artifacts).

## When Files Are Copied {#execution-behavior}

Dagu copies the files once, before any step runs. The bundle holds the files of every step, lifecycle handler, `foreach` body step, and child DAG in the same YAML file, also those of a step that is skipped later.

- **Run on a worker:** Dagu builds the bundle right before it sends the run to the worker. The coordinator stores the bundle, and the worker verifies and unpacks it.
- **Step retry from `retry_policy`:** the step finds the files as they are. When a step changed a copied file, the change is still there.
- **Retry of the run:** Dagu copies the files again, as they are at that time.

The source files on the Dagu host never change.

## Files of a Child DAG

A child DAG in a file of its own gets the files from its own directory, and never those of its parent. When the host that starts the child cannot read this directory, the coordinator builds the bundle. The child then does not start if its DAG file changed after Dagu read it. Load the DAG again and retry.

To give a child DAG the files of its parent, define it in the same YAML file, after `---`. Both then use the same bundle:

```yaml
steps:
  - id: run_transform
    action: dag.run
    with:
      dag: transform-data
---
name: transform-data
steps:
  - id: transform
    dependencies: scripts/transform.py
    run: python scripts/transform.py
```

## DAGs Without a File {#source-file-required}

A DAG that you send as YAML text has no directory, so Dagu needs a `working_dir` to find the files:

| How the run starts | With `dependencies` |
| --- | --- |
| Saved DAG file, or `RunFile` in the [embedded Go API](/embedding/go-api#distributed-execution) | Works locally and on workers |
| Inline YAML run locally | Needs `working_dir` |
| `RunYAML` of the embedded Go API, on a worker | Needs `working_dir` or `dagu.WithDefaultWorkingDir` |
| Other inline YAML that goes to a worker, such as a start through the REST API with the YAML in the request | Rejected before it reaches the worker. Start a saved DAG file instead. |

## Limits

| Limit | Maximum |
| --- | --- |
| Compressed bundle | 64 MiB |
| Extracted bundle | 256 MiB |
| Entries (files and directories) | 8,192 |

The DAG definition counts toward the limits. For large datasets, fetch the data from external storage inside the step.

## Troubleshooting

`dagu validate` checks the field shape and rejects `${...}` references. Dagu looks for the files later, right before the run starts or goes to a worker, because they may change in between.

| Error contains | Cause and fix |
| --- | --- |
| `file dependency paths must be literal` | A declaration contains a value reference. Use a fixed path or glob. |
| `matched no files` | Nothing matched in the base directory (`working_dir`, or the DAG file's directory). Check spelling, case, and the base directory. |
| `path must be relative`, `path escapes workspace bundle` | The path is absolute or uses `..`. Keep files below the DAG directory. |
| `does not support .git path` | The declaration points into `.git`. |
| `does not support symlink`, `does not support special file` | Replace the entry with a regular file or directory. |
| `exceeds ... limit` | The bundle is too large. Narrow the declarations. |
| `require a local source workspace` | The definition has no file to resolve paths against. See [DAGs Without a File](#source-file-required). |
| `download`, `digest`, or `extract workspace bundle` | The worker could not fetch or unpack the bundle. Check coordinator and worker connectivity and logs, then retry. |

## Related Pages

- [Distributed Execution](/server-admin/distributed/)
- [Git Sync](/server-admin/git-sync): pulls DAGs and their files onto the Dagu host. Declare the files workers need under `dependencies`.
- [Sub-DAGs](/writing-workflows/sub-dags)
- [Embedded Go API](/embedding/go-api#distributed-execution)
- [Runtime Variables](/writing-workflows/runtime-variables)
