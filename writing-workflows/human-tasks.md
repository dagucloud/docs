---
description: Pause a run until a person acknowledges a prompt or fills in a typed form, then use the submitted values as step outputs.
---

# Human Tasks

A human task is a step that waits for a person. It runs no command: the person acknowledges a prompt or fills in a typed form, and the submitted values become outputs for later steps.

Use it for release parameters, incident decisions, maintenance confirmations, and reviews of results that earlier steps produced. To review one command's output or to be able to reject the run, use an [approval gate](/writing-workflows/approval). [Human-in-the-Loop](/writing-workflows/human-in-the-loop) compares the two.

## Quick Start

```yaml
steps:
  - id: review
    action: human.task
    with:
      prompt: Choose the deployment target
      form:
        type: object
        properties:
          environment:
            type: string
            enum: [staging, production]
        required: [environment]

  - id: deploy
    run: ./deploy.sh '${steps.review.outputs.environment}'
```

1. The run reaches `review`. The step and the run enter `Waiting`.
2. Open the run, select **Open actions**, choose an environment on the **Actions** tab, and select **Complete task**.
3. The run is queued, resumes, and `deploy` runs with the chosen value.

`deploy` needs no `depends`: referencing an output of `review` makes it depend on `review`.

## Fields

| Field | Required | Description |
|-------|----------|-------------|
| `id` | Yes | Step ID used by the CLI, the REST API, and output references. `name` does not replace it. |
| `action` | Yes | `human.task` |
| `with.prompt` | Yes | Instructions shown to the person. See [Prompt](#prompt). |
| `with.form` | No | Typed input form. Omit it for an acknowledgement. See [Form](#form). |
| `with.artifacts` | No | Artifact files shown as review context. See [Artifacts](#artifacts). |
| `with.push_back` | No | Lets the person send the work back to an upstream step. See [Requesting Changes](#requesting-changes). |

A human task can also use `name`, `description`, `depends`, `working_dir`, `env`, `preconditions`, and `continue_on`. When preconditions are not met, the step is skipped and never waits. Fields that run or configure a process are rejected; see [Restrictions](#restrictions).

## Form

`with.form` is a flat JSON Schema object. The UI renders it as a form, and the CLI and REST API validate input against it.

```yaml
steps:
  - id: build
    run: ./build.sh

  - id: release_details
    depends: [build]
    action: human.task
    with:
      prompt: |
        Build **v1.4.0** is ready.
        Choose the target and enter the change ticket.
      form:
        type: object
        properties:
          environment:
            type: string
            title: Environment
            oneOf:
              - const: staging
                title: Staging
              - const: production
                title: Production
          replicas:
            type: integer
            title: Replicas
            minimum: 1
            maximum: 20
            default: 3
          change_ticket:
            type: string
            title: Change ticket
            pattern: '^CHG-[0-9]+$'
          notify:
            type: boolean
            title: Notify the team
            default: true
        required: [environment, change_ticket]
```

![The Actions tab renders the form with a Complete task button](/human-task-form.png)

Root fields:

| Field | Description |
|-------|-------------|
| `type` | Must be `object`. |
| `title`, `description` | Display text for the form. |
| `properties` | Form fields. Names start with a letter and contain only letters, numbers, and underscores. |
| `required` | Properties that must have a value. Defaults are applied before this check. |
| `additionalProperties` | Accept input keys not listed in `properties`. Default `false`. |

Each property has a `type` of `string`, `integer`, `number`, or `boolean`, and can use:

| Keyword | Applies to | Description |
|---------|------------|-------------|
| `title`, `description` | All types | Display text. |
| `default` | All types | Value used when the property is omitted. |
| `enum` | All types | Allowed values. |
| `oneOf` | All types | Labeled choices. Each option needs `const` and can set `title` and `description`. |
| `minimum`, `maximum` | `integer`, `number` | Numeric bounds. |
| `minLength`, `maxLength`, `pattern` | `string` | Length and regular-expression constraints. |

Nested objects and arrays are not supported. The form is stored with the run when the task opens, so editing the YAML does not change a task that is already waiting.

When the form has one required property with at most four `enum` or `oneOf` choices, the **Actions** tab shows one button per choice instead of a form. A click completes the task with that value.

## Generated Step Outputs

Every form property is an output of the step, read as `${steps.<id>.outputs.<property>}`. Do not add an `outputs` field to a human task.

```yaml
steps:
  - id: review
    action: human.task
    with:
      prompt: Approve the deployment
      form:
        type: object
        properties:
          environment:
            type: string
          notify:
            type: boolean
            default: true
          notes:
            type: string
        required: [environment]

  - id: deploy
    env:
      - DEPLOY_ENV: ${steps.review.outputs.environment}
      - SEND_NOTICE: ${steps.review.outputs.notify}
    run: ./deploy.sh
```

- A value is published when it is submitted or comes from a `default`. `notes` left empty publishes nothing.
- `string` properties publish their text. `integer`, `number`, and `boolean` properties publish JSON text, such as `3` or `true`.
- Keys accepted through `additionalProperties: true` are stored with the input but are not outputs.
- The input and the outputs must fit within the DAG's `max_output_size`.

## Prompt

`with.prompt` must not be empty. It is resolved when the task opens, so it can use parameters, environment values, context values, and outputs of completed dependencies:

```yaml
params:
  - name: environment
    default: production

steps:
  - id: prepare
    run: printf 'version=v1.4.0\n' >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: version

  - id: confirm
    action: human.task
    depends: [prepare]
    with:
      prompt: Deploy ${steps.prepare.outputs.version} to ${params.environment}?
```

The resolved prompt is stored with the run, so the UI, the REST API, and `dagu status` show the text the person saw even after the YAML changes. The UI renders it as Markdown.

## Artifacts

`with.artifacts` lists files from the run's [artifact directory](/writing-workflows/artifacts) to preview beside the prompt:

```yaml
steps:
  - id: test
    run: ./run-tests.sh
    stdout:
      artifact: reports/test-report.html

  - id: review
    action: human.task
    depends: [test]
    with:
      prompt: The test report is attached. Approve the release?
      artifacts:
        - reports/test-report.html
```

- Paths are relative to the artifact directory. Absolute paths, `~`, and `..` are rejected, also after value resolution. An unsafe resolved path fails the step.
- Entries are resolved like the prompt, so `plans/${params.environment}.md` works. Entries that resolve to the same path show once.
- Listing a path does not create the file. Another step writes it, with `stdout.artifact` or an [`artifact.*` action](/writing-workflows/artifacts).
- A missing artifact does not block completion.

## Completing a Task

Input is validated against the form stored with the run. A valid completion marks the step `Succeeded` and publishes its outputs in one change. It requires permission to run DAGs in the task's workspace.

**UI**: open the waiting run from **Cockpit**, the workflow's run history, or **Review** under **Needs attention** in **Overview**. Select **Open actions**, fill in the form, and select **Complete task**. While the run is queued, open tasks are read-only.

::: code-group

```bash [CLI]
dagu human-task complete \
  --run-id <run-id> \
  --step review \
  --input environment=production \
  --input notify=true \
  release-workflow
```

```bash [REST API]
curl -X POST \
  "http://localhost:8080/api/v1/dag-runs/release-workflow/<run-id>/human-tasks/review/complete" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"environment":"production","notify":true}'
```

:::

```text
Completed human task review; DAG-run queued for resume.
```

- **CLI**: `--input` values are converted to the form's types, so `notify=true` becomes a boolean. `--inputs-json '{"environment":"production"}'` passes one typed object instead. Omit both for an acknowledgement. The command works against the local run store; the run itself may have executed on a distributed worker. See the [CLI reference](/getting-started/cli#human-task-complete).
- **REST API**: the body is the form values as one object; send `{}` for an acknowledgement. See [Human Task Endpoints](/web-ui/api#human-task-endpoints).
- **MCP**: read the run with `dagu_read` `target=run`, then call [`dagu_execute`](/mcp/tools#deciding-waiting-steps) `action=approve` with the step as `stepName`, the values as `inputs`, and the run's `attemptId`.

Repeating a completion with the same input succeeds and changes nothing. Completing again with different input fails with a conflict. Human tasks have no reject: stop the run, or [push the work back](#requesting-changes).

## Resuming the Run

A run that still runs other steps takes the completion itself and goes on. For a run that shows `Waiting`, a completion queues the run when it lets another step run, or when no manual step is left waiting. Otherwise the input is stored and the run stays `Waiting`. The scheduler starts the queued run, so keep it running. Shared resume rules are in [Resuming](/writing-workflows/human-in-the-loop#resuming).

While the run is queued, other open tasks cannot be completed: the CLI and REST API return a conflict. They can be completed again once the run has started. If the run fails or is aborted first, retry it to open them again; completed input is kept.

**Failed queueing.** Input is stored before the run is queued. If queueing fails, the REST API returns `503` and the run stays `Waiting` with its resume pending. Select **Retry queue** in the UI, call the [resume endpoint](/web-ui/api#retry-human-task-resume-queue), or repeat the identical CLI command. None of them asks for the values again.

## Requesting Changes

Add `with.push_back` to let the person send the work back instead of completing it. A push-back reruns an upstream step and everything after it with the person's feedback, then opens the task again.

```yaml
steps:
  - id: implement
    action: harness.run
    with:
      provider: codex
      prompt: Implement the requested change

  - id: test
    depends: [implement]
    run: make test

  - id: review
    depends: [test]
    action: human.task
    with:
      prompt: Review the implementation
      push_back:
        rewind_to: implement
        form:
          type: object
          required: [feedback]
          properties:
            feedback:
              type: string
              title: What should change?

  - id: publish
    depends: [review]
    run: ./publish.sh
```

| Field | Required | Description |
|-------|----------|-------------|
| `rewind_to` | Yes | ID or name of the step that runs again first. The task must depend on it, directly or transitively. |
| `form` | No | Feedback form, with the [form](#form) rules; `additionalProperties` must stay `false`. Omit it to send work back without feedback. |

In the UI, select **Request changes**, fill in the feedback, and submit. From the CLI:

```bash
dagu human-task push-back \
  --run-id <run-id> \
  --step review \
  --input feedback="Add coverage for the empty input case" \
  --expected-iteration 0 \
  release-workflow
```

A push-back resets `rewind_to` and every step that depends on it to `Not Started`, discarding their results. A run that still runs other steps goes on with them at once, and a waiting run is queued. Here `implement` reruns with the feedback added to its prompt, `test` runs again, and `review` opens with the new results and the iteration shown. Every rerun step gets the [push-back context](/writing-workflows/human-in-the-loop#push-back-context), including each feedback property as an environment variable.

- **Iteration check**: `--expected-iteration` names the iteration you reviewed (`0` for the first). A late or repeated push-back for an iteration that already reopened fails with a conflict. `complete` takes it too, so a completion never applies to results that you have not seen. The UI sends it automatically.
- **Other open tasks**: when another manual step still waits, a waiting run is queued only if the rewind target can run now. Otherwise the push-back is stored until no manual step is waiting.
- **Running steps**: a push-back is refused while a step that it would reset still runs.
- **Build DAGs**: in a `type: build` DAG, a step that consumes a declared output path of a reset step is reset too.
- **Failed queueing**: recover as for a completion. Until the task reopens, an identical repeat only retries the queue, and different feedback fails with a conflict.

## Examples

### Acknowledgement Only

```yaml
steps:
  - id: confirm_maintenance
    action: human.task
    with:
      prompt: Confirm that the maintenance window has started

  - id: begin_maintenance
    depends: [confirm_maintenance]
    run: ./maintenance.sh
```

### Sequential Decisions

Each task is its own checkpoint. Completing `select_target` resumes the run until `confirm_release` opens.

```yaml
steps:
  - id: select_target
    action: human.task
    with:
      prompt: Select the release target
      form:
        type: object
        properties:
          environment:
            type: string
            enum: [staging, production]
        required: [environment]

  - id: confirm_release
    action: human.task
    depends: [select_target]
    with:
      prompt: Confirm release to ${steps.select_target.outputs.environment}

  - id: deploy
    depends: [confirm_release]
    run: ./deploy.sh '${steps.select_target.outputs.environment}'
```

### Parallel Reviewers

Independent tasks wait at the same time. `deploy` depends on both, so completing one stores its input and the run stays `Waiting` until the other is complete.

```yaml
type: graph

steps:
  - id: security_review
    action: human.task
    with:
      prompt: Record the security review
      form:
        type: object
        properties:
          risk:
            type: string
            enum: [low, medium, high]
        required: [risk]

  - id: release_manager
    action: human.task
    with:
      prompt: Confirm the release window

  - id: deploy
    depends: [security_review, release_manager]
    run: ./deploy.sh '${steps.security_review.outputs.risk}'
```

When a step depends on only one of several open tasks, completing that task resumes the run for its branch while the other task stays open.

## Distributed Execution

A root DAG with human tasks runs locally or on a distributed worker under the normal DAG-level routing (`worker_selector`, `worker_selector: local`, or `default_execution_mode: distributed`). At the task, the worker stores the `Waiting` status and releases its slot. The resumed attempt is dispatched under the same rules, so a different matching worker can run it.

## Restrictions

- Only root DAGs run human tasks. A DAG with a human task fails when started as a child through `dag.run`, `dag.enqueue`, or `parallel`.
- Not allowed inside `foreach.steps` or lifecycle handlers.
- Rejected fields: `run` and other execution fields, `approval`, `container`, step-level `worker_selector`, `foreach`, `parallel`, retry, repeat, signal, and timeout settings, `stdout`, `stderr`, `log_output`, `output`, `output_schema`, `outputs`, and `mail_on_error`.
- `with.push_back` is not allowed in `type: agent` DAGs.
- `dagu dry` resolves the prompt and artifact paths and marks the task complete without waiting.

## Related

- [Human-in-the-Loop](/writing-workflows/human-in-the-loop): lifecycle, resume rules, and notifications
- [Approval Gates](/writing-workflows/approval): review the output of an executable step
- [Outputs](/writing-workflows/outputs): referencing values in later steps
- [Human Task Endpoints](/web-ui/api#human-task-endpoints): REST completion, push-back, and queue recovery
- [YAML Specification](/writing-workflows/yaml-specification#human-task): field reference
