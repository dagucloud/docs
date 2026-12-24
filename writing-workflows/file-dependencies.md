---
description: Ship scripts, configuration, and templates stored beside a DAG to the worker that runs it by declaring them under a step's dependencies field.
---

# File Dependencies

A step's `dependencies` field lists files stored beside the DAG, such as scripts, configuration, and templates, that the step needs at run time. Dagu copies them into the run's work directory, on the local host or on a distributed worker, so relative paths work wherever the step runs.

```mermaid
flowchart LR
    A["DAG directory"] -->|"declared files"| B["bundle"]
    B -->|"local run"| C["work directory on the host"]
    B -->|"distributed run"| D["work directory on the worker"]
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

Before the run starts, Dagu resolves each declaration relative to the directory of `report.yaml`, packs the matching files with the DAG definition into a bundle, and extracts it into the run's work directory with the same relative paths. Files not declared are left out, so a missing declaration shows up on a local run too, not only on a worker.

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

Declarations are relative to the DAG's `working_dir`, or to the DAG file's directory when `working_dir` is not set. They must be literal paths: no `${...}` references, absolute paths, `..`, or paths into `.git`. Only regular files and directories are copied; symbolic links and special files are rejected. A `.git` directory inside a selected directory is left out.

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

A step with its own `working_dir` keeps it. Address a dependency through `$DAG_RUN_WORK_DIR`:

```yaml
steps:
  - id: generate
    working_dir: /tmp
    dependencies: scripts/generate.sh
    run: bash "$DAG_RUN_WORK_DIR/scripts/generate.sh"
```

Treat the work directory as scratch space for one run. A distributed worker deletes its copy when the task ends. Write files that people need after the run to [artifacts](/writing-workflows/artifacts).

## Execution Behavior

Declarations from every step, lifecycle handler, `foreach` body step, and inline DAG document in the file go into one bundle before any step runs. A step that is later skipped still contributes its files.

| Situation | Behavior |
| --- | --- |
| Local run | The bundle is built and extracted on the Dagu host. |
| Distributed run | The bundle is built right before dispatch, stored by the coordinator, and verified and extracted by the worker. |
| Step retry from `retry_policy` | Reuses the extracted files. An edit a step made to a copied file is still there. |
| Retry that starts a new attempt | Builds a new bundle from the files present at that time. |
| Inline child DAG (another document in the same file) | Reuses the parent's bundle. |
| Separately stored child DAG | Gets its own bundle from its own directory, never the parent's. When the host starting the child cannot read that directory, the coordinator builds the bundle, and dispatch fails if the stored child changed after it was fetched; reload and retry. |

The source files on the Dagu host never change.

To give a child DAG the parent's files, define it as another document in the same file:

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

## Inline Definitions {#source-file-required}

Declarations resolve against the DAG's `working_dir` or the DAG file's directory, so a definition without a file needs a working directory:

| How the run starts | With `dependencies` |
| --- | --- |
| Saved DAG file, or `RunFile` in the [embedded Go API](/embedding/go-api#distributed-execution) | Works locally and on workers |
| Inline YAML run locally | Needs `working_dir` |
| `RunYAML` dispatched to a worker | Needs `working_dir` or `dagu.WithDefaultWorkingDir` |
| Other inline YAML dispatched to a worker, such as the REST inline-spec endpoint | Rejected before dispatch. Start a saved DAG file instead. |

## Limits

| Limit | Maximum |
| --- | --- |
| Compressed bundle | 64 MiB |
| Extracted bundle | 256 MiB |
| Entries (files and directories) | 8,192 |

The DAG definition counts toward the limits. For large datasets, fetch the data from external storage inside the step.

## Troubleshooting

`dagu validate` checks the field shape and rejects `${...}` references. Matching happens later, right before the run starts or is dispatched, because files may change in between.

| Error contains | Cause and fix |
| --- | --- |
| `file dependency paths must be literal` | A declaration contains a value reference. Use a fixed path or glob. |
| `matched no files` | Nothing matched in the base directory (`working_dir`, or the DAG file's directory). Check spelling, case, and the base directory. |
| `path must be relative`, `path escapes workspace bundle` | The path is absolute or uses `..`. Keep files below the DAG directory. |
| `does not support .git path` | The declaration points into `.git`. |
| `does not support symlink`, `does not support special file` | Replace the entry with a regular file or directory. |
| `exceeds ... limit` | The bundle is too large. Narrow the declarations. |
| `require a local source workspace` | The definition has no file to resolve paths against. See [Inline Definitions](#source-file-required). |
| `download`, `digest`, or `extract workspace bundle` | The worker could not fetch or unpack the bundle. Check coordinator and worker connectivity and logs, then retry. |

## Related Pages

- [Distributed Execution](/server-admin/distributed/)
- [Git Sync](/server-admin/git-sync): pulls DAGs and their files onto the Dagu host. Declare the files workers need under `dependencies`.
- [Sub-DAGs](/writing-workflows/sub-dags)
- [Embedded Go API](/embedding/go-api#distributed-execution)
- [Runtime Variables](/writing-workflows/runtime-variables)
