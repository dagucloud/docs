---
description: Declare workflow inputs with params, give them types and defaults, override them from the CLI, UI, or API, and read them in steps.
---

# Parameters

`params` declares the inputs of a workflow. Each parameter can have a default, and the caller can override it when starting a run from the CLI, the UI, the REST API, or a parent DAG. Steps read the value as `${params.name}`.

```mermaid
flowchart LR
  override["override at start"] -->|first| value
  evalx["eval, computed at start"] -->|else| value
  default["default"] -->|else| value
  value(["validated value"]) --> ref["${params.name}"]
  value --> env["$name in the shell"]
  value --> json["DAG_PARAMS_JSON"]
```

## Declare and Use Parameters

```yaml
params:
  - name: environment
    type: string
    enum: [dev, staging, prod]
    default: staging
  - name: replicas
    type: integer
    default: 3

steps:
  - id: deploy
    run: ./deploy.sh "${params.environment}" "${params.replicas}"
```

Steps can read a parameter three ways:

| Form | Where | Notes |
| --- | --- | --- |
| `${params.environment}` | [YAML fields that can hold references](/writing-workflows/template-variables#fields-that-resolve-references): `run`, `with`, `env`, `working_dir`, and more | Dagu puts the value into the text before the step starts. It adds no quotes for the shell. |
| `$environment` | In the shell command or script | Every named parameter is also an environment variable. |
| `${params}` or `$DAG_PARAMS_JSON` | The first in YAML fields, the second in scripts | All parameters as [one JSON object](/writing-workflows/runtime-variables#parameter-payload-dag-params-json). |

In a command, read a value that you do not control as `"$environment"`. `${params.environment}` becomes a part of the command, so the shell can run code in the value. [Untrusted Values in Commands](/writing-workflows/quoting-and-escaping#quoting-does-not-sanitize-inserted-values) also shows how to do this in containers, over SSH, and in other shells.

Parameter names start with a letter and use letters, digits, and `_`. Values reach commands as strings, whatever their declared type.

## Override at Start

In the UI, **Start** opens the **Start workflow** dialog with one field per parameter. On the command line, pass the values after `--`:

::: code-group

```bash [Named]
dagu start deploy.yaml -- environment=prod replicas=5
```

```bash [JSON]
dagu start deploy.yaml -- '{"environment":"prod","replicas":5}'
```

```bash [--params flag]
dagu start --params "environment=prod replicas=5" deploy.yaml
```

```bash [stdin]
echo "environment=prod" | dagu start --params-stdin deploy.yaml
```

:::

A parameter that you do not pass keeps its default, and a name that the DAG does not declare is rejected. Dagu takes the values as plain text: it does not replace `$VAR` or `${...}` in them, and runs no command in backticks.

- `dagu enqueue` accepts the same forms. When you use several at once, arguments after `--` win over `--params`, which wins over `--params-stdin`.
- The REST API takes the values as a JSON string in the `params` field of `POST /api/v1/dags/{fileName}/start`.
- A parent DAG passes them with `dag.run`. See [Sub-DAGs](/writing-workflows/sub-dags#passing-parameters).

## Typed Parameters

Add `type`, `description`, and validation rules to a parameter. Dagu validates and converts the values before the run starts, and the UI renders a matching form control for each one.

```yaml
params:
  - name: environment
    type: string
    enum: [dev, staging, prod]
    default: staging
    description: Target environment
  - name: version
    title: Release version
    type: string
    pattern: "^v[0-9]+\\.[0-9]+\\.[0-9]+$"
    required: true
    description: Tag to deploy, such as v1.4.2
  - name: replicas
    type: integer
    default: 3
    minimum: 1
    maximum: 20
  - name: dry_run
    type: boolean
    default: false
    description: Print the plan without applying it

steps:
  - id: deploy
    run: ./deploy.sh "${params.version}" "${params.environment}"
```

![Start workflow dialog with a choice list for environment, a required Release version text field, a number field for replicas, and a dry_run checkbox](/parameters-start-dialog.png)

`enum` shows the allowed choices, `integer` and `number` get a number field, `boolean` gets a checkbox, and `title` replaces the name as the label. A required field is marked with `*`. An invalid value is rejected with an error that names the parameter and the rule it broke.

| Field | Description |
| --- | --- |
| `name` | Required. The identifier used in `${params.name}` and on the command line. |
| `type` | `string` (default), `integer`, `number`, or `boolean`. Supplied strings are converted: `"3"` becomes `3`, `"true"` becomes `true`. |
| `default` | Literal value used when the caller supplies none. Never evaluated. |
| `eval` | Expression that computes the default when the run starts. See [Computed Defaults](#dynamic-defaults-with-eval). |
| `title` | Label shown in the UI instead of the name. |
| `description` | Help text shown under the label. |
| `required` | The run is rejected without a value. A `default` satisfies it. |
| `enum` | Allowed values. |
| `minimum`, `maximum` | Bounds for `integer` and `number`. |
| `min_length`, `max_length` | Length bounds for `string`. |
| `pattern` | RE2 regular expression a `string` value must match. |

## Computed Defaults {#dynamic-defaults-with-eval}

`eval` computes a default when the run starts. Dagu replaces the `${...}` references in it, and runs the commands in backticks or `$(...)`:

```yaml
consts:
  - base_dir: /srv/data

params:
  - name: today
    eval: "`date +%Y-%m-%d`"
  - name: output_dir
    eval: "${consts.base_dir}/out/${params.today}"
  - name: workers
    type: integer
    eval: "`nproc`"
    default: 4

steps:
  - run: ./process.sh --out "${params.output_dir}" --workers "${params.workers}"
```

- A value supplied at start wins over `eval`, and `eval` wins over `default`.
- If `eval` fails, the parameter falls back to `default`. Without a `default`, the run fails before any step starts.
- Parameters evaluate top to bottom, so `output_dir` can use `today`.
- `eval` sees the process environment, `consts`, earlier parameters, [`${dates.NAME}`](/writing-workflows/schedule-dates), and run metadata such as `${context.run.id}`. It does not see root `env`, which is evaluated after parameters and can reference them.
- The UI cannot know a computed value in advance. The field stays empty with the hint `Computed when the run starts`, and a value typed there replaces `eval`.

## Lock Parameters in the UI {#lock-parameters-in-the-web-ui}

`run_config` controls what a user may change in the **Start workflow** dialog:

```yaml
run_config:
  disable_param_edit: true    # parameters are shown read-only
  disable_run_id_edit: true   # no custom run ID

params:
  - name: environment
    default: production

steps:
  - run: ./deploy.sh "${params.environment}"
```

## Parameter Formats

The list of objects shown above is the recommended form. These shorter forms are also accepted:

```yaml
# Ordered KEY: value entries
params:
  - ENVIRONMENT: dev
  - PORT: 8080
```

```yaml
# KEY=value strings, as a list or one string
params:
  - ENVIRONMENT=dev
  - PORT=8080
```

```yaml
# Positional values, read as $1 and $2 in commands
params: input.csv output.json
```

Positional values have no name, so `${params.name}` cannot reach them. Pass them positionally at start: `dagu start convert.yaml -- in.csv out.json`.

## JSON Schema Parameters

Use a JSON Schema when you need nested objects, arrays, or rules that the fields above cannot express. `schema` points to a file, a URL, or an inline schema, and `values` holds the defaults:

<!-- dagu-example: no-validate -->
```yaml
params:
  schema: ./schemas/deploy-params.json
  values:
    environment: staging
    replicas: 3

steps:
  - run: ./deploy.sh "${params.environment}"
```

Or write the schema itself as the `params` value. It must have `type: object` and `properties`:

```yaml
params:
  type: object
  properties:
    environment:
      type: string
      enum: [dev, staging, prod]
    replicas:
      type: integer
      minimum: 1
      default: 3
  required: [environment]
  additionalProperties: false

steps:
  - run: ./deploy.sh "${params.environment}"
```

With a schema, overrides must be named (`environment=prod`). Positional overrides are rejected, and so are names outside `properties`, unless `additionalProperties` or a `patternProperties` entry admits them. A schema that declares its properties through `$ref` or `allOf` at the root decides names itself: add `unevaluatedProperties: false` to reject other names. The UI builds a form when every property is a scalar (`string`, `integer`, `number`, `boolean`) or a fixed choice. Other schemas are still validated, and the dialog shows a raw parameter editor instead.

::: details How Dagu decides that params is a schema
- `type: object` together with `properties` makes a top-level schema. `properties` alone is a plain map of parameters.
- `schema` with `values` is always a schema.
- `schema` without `values` is a schema only when it is an inline object, or a string that looks like a path or URL (`./params.json`, `https://...`). `params: { schema: prod }` is a parameter named `schema`.
- A boolean `schema: true` needs `values`.
- A relative schema path is looked up in the Dagu process's working directory, then the DAG's `working_dir`, then next to the DAG file.
:::

## How Numbers Are Passed {#details}

- With `type: number`, Dagu shortens the value: `1.10` becomes `1.1`.
- In a JSON Schema, a property whose type is not `string`, `integer`, `number`, or `boolean` gets the text as written, also when it has no type. `version=1.10` stays `1.10`, and long IDs keep every digit.
- In the YAML, under `values`, write `"1.10"` in quotes. Otherwise YAML reads a number.

## Parameters for Every DAG

`params` in the [base config](/server-admin/base-config) only produce a warning. Declare them in each DAG that uses them. To share fixed values between DAGs, use [`consts`](/writing-workflows/template-variables#constants) in the base config.

## Related

- [Sub-DAGs](/writing-workflows/sub-dags): pass parameters to child workflows.
- [Environment Variables](/writing-workflows/environment-variables): how parameters, `env`, and `.env` files combine.
- [Schedule Dates](/writing-workflows/schedule-dates): derive dates for scheduled runs.
- [Quoting & Escaping](/writing-workflows/quoting-and-escaping): put values into shell commands safely.
