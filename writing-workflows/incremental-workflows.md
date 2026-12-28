---
description: Skip steps that write a file when their command, input files, and output file are unchanged since their last success, and keep the old file when a step fails.
---

# Build Workflows

A `type: build` workflow skips work that is already done. Each step declares the files it reads and the file it writes; when the step's command, its input files, and its existing output are unchanged since its last success, Dagu reuses the output instead of running the step. Use it for builds, reports, and media or data pipelines where each stage writes a file at a stable path.

```mermaid
flowchart LR
    B{"step can<br/>be reused?"} -->|no| X["run the step<br/>every time"]
    B -->|yes| C{"earlier<br/>success?"}
    C -->|no| E["run the step"]
    C -->|yes| D{"command, inputs,<br/>output same?"}
    D -->|no| E
    D -->|yes| R["reuse the<br/>output"]
```

## Try It

Create a directory with an input file:

```bash
mkdir -p build-demo
printf 'alpha\n' > build-demo/source.txt
```

Save this as `build-demo/workflow.yaml`:

```yaml
type: build
working_dir: .

steps:
  - id: uppercase
    inputs:
      - name: source
        path: source.txt
    outputs:
      - name: result
        path: uppercase.txt
    run: |
      #!/bin/sh
      tr '[:lower:]' '[:upper:]' < "${inputs.source}" > "${outputs.result}"

  - id: count
    inputs:
      - name: text
        path: uppercase.txt
    outputs:
      - name: summary
        path: summary.txt
    run: |
      #!/bin/sh
      wc -c < "${inputs.text}" > "${outputs.summary}"
```

Run it twice:

```bash
dagu start build-demo/workflow.yaml
dagu start build-demo/workflow.yaml
```

For each step, the command prints whether Dagu ran it (`execute`) or kept its file (`reuse`), and why. On the first run, no earlier success is recorded (`manifest_missing`). On the second, nothing has changed (`matched`):

| Run | `uppercase` | `count` |
| --- | --- | --- |
| First | `execute (manifest_missing)` | `execute (manifest_missing)` |
| Second | `reuse (matched)` | `reuse (matched)` |
| After `printf 'beta\n' > build-demo/source.txt` | `execute (input_changed)` | `execute (input_changed)` |

`working_dir: .` is the directory of the workflow file. `count` needs no `depends`: its input `uppercase.txt` is the output of `uppercase`, so Dagu runs it after that step. The working directory and the directory of each output must already exist.

## How Reuse Is Decided

After a step succeeds, Dagu writes a record, the **manifest**. It has the settings of the step, the SHA-256 hash of each input, the hash of the output, and the run that produced it. A later run reuses the step only when all of these still match:

- **Recipe**: the command or script with its values filled in, parameters, non-secret environment, tools, platform, and working directory
- **Inputs**: the name, path, and content of every declared input
- **Output**: the declared path, and the content of the file at that path now

A reused step shows as succeeded, not skipped, and `${steps.<id>.outputs.<name>}` still gives dependent steps the output path. If the output was deleted or edited, the step runs again; Dagu keeps no separate cached copy to restore.

A reused step produces no new stdout, stderr, or exit code. A step that may be reused therefore cannot be referenced through `${<id>.stdout}`, `${<id>.stderr}`, `${<id>.exit_code}`, `${<id>.output}`, or `${<id>.outputs}`. Use `${steps.<id>.outputs.<name>}`.

## Read Inputs and Write the Output {#path-references}

The command must write to `${outputs.<name>}`. This is a **staging path**: a temporary file beside the final one. Dagu checks this file and moves it to the final path only after the step has succeeded.

| Reference | Value | Where it works |
| --- | --- | --- |
| `${inputs.<name>}` | Absolute path of a declared input | The step that declares the input |
| `${outputs.<name>}` | The staging path of the output | The command, script, arguments, and `env` of the step that declares the output |
| `${steps.<id>.outputs.<name>}` | Absolute final path of the output, once the step has succeeded or was reused | Steps that depend on it |

Each attempt of the step gets a new staging path that does not exist yet. Do not use `${outputs.<name>}` in `working_dir`, preconditions, retry settings, or other fields that Dagu evaluates outside the attempt.

## Paths and Dependencies

Paths may be absolute or relative. A relative path starts from the workflow's `working_dir`, or else from the DAG file's directory. YAML that is not in a file needs a fixed working directory for relative paths, such as `dagu.WithDefaultWorkingDir` in the [embedded Go API](/embedding/go-api). Paths can use parameters and environment values, but not outputs of steps or command substitution, because Dagu needs them before the step runs.

Two spellings of a path, such as `artifact.bin` and `./artifact.bin`, are the same file:

- Only one step may produce a given output path.
- A step cannot declare the same path as both input and output.
- An input that matches another step's output adds a dependency. So does a `${steps.<id>.outputs.<name>}` reference.
- The dependencies from paths and from `depends` must not form a cycle.

A dependency from a path only sets the order of the steps. The later step can still be reused when the file from the earlier one is unchanged. A `depends` entry does more: when the earlier step runs, the later step runs too (`control_dependency_ran`). So use `depends` only for prerequisites that are not files.

Inputs must be regular files, not symbolic links. An output may be missing before the run, but if it exists it must be a regular file too.

## Which Steps Can Be Reused

Dagu can reuse a step when it:

- has an `id`
- declares exactly one output, and that output has `path`
- runs a host command or shell, without a DAG-level or step-level container
- publishes no other outputs
- uses no `repeat_policy`, human task, approval, `parallel`, `foreach`, or sub-DAG
- runs with no secrets in scope

Other steps run every time with the decision `always`. Only host command and shell steps can declare build paths at all.

## Run on the Dagu Host

Build workflows do not run on [distributed workers](/server-admin/distributed/). Such a run is rejected with `build workflows require local execution`. If the server sends runs to workers by default, set `worker_selector: local` on the workflow.

## How Outputs Are Protected {#safety-guarantees}

- **Failure keeps the old output.** A failed, timed-out, or aborted attempt removes its staging file and leaves the previous output and manifest in place.
- **Two runs cannot write the same file at once.** While Dagu checks and runs a step with declared files, other build runs that use the same Dagu data directory cannot write its inputs, or read or write its output.
- **An input that changes during the run fails the attempt.** Dagu checks the inputs again before it moves the output to its final path.
- **Logs cannot overwrite the files.** `stdout`, `stderr`, `stdout.artifact`, and `stderr.artifact` cannot point to or under a declared input or output.
- **A failed step cannot count as succeeded.** A step with a path output cannot use `continue_on.mark_success`, since dependent steps would then read an old or missing output.

## Preview or Disable Reuse

Preview the decisions without running anything, taking locks, or writing history:

```bash
dagu dry report-pipeline.yaml
```

A downstream step can show `deferred` when its input comes from a step that the dry run predicts will execute.

To run every step again in one run, select **Disable reuse for this run** in the start or enqueue dialog of the UI, or use `--no-reuse`. Successful steps replace their outputs; a failure still keeps the previous one.

```bash
dagu start --no-reuse report-pipeline.yaml
dagu enqueue --no-reuse report-pipeline.yaml
dagu dry --no-reuse report-pipeline.yaml
```

REST and MCP `dagu_execute` clients send `noReuse: true`, and embedded applications pass `dagu.WithNoReuse(true)`.

## Inspect Decisions

Each step records a decision separately from its status: `execute`, `reuse`, `always`, `deferred`, or `none`, with a reason code and a detail message. The CLI prints them; the UI shows a **reused** or **always run** badge on the step, with the reason and a link to the run that produced the output. The REST API returns them in each node's `build` field; see [Build Execution Data](/web-ui/api#build-execution-data).

| Decision (reason) | Meaning |
| --- | --- |
| `execute (manifest_missing)` | No earlier success is recorded. Normal on the first run. |
| `reuse (matched)` | Recipe, inputs, and output match. The command did not run. |
| `execute (input_changed)` | A declared input's content changed. |
| `execute (recipe_changed)` | The command, a parameter, an environment value, a tool, the platform, or the working directory changed. |
| `execute (output_missing)` | The output file was deleted. |
| `execute (output_changed)` | The output file no longer matches what was committed. |
| `execute (control_dependency_ran)` | A step listed in `depends` executed in this run. |
| `execute (reuse_disabled)` | The run used `--no-reuse` or `noReuse: true`. |
| `always (ineligible)` | The step does not meet the [reuse requirements](#which-steps-can-be-reused). |
| `deferred (upstream_would_execute)` | Dry run only: the input comes from a step that would execute. |
| `none (precondition_not_met)` | A precondition stopped the step before a decision. |

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `input_missing` | The input does not exist or is not a regular file. Check the path and the working directory. |
| `verify staged output` after the command succeeded | The command wrote to the final path. Write to `${outputs.<name>}`. |
| `relative materialization path ... has no stable working directory` | Inline YAML used a relative path. Use an absolute path or a stable default working directory. |
| `multiple producers` | Two outputs resolve to the same path. Give each file one producer. |
| Unexpected `always (ineligible)` | Dagu [cannot reuse the step](#which-steps-can-be-reused): extra outputs, secrets, containers, and repeats are common causes. |
| `build workflows require local execution` | Add `worker_selector: local`. |
| A step runs although its inputs did not change | An explicit `depends` entry executed. Drop `depends` entries that matching paths already express. |

## Related Pages

- [Outputs](/writing-workflows/outputs#path-outputs)
- [Data Flow](/writing-workflows/data-flow)
- [File Dependencies](/writing-workflows/file-dependencies)
- [YAML Specification](/writing-workflows/yaml-specification)
