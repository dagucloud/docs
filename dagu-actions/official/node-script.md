---
description: Run a JavaScript snippet on a pinned Node.js with node-script@v1, with access to Node.js built-in modules, files, network, and environment variables.
---

# Node Script (`node-script@v1`)

Run a JavaScript snippet on a pinned Node.js and return its result as a step output. Use it when the code needs Node.js built-in modules, files, the network, or environment variables.

For pure data transforms, use the built-in [`js.run`](/step-types/js) step instead. It runs in an embedded sandbox and downloads nothing.

Source: [`dagucloud/node-script`](https://github.com/dagucloud/node-script)

## Example

```yaml
steps:
  - id: release_meta
    action: node-script@v1
    with:
      input:
        version: "1.2.3"
        services: [api, worker]
      script: |
        const os = await import("node:os")
        console.log("preparing release", input.version)
        return {
          tag: `v${input.version}`,
          serviceCount: input.services.length,
          builtOn: os.hostname(),
        }

  - id: print
    depends: release_meta
    env:
      - RESULT: ${steps.release_meta.outputs.result}
    run: echo "$RESULT"
```

`script` is the body of an async function, so `await` and `return` work at the top level. The returned value becomes the `result` output, and `print` echoes it as JSON, such as `{"tag":"v1.2.3","serviceCount":2,"builtOn":"worker-1"}`.

The script sees four variables:

| Variable | Value |
| --- | --- |
| `input` | `with.input`, or `null` when omitted |
| `params` | The whole `with:` object |
| `env` | The process environment plus `with.env` |
| `console` | `log`, `info`, `debug`, `dir`, `warn`, `error`. Lines go to the sub-run's log and to the `stdout` and `stderr` outputs. |

## Requirements

- On first use on a host, Dagu fetches the action from GitHub and downloads Node.js. Later runs use the cache. The versions are listed in [Official Actions](/dagu-actions/official#available-actions).
- The action installs no npm packages. Import Node.js built-in modules with `await import("node:fs")`.
- The script runs with the permissions, files, network, and environment of the Dagu process. Run only trusted code.

## Inputs

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `script` | Yes | | JavaScript async function body. |
| `input` | No | `null` | Any JSON value, exposed as `input`. |
| `env` | No | | Map of extra environment variables. Values must be strings. |
| `timeoutSeconds` | No | `30` | Script timeout, from 1 to 300 seconds. |

## Outputs

| Field | Description |
| --- | --- |
| `ok` | `true` when the script completed. |
| `result` | The value the script returned. `undefined` becomes `null`. |
| `stdout` | Lines written with `console.log`, `info`, `debug`, or `dir`. |
| `stderr` | Lines written with `console.warn` or `console.error`. |
| `durationMs` | Script duration in milliseconds. |
| `nodeVersion` | Node.js version, such as `v22.21.1`. |
| `error` | `name`, `message`, and `stack` when the script fails. |

When the script throws or times out, the step fails and publishes no outputs. The full result, including `error`, is in the log of the action's sub-run. See [Failures](/dagu-actions/execution-model#failures).
