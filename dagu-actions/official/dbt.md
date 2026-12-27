---
description: Run dbt Core commands such as build, run, and test with dbt@v1, installing the dbt adapter per run with uv, and read run_results.json and other artifacts.
---

# dbt (`dbt@v1`)

Run a dbt Core command against a dbt project and get its exit code, logs, and artifact paths as step outputs. The action provides Python, dbt, and your adapter, so the host needs no Python setup.

Source: [`dagucloud/dbt`](https://github.com/dagucloud/dbt)

## Example

```yaml
steps:
  - id: dbt_build
    action: dbt@v1
    with:
      projectDir: /data/jaffle-shop
      profilesDir: /data/dbt-profiles
      requirements:
        - dbt-duckdb==1.10.1
      command: build
      select: ["tag:daily"]
      targetPath: ${context.paths.artifacts_dir}/dbt-target
      logPath: ${context.paths.artifacts_dir}/dbt-logs

  - id: summary
    depends: dbt_build
    env:
      - RESULTS: ${steps.dbt_build.outputs.runResultsPath}
    run: echo "run results at $RESULTS"
```

The action runs `uv run --isolated --python 3.13.9 --with dbt-duckdb==1.10.1 dbt build --project-dir ... --select tag:daily`. dbt's own output goes to the sub-run's log. Writing `targetPath` and `logPath` under the artifacts directory keeps `run_results.json` and the logs with the run.

Without `targetPath` and `logPath`, dbt writes to `dbt-target` and `dbt-logs` in the action sub-run's work directory.

## Requirements

- The dbt project, and `profiles.yml` when it is not in the default location, must exist on the host that runs the action. Use absolute paths, because the action runs in its own workspace.
- List your adapter in `requirements`, such as `dbt-duckdb==1.10.1` or `dbt-postgres==1.9.0`. The default, `dbt-core`, contains no adapter.
- On first use on a host, Dagu fetches the action from GitHub and downloads uv, a Python package manager. uv then downloads Python and the requirements from PyPI. Later runs use the caches. The versions are listed in [Official Actions](/dagu-actions/official#available-actions).

## Inputs

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `projectDir` | Yes | | Directory containing `dbt_project.yml`. |
| `command` | No | `build` | One of `build`, `clean`, `compile`, `debug`, `deps`, `docs generate`, `list`, `ls`, `parse`, `run`, `run-operation`, `seed`, `show`, `snapshot`, `source freshness`, `test`. |
| `requirements` | No | `["dbt-core"]` | Pip requirement specifiers, each passed to `uv run --with`. |
| `profilesDir` | No | | Passed as `--profiles-dir`. |
| `profile` / `target` | No | | Passed as `--profile` and `--target`. |
| `select` / `exclude` | No | | Lists, each item passed as `--select` or `--exclude`. |
| `selector` | No | | Passed as `--selector`. |
| `vars` | No | | Passed as `--vars`. An object is sent as compact JSON. |
| `threads` | No | | Passed as `--threads`. |
| `state` | No | | Passed as `--state`. |
| `targetPath` / `logPath` | No | Sub-run work directory | Passed as `--target-path` and `--log-path`. |
| `fullRefresh`, `failFast`, `warnError`, `defer`, `quiet` | No | `false` | Add `--full-refresh`, `--fail-fast`, `--warn-error`, `--defer`, or `--quiet`. |
| `args` | No | `[]` | Extra dbt arguments, appended last. |
| `env` | No | | Map of extra environment variables, such as warehouse credentials. |
| `pythonVersion` | No | `3.13.9` | Python version for uv, in `X.Y.Z` form. |
| `timeoutSeconds` | No | `3600` | dbt timeout, from 1 to 86400 seconds. |

## Outputs

| Field | Description |
| --- | --- |
| `ok` | `true` when dbt exited with code 0. |
| `exitCode` | dbt exit code. `124` on timeout, `2` when the action fails before dbt starts. |
| `command` | The full command line, as a list. |
| `stdout` / `stderr` | dbt output. |
| `durationMs` | dbt run time in milliseconds. |
| `targetPath` / `logPath` | The target and log directories used. |
| `manifestPath`, `runResultsPath`, `catalogPath`, `sourcesPath` | Set when `manifest.json`, `run_results.json`, `catalog.json`, or `sources.json` exists in `targetPath`. |
| `error` | `message` when the action fails before dbt starts. |

When dbt exits non-zero, the step fails and publishes no outputs. The full result is in the log of the action's sub-run. See [Failures](/dagu-actions/execution-model#failures).
