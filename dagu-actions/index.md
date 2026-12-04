---
description: Call reusable units of work from a step with action and with. Choose between official actions, third-party action packages, and custom actions.
---

# Reusable Actions

A reusable action is a unit of work that a step calls by name with `action:` and configures with `with:`. The step reads its results from `${steps.<id>.outputs.*}`, the same way as any other step.

```yaml
steps:
  - id: compute
    action: python-script@v1
    with:
      input:
        values: [3, 5, 8]
      script: |
        return {"total": sum(input["values"])}

  - id: print
    depends: compute
    env:
      - RESULT: ${steps.compute.outputs.result}
    run: echo "result=$RESULT"
```

`python-script@v1` is an [official action](/dagu-actions/official/python-script). Dagu fetches it from GitHub on first use, runs it with its own pinned Python, and `print` echoes `result={"total":16}`.

## Pick the Kind

```mermaid
flowchart LR
    Q1{"Built in?"} -->|yes| B["Built-in action"]
    Q1 -->|no| Q2{"Official one fits?"}
    Q2 -->|yes| O["Official action"]
    Q2 -->|no| Q3{"Needs files or tools?"}
    Q3 -->|yes| T["Action package"]
    Q3 -->|no| C["Custom action"]

    style B stroke:#3b82f6,stroke-width:1.6px
    style O stroke:#22c55e,stroke-width:1.6px
    style T stroke:#f59e0b,stroke-width:1.6px
    style C stroke:#a78bfa,stroke-width:1.6px
```

| Kind | Call | Defined in | Runs as |
| --- | --- | --- | --- |
| [Built-in action](/step-types/shell) | `action: http.request` | The binary | A step in the same run |
| [Official action](/dagu-actions/official) | `action: python-script@v1` | A `github.com/dagucloud/*` repository | A child run of the package's workflow |
| [Third-party action](/dagu-actions/third-party) | `action: acme/notify@v1.2.0` | Any Git repository with a `dagu-action.yaml` | A child run of the package's workflow |
| [Custom action](/dagu-actions/custom) | `action: release.announce` | `actions:` in the DAG file or base config | One built-in step, expanded when the DAG loads |

Official and third-party actions are action packages: versioned Git repositories that carry their own workflow, scripts, and tools. [Action Package Execution](/dagu-actions/execution-model) explains how a reference resolves, runs, and works offline.

## In This Section

| Page | Read it to |
| --- | --- |
| [Official Actions](/dagu-actions/official) | Find a maintained action for scripts, dbt, DuckDB, FFmpeg, GitHub, or file transfer |
| [Third-Party Actions](/dagu-actions/third-party) | Call a package from another repository, or publish your own |
| [Custom Actions](/dagu-actions/custom) | Wrap a built-in step in a typed, reusable call in YAML |
| [Action Package Execution](/dagu-actions/execution-model) | Understand resolution, caching, inputs, outputs, and failures |
