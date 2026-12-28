---
description: Read, write, copy, move, delete, list, and inspect local files with the file.* actions, without shell commands, and get JSON results.
---

# File

The `file.*` actions read, write, copy, move, delete, and list files on the host that runs the step. They work the same on every platform and print a JSON result to stdout.

Use them instead of `cp`, `mv`, `rm`, and `mkdir` in `run:` steps. Use [Artifact](/step-types/artifact) for files that belong to the run and should be previewed or downloaded in the UI.

| Action | Does | Required fields |
| --- | --- | --- |
| `file.stat` | Print metadata for a path | `path` |
| `file.read` | Print a file's content | `path` |
| `file.write` | Write text to a file | `path`, `content` |
| `file.copy` | Copy a file, link, or directory | `source`, `destination` |
| `file.move` | Move or rename a file or directory | `source`, `destination` |
| `file.delete` | Delete a file or directory | `path` |
| `file.mkdir` | Create a directory and its parents | `path` |
| `file.list` | List a directory as JSON | `path` |

A relative path resolves against the step working directory, which is a fresh per-run directory unless `working_dir` is set. Absolute paths and paths starting with `~` are used as written. Unlike artifact paths, file paths can point anywhere the Dagu process can reach.

## Basic Usage

```yaml
working_dir: /data/jobs

steps:
  - id: write_report
    action: file.write
    with:
      path: reports/summary.txt
      content: "status=ok\n"
      create_dirs: true

  - id: archive_report
    depends: write_report
    action: file.copy
    with:
      source: reports
      destination: archive/2026-12-04
      recursive: true
```

Each step prints one JSON line with absolute paths:

```json
{"operation":"write","path":"/data/jobs/reports/summary.txt","bytes":10,"created":true}
{"operation":"copy","source":"/data/jobs/reports","destination":"/data/jobs/archive/2026-12-04","files":1,"bytes":10,"copied":true}
```

## Check Whether a File Exists

`file.stat` fails on a missing path unless `missing_ok: true`, which reports `"exists": false` instead. Publish the flag and gate later steps on it:

```yaml
working_dir: /data/jobs

steps:
  - id: check_cache
    action: file.stat
    with:
      path: cache/result.json
      missing_ok: true
    output:
      exists:
        from: stdout
        decode: json
        select: .exists

  - id: rebuild_cache
    preconditions:
      - condition: ${steps.check_cache.outputs.exists}
        expected: "false"
    run: ./build-cache.sh
```

For an existing path, the result adds `type`, `size`, `mode`, and `modTime`. `follow_symlinks: true` reports the target of a symbolic link instead of the link.

## Read a File

`file.read` copies the file's bytes to stdout. `format: json` prints metadata and content as one JSON object instead.

```yaml
working_dir: /data/jobs

steps:
  - id: read_version
    action: file.read
    with:
      path: VERSION
      max_bytes: 1024
    output: VERSION
```

`max_bytes` fails the step when the file is larger, rather than reading part of it. `0`, the default, means no limit.

## Write a File

```yaml
working_dir: /data/jobs

steps:
  - id: write_config
    action: file.write
    with:
      path: output/config.json
      content: '{"enabled": true}'
      create_dirs: true
      overwrite: true
      mode: "0644"
```

- Without `overwrite: true`, writing to an existing file fails with `file exists`.
- With `overwrite`, the file is replaced through a temporary file. `atomic: false` writes it in place instead.
- New files get mode `0600` unless `mode` is set; the process umask can remove further bits. `create_dirs` creates missing parents with mode `0750`.

## Copy and Move

```yaml
working_dir: /data/jobs

steps:
  - id: publish
    action: file.copy
    with:
      source: ./build/output
      destination: /srv/releases/latest
      recursive: true
      overwrite: true

  - id: rotate_log
    action: file.move
    with:
      source: logs/app.log
      destination: logs/old/app.log
      create_dirs: true
```

- `destination` is the full target path, not a folder to copy into. Copying `build/output` to `/srv/releases/latest` puts `output`'s contents in `latest`.
- Copying a directory requires `recursive: true` and merges into an existing destination directory. A destination inside the source is rejected.
- Without `overwrite`, a copy fails on a file that already exists, and a move fails when the destination exists.
- Copied files keep the source's mode. Symbolic links are copied as links; `follow_symlinks: true` copies the target of a `source` that is a link.
- A move is a rename. Across filesystems, Dagu copies and then deletes the source; a directory then needs `recursive: true` and cannot overwrite an existing destination.

## Delete and Create Directories

```yaml
working_dir: /data/jobs

steps:
  - id: make_workspace
    action: file.mkdir
    with:
      path: work/imports
      mode: "0750"

  - id: cleanup
    depends: make_workspace
    action: file.delete
    with:
      path: work/imports
      recursive: true
      missing_ok: true
```

- `file.delete` needs `recursive: true` for any directory, even an empty one. It refuses to delete the filesystem root.
- `missing_ok: true` makes a missing path succeed with `"deleted": false`.
- `file.mkdir` creates missing parents and succeeds when the directory already exists. The default mode is `0750`.

## List a Directory

```yaml
working_dir: /data/jobs

steps:
  - id: list_reports
    action: file.list
    with:
      path: archive
      recursive: true
      pattern: "**/*.txt"
```

```json
{"operation":"list","path":"/data/jobs/archive","files":1,"entries":[{"path":"2026-12-04/summary.txt","type":"file","size":10,"mode":"-rw-------","modTime":"2026-12-04T06:40:38.582206756Z","isDir":false,"isRegular":true,"isSymlink":false}]}
```

- Entry paths, and the `pattern` they are matched against, are relative to `path`. `**` crosses directories.
- Without `recursive: true`, only direct children are listed. Directories are left out unless `include_dirs: true`.
- Entries are sorted by path. `files` counts regular files.

## Dry Run

`dry_run: true` on `file.write`, `file.copy`, `file.move`, `file.delete`, or `file.mkdir` prints the result with `"dryRun": true` and the outcome flag (`created`, `copied`, `moved`, or `deleted`) set to `false`, and changes nothing.

## Configuration

| Field | Actions | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `path` | `stat`, `read`, `write`, `delete`, `mkdir`, `list` | Yes | | File or directory. |
| `source` | `copy`, `move` | Yes | | Path to copy or move. |
| `destination` | `copy`, `move` | Yes | | Full target path. Must differ from `source`. |
| `content` | `write` | Yes | | Text to write. Must be a string. |
| `mode` | `write`, `mkdir` | No | `0600` (`write`), `0750` (`mkdir`) | Octal mode, such as `0644`. |
| `overwrite` | `write`, `copy`, `move` | No | `false` | Replace an existing target. |
| `atomic` | `write` | No | `true` | Replace through a temporary file when overwriting. |
| `create_dirs` | `write`, `copy`, `move` | No | `false` | Create missing parent directories. |
| `recursive` | `copy`, `move`, `delete`, `list` | No | `false` | Allow directory copies, cross-filesystem directory moves, and directory deletes. Descend when listing. |
| `missing_ok` | `stat`, `delete` | No | `false` | Succeed when the path does not exist. |
| `follow_symlinks` | `stat`, `copy` | No | `false` | Use the target of a top-level symbolic link. |
| `format` | `read` | No | `raw` | `raw` prints the bytes; `json` prints metadata and content. |
| `max_bytes` | `read` | No | `0` | Largest file to read, in bytes. `0` means no limit. |
| `pattern` | `list` | No | All entries | Glob matched against paths relative to `path`. |
| `include_dirs` | `list` | No | `false` | Include directory entries. |
| `dry_run` | `write`, `copy`, `move`, `delete`, `mkdir` | No | `false` | Report the result without changing anything. |

`path`, `source`, `destination`, `content`, and `pattern` accept references such as `${params.name}` and `${steps.id.outputs.name}`. Write the other fields as literal values; a reference there fails validation.

## Output

Every action except `file.read` with `format: raw` prints one JSON object on one line. `operation` names the action, and paths are absolute:

| Action | Fields |
| --- | --- |
| `file.stat` | `path`, `exists`, `type`, `size`, `mode`, `modTime` |
| `file.read` (`json`) | `path`, `exists`, `type`, `size`, `mode`, `modTime`, `bytes`, `content` |
| `file.write` | `path`, `bytes`, `created` |
| `file.copy` | `source`, `destination`, `files`, `directories`, `bytes`, `copied` |
| `file.move` | `source`, `destination`, `moved` |
| `file.delete` | `path`, `deleted` |
| `file.mkdir` | `path`, `created` |
| `file.list` | `path`, `files`, `entries` |

Zero counts, empty content, and `false` values of `dryRun` are left out.

## Errors

Validation rejects a missing required field, an unknown field, a `format` other than `raw` or `json`, a non-octal `mode`, and a negative `max_bytes`.

These fail when the step runs:

| Message contains | Cause |
| --- | --- |
| `file exists` | `file.write` or `file.copy` onto an existing file without `overwrite`. |
| `destination exists` | `file.move` onto an existing path without `overwrite`. |
| `source and destination must differ` | `file.copy` or `file.move` with the same path twice. |
| `recursive is required to copy a directory` | `file.copy` of a directory without `recursive`. |
| `destination must not be inside source` | `file.copy` of a directory into itself. |
| `recursive is required to delete a directory` | `file.delete` of a directory without `recursive`. |
| `refusing to delete filesystem root` | `file.delete` of `/` or a drive root. |
| `cannot read a directory` | `file.read` on a directory. |
| `exceeds max_bytes` | `file.read` on a file larger than `max_bytes`. |
| `path must be a directory` | `file.list` on a file. |

A missing path fails every action except `file.write`, `file.mkdir`, and `file.stat` or `file.delete` with `missing_ok`.
