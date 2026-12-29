---
description: Pick where a workflow value comes from, constants, parameters, environment, dotenv, secrets, profiles, or step outputs, with the smallest example of each.
---

# Data and Variables

A step can get a value from several places: the workflow file, the caller, the environment, a secret store, or an earlier step. This page helps you pick one and shows the smallest example of each. The full syntax is on [Variables Reference](/writing-workflows/template-variables), and moving files between steps is on [Data Flow](/writing-workflows/data-flow).

```mermaid
flowchart LR
    P["consts, params"] --> R["Values that<br/>every step can read"]
    E["env, dotenv"] --> R
    S["secrets, profile"] --> R
    R --> A["Step A"]
    A -- "outputs" --> B["Step B"]
```

Constants, parameters, environment values, and secrets are fixed before the first step runs, and every step sees them. Outputs travel from one step to the steps after it.

## Choose a Value Source

| You have | Use | Read it as | Details |
| --- | --- | --- | --- |
| A value fixed in the workflow | `consts` | `${consts.name}` | [Constants](/writing-workflows/template-variables#constants) |
| A value the caller picks per run | `params` | `${params.name}` | [Parameters](#params) |
| A setting every step needs | `env` | `${env.NAME}` | [Environment Values](#env) |
| Settings kept in a `.env` file | `dotenv` | `${env.NAME}` | [Dotenv Files](#dotenv) |
| A password, token, or key | `secrets` | `$NAME` in the script | [Secrets](/writing-workflows/secrets) |
| Settings that differ for `dev` and `prod`, picked at launch | Runtime profile | `${env.NAME}` | [Runtime Profiles](/writing-workflows/runtime-profiles) |
| A value one step computes for another | `outputs` | `${steps.ID.outputs.NAME}` | [Step Outputs](#step-references) |
| A value a child DAG returns | Root `outputs` in the child | `${steps.ID.outputs.NAME}` | [Read Child Results](/writing-workflows/sub-dags#reading-child-results) |
| The run ID, log path, or trigger | Built in | `${context.run.id}` | [Runtime Variables](/writing-workflows/runtime-variables) |
| Megabytes of data | A file or artifact | A path | [Data Flow](/writing-workflows/data-flow), [Artifacts](/writing-workflows/artifacts) |

When two sources set the same name, the later one in [Variable Precedence](/writing-workflows/template-variables#variable-precedence) wins.

## Environment Values {#env}

Root `env` entries are evaluated in order, so a later entry can use an earlier one. Every step receives them as environment variables.

```yaml
env:
  - BASE_DIR: /data/batch
  - INPUT_FILE: ${env.BASE_DIR}/input.csv

steps:
  - id: process
    env:
      - WORKER_ID: worker_1
    run: ./process.sh "${env.INPUT_FILE}" "$WORKER_ID"
```

To bring a value from the Dagu process into the workflow, import it in root `env`, such as `AWS_REGION: ${AWS_REGION}`. Use `secrets` rather than `env` for credentials, so the value is masked in logs. See [Environment Variables](/writing-workflows/environment-variables).

## Dotenv Files {#dotenv}

Dagu loads `.env` by default. List more files with `dotenv`; `.env` is still loaded first, and later files override earlier ones.

```yaml
dotenv:
  - .env.defaults
  - .env.production

steps:
  - id: show
    run: echo "$DATABASE_URL"
```

- Relative paths are looked up in `working_dir`, then in the DAG file's directory.
- A missing file is skipped.
- `dotenv: []` turns dotenv loading off.
- A dotenv value overrides a root `env` entry with the same name.

## Parameters {#params}

Parameters are the inputs a caller can change for each run, from the CLI, the API, the UI, or a parent DAG. The string form gives positional values, read as `$1`, `$2`:

```yaml
params: "input.csv 100"

steps:
  - id: run_batch
    run: ./batch.sh "$1" "$2"
```

### Named Parameters {#named-params}

Named parameters can carry a type, a default, and validation, and the UI renders them as a form:

```yaml
params:
  - name: environment
    type: string
    default: staging
    enum: [dev, staging, prod]
  - name: batch_size
    type: integer
    default: 100

steps:
  - id: run_batch
    run: ./batch.sh --env "${params.environment}" --size "${params.batch_size}"
```

```bash
dagu start batch.yaml -- environment=prod batch_size=500
```

Parameters are also environment variables, so a script can read `$environment`. Defaults are literal unless the parameter uses `eval`. See [Parameters](/writing-workflows/parameters) for formats, validation, and `eval`.

## Step Outputs {#step-references}

A step writes its outputs to `$DAGU_OUTPUT_FILE`, as `name=value` lines or as one JSON object. A later step reads one with `${steps.ID.outputs.NAME}`, and Dagu orders the two steps from that reference.

```yaml
steps:
  - id: get_config
    run: |
      printf 'region=us-east-1\n' >> "$DAGU_OUTPUT_FILE"
      printf 'replicas=3\n' >> "$DAGU_OUTPUT_FILE"

  - id: deploy
    run: |
      ./deploy.sh --region "${steps.get_config.outputs.region}" \
        --replicas "${steps.get_config.outputs.replicas}"
```

List the names under `outputs` to have Dagu check them, also against a type or a JSON Schema; see [Declare Outputs](/writing-workflows/outputs#declare-outputs). Some actions publish outputs of their own, such as a [human task](/writing-workflows/human-tasks#generated-step-outputs) form. See [Outputs](/writing-workflows/outputs).

### Captured Stdout {#output}

`output: NAME` captures a step's whole stdout, trimmed of surrounding whitespace, into a variable that later steps read as `$NAME`. It does not order the steps, so the reader needs `depends`.

```yaml
steps:
  - id: get_today
    run: date +%Y-%m-%d
    output: TODAY

  - id: print_today
    depends: get_today
    run: echo "Today is $TODAY"
```

Prefer step outputs for new workflows: they are named per step, leave stdout to the logs, and add the dependency for you.

### JSON Paths {#json-paths}

When a captured value is JSON, a dotted path reads one field of it, as in `${CONFIG.db.host}`. The same works on a step's captured output, `${ID.output.PATH}`.

```yaml
steps:
  - id: get_config
    run: echo '{"db":{"host":"db.internal","port":5432}}'
    output: CONFIG

  - id: connect
    depends: get_config
    env:
      - DB_HOST: ${CONFIG.db.host}
    run: echo "Connecting to $DB_HOST"
```

The same works on a step output, as in `${steps.ID.outputs.NAME.db.host}` and `${steps.ID.outputs.NAME.tags[0]}`. See [JSON Outputs](/writing-workflows/outputs#json-outputs).

### Output Size Limit {#output-limits}

`max_output_size` limits how much stdout a step can capture, and how large its `$DAGU_OUTPUT_FILE` can be, in bytes. The default is 1 MiB, and a step that captures or writes more fails. The limit also applies to each line that an output pattern of `continue_on` or a precondition checks.

```yaml
max_output_size: 5242880 # 5 MiB

steps:
  - id: read_large
    run: cat large-file.txt
    output: CONTENT
```

For larger data, write a file and pass its path, or store it as an [artifact](/writing-workflows/artifacts).

## Legacy Forms

Older workflows may read values without a prefix, as in `${FOO}`, or with short forms such as `${build.output}` and `${run.id}`. They still work. In new workflows, use references with a prefix, such as `${env.NAME}`, `${steps.ID.outputs.NAME}`, and `${context.run.id}`, because `dagu validate` can check them.

## Related Pages

- [Variables Reference](/writing-workflows/template-variables): every reference form and the precedence order
- [Data Flow](/writing-workflows/data-flow): files, standard input, and artifacts between steps
- [Outputs](/writing-workflows/outputs): declaring and reading step outputs
- [Parameters](/writing-workflows/parameters): parameter formats and validation
- [Environment Variables](/writing-workflows/environment-variables): defining and importing variables
