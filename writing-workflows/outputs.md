---
description: Publish named values from a step in a shell, container, Pod, or SSH session, and read them in later steps with ${steps.<id>.outputs.<name>}, including parts of JSON values.
---

# Outputs

A step can publish small named values, such as a version, an ID, a path, or compact JSON, that later steps read with `${steps.<id>.outputs.<name>}`. Large data belongs in a file or an [artifact](/writing-workflows/artifacts), with only its path passed as an output.

```mermaid
flowchart LR
    W["step writes to<br/>DAGU_OUTPUT_FILE"] --> S{"step<br/>succeeded?"}
    S -->|no| N["nothing published"]
    S -->|yes| C{"file is valid?"}
    C -->|no| E["step fails"]
    C -->|yes| R["later steps can<br/>read the values"]
```

Dagu reads the output file only after the step succeeds. When the file is not valid, or does not match the [`outputs`](#declare-outputs) of the step, the step fails too, and a `retry_policy` can run it again.

## Basic Example

```yaml
working_dir: .

steps:
  - id: get_version
    run: |
      echo "Reading the version file"
      printf 'version=%s\n' "$(cat VERSION)" >> "$DAGU_OUTPUT_FILE"

  - id: build_image
    run: docker build -t "myapp:${steps.get_version.outputs.version}" .
```

`working_dir: .` runs the steps in the DAG file's folder, where `VERSION` and the Dockerfile are; see [Working Directory](/writing-workflows/basics#working-directory).

`get_version` publishes `version` by writing it to `$DAGU_OUTPUT_FILE`. It needs an `id`, so that other steps can refer to it. Dagu does not read these values from stdout, so the step can print anything it likes. `build_image` waits for `get_version` because of the reference; see [Dependencies](#dependencies).

Dagu inserts the value before the shell reads the command, so a `$(...)` in the value runs. Pass a value that you do not control through `env`; see [Inserted Values Are Not Escaped](/writing-workflows/quoting-and-escaping#quoting-does-not-sanitize-inserted-values).

## Output File Format

<a id="output-names"></a>

Each time the step runs, also in a retry, it gets a new, empty file at `$DAGU_OUTPUT_FILE`. The file holds one JSON object or a list of records. Dagu reads a file that starts with `{` as a JSON object.

A name starts with a letter, contains only letters, digits, and `_`, and is unique within the step. Examples are `version`, `image_tag`, and `record_count`. Another name in the file, such as the JSON key `my-key`, does not fail a step without `outputs`, but `${steps.<id>.outputs.<name>}` cannot read it.

### JSON Object {#json-object}

Each key of the object is an output, so a program that prints JSON can write its result directly:

```yaml
working_dir: .

steps:
  - id: build
    # Prints {"version": "v1.2.3", "image": {"tag": "v1.2.3-arm64"}}
    run: ./build --json > "$DAGU_OUTPUT_FILE"

  - id: deploy
    run: ./deploy.sh "${steps.build.outputs.version}" "${steps.build.outputs.image.tag}"
```

### Records

**Single-line values** use `name=value`. The value is everything after the first `=`, and may be empty:

```bash
printf 'image=registry.example.com/app:v1.2.3\n' >> "$DAGU_OUTPUT_FILE"
```

**Multi-line values** use `name<<DELIMITER`, the value lines, and a line holding only the delimiter:

```yaml
working_dir: .

steps:
  - id: summarize
    run: |
      {
        printf 'report<<REPORT\n'
        ./generate-report --format markdown
        printf '\nREPORT\n'
      } >> "$DAGU_OUTPUT_FILE"
```

### When the File Is Not Valid

The step fails when:

- the file starts with `{` but is not one valid JSON object
- a name is written more than once
- the file of records contains an empty line outside a multi-line value, or an unclosed multi-line value
- the file is not valid UTF-8, or is larger than [`max_output_size`](/writing-workflows/data-variables#output-limits)

A failed, aborted, timed-out, or skipped step publishes nothing. A reference to its outputs then stays in the text as written.

## Declare Outputs {#declare-outputs}

`outputs` is optional. With it, Dagu checks what the step writes, and `dagu validate` finds a reference to a name that does not exist:

```yaml
steps:
  - id: plan
    run: |
      printf 'region=us-east-1\n' >> "$DAGU_OUTPUT_FILE"
      printf 'replicas=3\n' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: region
      - name: replicas
        type: json
        schema:
          type: integer
          minimum: 1

  - id: deploy
    run: echo "Deploying ${steps.plan.outputs.replicas} replicas to ${steps.plan.outputs.region}"
```

| Field | Meaning |
| --- | --- |
| `name` | Name of the output. Required. |
| `type` | `string` (default) takes any text. `json` requires a valid JSON value: an object, array, string, number, boolean, or `null`. |
| `schema` | Inline [JSON Schema](https://json-schema.org/) that the value must match. For a `string` output, it checks the text, so it must allow a string. |
| `display` | `link` shows the value as a link. See [Show a URL as a Link](#show-a-url-as-a-link). |

The step also fails when a declared output is missing, when it writes a name that `outputs` does not list, or when a value does not match its `type` or `schema`. The error names the output and never shows its value.

An SSH step publishes only outputs that it declares. See [Where the Step Runs](#where-the-step-runs).

## JSON Outputs

A reference can read a part of a JSON value: `.field` reads a field, and `[n]` reads an entry of a list, starting at 0.

```yaml
steps:
  - id: inspect
    run: |
      printf '{"metadata": {"image": "api", "tags": ["v1.2.3", "latest"]}}' > "$DAGU_OUTPUT_FILE"

  - id: print_metadata
    env:
      - METADATA: ${steps.inspect.outputs.metadata}
    run: |
      echo "${steps.inspect.outputs.metadata.image} ${steps.inspect.outputs.metadata.tags[0]}"
      printf '%s\n' "$METADATA"
```

A record works too when its value is JSON, also without `type: json`.

A reference to an object or a list inserts its JSON text. Pass it through an environment value, as `METADATA` above, rather than placing it bare in a shell command. To reshape JSON, pass it to [`js.run`](/step-types/js) or [`jq.filter`](/step-types/jq).

## Where the Step Runs {#where-the-step-runs}

The step writes to `$DAGU_OUTPUT_FILE` in the same way wherever it runs. When the program cannot open a file on the Dagu host, the variable names a file where the program runs, and Dagu copies it back after the step succeeds.

| Step | What to know |
| --- | --- |
| Shell steps, [`harness.run`](/step-types/harness/), and steps in a [sandbox](/writing-workflows/sandbox/files) | No other limits. |
| [`docker.run`](/step-types/docker#output) and [`container`](/writing-workflows/container) | Any user of the container can write the file. An existing container with a read-only root filesystem cannot take it. |
| [`kubernetes.run`](/step-types/kubernetes#output) | The file must stay under 4,096 bytes, or under 12,288 bytes divided by the number of containers in a Pod with more than three. For a larger result, store it elsewhere and publish its location. |
| [`ssh.run`](/step-types/ssh#return-values) | The step must declare its `outputs`. Outputs do not work on a server that forces a command. |

When Dagu cannot create or read the file, a step that declares `outputs` fails with the reason. Any other step goes on, and the log of the run has a warning.

## Dependencies

A step that reads `${steps.<id>.outputs.<name>}` waits for the step that publishes the value, so `depends` is optional:

```yaml
working_dir: .

steps:
  - id: build
    run: printf 'image=registry.example.com/app:v1.2.3\n' >> "$DAGU_OUTPUT_FILE"

  - id: deploy
    run: ./deploy.sh "${steps.build.outputs.image}"
```

`dagu validate -v` lists each dependency that Dagu adds this way, and the graph in the UI draws it as a dashed line:

```text
NOTE   pipeline.yaml: build -> deploy is inferred from steps[1].run.
```

When `build` succeeds without the output or the part that `deploy` reads, `deploy` fails before it starts. The error lists what `build` published, or names the part that is missing:

```text
step "build" published no output "imag"; it published: image
output "image" of step "build" has no part ".tag"
```

When `build` [declares its outputs](#declare-outputs), `dagu validate` warns about such a name before the run.

More rules:

- These dependencies come on top of `depends`. An empty `depends: []` does not remove them.
- A reference inside a `foreach` body makes the whole `foreach` step wait for the other step.
- A reference in a `handler_on` step or in the template of `template.render` adds no dependency, and neither does an escaped one (`\${steps.build.outputs.image}`).
- A reference in a map under `output` or in `repeat_policy` is read after the program, so a missing output fails the step then.
- In a `handler_on` step, a reference to a missing output stays in the text as written.
- When two steps reference each other, or a `type: chain` step references a later step, the DAG fails to load.
- These dependencies only set the order. What needs an explicit `depends`, such as chat history between LLM steps, still needs it.

## Other Ways to Publish {#publishing-outputs}

A step can also publish named outputs in these ways. Later steps read all of them with `${steps.<id>.outputs.<name>}`:

| Source | Publishes | See |
| --- | --- | --- |
| `output:` with a map | Values taken from stdout, stderr, or a file, or fixed values | [Object-Form `output`](#object-form) |
| `stdout.outputs` | Fields decoded from stdout | [Outputs action](/step-types/outputs#stdout-outputs) |
| `action: outputs.write` | Values listed under `with.values` | [Outputs action](/step-types/outputs) |
| `action: human.task` | The fields of the submitted form | [Human Tasks](/writing-workflows/human-tasks#generated-step-outputs) |
| `action: decision.evaluate` | `answers`, `model`, and `usage` | [Decision](/step-types/decision) |

String-form `output: NAME` is different: it sets an environment variable instead of a named output. See [Capturing Stdout](#capturing-stdout).

### Object-Form `output` {#object-form}

Give `output:` a map to publish values decoded from the step's stdout, stderr, or a file:

```yaml
steps:
  - id: stats
    run: echo '{"top_region":"EMEA","growth":0.062}'
    output:
      top_region:
        from: stdout
        decode: json
        select: .top_region
      source: warehouse

  - id: notify
    run: echo "Top region ${steps.stats.outputs.top_region} from ${steps.stats.outputs.source}"
```

| Entry field | Meaning |
| --- | --- |
| `from` | `stdout`, `stderr`, or `file` |
| `path` | File to read, required with `from: file`. Relative paths resolve against the step working directory. |
| `decode` | `text`, `json`, or `yaml` |
| `select` | Path into the decoded value. Needs `decode: json` or `decode: yaml`. |
| `value` | A literal value. A bare literal such as `source: warehouse` is the short form. |

`${stats.output.top_region}` reads the same value, and that form accepts a nested path into it.

### Capturing Stdout

String-form `output: NAME` captures the step's whole stdout, trims surrounding whitespace, and sets it as the environment variable `NAME` for later steps:

```yaml
steps:
  - id: get_commit
    run: git rev-parse HEAD
    output: COMMIT

  - id: tag_image
    depends: get_commit
    run: docker tag myapp:latest "myapp:$COMMIT"
```

Use it only for commands that print nothing but the value: every line of stdout ends up in the variable. It creates no inferred dependency, so `depends` is required. Unlike named outputs, the variable is set even when the step fails.

## Return Values From the DAG {#return-values}

Later steps of the same run read the outputs of a step. To return some of them from the DAG, name them in `outputs` at the root:

```yaml
outputs:
  image: ${steps.build.outputs.image}

steps:
  - id: build
    run: printf 'image=%s\n' "registry.example.com/app:1.4.2" >> "$DAGU_OUTPUT_FILE"
```

A [parent DAG](/writing-workflows/sub-dags#reading-child-results), the UI, the REST API, MCP clients, and A2A clients then get `image`. See [DAG Outputs](/writing-workflows/yaml-specification#dag-outputs) for where each one reads it and when a value is left out.

## View Outputs in the UI {#view-outputs-in-the-web-ui}

In the Activity panel of a workflow, select a step and open its **Output** tab to see the values it published:

![A step's Output tab listing row_count and source](/outputs-step-tab.png)

Select **Run summary** and open **Outputs** to see the run's outputs: the results that [root `outputs`](#return-values) names, and values from object-form `output:`, `stdout.outputs`, `outputs.write`, and string-form `output:` variables. Values that contain a secret are masked, and a root output that contains one is left out. The REST API serves both lists at `GET /api/v1/dag-runs/{name}/{dagRunId}/outputs` and `GET /api/v1/dag-runs/{name}/{dagRunId}/steps/{stepName}/outputs`.

### Show a URL as a Link

`display: link` on a declared output makes the step's **Output** tab show its value as a link that opens in a new tab:

```yaml
steps:
  - id: submit_job
    run: printf 'job_url=https://jobs.example.com/jobs/123\n' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: job_url
        display: link
```

Only a complete `http` or `https` URL without credentials becomes a link. A masked or truncated value stays text, and the copy button still copies the value. `display` takes only `link`, and only on string outputs, not with `type: json` or `path`. The step outputs endpoint marks a link value with `link: true`.

## Reference Forms

| Reference | Reads | Makes the step wait |
| --- | --- | --- |
| `${steps.<id>.outputs.<name>}` | One named output, or a [part of its JSON value](#json-outputs) with `.field` and `[n]`. `dagu validate` checks the name when the step declares its outputs. | Yes |
| `${<id>.outputs.<path>}` | A path into the step's published outputs, such as `${fanout.outputs[0].NAME}` for a [`parallel` step](/writing-workflows/sub-dags#reading-child-outputs-without-capturing-the-aggregate) | No |
| `${<id>.output.<path>}` | A path into object-form `output`, such as `${classify.output.answers.department.choice}` | No |
| `${<id>.stdout}`, `${<id>.stderr}` | Path of the captured stream file | No |
| `${<id>.exit_code}` | The step's exit code | No |

A number is inserted in decimal form: `1045000` stays `1045000`, not `1.045e+06`. See [Variables Reference](/writing-workflows/template-variables) for every reference form.

## Path Outputs

In a `type: build` workflow, an output can declare `path` instead of a value. The command writes to `${outputs.<name>}`, and later steps receive the final absolute path through `${steps.<id>.outputs.<name>}`:

```yaml
type: build
working_dir: /srv/build

steps:
  - id: compile
    inputs:
      - name: source
        path: source.txt
    outputs:
      - name: artifact
        path: artifact.bin
    run: compiler "${inputs.source}" -o "${outputs.artifact}"
```

`path` and `type` cannot appear on the same output. See [Build Workflows](/writing-workflows/incremental-workflows) for reuse and staging rules.

## Run One Step with Earlier Outputs {#running-one-step}

You can run some steps alone, for example while you work on them. Dagu records every other step as skipped. The outputs that the selected steps read come from finished runs of the same DAG.

In the UI, use **Run step** in the details of a step. On the command line, use `dagu start --only <step>`:

```bash
# Reuse the outputs a finished run recorded
dagu start --only deploy --outputs-from 20260925_101500 pipeline.yaml

# Take one step's outputs from a different run
dagu start --only deploy --outputs-from 20260925_101500 --output-from build=20260926_080000 pipeline.yaml
```

- `--outputs-from <run-id>` carries the outputs of steps that succeeded in that run, and copies its work directory.
- `--output-from <step>=<run-id>` takes one skipped step's outputs from its own run and wins over `--outputs-from` for that step. The step must have succeeded there and cannot also be selected by `--only`. Repeat the flag for more steps.
- Only skipped steps that a selected step depends on, directly or through other steps, carry outputs. Without a source, a reference stays in the text as written.
- A skipped step that changed since its source run is refused, and the error says what changed: the step, a step it depends on, the parameters, the runtime profile, the base config, or the top-level settings. Add `--allow-changed` to reuse its outputs anyway.
- The `success`, `failure`, `abort`, `wait`, and `exit` handlers run only when a selected step is an end step, one that no other step depends on. `handler_on.init` runs as usual.
- `--output <step>.<name>=<value>` is deprecated; use `--output-from`.

The REST API takes the same choices as `steps`, `outputsFromRunId`, `outputsFromRuns`, and `allowChangedSteps`; see [Start DAG](/web-ui/api#start-dag).

## Run Only the Steps That Changed {#rerunning-changed-steps}

While editing a DAG, `--reuse-from <run-id>` runs only the steps that changed since that run, and the steps after them:

```bash
dagu start --reuse-from 20260925_101500 pipeline.yaml
```

- A step is reused when it, the rest of the DAG, the base config, the parameters, the runtime profile, and the steps it depends on are unchanged, and it succeeded in that run or carried outputs into it.
- A reused step is recorded as skipped and carries its outputs. The run takes that run's work directory.
- Every other step runs, with every step after it and every step that [shares its browser](/step-types/browser#shared-browsers).
- When nothing changed, or nothing can be reused, every step runs.
- The source must be a finished run of the same DAG. `--reuse-from` cannot be combined with `--only` or its output flags.

The REST API takes the same request as `reuseFrom`.

## Related Pages

- [Data Flow](/writing-workflows/data-flow)
- [Outputs Action](/step-types/outputs)
- [Artifacts](/writing-workflows/artifacts)
- [Variables Reference](/writing-workflows/template-variables)
