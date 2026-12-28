---
description: Official actions are versioned action packages in the dagucloud GitHub organization for scripts, dbt, DuckDB, FFmpeg, the GitHub CLI, and rclone.
---

# Official Actions

Official actions are [action packages](/dagu-actions/execution-model) maintained in the public [`dagucloud`](https://github.com/dagucloud) GitHub organization. Call one with `name@version`, and Dagu fetches `github.com/dagucloud/<name>` at that version.

```yaml
steps:
  - id: count_rows
    action: duckdb@v1
    with:
      query: SELECT 42 AS answer;
```

Each action brings its own pinned runtime, so the host needs no Node.js, Python, DuckDB, FFmpeg, gh, or rclone installed.

## Available Actions

| Action | Use it to | Runtime it installs |
| --- | --- | --- |
| [`node-script@v1`](/dagu-actions/official/node-script) | Run JavaScript that needs Node.js built-in modules, files, network, or environment variables | Node.js v22.21.1 |
| [`python-script@v1`](/dagu-actions/official/python-script) | Run Python with PyPI packages | uv 0.11.14, Python 3.13.9 |
| [`dbt@v1`](/dagu-actions/official/dbt) | Run dbt Core commands with your adapter | uv 0.11.14, Python 3.13.9, dbt from PyPI |
| [`duckdb@v1`](/dagu-actions/official/duckdb) | Run analytical SQL over CSV, Parquet, or DuckDB files | DuckDB CLI v1.5.2 |
| [`ffmpeg@v1`](/dagu-actions/official/ffmpeg) | Convert, transcode, or probe media | FFmpeg 8.1, Node.js v22.21.1 |
| [`github-cli@v1`](/dagu-actions/official/github-cli) | Automate repositories, pull requests, releases, and the GitHub API | gh v2.92.0, Node.js v22.21.1 |
| [`rclone@v1`](/dagu-actions/official/rclone) | Copy, sync, or check files across storage backends | rclone v1.74.1, Node.js v22.21.1 |

For data transforms that need no modules, files, or network, use the built-in [`js.run`](/step-types/js) step. It runs in an embedded sandbox and downloads nothing.

## Versions

`@v1` follows the `v1` tag of the repository, so a run picks up a moved tag at its next start. To freeze an action, replace the tag with a full 40-character commit SHA, such as `duckdb@<sha>`. See [Name an Action and Its Version](/dagu-actions/execution-model#references).

## How Official Actions Run {#what-to-expect}

- **First run on a host is slower.** Dagu clones the action from GitHub and downloads its runtime through the [managed tools](/writing-workflows/tools) runtime. Later runs use the caches, and a cached version keeps working when GitHub is unreachable. See [Offline Runs](/dagu-actions/execution-model#offline-runs).
- **The runtime belongs to the action.** Your workflow's `tools` are not passed to it, and it does not change your `PATH`.
- **Outputs appear only on success.** A failed action fails the step and publishes no outputs. The error is in the log of the child run, listed under **Sub-runs** in the step details. See [Failures](/dagu-actions/execution-model#failures).
- **Actions are not sandboxes.** An action runs with the same permissions, files, network, and environment as any step on that host.

Each repository is public. Report problems and send improvements there.
