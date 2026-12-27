---
description: Run a Python snippet with python-script@v1 on a pinned Python, installing PyPI requirements per run with uv, and return its result as a step output.
---

# Python Script (`python-script@v1`)

Run a Python snippet on a pinned Python, with optional PyPI packages, and return its result as a step output. Use it when the code needs packages, files, the network, or environment variables.

For pure data transforms, use the built-in [`js.run`](/step-types/js) step instead. It runs in an embedded sandbox and downloads nothing.

Source: [`dagucloud/python-script`](https://github.com/dagucloud/python-script)

## Example

```yaml
steps:
  - id: check_version
    action: python-script@v1
    with:
      input:
        version: "2.3.4"
        services: [api, worker, scheduler]
      requirements:
        - packaging==25.0
      script: |
        from packaging.version import Version

        version = Version(input["version"])
        print("checking", version)
        return {"major": version.major, "serviceCount": len(input["services"])}

  - id: print
    depends: check_version
    env:
      - RESULT: ${steps.check_version.outputs.result}
    run: echo "$RESULT"
```

`script` is the body of an async function, so `await` and `return` work at the top level. The returned value becomes the `result` output, and `print` echoes `{"major":2,"serviceCount":3}`.

The script sees three variables:

| Variable | Value |
| --- | --- |
| `input` | `with.input`, or `None` when omitted |
| `params` | The whole `with:` object, as a dict |
| `env` | The process environment plus `with.env`, as a dict |

Text the script prints goes to the sub-run's log and to the `stdout` and `stderr` outputs.

## Requirements

- On first use on a host, Dagu fetches the action from GitHub and downloads uv, a Python package manager. uv then downloads Python, in the version that `pythonVersion` selects, and your `requirements` from PyPI. Later runs use the caches. The versions are listed in [Official Actions](/dagu-actions/official#available-actions).
- The script runs with the permissions, files, network, and environment of the Dagu process. Run only trusted code.

## Inputs

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `script` | Yes | | Python async function body. |
| `input` | No | `None` | Any JSON value, exposed as `input`. |
| `requirements` | No | `[]` | Pip requirement specifiers, each passed to `uv run --with`. Pin versions for repeatable runs. |
| `env` | No | | Map of extra environment variables. Values must be strings. |
| `timeoutSeconds` | No | `30` | Script timeout, from 1 to 300 seconds. |
| `pythonVersion` | No | `3.13.9` | Exact Python version for uv, in `X.Y.Z` form. |

## Outputs

| Field | Description |
| --- | --- |
| `ok` | `true` when the script completed. |
| `result` | The value the script returned. |
| `stdout` | Text the script wrote to stdout. |
| `stderr` | Text the script wrote to stderr. |
| `durationMs` | Run duration in milliseconds, including package setup. |
| `pythonVersion` | Python version used. |
| `error` | `name`, `message`, and `stack` when the script fails. |

When the script raises, exits non-zero, or times out, the step fails and publishes no outputs. The full result, including `error`, is in the log of the action's sub-run. See [Failures](/dagu-actions/execution-model#failures).
