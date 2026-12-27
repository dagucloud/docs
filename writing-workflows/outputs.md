---
description: Publish named values from a step and read them in later steps with ${steps.<id>.outputs.<name>}, including JSON values, other publishing methods, and reruns.
---

# Outputs

A step can publish small named values, such as a version, an ID, a path, or compact JSON, that later steps read with `${steps.<id>.outputs.<name>}`. Large data belongs in a file or an [artifact](/writing-workflows/artifacts), with only its path passed as an output.

```mermaid
flowchart LR
    W["step writes name=value<br/>to DAGU_OUTPUT_FILE"] --> S{"step<br/>succeeded?"}
    S -->|no| N["nothing published"]
    S -->|yes| C{"matches<br/>declaration?"}
    C -->|no| E["step fails"]
    C -->|yes| R["later steps can<br/>read the values"]
```

Dagu reads the output file only after the step succeeds, and checks it against the `outputs:` of the step. When the check fails, the step fails too, and a `retry_policy` can run it again.

## Basic Example

```yaml
working_dir: .

steps:
  - id: get_version
    run: |
      echo "Reading the version file"
      printf 'version=%s\n' "$(cat VERSION)" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: version

  - id: build_image
    run: docker build -t "myapp:${steps.get_version.outputs.version}" .
```

`working_dir: .` runs the steps in the DAG file's folder, where `VERSION` and the Dockerfile are; see [Working Directory](/writing-workflows/basics#working-directory).

The step that publishes a value needs an `id`. It declares each name under `outputs`, and appends the value to `$DAGU_OUTPUT_FILE`. Dagu does not read these values from stdout, so the step can print anything it likes. `build_image` waits for `get_version` because of the reference; see [Dependencies](#dependencies).

## Output File Format

<a id="output-names"></a>

Each time the step runs, also in a retry, it gets a new, empty file at `$DAGU_OUTPUT_FILE`. Write one record per output.

A name starts with a letter, contains only letters, digits, and `_`, and is unique within the step. Examples are `version`, `image_tag`, and `record_count`.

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
    outputs:
      - name: report
```

The step fails when:

- a declared output is missing, or written more than once
- the file contains an undeclared name, an empty line outside a multi-line value, or an unclosed multi-line value
- the file is not valid UTF-8, or is larger than [`max_output_size`](/writing-workflows/data-variables#output-limits)

A failed, aborted, timed-out, or skipped step publishes nothing. A reference to its outputs then stays in the text as written.

## JSON Outputs

Declare `type: json` to require a valid JSON value: an object, array, string, number, boolean, or `null`.

```yaml
steps:
  - id: inspect
    run: |
      cat >> "$DAGU_OUTPUT_FILE" <<'EOF'
      metadata<<JSON
      {"image":"api","tag":"v1.2.3"}
      JSON
      EOF
    outputs:
      - name: metadata
        type: json

  - id: print_metadata
    env:
      - METADATA: ${steps.inspect.outputs.metadata}
    run: printf '%s\n' "$METADATA"
```

A reference inserts the JSON text as written, so pass it through an environment value or quote it rather than placing it bare in a shell command. `${steps.inspect.outputs.metadata}` reads the whole value; nested paths such as `.metadata.tag` are not part of this form. To reshape JSON, pass it to [`js.run`](/step-types/js) or [`jq.filter`](/step-types/jq).

## Dependencies

A step that reads `${steps.<id>.outputs.<name>}` waits for the step that publishes the value, so `depends` is optional:

```yaml
working_dir: .

steps:
  - id: build
    run: printf 'image=registry.example.com/app:v1.2.3\n' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: image

  - id: deploy
    run: ./deploy.sh "${steps.build.outputs.image}"
```

`dagu validate -v` lists each dependency that Dagu adds this way, and the graph in the UI draws it as a dashed line:

```text
NOTE   pipeline.yaml: build -> deploy is inferred from steps[1].run.
```

A misspelled output name is reported as a warning, and the reference stays literal text at run time:

```text
WARN   pipeline.yaml: ${steps.build.outputs.imag} was left unchanged because the referenced output name is not declared when steps[1].run was evaluated (reason: unknown_output_name).
```

More rules:

- These dependencies come on top of `depends`. An empty `depends: []` does not remove them.
- A reference inside a `foreach` body makes the whole `foreach` step wait for the other step.
- A reference in a `handler_on` step or in the template of `template.render` adds no dependency, and neither does an escaped one (`\${steps.build.outputs.image}`).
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

Values that a step declares under `outputs:` are read by later steps of the same run. To return some of them from the DAG, name them in `outputs` at the root:

```yaml
outputs:
  image: ${steps.build.outputs.image}

steps:
  - id: build
    run: printf 'image=%s\n' "registry.example.com/app:1.4.2" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: image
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
| `${steps.<id>.outputs.<name>}` | One named output. Checked by `dagu validate`. | Yes |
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
