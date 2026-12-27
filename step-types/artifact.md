---
description: Write, read, and list files in a run's artifact directory with artifact.write, artifact.read, and artifact.list, without a shell.
---

# Artifact

The artifact actions write, read, and list files in the current run's artifact directory. Files written there appear in the run's **Artifacts** tab for preview and download.

To save a command's whole stdout or stderr as an artifact, use [`stdout.artifact`](/writing-workflows/artifacts#stream-output-to-artifacts) instead. To work with files anywhere else on the host, use [File](/step-types/file).

| Action | Does | Required fields |
| --- | --- | --- |
| `artifact.write` | Write text to an artifact file | `path`, `content` |
| `artifact.read` | Print an artifact file to stdout | `path` |
| `artifact.list` | Print the files in an artifact directory as JSON | None |

Any artifact action turns on artifact storage for the DAG. See [Artifacts](/writing-workflows/artifacts) for storage location, retention, and the REST API.

## Basic Usage

```yaml
steps:
  - id: save_summary
    action: artifact.write
    with:
      path: reports/summary.md
      content: |
        # Nightly Import

        | Table | Rows loaded | Rows rejected |
        | --- | --- | --- |
        | orders | 1,200 | 3 |
        | customers | 340 | 0 |
```

The step creates `reports/summary.md` and prints:

```json
{"operation":"write","path":"reports/summary.md","bytes":125,"created":true}
```

Select **Run summary** in the run, then open **Artifacts** to preview the file or download it:

![Artifacts tab with reports/summary.md selected and its Markdown table rendered](/artifact-write-run-tab.png)

## Write a File

`path` is relative to the run's artifact directory. Missing parent directories are created.

```yaml
params:
  - last_id: "4821"

steps:
  - id: save_state
    action: artifact.write
    with:
      path: state/checkpoint.json
      content: '{"last_id": ${params.last_id}}'
      overwrite: true
      mode: "0644"
```

- Without `overwrite: true`, writing to an existing file fails. With it, the file is replaced through a temporary file, so readers never see a partial write.
- `mode` is an octal string. The default `0600` leaves the file readable only by the user that runs Dagu. The process umask can remove further bits.
- `content` is text. Write binary files with a `run:` step under [`${context.paths.artifacts_dir}`](/writing-workflows/artifacts#write-files-into-the-artifact-directory).

## Read a File

By default, `artifact.read` copies the file's bytes to stdout. Combine it with [object-form `output`](/writing-workflows/outputs#object-form) to publish a field of a JSON artifact:

```yaml
steps:
  - id: save_state
    action: artifact.write
    with:
      path: state.json
      content: '{"last_id": 4821}'

  - id: load_state
    depends: save_state
    action: artifact.read
    with:
      path: state.json
    output:
      last_id:
        from: stdout
        decode: json
        select: .last_id

  - id: resume
    run: echo "Resuming after ${steps.load_state.outputs.last_id}"
```

`format: json` prints the file's metadata and content as one JSON object instead. `max_bytes` fails the step when the file is larger, rather than reading part of it.

Each run has its own artifact directory, so `artifact.read` reads files written earlier in the same run.

## List Files

```yaml
steps:
  - id: list_reports
    action: artifact.list
    with:
      path: reports
      recursive: true
      pattern: "reports/**/*.md"
```

```json
{"operation":"list","path":"reports","files":1,"entries":[{"path":"reports/summary.md","type":"file","size":125,"mode":"-rw-------","modTime":"2026-12-04T06:36:25.181240214Z","isDir":false,"isRegular":true,"isSymlink":false}]}
```

- Without `path`, the artifact directory root is listed. `path` must name a directory.
- Without `recursive: true`, only direct children are listed.
- Entry paths, and the `pattern` they are matched against, are relative to the artifact root, not to `path`. Use `reports/*.md` or `**/*.md`, not `*.md`.
- Directories are left out unless `include_dirs: true`. Entries are sorted by path.

## Configuration

| Field | Actions | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `path` | All | `write`, `read` | Artifact root (`list`) | Path relative to the artifact directory. |
| `content` | `write` | Yes | | Text to write. Must be a string. |
| `overwrite` | `write` | No | `false` | Replace an existing file. |
| `atomic` | `write` | No | `true` | Replace through a temporary file. `overwrite: true` requires `true`; it has no effect otherwise. |
| `mode` | `write` | No | `0600` | Octal file mode, such as `0644`. |
| `format` | `read` | No | `raw` | `raw` prints the bytes; `json` prints metadata and content. |
| `max_bytes` | `read` | No | `0` | Largest file to read, in bytes. `0` means no limit. |
| `recursive` | `list` | No | `false` | Descend into subdirectories. |
| `include_dirs` | `list` | No | `false` | Include directory entries. |
| `pattern` | `list` | No | All entries | Glob matched against paths relative to the artifact root. `**` crosses directories. |

`path`, `content`, and `pattern` accept references such as `${params.name}` and `${steps.id.outputs.name}`. Write the other fields as literal values; a reference there fails validation.

## Output

| Action | stdout |
| --- | --- |
| `artifact.write` | `operation`, `path`, `bytes`, `created`. `created` is `false` when `overwrite` replaced a file. |
| `artifact.read` | The raw bytes. With `format: json`: `operation`, `path`, `exists`, `type`, `size`, `mode`, `modTime`, `bytes`, `content`. |
| `artifact.list` | `operation`, `path`, `files` (count of regular files), and `entries`, each with `path`, `type`, `size`, `mode`, `modTime`, `isDir`, `isRegular`, `isSymlink`. |

Zero counts, empty content, and empty `entries` are left out of the JSON.

## Errors

Validation rejects the step before the run starts when:

- `artifact.write` has no `content`, or `artifact.write` or `artifact.read` has no `path`.
- `overwrite: true` is combined with `atomic: false`.
- `format` is not `raw` or `json`, `mode` is not octal, `max_bytes` is negative, or `with` has an unknown field.
- The DAG sets `artifacts.enabled: false`.

These fail when the step runs:

- A `path` that is absolute, starts with `~`, or contains `..`: `artifact path must be relative` or `artifact path must not contain .. segments`. A path that leaves the artifact directory through a symbolic link fails too.
- `artifact.write` to an existing file without `overwrite`: `file exists`.
- `artifact.read` on a directory: `cannot read a directory`. On a file over `max_bytes`: `exceeds max_bytes`.
- `artifact.read` or `artifact.list` on a path that does not exist, or `artifact.list` on a file.
