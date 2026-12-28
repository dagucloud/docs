---
description: Copy, sync, check, and list files across local disks and cloud storage with rclone@v1, the official action that runs a pinned rclone with guarded destructive commands.
---

# Rclone (`rclone@v1`)

Run a pinned rclone command to copy, sync, check, or list files across local disks and any storage rclone supports, such as S3, Google Drive, or SFTP. Commands that can delete or move data need an explicit opt-in.

Source: [`dagucloud/rclone`](https://github.com/dagucloud/rclone)

## Example

```yaml
steps:
  - id: backup_reports
    action: rclone@v1
    with:
      command: copy
      source: /data/reports
      destination: backup:reports
      checksum: true
      transfers: 4

  - id: list_backup
    depends: backup_reports
    action: rclone@v1
    with:
      command: lsf
      source: backup:reports

  - id: print
    depends: list_backup
    env:
      - FILES: ${steps.list_backup.outputs.stdout}
    run: printf '%s\n' "$FILES"
```

The first step runs `rclone --checksum --transfers 4 copy /data/reports backup:reports`. `copy` adds and updates files and never deletes from the destination. rclone's output appears in the sub-run's log.

## Requirements

- On first use on a host, Dagu fetches the action from GitHub and downloads rclone and Node.js. Later runs use the cache. The versions are listed in [Official Actions](/dagu-actions/official#available-actions).
- Remotes such as `backup:` must be configured on the host that runs the action: in rclone's default config file for the user that runs Dagu, in a file passed as `configPath`, or through `RCLONE_CONFIG_*` variables in `env`.

## Destructive Commands

`sync`, `move`, `moveto`, `rmdir`, `delete`, and `purge` fail unless you set `dryRun: true` or `allowDestructive: true`. Preview first, then run:

```yaml
steps:
  - id: preview_sync
    action: rclone@v1
    with:
      command: sync
      source: /data/reports
      destination: backup:reports
      dryRun: true

  - id: run_sync
    depends: preview_sync
    action: rclone@v1
    with:
      command: sync
      source: /data/reports
      destination: backup:reports
      allowDestructive: true
```

`sync` makes the destination match the source, deleting files that exist only in the destination.

## Inputs

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `command` | Yes | | One of `copy`, `copyto`, `sync`, `move`, `moveto`, `check`, `ls`, `lsf`, `lsd`, `tree`, `size`, `about`, `mkdir`, `rmdir`, `delete`, `purge`, `cat`. |
| `source` | Yes | | Source path or `remote:path`. |
| `destination` | For two-path commands | | Destination for `copy`, `copyto`, `sync`, `move`, `moveto`, and `check`. |
| `dryRun` | No | `false` | Add `--dry-run`. |
| `allowDestructive` | No | `false` | Allow a destructive command without `dryRun`. |
| `configPath` | No | rclone default | Passed as `--config`. |
| `workdir` | No | Action workspace | Directory to run rclone in. |
| `checksum` | No | `false` | Add `--checksum`. |
| `fastList` | No | `false` | Add `--fast-list`. |
| `verbose` | No | `false` | Add `-v`. |
| `stats` | No | | Passed as `--stats`, such as `30s` or `0`. |
| `logLevel` | No | | `DEBUG`, `INFO`, `NOTICE`, or `ERROR`, passed as `--log-level`. |
| `transfers` / `checkers` | No | | Passed as `--transfers` and `--checkers`. |
| `include` / `exclude` / `filter` | No | | Lists, each item passed as `--include`, `--exclude`, or `--filter`. |
| `extraArgs` | No | | Extra rclone flags, placed after the command and before the paths. |
| `env` | No | | Map of extra environment variables, such as `RCLONE_CONFIG_*` or credentials. |
| `maxOutputBytes` | No | `1048576` | Bytes kept from stdout and from stderr, from 1024 to 10485760. |

## Outputs

| Field | Description |
| --- | --- |
| `ok` | `true` when rclone exited with 0. |
| `command` | The rclone command that ran. |
| `stdout` / `stderr` | Captured output, cut at `maxOutputBytes`. |
| `stdoutTruncated` / `stderrTruncated` | `true` when that stream was cut. |
| `durationMs` | Run time in milliseconds. |
| `exitCode` | rclone exit code, or `2` when the input is invalid. |
| `error` | Error message when the input is invalid or rclone fails. |

When rclone fails, or a destructive command lacks the opt-in, the step fails and publishes no outputs. The full result is in the log of the action's sub-run. See [Failures](/dagu-actions/execution-model#failures).

For a listing too large for outputs, run the pinned CLI in a normal step and write stdout to an [artifact](/writing-workflows/artifacts):

```yaml
tools:
  - rclone/rclone@v1.74.1

steps:
  - id: list_tree
    run: rclone lsf backup:reports --recursive
    stdout:
      artifact: rclone/reports.txt
```
