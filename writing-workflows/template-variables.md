---
description: Every ${...} reference form in workflow YAML, when each one has a value, which fields can hold them, and which value wins when names collide.
---

# Variables Reference

A **reference** stands for a value in a workflow field, such as `${params.region}` or `${steps.build.outputs.image}`. Dagu replaces it with the value right before it uses the field. This page lists every form that you can write, what it reads, and which value wins when two sources define the same name.

```yaml
consts:
  - registry: registry.example.com

params:
  - name: environment
    default: staging

steps:
  - id: build
    run: |
      printf 'image=%s/api:%s\n' "${consts.registry}" "${context.run.id}" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: image

  - id: deploy
    run: ./deploy.sh --env "${params.environment}" --image "${steps.build.outputs.image}"
```

`deploy` reads an output of `build`, so Dagu runs `build` first even without `depends`. See [Dependencies](/writing-workflows/outputs#dependencies).

For help with choosing between parameters, `env`, secrets, and outputs, see [Data and Variables](/writing-workflows/data-variables). For quotes and backslashes, see [Quoting and Escaping](/writing-workflows/quoting-and-escaping).

## Reference Forms

| Form | Reads | Has a value from | Details |
| --- | --- | --- | --- |
| `${params.name}` | A named parameter | Run start | [Parameters](/writing-workflows/parameters) |
| `${params}` | All parameters as one JSON string, same as `DAG_PARAMS_JSON` | Run start | [Parameter Payload](/writing-workflows/runtime-variables#parameter-payload-dag-params-json) |
| `${env.NAME}` | An environment variable of the run or the step | Run start or step start | [Environment Variables](/writing-workflows/environment-variables) |
| `${steps.ID.outputs.NAME}` | A declared output of a finished step | Step start | [Outputs](/writing-workflows/outputs) |
| `${context.run.id}` | Facts about the run, such as its ID, trigger, and paths | Run start or step start | [Runtime Variables](/writing-workflows/runtime-variables) |
| `${consts.name}` | A fixed value from `consts` | File load | [Constants](#constants) |
| `${dates.NAME}` | A date derived from the scheduled time of the run | Run start | [Schedule Dates](/writing-workflows/schedule-dates) |
| `${foreach.item}`, `${foreach.index}`, `${foreach.key}` | The current item in the steps of a `foreach` | Step start | [Foreach](/writing-workflows/yaml-specification#foreach) |
| `${inputs.NAME}`, `${outputs.NAME}` | File paths of a step in a `type: build` workflow | Step start | [Build Workflows](/writing-workflows/incremental-workflows) |
| `${node.name}` | The name of the node that the run is bound to | Run start | [Node Targeting](/writing-workflows/node-targeting) |
| `$NAME`, `${NAME}` | An environment variable, written as in a shell | Depends on the field | [Plain Variables](#unqualified-variables) |

- A name starts with a letter, and contains letters, digits, and `_`. The name of an environment variable can also start with `_`.
- The braces are required. `$params.name` is ordinary text.

## When Dagu Replaces a Reference {#when-values-resolve}

Dagu does not fill in the whole file at once. It replaces the references of a field when it is about to use the field, so a reference can only read values that exist at that moment.

```mermaid
flowchart TB
    L["1. File load<br/>consts"]
    R["2. Run start<br/>params, eval, env, dotenv, secrets, dates, context.run"]
    S["3. Step start<br/>run, with, step env, steps.ID.outputs.NAME, context.step"]
    P["4. Inside the shell<br/>$NAME, ${NAME}, $(cmd), backticks"]
    L --> R --> S --> P
```

- **File load**: Dagu fills in `consts` when it reads the DAG file.
- **Run start**: before any step runs, Dagu fills in the parameters and their `eval` defaults, [dates](/writing-workflows/schedule-dates), the [runtime profile](/writing-workflows/runtime-profiles), secrets, the top-level `env`, and dotenv files.
- **Step start**: Dagu fills in the fields of a step right before the step runs, so they can read outputs of steps that already finished.
- **Inside the shell**: in `run`, Dagu leaves `$(...)` and backticks for the shell. It leaves [plain variables](#unqualified-variables) for the shell too, with some exceptions.

## Constants

`consts` holds values that are fixed when the workflow is written. It is a list of single-key maps with a string, number, or boolean value.

```yaml
consts:
  - service: api
  - image_repo: registry.example.com/${consts.service}

steps:
  - id: print_repo
    run: echo "${consts.image_repo}"
```

An entry can reference only earlier entries. It cannot read `params`, `env`, or step outputs, because none of them exist when Dagu loads the file. A [base configuration](/server-admin/base-config) can define shared `consts` for every DAG of its namespace.

## Plain Variables: `$NAME` and `${NAME}` {#unqualified-variables}

A plain variable has no prefix such as `env.` or `params.`. Whether Dagu or the shell replaces it depends on the field:

| Field | Who replaces `$NAME` and `${NAME}` |
| --- | --- |
| `run` | With a POSIX or Nix shell on the host or in a sandbox: the shell, while the command runs. In a container, over SSH, or with any other `shell`: Dagu, before the command starts, for the variables that the workflow sets. Quotes and secrets have more rules, see [References in `run`](/writing-workflows/quoting-and-escaping#quotes-that-reach-dagu). |
| Top-level `env` values, `dotenv` paths, `eval` | Dagu, with the variables of the run. When the run does not have the name, Dagu uses the environment of its own process. |
| Step `env`, `with` inputs, `working_dir`, `stdin`, `stdout`, container fields, sub-DAG params | Dagu, with the variables of the run and the step only. Any other name stays as written. |
| `template.render` `with.template` | Nobody. Pass values through `with.data`. |
| `params[].default`, parameter values given at start, `secrets` keys | Nobody. The text stays as written. |

To use a variable of the host in a workflow, copy it in the top-level `env`, then read it with `${env.NAME}`:

```yaml
env:
  - AWS_REGION: ${AWS_REGION}

steps:
  - id: list
    run: aws --region "${env.AWS_REGION}" s3 ls
```

Inside `run`, use shell syntax for what the shell computes: loop variables, `${VAR:-default}`, arrays, and command substitution.

## Logs, Exit Codes, and Captured Output of a Step {#step-properties}

These short forms start with the `id` of an earlier step, without `steps.`:

| Form | Value |
| --- | --- |
| `${ID.stdout}`, `${ID.stderr}` | Path of the step's stdout or stderr log file |
| `${ID.exit_code}` | Exit code of the finished step |
| `${ID.output}`, `${ID.output.PATH}` | Captured `output`, or a JSON path into it |
| `${ID.outputs}`, `${ID.outputs.PATH}` | Everything that the step published as outputs, or a JSON path into it |
| `${NAME.PATH}` | A JSON path into a variable that holds JSON, such as an `output: NAME` variable |

`${ID.stdout:0:20}` takes a part of the text: the start position, then optionally the length.

To pass a value between steps, prefer declared `outputs` and `${steps.ID.outputs.NAME}`. Dagu checks that form when you validate the DAG, and makes the step wait for the other one. See [Outputs](/writing-workflows/outputs#json-outputs) for how the two forms differ with JSON.

## Variable Precedence

When the same name comes from several sources, the later source in this list wins. Dagu sets the first nine once, when the run starts:

1. The environment of the Dagu process, [filtered](/writing-workflows/environment-variables#host-variables)
2. [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir), the folder of the DAG file
3. Runtime profile defaults of the DAG's namespace
4. Parameters
5. Top-level `env` (entries of the base configuration first), then dotenv files
6. Variables of the selected runtime profile
7. Run variables that Dagu sets, such as `DAG_RUN_ID`
8. Secrets of the selected runtime profile
9. DAG `secrets`

Each step adds its own values on top:

10. `output: NAME` variables from finished earlier steps
11. Step `env`
12. Container `env` and `env_file`
13. Values that Dagu sets for each attempt of the step, such as `DAG_RUN_STEP_STDOUT_FILE` and `DAGU_OUTPUT_FILE`

So a secret overrides a DAG `env` value of the same name, and a step `env` entry overrides both for that step. The top-level `env`, dotenv files, and profiles never replace the `DAG_*` run variables, except `DAG_DIR`. See [Runtime Profiles](/writing-workflows/runtime-profiles) for how a namespace's defaults and the selected profile combine.

## References Without a Value {#unresolved-references}

A valid reference can have no value, for example a parameter that nobody supplied or an output of a skipped step. It then stays in the field as written. The run does not fail on it, but whatever reads the field sees the literal `${...}` text.

- `dagu validate` reports references that can never have a value, such as an unknown step ID or a typo under `context`. Add `--show-unresolved` to also list references that only have a value during a run.
- In `stdin`, a reference without a value, or an empty path, fails the step. See [Standard Input](/writing-workflows/data-flow#standard-input).
- A field that needs a number can fail on the leftover text, such as the `limit` of a retry.

Text in braces that is not one of the supported forms, such as `${not.a.supported.reference}`, is plain text. Dagu never reports it.

## Write a Reference as Text {#escaping-a-reference}

Put a backslash before the `$` to keep a reference as text. Dagu removes the backslash.

```yaml
steps:
  - id: script
    run: |
      node - <<'JS'
      console.log('\${steps.build.outputs.image}')
      JS
```

In a field that holds a path, a backslash is a path separator instead, so Dagu replaces the reference in `C:\out\${params.name}.log`. See [Quoting and Escaping](/writing-workflows/quoting-and-escaping) for path fields, YAML double quotes, and shell quoting.

Dagu inserts each value once and does not look for references in it. A value that contains `${...}` stays as text.

## Fields That Can Hold References {#fields-that-resolve-references}

The common ones are:

- Top-level `env`, `dotenv` paths, `working_dir`, `shell`, `shell_args`, `container`, `ssh`, and `worker_selector` in its map form
- `preconditions[].condition` of the DAG and of a step
- Step `run`, `with` (every nested string), `env`, `working_dir`, `container`, `stdin`, `stdout`, `stderr`, `wait_for`, and artifact paths
- String forms of `retry_policy.limit`, `retry_policy.interval_sec`, and the `repeat_policy` numbers and `condition`
- `parallel` items, `foreach` items and `collect`, sub-DAG `with.dag` and `with.params`
- The same fields of lifecycle handlers

These fields stay as written: `name`, `description`, `id`, `depends`, `action`, `timeout_sec`, `continue_on`, `outputs[].name`, and the top-level fields that control the run. So a reference cannot pick a step, a dependency, or an action. The exception is the top-level `queue`, which reads `${params.*}`, `${env.*}`, and `${consts.*}`; see [Queue Names from Params](/writing-workflows/queues#queue-names-from-params).

## Compute a Value with a Command {#dynamic-evaluation}

Dagu runs `$(...)` and backtick commands itself in two places only: the `eval` of a [parameter](/writing-workflows/parameters#dynamic-defaults-with-eval) and the `eval` of a [precondition](/writing-workflows/control-flow#match-a-value). Everywhere else, that text passes through unchanged.

In `eval`, Dagu first replaces the references. Then it runs each command in the shell and inserts what it prints, without the whitespace around it. A failed command is an error, unless the parameter has a `default`: then the parameter gets the default.

A value that a reference inserts into `eval` is data:

- Backticks and `$(...)` inside the value do not run.
- Inside a command, the value reaches the shell as one literal word, within the quotes around it.
- The command fails when the value would end a here-document that holds it, or stands in `$(( ))` or `(( ))` without being a plain decimal number.
- With `cmd.exe`, the command fails unless the value is one word of ASCII letters, digits, and `-`, `_`, `.`, `/`, `\`, `:`.

These protections do not apply to `run` and other fields, where an inserted value becomes a part of the command. See [Untrusted Values in Commands](/writing-workflows/quoting-and-escaping#quoting-does-not-sanitize-inserted-values).

## Related Pages

- [Runtime Variables](/writing-workflows/runtime-variables): every `${context.*}` reference and `DAG_*` variable
- [Quoting and Escaping](/writing-workflows/quoting-and-escaping): quotes, backslashes, and untrusted values
- [Data and Variables](/writing-workflows/data-variables): choosing where a value comes from
- [Outputs](/writing-workflows/outputs): declaring and reading step outputs
- [YAML Specification](/writing-workflows/yaml-specification): every field
