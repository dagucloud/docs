---
description: Keep reports, exports, and images from a run as artifacts, then preview or download them from the UI or the REST API.
---

# Artifacts

Artifacts are files a run keeps for people to open later: reports, exports, screenshots, JSON snapshots. Each run gets its own artifact directory, the UI previews and downloads its files, and Dagu deletes them together with the run's history.

```mermaid
flowchart LR
    A["stdout.artifact"] --> D[("run artifact directory")]
    B["files in artifacts_dir"] --> D
    C["artifact.write"] --> D
    D --> T["Artifacts tab"]
    D --> P["Artifacts page"]
    D --> API["REST API"]
```

## Quick Start

Send a command's stdout to an artifact:

```yaml
working_dir: .

steps:
  - id: build_report
    run: ./sales-report --date 2026-12-01 --format markdown
    stdout:
      artifact: reports/sales-2026-12-01.md
```

Run it, open the workflow in the UI, and select the **Artifacts** tab in the Activity panel. Select a file in the tree to preview it, or use **Download**.

![Artifacts tab previewing a Markdown report](/artifacts-run-tab.png)

No other configuration is needed. `working_dir: .` makes `./sales-report` resolve next to the DAG file; see [Working Directory](/writing-workflows/basics#working-directory).

## Save Command Output as an Artifact {#stream-output-to-artifacts}

`stdout` and `stderr` of a step each accept an `artifact` path:

```yaml
working_dir: .

steps:
  - id: export_json
    run: ./export --format json
    stdout:
      artifact: exports/data.json
    stderr:
      artifact: logs/export.err
```

- The path is relative to the run's artifact directory. Parent directories are created. Absolute paths, `~`, Windows drive paths, and `..` segments are rejected.
- Each time the step runs, it replaces the file. After a `retry_policy` retry, a `repeat_policy` repetition, or `dagu retry`, the file holds only the latest output. A step that does not run, for example because a precondition skips it, leaves the existing file unchanged.
- The string form `stdout: ./out.log` writes a regular file instead, and appends to it.
- `stdout` and `stderr` cannot write to the same artifact file. Use `log_output: merged` to combine the streams in the step log.

## Write Files Into the Artifact Directory

A step can write any number of files under `${context.paths.artifacts_dir}`. Scripts can read the same path from `$DAG_RUN_ARTIFACTS_DIR`.

```yaml
working_dir: .

steps:
  - id: export_csv
    run: |
      mkdir -p "${context.paths.artifacts_dir}/data"
      ./export-orders --format csv > "${context.paths.artifacts_dir}/data/orders.csv"

  - id: save_chart
    run: |
      mkdir -p "${context.paths.artifacts_dir}/images"
      cp ./charts/latency.png "${context.paths.artifacts_dir}/images/latency.png"
```

Subdirectories become folders in the **Artifacts** tab.

## Artifact Actions

`artifact.write`, `artifact.read`, and `artifact.list` manage files in the run's artifact directory without a shell. See [Artifact](/step-types/artifact).

## View and Download

**Artifacts tab.** The Activity panel of a [workflow page](/overview/web-ui#activity-panel) shows the tab when the DAG has artifact storage on or the run has artifacts. The file tree is on the left and the preview on the right, with **Preview** and **Raw** for Markdown, HTML, and diffs, **Copy**, and **Download**.

| File kind | Inline preview |
| --- | --- |
| Markdown, HTML, text (including JSON, YAML, XML), and [diffs](#diffs) | Up to 2 MiB |
| Image | Up to 5 MiB |
| Binary, including Office files | Download only |

A file over its preview limit shows its type and size only. HTML renders in a sandboxed frame. The tree skips symbolic links.

### Diffs {#diffs}

A text file whose name ends in `.diff` or `.patch` shows as a diff: a list of the changed files, then the changed lines of each with their numbers. `git diff`, `git show`, `git format-patch`, and `diff -u` write such files:

```yaml
steps:
  - id: changes
    run: git diff HEAD > "$DAG_RUN_ARTIFACTS_DIR/changes.diff"
```

List the file in the `artifacts` of a [human task](/writing-workflows/human-tasks#artifacts) to have a person review it. [Review the Changes in the UI](/writing-workflows/sandbox/git#review) has the workflow for the changes of an agent.

### Artifacts Page

**Artifacts**, under **Resources** in the navigation, lists the files of every run, grouped by run. Select a file to preview it, with the same actions as the tab.

![The Artifacts page: runs of nightly-etl and invoice-sync with their files, and a Markdown revenue report in the preview](/artifacts.png)

- **Filter by workflow name...** and **Filter by file name...** narrow the list. **Quick** picks a period, such as **Today** or **Last 7 days**, and **Custom** a date range.
- The link icon on a run, or **Open DAG run** under the tree, opens the run of the selected file.
- **View** saves the filters as a view, like on **Executions**. The tree loads more runs as you scroll, or with **Load more**.

## REST API

| Request | Returns |
| --- | --- |
| `GET /api/v1/dag-runs/{name}/{dagRunId}/artifacts` | The file tree |
| `GET /api/v1/dag-runs/{name}/{dagRunId}/artifacts/preview?path=...` | Preview data: `kind`, `mimeType`, `size`, `tooLarge`, `truncated`, and `content` for text kinds |
| `GET /api/v1/dag-runs/{name}/{dagRunId}/artifacts/download?path=...` | The file |

For a sub-DAG run, insert `/sub-dag-runs/{subDAGRunId}` after the run ID. Example:

```bash
curl -OJ "http://localhost:8080/api/v1/dag-runs/daily-report/run-123/artifacts/download?path=reports/summary.md"
```

See [REST API](/web-ui/api) for authentication.

## Turn Storage On or Off

Dagu turns artifact storage on for a DAG that uses one of these features:

- `stdout.artifact` or `stderr.artifact`
- an `artifact.*` action, or an action that saves files for people, such as the screenshots of a browser step
- `${context.paths.artifacts_dir}` or `$DAG_RUN_ARTIFACTS_DIR` in the YAML

To decide yourself, use the top-level `artifacts` block:

```yaml
artifacts:
  enabled: true
  dir: /mnt/dagu-artifacts
```

| Field | Type | Description |
| --- | --- | --- |
| `artifacts.enabled` | boolean | Turns artifact storage on or off. When omitted, it is on when the DAG uses one of the features above. |
| `artifacts.dir` | string | Base directory for this DAG's artifacts, in place of the server's `paths.artifact_dir`. It does not turn storage on by itself. |

Set `enabled: true` when only a script file or a program reads `$DAG_RUN_ARTIFACTS_DIR`, because Dagu looks for the name only in the YAML. With `enabled: false`, `stdout.artifact`, `stderr.artifact`, and `artifact.*` actions are rejected at load time, and `${context.paths.artifacts_dir}` is not set.

## Storage Location

The server-wide base directory is `paths.artifact_dir`, or the `DAGU_ARTIFACT_DIR` environment variable. It defaults to `<paths.data_dir>/artifacts`.

```yaml
# config.yaml
paths:
  artifact_dir: /var/lib/dagu/artifacts
```

Each run has its own directory, in a folder for the UTC date on which the run was created:

```text
<base>/<YYYY>/<MM>/<DD>/<HHMMSS>_<dag name>_<suffix>/
```

`<suffix>` is 16 hexadecimal characters derived from the run ID. The run ID is not in the path; a `.meta` file beside the directory records which run it belongs to. Example:

```text
/var/lib/dagu/artifacts/2026/12/01/031500_daily-report_3f9c2a7b1e4d5c6a/
```

A local run writes into this directory directly. A distributed worker writes into a local staging directory, and Dagu uploads the files to the coordinator before the run finishes.

## Cleanup

Artifact directories of root and sub-DAG runs are deleted with their run, by [`dagu rm --history`](/getting-started/cli#rm) or by history retention.

## Related Pages

- [Data Flow](/writing-workflows/data-flow)
- [Outputs](/writing-workflows/outputs)
- [Artifact Action](/step-types/artifact)
- [Runtime Variables](/writing-workflows/runtime-variables)
