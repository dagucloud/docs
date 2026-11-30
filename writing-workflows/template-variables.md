# Variables Reference

For Dagu-managed run metadata, see [Runtime Context and Variables](/writing-workflows/runtime-variables).
For the interaction between YAML quotes, Dagu resolution, and shell quoting,
see [Value References, Quoting, and Escaping](/writing-workflows/quoting-and-escaping).

## Reference Syntax

Dagu-owned value references are scoped:

| Form | Meaning |
| --- | --- |
| `${consts.name}` | Immutable workflow constant |
| `${params.name}` | Named runtime parameter |
| `${env.NAME}` | Value from the current environment scope |
| `${steps.step_id.outputs.name}` | Declared output from a completed dependency step |
| `${inputs.name}` | Final path of a declared input in a build step |
| `${outputs.name}` | Per-attempt staging path of a declared build output |
| `${context.run.id}` | Dagu-managed metadata for the current run, attempt, step, trigger, path, profile, or push-back scope |
| `${node.name}` | The node a bound run runs on. See [Node References](/writing-workflows/node-targeting#node-references) |

These forms are validated more precisely than bare `${NAME}` text. They let Dagu identify unknown params, missing environment values, unknown step ids, unknown output names, and missing dependencies.

Bare `$NAME` and `${NAME}` are unqualified environment syntax. In `run` scripts, Dagu leaves them for the selected shell or interpreter. In fields where Dagu owns unqualified environment expansion, they read from the current environment scope.

## Constants

Use `consts` for immutable values known when the workflow is loaded.

```yaml
consts:
  - service: api
  - image_repo: registry.example.com/${consts.service}

steps:
  - id: print_repo
    run: echo "${consts.image_repo}"
```

`consts` entries are evaluated in order. A const can reference only earlier consts.

## Parameters

Use `${params.name}` for named runtime parameters.

```yaml
params:
  - name: environment
    type: string
    default: staging
    enum: [dev, staging, prod]

steps:
  - id: deploy
    run: ./deploy.sh --env "${params.environment}"
```

Parameter defaults are literal unless `eval` is used on an inline rich parameter.

## Environment Values

Use `${env.NAME}` when Dagu should resolve an environment value.

```yaml
env:
  - BASE_DIR: /tmp/data
  - OUTPUT_DIR: ${env.BASE_DIR}/output

steps:
  - id: process
    run: ./process.sh --out "${env.OUTPUT_DIR}"
```

To import a host process environment value into the workflow environment, use root `env`:

```yaml
env:
  - AWS_REGION: ${AWS_REGION}
```

After import, prefer `${env.AWS_REGION}` in workflow fields.

## Built-In Run Context

Use `${context.*}` for Dagu-managed run metadata in value-resolved fields.

```yaml
handler_on:
  failure:
    action: mail.send
    with:
      to: oncall@example.com
      subject: "${context.dag.name} failed"
      message: |
        Run ID: ${context.run.id}
        Logs: ${context.paths.log_file}
```

Common references include:

| Form | Meaning |
| --- | --- |
| `${context.dag.name}` | Current DAG name |
| `${context.run.id}` | Current DAG-run ID |
| `${context.run.status}` | Current status in lifecycle handlers and status-aware surfaces |
| `${context.run.root_name}` | Root DAG name in a sub-DAG run |
| `${context.run.root_id}` | Root DAG-run ID in a sub-DAG run |
| `${context.attempt.id}` | Current DAG-run attempt ID |
| `${context.attempt.started_at}` | UTC timestamp for the current attempt start |
| `${context.step.name}` | Current step or handler name |
| `${context.step.repeat_index}` | Zero-based execution index of a step with `repeat_policy` |
| `${context.trigger.type}` | Trigger type, such as `manual`, `scheduler`, or `webhook` |
| `${context.paths.log_file}` | Aggregated DAG-run log file path |
| `${context.paths.work_dir}` | Per-run work directory path |
| `${context.paths.artifacts_dir}` | Artifact directory path when artifact storage is active |
| `${context.paths.step_stdout_file}` | Current step stdout file path |
| `${context.paths.step_stderr_file}` | Current step stderr file path |
| `${context.paths.step_output_file}` | Current step output file path for declared outputs |
| `${context.profile.name}` | Selected runtime profile name |
| `${context.pushback.iteration}` | Approval push-back iteration |

Environment variables such as `DAG_RUN_ID` and `DAG_RUN_LOG_FILE` are projections for scripts and tools. Prefer `${context.*}` when Dagu is resolving a YAML field; use `$DAG_RUN_ID` or `$DAG_RUN_LOG_FILE` when the shell or subprocess should read the process environment.

Short forms such as `${run.id}`, `${dag.name}`, `${paths.log_file}`, and `${step.name}` are frozen compatibility aliases for existing workflows. New fields are added only under `${context.*}`, and arbitrary descendants such as `${step.xxx.foo}` are not Dagu-owned references.

## Step Outputs

Use `${steps.step_id.outputs.name}` to read a declared output from a completed dependency.

```yaml
steps:
  - id: build
    run: |
      printf 'image=registry.example.com/api:v1.2.3\n' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: image

  - id: deploy
    depends: build
    run: ./deploy.sh "${steps.build.outputs.image}"
```

Rules:

- The producing step must have an `id`.
- The output name must belong to the producing step's output contract, either through its `outputs` list or outputs supplied by its action.
- The producing step must complete successfully before the consuming step starts.
- The reference itself makes the consuming step depend on the producing step. An explicit `depends` entry is optional. See [Dependencies](/writing-workflows/outputs#dependencies).

The looser `${step_id.outputs}` form reads the payload a step published on its outputs channel, including payloads that are not objects, and accepts a JSON path with array indexes. A [`parallel` step](/writing-workflows/sub-dags#reading-child-outputs-without-capturing-the-aggregate) publishes an array of per-child outputs there, read as `${fanout.outputs}` or `${fanout.outputs[0].NAME}`. See [Outputs](/writing-workflows/outputs#json-outputs) for how this form differs from the strict one.

## Build File Paths

In a `type: build` workflow, `${inputs.name}` resolves to a declared input's absolute final path. `${outputs.name}` resolves to a fresh staging path and is available only while the owning command or shell attempt executes. After a successful commit or reuse, `${steps.step_id.outputs.name}` exposes the final output path to dependencies.

```yaml
type: build
working_dir: /srv/build

steps:
  - id: compile
    inputs:
      - name: source
        path: source.txt
    outputs:
      - name: binary
        path: app.bin
    run: compiler "${inputs.source}" -o "${outputs.binary}"

  - id: inspect
    depends: compile
    run: file "${steps.compile.outputs.binary}"
```

See [Build Workflows](/writing-workflows/incremental-workflows) for path resolution, inferred dependencies, and reuse behavior.

## Escaping Dagu References

Prefix a Dagu-owned reference with a backslash when the later runtime should receive the literal reference text.

```yaml
steps:
  - id: script
    run: |
      node - <<'JS'
      console.log('\${steps.build.outputs.image}')
      JS
```

Dagu removes its escape marker and passes `${steps.build.outputs.image}` to the script as literal text.

A [`js.run`](/step-types/js) script needs no escape marker: Dagu passes `with.script` as written and resolves references only in `with.input`.

Path fields, such as `working_dir`, `stdout`, and `file.*` paths, are the exception: there a backslash is path text, so `C:\out\${params.name}.log` resolves the reference. See [Backslashes in Path Fields](/writing-workflows/quoting-and-escaping#backslashes-in-path-fields).

Single quotes alone do not escape Dagu-owned references. They protect
unqualified `$NAME` and `${NAME}` only when the quote characters remain after
YAML parsing. See
[Value References, Quoting, and Escaping](/writing-workflows/quoting-and-escaping)
for examples.

## Shell Variables

Inside `run`, unqualified `$NAME` and `${NAME}` belong to the selected shell or script interpreter.

```yaml
steps:
  - id: shell_example
    run: |
      tmp="${TMPDIR:-/tmp}/work"
      mkdir -p "$tmp"
      echo "scratch=$tmp"
```

Use shell syntax for shell-local variables, shell defaults, substring operators, arrays, and command substitution that must run inside the step process.

Use scoped Dagu references when the value should be resolved by Dagu before the step starts:

```yaml
env:
  - OUTPUT_DIR: /tmp/out

steps:
  - id: shell_and_dagu
    run: |
      mkdir -p "${env.OUTPUT_DIR}"
      file="${env.OUTPUT_DIR}/result.txt"
      echo "done" > "$file"
```

## Field Behavior

Common value-resolved fields include:

- root `env`
- `dotenv` paths
- `working_dir`
- root and step `preconditions[].condition`
- `steps[].run`
- `steps[].with` nested string values
- `steps[].env`
- `steps[].working_dir`
- retry and repeat numeric string fields listed in the YAML spec
- `steps[].parallel` strings
- `steps[].stdin`, `steps[].stdout`, `steps[].stderr`, and artifact paths
- lifecycle handler step fields

Root and step `preconditions[].eval` first resolve scoped references, then run dynamic evaluation before comparing the result with `expected`; it is valid only when `expected` is set. Dynamic evaluation supports both `$(command)` and `` `command` `` command substitution.

Fields such as step identity, dependency names, parameter defaults, secret provider keys, and most root provider configuration are literal unless their owning spec opts in.

## Unknown References

Unsupported braced text is preserved as ordinary string content.

```yaml
steps:
  - id: literal_text
    run: echo '${not.a.supported.reference}'
```

Supported but unavailable references are also preserved, and inspection surfaces can report a passive notice. For example, a reference to an output name the step does not declare is preserved with an `unknown_output_name` notice.

`steps[].stdin` is the exception. A path that still carries a supported reference, or that resolves to an empty value, fails the step instead of being preserved, because an empty standard input is indistinguishable from an unset field. See [Standard Input](/writing-workflows/data-flow#standard-input).

Unknown fields under the reserved `context` namespace are also preserved. Inspection surfaces can report them with an `unknown_context_field` notice, so `${context.run.unknown}` stays as text at runtime but can still be surfaced as a documentation or validation issue.

## Related Pages

- [Outputs](/writing-workflows/outputs)
- [Parameters](/writing-workflows/parameters)
- [Environment Variables](/writing-workflows/environment-variables)
- [Value References, Quoting, and Escaping](/writing-workflows/quoting-and-escaping)
- [YAML Specification](/writing-workflows/yaml-specification)
- [Node Targeting](/writing-workflows/node-targeting)
