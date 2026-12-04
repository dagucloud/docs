---
description: Skip file-producing steps whose recipe, inputs, and output are unchanged since their last successful run, and publish new outputs atomically.
---

# Build Workflows

A `type: build` workflow skips work that is already done. Each step declares the files it reads and the file it writes; when the step's command, its input files, and its existing output are unchanged since its last success, Dagu reuses the output instead of running the step. Use it for builds, reports, and media or data pipelines where each stage writes a file at a stable path.

```mermaid
flowchart LR
    B{"eligible?"} -->|no| X["execute<br/>(always)"]
    B -->|yes| C{"earlier<br/>success?"}
    C -->|no| E["execute"]
    C -->|yes| D{"recipe, inputs,<br/>output same?"}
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

| Run | `uppercase` | `count` |
| --- | --- | --- |
| First | `execute (manifest_missing)` | `execute (manifest_missing)` |
| Second | `reuse (matched)` | `reuse (matched)` |
| After `printf 'beta\n' > build-demo/source.txt` | `execute (input_changed)` | `execute (input_changed)` |

`working_dir: .` resolves from the workflow file's directory. `count` needs no `depends`: its input `uppercase.txt` is `uppercase`'s output, so Dagu infers the order. The working directory and each output's parent directory must already exist.

## How Reuse Is Decided

After a step succeeds, Dagu records a manifest: the step's recipe, the SHA-256 hash of each input, the hash of the output, and the run that produced it. A later run reuses the step only when all of these still match:

- **Recipe**: the resolved command or script, parameters, non-secret environment, tools, platform, and effective working directory
- **Inputs**: the name, path, and content of every declared input
- **Output**: the declared path, and the content of the file at that path now

A reused step shows as succeeded, not skipped, and `${steps.<id>.outputs.<name>}` still gives dependent steps the output path. If the output was deleted or edited, the step runs again; Dagu keeps no separate cached copy to restore.

A reused step produces no new stdout, stderr, or exit code. A step that may be reused therefore cannot be referenced through `${<id>.stdout}`, `${<id>.stderr}`, `${<id>.exit_code}`, `${<id>.output}`, or `${<id>.outputs}`. Use `${steps.<id>.outputs.<name>}`.

## Path References

| Reference | Value | Where it works |
| --- | --- | --- |
| `${inputs.<name>}` | Absolute final path of a declared input | The owning step |
| `${outputs.<name>}` | A fresh staging path beside the final output | The owning step's command, script, arguments, and `env` |
| `${steps.<id>.outputs.<name>}` | Absolute final path after commit or reuse | Dependent steps |

The command must write to `${outputs.<name>}`, not to the final path. Each attempt gets a new staging path that does not exist yet. Dagu checks the staged file and moves it to the final path only after the step succeeds. Do not use `${outputs.<name>}` in `working_dir`, preconditions, retry settings, or other fields evaluated outside the attempt.

## Paths and Dependencies

Paths may be absolute or relative. Relative paths resolve against the workflow's `working_dir`, or the DAG file's directory. Inline YAML with relative paths needs a stable working directory, such as `dagu.WithDefaultWorkingDir` in the [embedded Go API](/embedding/go-api). Path expressions resolve before the step runs: they can use parameters and environment values, but not step-output references or command substitution.

Dagu canonicalizes paths before comparing them, so `artifact.bin` and `./artifact.bin` are the same file:

- Only one step may produce a given output path.
- A step cannot declare the same path as both input and output.
- An input that matches another step's output adds a dependency. So does a `${steps.<id>.outputs.<name>}` reference.
- Explicit and inferred dependencies must not form a cycle.

An inferred dependency only orders steps; the consumer can still be reused when the producer's output is unchanged. An explicit `depends` entry is stronger: when the upstream step executes in this run, the dependent step executes too (`control_dependency_ran`). Use `depends` for prerequisites that are not files, and rely on matching paths otherwise.

Inputs must be regular files, not symbolic links. An output may be missing before the run, but if it exists it must be a regular file too.

## Which Steps Can Be Reused

A step is eligible when it:

- has an `id`
- declares exactly one output, and that output has `path`
- runs a host command or shell, without a DAG-level or step-level container
- publishes no other outputs
- uses no `repeat_policy`, human task, approval, `parallel`, `foreach`, or sub-DAG
- runs with no secrets in scope

Other steps run every time with the decision `always`. Only host command and shell steps can declare build paths at all.

Build workflows run locally only. A distributed run is rejected with `build workflows require local execution`; if the server dispatches to workers by default, set `worker_selector: local` on the workflow.

## Safety Guarantees

- **Locks.** While a path-backed step is evaluated and runs, Dagu holds shared locks on its inputs and an exclusive lock on its output, so concurrent build runs on the same Dagu data directory cannot publish conflicting files.
- **Inputs checked twice.** Dagu checks the inputs again before commit. An input changed during the run fails the attempt instead of publishing an inconsistent output.
- **Failure keeps the old output.** A failed, timed-out, or aborted attempt removes its staging file and leaves the previous output and manifest in place. Each retry gets a new staging path.
- **Streams stay separate.** `stdout`, `stderr`, `stdout.artifact`, and `stderr.artifact` cannot point to or under a declared input or output.
- **No forced success.** A step with a path output cannot use `continue_on.mark_success`, since dependent steps would then read an old or missing output.

## Preview or Disable Reuse

Preview the decisions without running anything, taking locks, or writing history:

```bash
dagu dry report-pipeline.yaml
```

A downstream step can show `deferred` when its input comes from a step that the dry run predicts will execute.

Recompute every eligible step for one run with `--no-reuse`. Successful steps replace their outputs; a failure still keeps the previous one.

```bash
dagu start --no-reuse report-pipeline.yaml
dagu enqueue --no-reuse report-pipeline.yaml
dagu dry --no-reuse report-pipeline.yaml
```

The Web UI offers **Disable reuse for this run** in the start and enqueue dialogs. REST and MCP `dagu_execute` clients send `noReuse: true`, and embedded applications pass `dagu.WithNoReuse(true)`.

## Inspect Decisions

Each step records a decision separately from its status: `execute`, `reuse`, `always`, `deferred`, or `none`, with a reason code and a detail message. The CLI prints them; the Web UI shows a **reused** or **always run** badge on the step, with the reason and a link to the run that produced the output. The REST API returns them in each node's `build` field; see [Build Execution Data](/web-ui/api#build-execution-data).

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
| `verify staged output` after the command succeeded | The command wrote the final path instead of `${outputs.<name>}`. Write to the staging reference. |
| `relative materialization path ... has no stable working directory` | Inline YAML used a relative path. Use an absolute path or a stable default working directory. |
| `multiple producers` | Two outputs resolve to the same path. Give each file one producer. |
| Unexpected `always (ineligible)` | Check the [eligibility list](#which-steps-can-be-reused): extra outputs, secrets, containers, and repeats are common causes. |
| `build workflows require local execution` | Add `worker_selector: local`. |
| A step runs although its inputs did not change | An explicit `depends` entry executed. Drop `depends` entries that matching paths already express. |

## Related Pages

- [Outputs](/writing-workflows/outputs#path-outputs)
- [Data Flow](/writing-workflows/data-flow)
- [File Dependencies](/writing-workflows/file-dependencies)
- [YAML Specification](/writing-workflows/yaml-specification)
