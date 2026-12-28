---
description: Define named, typed actions in YAML that validate their with input and expand into a built-in step, shared within a DAG file or across DAGs through base config.
---

# Custom Actions

A custom action is a step template with a name. You define it in YAML under `actions:`, and a step calls it with `action: <name>` and passes values in `with:`. When the DAG loads, Dagu checks the values against the action's `input_schema` and turns the call into an ordinary built-in step.

Use it when several steps or DAGs need the same step with different values, instead of copying the YAML.

```mermaid
flowchart LR
    A["action + with"] --> B["Check input"]
    B --> C["Render template"]
    C --> D["Built-in step"]

    style A stroke:#3b82f6,stroke-width:1.6px
    style D stroke:#22c55e,stroke-width:1.6px
```

A custom action has no package, version, or child run. For reusable code with its own files and tools, use an [action package](/dagu-actions/third-party).

## Example

```yaml
actions:
  backup.postgres:
    description: Dump one Postgres database to a backup directory
    input_schema:
      type: object
      additionalProperties: false
      required: [database]
      properties:
        database:
          type: string
          pattern: "^[A-Za-z0-9_]+$"
        dir:
          type: string
          default: /backups
    template:
      run: |
        pg_dump --format=custom \
          --file={{ .input.dir }}/{{ .input.database }}.dump \
          {{ .input.database }}

steps:
  - id: backup_orders
    action: backup.postgres
    with:
      database: orders

  - id: backup_users
    action: backup.postgres
    with:
      database: users
      dir: /mnt/offsite
```

Each call becomes a `run` step. `backup_users` runs `pg_dump --format=custom --file=/mnt/offsite/users.dump users`, and `backup_orders` gets the default `/backups`. A call with a missing or invalid `database` fails `dagu validate` before anything runs.

## Where to Declare Actions

| Location | Visible to |
| --- | --- |
| Top-level `actions:` in a DAG file | Steps in the same YAML document |
| `actions:` in the [base config](/server-admin/base-config) of a [namespace](/web-ui/namespaces), the file with settings that its DAGs share | Every DAG of the namespace |

A DAG can use actions from both. Defining the same name in both is a validation error.

## Write the Template

`template` is a step fragment with exactly one of `run` or `action`, plus any other step fields the expanded step needs, such as `env`, `retry_policy`, or `timeout_sec`.

```yaml
actions:
  webhook.send:
    input_schema:
      type: object
      additionalProperties: false
      required: [url, text]
      properties:
        url:
          type: string
        text:
          type: string
    template:
      action: http.request
      with:
        method: POST
        url: "{{ .input.url }}"
        headers:
          Content-Type: application/json
        body: |
          {"text": {{ json .input.text }}}

steps:
  - action: webhook.send
    with:
      url: https://hooks.example.com/deploy
      text: Deploy finished
```

- **Rendering.** Every string in `template` is a Go `text/template`. `.input` is the validated `with:` object, with schema defaults applied. A missing key is an error.
- **Functions.** The [Template](/step-types/template) functions are available, plus `json`, which encodes a value as JSON. Functions that read the environment, network, clock, or random sources are not.
- **Runtime references.** Text such as `${params.env}` or `${steps.build.outputs.version}` stays unchanged at this point. Dagu fills it in when the step runs.
- **Nesting.** `template.action` can name another custom action or an action package such as `duckdb@v1`.
- **Rejected keys.** Legacy execution fields are rejected in templates: `type`, `command`, `script`, `exec`, `shell`, `shell_args`, `shell_packages`, `call`, `params`, `config`, `llm`, `messages`, `routes`, and `value`.

## Keep Input Types

A string template always produces a string. To insert an input value with its JSON type intact, such as a number, list, or an argument that must not be split, use a `{$input: <path>}` object:

```yaml
actions:
  say.exec:
    input_schema:
      type: object
      additionalProperties: false
      required: [message]
      properties:
        message:
          type: string
    template:
      action: exec
      with:
        command: /bin/echo
        args:
          - {$input: message}

steps:
  - action: say.exec
    with:
      message: 'Review "quoted" text'
```

The path is relative to the validated input, with dotted fields and numeric indexes, such as `items.0.name`.

## Return JSON Outputs

Add `output_schema` when the expanded step prints one JSON object on stdout. Dagu validates stdout against it and publishes each field as `${steps.<id>.outputs.<field>}`:

```yaml
actions:
  ticket.classify:
    input_schema:
      type: object
      additionalProperties: false
      required: [text]
      properties:
        text:
          type: string
    output_schema:
      type: object
      additionalProperties: false
      required: [category, priority]
      properties:
        category:
          type: string
          enum: [bug, feature, question]
        priority:
          type: string
          enum: [low, medium, high]
    template:
      action: js.run
      with:
        input: {$input: text}
        script: |
          const crash = /crash|panic/i.test(input);
          return { category: crash ? "bug" : "question", priority: crash ? "high" : "low" };

steps:
  - id: classify
    action: ticket.classify
    with:
      text: App crashes on startup

  - id: route
    depends: classify
    run: echo "${steps.classify.outputs.category}:${steps.classify.outputs.priority}"
```

Write logs to stderr so stdout stays valid JSON. The schema applies only when the template does not set its own `output_schema`. See [`output_schema`](/writing-workflows/yaml-specification#output) for the step-level contract.

## Fields on the Calling Step {#call-site-fields}

The step that calls the action takes `action`, `with`, and the step's control fields, such as `id`, `name`, `description`, `depends`, `env`, `preconditions`, `retry_policy`, `repeat_policy`, `continue_on`, `timeout_sec`, `output`, `stdout`, `stderr`, `worker_selector`, and `approval`.

- A field on the calling step replaces the same field in the template.
- `env` entries are added after the template's entries. `preconditions` are combined.
- Fields that say what the step runs belong in the template. They are rejected on the calling step: `run`, `command`, `script`, `exec`, `shell`, `shell_args`, `shell_packages`, `container`, `call`, `params`, `parallel`, `llm`, `messages`, `routes`, `value`, and `working_dir`.

## Share Actions Through Base Config

`base.yaml`:

```yaml
actions:
  notify.success:
    input_schema:
      type: object
      additionalProperties: false
      required: [message]
      properties:
        message:
          type: string
    template:
      action: log.write
      with:
        message: {$input: message}
```

Any DAG of the namespace can then call it:

<!-- dagu-example: no-validate; this workflow requires the base config shown above -->

```yaml
steps:
  - action: notify.success
    with:
      message: nightly load finished
```

## Fields of an Action Definition {#definition-fields}

| Field | Required | Description |
| --- | --- | --- |
| `input_schema` | Yes | Inline JSON Schema for `with:`. Must describe an object. Its `default` values are applied before validation. |
| `template` | Yes | Step fragment with exactly one of `run` or `action`. |
| `output_schema` | No | Inline JSON Schema for the JSON object the expanded step prints. |
| `description` | No | Used as the step description when the calling step sets none. |

Names match `^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)*$`, such as `backup.postgres`. A name cannot reuse a built-in action such as `http.request`, `dag.run`, `human.task`, or `harness.run`, or start with `redis.`.

The older top-level `step_types` field still loads, and `dagu validate` reports it as deprecated. Use `actions` for new definitions.

## Related

- [Reusable Actions](/dagu-actions/)
- [Base Configuration](/server-admin/base-config)
- [Template](/step-types/template)
- [YAML Specification](/writing-workflows/yaml-specification)
