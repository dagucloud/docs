---
description: Convert, transcode, or probe media with ffmpeg@v1, the official action that runs a pinned FFmpeg or ffprobe without installing it on the host.
---

# FFmpeg (`ffmpeg@v1`)

Run a pinned FFmpeg or ffprobe to convert, transcode, or inspect media, without installing FFmpeg on the host or in worker images.

Source: [`dagucloud/ffmpeg`](https://github.com/dagucloud/ffmpeg)

## Example

```yaml
steps:
  - id: convert
    action: ffmpeg@v1
    with:
      workdir: /data/media
      args: >-
        -i input.mov -c:v libx264 -c:a aac
        "${context.paths.artifacts_dir}/output.mp4"
```

The action runs `ffmpeg -hide_banner -nostdin -n -i input.mov ...` in `/data/media`. FFmpeg's progress output appears in the sub-run's log, and the MP4 lands in the run's artifacts.

`-n` makes FFmpeg fail when the output file exists. Set `overwrite: true` to pass `-y` instead.

## Requirements

- On first use on a host, Dagu fetches the action from GitHub and downloads FFmpeg and Node.js. Later runs use the cache. The versions are listed in [Official Actions](/dagu-actions/official#available-actions).
- Input and output files must be on the host that runs the action. Use absolute paths, or set `workdir`, because the action runs in its own workspace.

## Probe a File

Set `command: ffprobe` and read the probe from the `stdout` output:

```yaml
steps:
  - id: inspect
    action: ffmpeg@v1
    with:
      command: ffprobe
      args: >-
        -v error -print_format json -show_format -show_streams
        /data/media/video.mp4

  - id: print
    depends: inspect
    env:
      - PROBE: ${steps.inspect.outputs.stdout}
    run: printf '%s\n' "$PROBE"
```

## Arguments

`args` is one string. The action splits it like a shell does, honoring single quotes, double quotes, and backslashes, but runs no shell: there is no globbing, piping, or variable expansion.

For exact argument boundaries, pass a JSON array as the string:

```yaml
args: '["-i", "input file.mov", "-c:v", "libx264", "output.mp4"]'
```

## Inputs

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `args` | Yes | | Arguments without the executable name, as one string or a JSON array string. |
| `command` | No | `ffmpeg` | `ffmpeg` or `ffprobe`. |
| `workdir` | No | Action workspace | Directory to run the command in. |
| `env` | No | `""` | Extra environment variables, as `KEY=value` lines or a JSON object string. |
| `timeoutSeconds` | No | `3600` | Timeout, from 1 to 86400 seconds. The process gets SIGTERM, then SIGKILL. |
| `overwrite` | No | `false` | `ffmpeg` only. `true` passes `-y`, `false` passes `-n`. |
| `hideBanner` | No | `true` | Pass `-hide_banner`. |
| `nostdin` | No | `true` | `ffmpeg` only. Pass `-nostdin`. |
| `maxOutputBytes` | No | `1048576` | Bytes kept from stdout and from stderr, from 1024 to 10485760. |

## Outputs

| Field | Description |
| --- | --- |
| `ok` | `true` when the command exited with 0 before the timeout. |
| `exitCode` | Exit code, or `-1` when the process ended without one. |
| `signal` | Signal name, when a signal ended the process. |
| `command` | `ffmpeg` or `ffprobe`. |
| `args` | Final argument list, including the options the action added. |
| `stdout` / `stderr` | Captured output, cut at `maxOutputBytes`. |
| `durationMs` | Run time in milliseconds. |
| `timedOut` | `true` when `timeoutSeconds` was reached. |
| `truncated` | `stdout` and `stderr` booleans, `true` when that stream was cut. |
| `error` | `name`, `message`, and `stack` when the input is invalid or the process cannot start. |

When the command fails or times out, the step fails and publishes no outputs. The full result is in the log of the action's sub-run. See [Failures](/dagu-actions/execution-model#failures).

Do not pass media through outputs. Write files to the artifacts directory, a shared mount, or object storage.
