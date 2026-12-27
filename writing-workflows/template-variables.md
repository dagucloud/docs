---
description: Every ${...} reference form in workflow YAML, when each one resolves, which fields resolve them, and which value wins when names collide.
---

# Variables Reference

Workflow fields read values through `${...}` references such as `${params.region}` or `${steps.build.outputs.image}`. This page owns the reference forms, when each resolves, and which value wins when two sources define the same name.

Run metadata such as `${context.run.id}` is listed in [Runtime Variables](/writing-workflows/runtime-variables). How YAML, Dagu, and the shell each treat quotes is in [Quoting and Escaping](/writing-workflows/quoting-and-escaping).

## When Values Resolve

Dagu does not render the whole file up front. Each field resolves when it is about to be used, so a reference can only read values that exist at that moment.

```mermaid
flowchart TB
    L["1. Load<br/>consts"]
    R["2. Run start<br/>params, eval, env, dotenv, secrets, dates, context.run"]
    S["3. Step start<br/>run, with, step env, steps.ID.outputs.NAME, context.step"]
    P["4. Inside the shell<br/>$NAME, ${NAME}, $(cmd), backticks"]
    L --> R --> S --> P
```

- **Load**: `consts` resolve while the DAG file is read. They can only reference earlier `consts`.
- **Run start**: parameters, `eval` defaults, [dates](/writing-workflows/schedule-dates), the [runtime profile](/writing-workflows/runtime-profiles), secrets, root `env`, and dotenv files resolve before any step runs.
- **Step start**: step fields resolve right before the step runs, so they can read outputs of steps that already finished.
- **Inside the process**: in `run`, `$(...)` and backticks are left for the shell. Unqualified `$NAME` and `${NAME}` are too, except in the cases under [Unqualified Variables](#unqualified-variables).

Only `params[].eval` and precondition `eval` run `$(...)` or backtick commands inside Dagu. Everywhere else that text passes through unchanged.

## Reference Forms

| Form | Reads | Resolves | Details |
| --- | --- | --- | --- |
| `${consts.name}` | An immutable value from root `consts` | Load | [Constants](#constants) |
| `${params.name}` | A named parameter | Run start | [Parameters](/writing-workflows/parameters) |
| `${params}` | All resolved parameters as one JSON string, same as `DAG_PARAMS_JSON` | Run start | [Parameter Payload](/writing-workflows/runtime-variables#parameter-payload-dag-params-json) |
| `${env.NAME}` | A value from the current environment scope | Run start or step start | [Environment Variables](/writing-workflows/environment-variables) |
| `${dates.NAME}` | A date derived from the run's schedule slot | Run start | [Schedule Dates](/writing-workflows/schedule-dates) |
| `${context.run.id}` | Run, attempt, step, trigger, path, profile, or push-back metadata | Run start or step start | [Runtime Variables](/writing-workflows/runtime-variables) |
| `${steps.ID.outputs.NAME}` | A declared output of a finished step | Step start | [Outputs](/writing-workflows/outputs) |
| `${foreach.item}`, `${foreach.index}`, `${foreach.key}` | The current item in a `foreach` body | Step start | [Foreach](/writing-workflows/yaml-specification#foreach) |
| `${inputs.NAME}`, `${outputs.NAME}` | Input and staging paths in a `type: build` step | Step start | [Build Workflows](/writing-workflows/incremental-workflows) |
| `${node.name}` | The node a bound run runs on | Run start | [Node Targeting](/writing-workflows/node-targeting) |
| `$NAME`, `${NAME}` | Unqualified environment syntax | Depends on the field | [Unqualified Variables](#unqualified-variables) |

Namespace and name rules: names match `^[A-Za-z][A-Za-z0-9_]*$`, and environment names match `^[A-Za-z_][A-Za-z0-9_]*$`. Only the braced forms above are references. `$params.name` without braces is ordinary text.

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

`deploy` reads `build`'s output, so Dagu runs `build` first even without `depends`. See [Dependencies](/writing-workflows/outputs#dependencies).

## Constants

`consts` holds values fixed when the workflow is written. Entries are a list of single-key maps with a string, number, or boolean value, and each entry can reference only earlier entries.

```yaml
consts:
  - service: api
  - image_repo: registry.example.com/${consts.service}

steps:
  - id: print_repo
    run: echo "${consts.image_repo}"
```

`consts` cannot read `params`, `env`, or step outputs, because none of them exist at load time. A [base configuration](/server-admin/base-config) can define shared `consts` for every DAG.

## Unqualified Variables

`$NAME` and `${NAME}` have no namespace, so the field decides who expands them:

| Field | Who expands `$NAME` and `${NAME}` |
| --- | --- |
| `run` | With a POSIX or Nix shell on the host or in a sandbox: the shell, while the command runs. In a container, over SSH, or with any other `shell`: Dagu, before the command starts, for the variables that the workflow sets. Quotes and secrets have more rules, see [References in `run`](/writing-workflows/quoting-and-escaping#quotes-that-reach-dagu). |
| Root `env` values, `dotenv` paths, `eval` | Dagu, from the run scope, falling back to the host process environment. |
| Step `env`, `with` inputs, `working_dir`, `stdin`, `stdout`, container fields, sub-DAG params | Dagu, from the run or step scope only. A name not in scope stays as written. |
| `template.render` `with.template` | No one in Dagu. Pass values through `with.data`. |
| `params[].default`, runtime overrides, `secrets` keys | No one. The text is literal. |

To bring a host variable into a workflow, import it in root `env`, then read it with `${env.NAME}`:

```yaml
env:
  - AWS_REGION: ${AWS_REGION}

steps:
  - id: list
    run: aws --region "${env.AWS_REGION}" s3 ls
```

Inside `run`, use shell syntax for values the shell owns: loop variables, `${VAR:-default}`, arrays, and command substitution.

## Step Properties

Before declared outputs existed, steps were read through properties of their `id`. These forms still work and are useful for logs and exit codes:

| Form | Value |
| --- | --- |
| `${ID.stdout}`, `${ID.stderr}` | Path of the step's stdout or stderr log file |
| `${ID.exit_code}` | Exit code of the finished step |
| `${ID.output}`, `${ID.output.PATH}` | Captured `output`, or a JSON path into it |
| `${ID.outputs}`, `${ID.outputs.PATH}` | Everything the step published on its outputs channel, or a JSON path into it |
| `${NAME.PATH}` | A JSON path into a variable that holds JSON, such as an `output: NAME` variable |

`${ID.stdout:0:20}` takes a substring: start offset, then optional length. For new values passed between steps, declare `outputs` and use `${steps.ID.outputs.NAME}`. Dagu validates that form and infers the dependency from it. See [Outputs](/writing-workflows/outputs#json-outputs) for how the strict and JSON path forms differ.

## Fields That Resolve References

References resolve only in value-resolved fields. The common ones:

- Root `env`, `dotenv` paths, `working_dir`, `shell`, `shell_args`, `container`, `ssh`, and map-form `worker_selector`
- Root and step `preconditions[].condition`
- Step `run`, `with` (every nested string), `env`, `working_dir`, `container`, `stdin`, `stdout`, `stderr`, and artifact paths
- String forms of `retry_policy.limit`, `retry_policy.interval_sec`, and the `repeat_policy` numbers and `condition`
- `parallel` items, `foreach` items and `collect`, sub-DAG `with.dag` and `with.params`
- Lifecycle handler steps

Identity and control fields stay literal: `name`, `description`, `id`, `depends`, `action`, `timeout_sec`, `continue_on`, `outputs[].name`, and the root run-control fields other than `queue`, which reads `${params.*}`, `${env.*}`, and consts ([Queue Names from Params](/writing-workflows/queues#queue-names-from-params)). A reference cannot pick a step, a dependency, or an action.

Dynamic evaluation runs only in `params[].eval` and precondition `eval`. Dagu resolves references first, then runs `$(...)` and backtick commands through the shell and inserts their trimmed stdout. A failed command is an error, except in a `params[].eval` that has a `default`, which falls back to the default.

In these two `eval` fields, a value that a reference inserts is data. Backticks and `$(...)` inside it do not run, and inside an `eval` command it reaches the shell as one literal word in its quoting context. This does not apply to `run` and other fields, where the shell reads an inserted value as written; see [Quoting and Escaping](/writing-workflows/quoting-and-escaping). The command fails instead when an inserted value would end a here-document that holds it, sits inside `$(( ))` or `(( ))` without being a plain decimal number, or, under cmd.exe, is not one word of ASCII letters, digits, and `-`, `_`, `.`, `/`, `\`, `:`.

## Variable Precedence

When the same name comes from several sources, the later source in this list wins. The run scope is built once at run start:

1. Host process environment, filtered
2. Runtime profile defaults: Global, then workspace
3. Parameters
4. Root `env` (base configuration entries first), then dotenv files
5. Selected runtime profile variables
6. Dagu-managed run variables such as `DAG_RUN_ID` (protected)
7. Selected runtime profile secrets
8. DAG `secrets`

Each step adds its own layers on top:

9. `output: NAME` variables from finished upstream steps
10. Step `env`
11. Container `env` and `env_file`
12. Per-attempt values such as `DAG_RUN_STEP_STDOUT_FILE` and `DAGU_OUTPUT_FILE`

So a secret overrides a DAG `env` value of the same name, and a step `env` entry overrides both for that step. Root `env`, dotenv, and profile values never replace the protected `DAG_*` run variables. See [Runtime Profiles](/writing-workflows/runtime-profiles) for how default and selected profiles combine.

## Unresolved References

A reference that is valid but has no value, such as a param nobody supplied or an output of a skipped step, stays in the field as written. The run does not fail on it, but whatever reads the field sees the literal `${...}` text.

```yaml
steps:
  - id: literal_text
    run: echo '${not.a.supported.reference}'
```

- Braced text that is not a supported form, like the example above, is plain text and is never reported.
- `dagu validate` reports references that no run can resolve, such as an unknown step id or a typo under `context`. Pass `--show-unresolved` to also list references that only have a value during a run.
- `stdin` is the exception: a path that still holds a reference, or resolves to an empty value, fails the step. See [Standard Input](/writing-workflows/data-flow#standard-input).
- A typed field can still fail on the leftover text, for example a retry `limit` that is not a number.

Dagu inserts each value once and does not scan it again, so a value that contains `${...}` stays as text.

## Escaping a Reference

Put a backslash before the `$` to pass a Dagu reference through as literal text. Dagu removes the backslash.

```yaml
steps:
  - id: script
    run: |
      node - <<'JS'
      console.log('\${steps.build.outputs.image}')
      JS
```

Path fields are the exception: there a backslash is a path separator, so `C:\out\${params.name}.log` resolves. See [Quoting and Escaping](/writing-workflows/quoting-and-escaping) for path fields, YAML double quotes, and shell quoting.

## Related Pages

- [Runtime Variables](/writing-workflows/runtime-variables): `${context.*}` and `DAG_*` variables
- [Quoting and Escaping](/writing-workflows/quoting-and-escaping): quotes, backslashes, and untrusted values
- [Data and Variables](/writing-workflows/data-variables): choosing where a value comes from
- [Outputs](/writing-workflows/outputs): declaring and reading step outputs
- [YAML Specification](/writing-workflows/yaml-specification): every field
