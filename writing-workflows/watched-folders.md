---
description: Start one run for each file that arrives in a folder with the watch block. Each complete file runs once, with its path passed as WATCH_FILE.
---

# Watched Folders

A DAG-level `watch` block starts one run for each file that arrives in a folder. A file is processed once, by one run, soon after it is complete. No run starts when nothing arrived.

```yaml
watch:
  path: ~/Downloads/invoices
  pattern: "*.pdf"
  interval: 30s

steps:
  - id: archive
    action: file.move
    with:
      source: ${WATCH_FILE}
      destination: ~/Documents/invoices/${WATCH_NAME}
      create_dirs: true
```

The scheduler reads `~/Downloads/invoices` every 30 seconds. Each PDF that arrives starts a run, and the run moves the file to `~/Documents/invoices`. Watching needs the scheduler: run `dagu scheduler`, or `dagu start-all` to run it with the web server.

## How a File Is Picked Up {#when-a-file-counts-as-arrived}

```mermaid
flowchart LR
    a[File in folder] --> b[Name matches<br/>pattern]
    b --> c[Unchanged on<br/>two readings]
    c --> d[Not run before at this<br/>size and mtime]
    d --> e[One run queued]
```

A file counts as arrived once its size and modification time are the same on two readings in a row, so a file still being copied waits. A run starts between one and two intervals after the file stops changing.

- **Once per file.** The scheduler remembers each file by its size and modification time. A file replaced with other content, or removed and put back, runs again.
- **Existing files are not run.** The files a folder holds when the watch starts, or when `path` or `pattern` changes, are remembered without running.
- **Downtime.** A file that arrives while the scheduler is stopped runs once it is back. The record survives restarts, and a DAG that fails to load for a while keeps its record.
- **Suspended DAG.** A suspended DAG starts no runs; its files run once it resumes. [Pausing the scheduler](/writing-workflows/scheduling#pausing-the-scheduler) holds every watch the same way.
- **Unreadable folder.** A folder that cannot be read, such as an offline network share, is reported once in the scheduler log and read again every interval.

## Fields

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `path` | Yes | | The folder. A leading `~` is the home directory; a relative path resolves against the scheduler's working directory. Subfolders are not watched. |
| `pattern` | No | Every file | A glob the file name must match, such as `*.pdf` or `orders-*.csv` |
| `interval` | No | `10s` | How often the folder is read, at least `1s` |

A DAG with `watch` needs no `schedule`. Both can be set, and each starts its own runs.

These entries never match, whatever the pattern:

- names that start with `.` or `~$`, such as hidden files and Office lock files
- names ending in `.tmp`, `.part`, `.partial`, `.crdownload`, or `.download`: a copy or download in progress
- folders, and anything else that is not a regular file

## The Run {#the-run}

Each arrival queues one run, as a webhook request does, with two parameters. Steps also receive them as environment variables.

| Parameter | Value |
| --- | --- |
| `WATCH_FILE` | The absolute path of the file |
| `WATCH_NAME` | The file name |

- **Trigger.** The run's trigger type is `file`, which `${context.trigger.type}` and the run history show.
- **Run ID.** `file-` followed by a hash of the DAG name, path, size, and modification time. A file queued again after a crash gets the same ID, and the queue keeps the run it already holds.
- **Retries.** A file whose run could not be queued is tried again at the next reading.
- **Distributed workers.** The scheduler reads the folder on its own host. A run on a [distributed worker](/server-admin/distributed/) gets the scheduler host's path, so the worker must reach the file at that path.

::: warning File names are untrusted input
Whoever puts a file in the folder chooses its name. In a `run` step, read the path from the environment inside double quotes instead of writing `${WATCH_NAME}` or `${WATCH_FILE}` into the command:

```yaml
watch:
  path: /srv/inbox
  pattern: "*.csv"

steps:
  - id: count_rows
    run: wc -l "$WATCH_FILE"
```

See [Inserted Values Are Not Escaped](/writing-workflows/quoting-and-escaping#quoting-does-not-sanitize-inserted-values).
:::

## Validation

`dagu validate` rejects a `watch` without `path`, a `pattern` that is not a valid glob, an `interval` that is not a duration or is under `1s`, and any other key under `watch`.

## Related

- [Scheduling](/writing-workflows/scheduling) for cron and one-off start times
- [Runtime Context and Variables](/writing-workflows/runtime-variables) for `WATCH_FILE`, `WATCH_NAME`, and the trigger type
- [LLM Completion](/step-types/llm/#files) for a model step that reads the arrived file
- [File](/step-types/file) for moving, copying, and deleting files
