---
description: Install the Dagu binary through the @dagucloud/dagu npm package on macOS, Linux, or Windows, for machines and CI jobs that already use Node.js.
---

# Install with npm

The `@dagucloud/dagu` package installs the Dagu binary for your platform and puts `dagu` on your `PATH`. Use it where Node.js is already set up, such as a CI job. It installs the binary only, with no background service.

## Requirements

- Node.js 14 or later and npm
- One of these platforms: macOS (arm64, x64), Linux (x64, arm64, armv6, armv7, ia32, ppc64, s390x), or Windows (x64, arm64, ia32)

## Install

```bash
npm install -g --ignore-scripts=false @dagucloud/dagu
```

npm installs the binary from a platform package, such as `@dagucloud/dagu-linux-x64`, as an optional dependency. If that package is missing, the package's `postinstall` script downloads it from the npm registry instead. `--ignore-scripts=false` keeps that script enabled when your npm config sets `ignore-scripts=true`.

## Verify

```bash
dagu version
```

```text
2.28.1
```

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). To remove the package, run `npm uninstall -g @dagucloud/dagu`.
