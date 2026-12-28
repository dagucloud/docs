---
description: How an action package reference resolves to a commit, runs its workflow as a child run, and returns validated outputs, including offline and distributed runs.
---

# Action Package Execution

An action package is a Git repository that holds a small workflow and a manifest. A step that calls it with `action: <ref>@<version>` runs that workflow as a [child run](/writing-workflows/sub-dags), a separate run that the step starts and waits for. Later steps read its outputs as `${steps.<id>.outputs.*}`.

This applies to [official actions](/dagu-actions/official) and [third-party actions](/dagu-actions/third-party). A [custom action](/dagu-actions/custom) is a normal step in the DAG, with no package, manifest, or child run.

```mermaid
sequenceDiagram
    participant S as Action step
    participant G as Git repository
    participant C as Child run
    S->>G: Resolve the version to a commit (cached)
    S->>S: Check with: against manifest inputs
    S->>C: Run workflow.yaml with the input as params
    C-->>S: Outputs published by its steps
    S->>S: Check them against manifest outputs
    Note over S: Caller reads steps.id.outputs.*
```

## Call an Action and Read Its Outputs {#from-the-caller-s-side}

The caller passes input under `with:` and reads outputs from the step:

```yaml
steps:
  - id: notify
    action: acme/dagu-action-notify@v1.2.0
    with:
      text: Deploy finished

  - id: audit
    depends: notify
    run: echo "message=${steps.notify.outputs.messageId}"
```

The `notify` step succeeds when the child run succeeds and its outputs match the manifest. The step's stdout is the output object as JSON, for example `{"messageId":"msg-123","status":"sent"}`. The child run is listed under **Sub-runs** in the step details.

## Name an Action and Its Version {#references}

| Form | Points to | Example |
| --- | --- | --- |
| `name@version` | Official action `github.com/dagucloud/name` | `python-script@v1` |
| `owner/repo@version` | GitHub repository `github.com/owner/repo` | `acme/dagu-action-notify@v1.2.0` |
| `source:<git-url>@version` | Any Git URL: `https://`, `ssh://`, `git@host:...` | `source:https://git.example.com/ops/notify.git@v1` |
| `source:<directory>@version` | A local directory or `file://` path. The version is required but ignored. A relative path resolves from the step's working directory. | `source:./actions/notify@local` |

- **The version is required.** It is a tag, a branch, or a commit SHA. Use a tag or a full 40-character commit SHA in production. A commit SHA cannot move.
- **A version that is unsafe as a Git ref is rejected**: one with whitespace, `..`, `@{`, `~`, `^`, `:`, a leading `-`, a path segment starting with `.`, or a `.lock` suffix.
- **`dagu validate` checks only the reference form.** It does not fetch the package, so it cannot check `with:` against the manifest. That check happens when the step runs.

## How Dagu Finds the Version {#resolution-and-cache}

Dagu runs `git` on the host that executes the step. A checkout is stored once per commit in the action cache, `{paths.tools_dir}/actions` (by default `{data_dir}/tools/actions`), and reused by later runs.

```mermaid
flowchart TB
    V{"Version form"} -->|"local source: path"| DIR["Use the directory"]
    V -->|"full commit SHA"| HIT{"Commit cached?"}
    V -->|"tag or branch"| LS["Ask the repository<br/>(30 s limit)"]
    LS -->|"answer"| HIT
    LS -->|"no answer"| LAST["Run the commit it<br/>resolved to last time"]
    HIT -->|"yes"| USE["Run the cached checkout"]
    HIT -->|"no"| CLONE["Clone into the cache"] --> USE

    style LAST stroke:#f59e0b,stroke-width:1.6px
    style USE stroke:#22c55e,stroke-width:1.6px
    style DIR stroke:#22c55e,stroke-width:1.6px
```

- **Commit SHA:** a cached commit runs without contacting the repository.
- **Tag or branch:** Dagu asks the repository for its commit on every run, so a moved tag takes effect at the next run. It remembers the commit for [offline runs](#offline-runs).
- **Local directory:** used in place, without copying it into the cache.

### Offline Runs

When the repository cannot answer for a tag or branch (network down, credentials rejected, or no answer within 30 seconds), Dagu runs the commit that the version pointed to last time on that host. The step's stderr shows:

```text
action: cannot read the version from the repository of the action; running commit <sha>, which it resolved to last time
```

A version that has never run on that host needs the repository. Each host and each distributed worker keeps its own cache.

### Private Repositories and Closed Networks

`git` uses the credentials the host already has, such as an SSH key or a credential helper for the account that runs Dagu.

Without access to GitHub, mirror the package to an internal Git server and call it with `source:<git-url>@<version>`, or copy it to the host and call it with a local `source:` path. An action that declares [`tools`](/writing-workflows/tools) still downloads them on first use. See [Closed Networks](/server-admin/deployment/closed-network).

## Package Layout

```text
notify/
├── dagu-action.yaml   # manifest: entry workflow and input/output schemas
├── workflow.yaml      # the workflow that runs as the child run
└── scripts/
    └── notify.sh
```

`dagu-action.yaml`:

```yaml
apiVersion: v1alpha1
name: notify
dag: workflow.yaml
inputs:
  type: object
  additionalProperties: false
  required: [text]
  properties:
    text:
      type: string
outputs:
  type: object
  additionalProperties: false
  required: [messageId]
  properties:
    messageId:
      type: string
    status:
      type: string
```

| Field | Required | Description |
| --- | --- | --- |
| `apiVersion` | Yes | Must be `v1alpha1`. |
| `name` | Yes | Package name. |
| `dag` | Yes | Path of the entry workflow file, relative to the package root. It cannot point outside the package. |
| `inputs` | No | JSON Schema for the caller's `with:` object. |
| `outputs` | No | JSON Schema for the output object returned to the caller. |

Any other key is rejected. Runtime dependencies such as `tools` belong in the workflow file.

## Inputs

Dagu validates `with:` against `inputs` before the child run starts, then passes it to the child run as JSON parameters:

- Each top-level field is a named parameter, such as `${params.text}`.
- The whole object, including nested values, is in `DAG_PARAMS_JSON`.
- Schema `default` values are not applied. Handle a missing optional field in the workflow.

```yaml
params:
  - text

steps:
  - id: send
    run: ./scripts/notify.sh "${params.text}"
```

## Working Directory and Package Size {#workspace}

The child run executes in a copy of the package files, so relative paths such as `./scripts/notify.sh` point into the package.

- The workflow must not set `working_dir`.
- The copy is limited to 64 MiB compressed, 256 MiB uncompressed, and 8192 files.
- `.git` is left out. Symlinks and special files fail the run.

## Tools

The caller's `tools` are not passed to the child run. Declare what the package needs in its workflow:

```yaml
tools:
  - jqlang/jq@jq-1.7.1

steps:
  - id: classify
    run: jq -r '.kind' ./payload.json
```

Dagu prepares these tools on the host that runs the child run. See [Tools](/writing-workflows/tools).

## Outputs

The output object is built from the results of the workflow's [root `outputs`](/writing-workflows/yaml-specification#dag-outputs) and from every step in the child run that publishes outputs: [`stdout.outputs`](/step-types/outputs#stdout-outputs), [`outputs.write`](/step-types/outputs), or object-form `output:`.

```yaml
params:
  - text

steps:
  - id: send
    run: ./scripts/notify.sh "${params.text}"
    stdout:
      outputs:
        fields:
          messageId:
            decode: json
            select: .id

  - id: publish
    depends: send
    action: outputs.write
    with:
      values:
        status: sent
```

This child run returns `{"messageId": "...", "status": "sent"}`. When the object would be empty, captured `output: NAME` variables are returned instead. A result of root `outputs` replaces a value that a step publishes under the same name.

Dagu checks the object against the manifest `outputs` schema. A mismatch fails the caller's step. The caller reads each top-level field as `${steps.<id>.outputs.<field>}`. A field that holds an object or array is inserted as JSON text; nested paths such as `${steps.notify.outputs.result.tag}` are not supported.

Keep outputs small. Pass files through [artifacts](/writing-workflows/artifacts) or shared storage.

## Failures

| Symptom | Cause |
| --- | --- |
| `action input does not match inputs schema` | `with:` does not match `inputs`. The child run did not start. |
| `action output does not match outputs schema: ... missing properties` | Often the child run failed. A failed step publishes no outputs, so required fields are missing. Open the run under **Sub-runs** in the step details to see the real error. |
| `clone action source` or `checkout action source ref` | The repository or version is unreachable and nothing is cached for it. |
| `action DAG ... must not set working_dir` | The package workflow sets `working_dir`. |

## What a Package Can Access

Action packages are not sandboxes. The child run has the same filesystem, network, and environment access as any run on that host. Run only packages you trust, pinned to a version.

## Distributed Workers

The worker that runs the action step fetches the package and makes the copy of its files. When the child run goes to another worker, the coordinator sends that copy with it, so the second worker does not need the repository. It still needs whatever the workflow uses at run time, such as network access for first-time tool downloads.
