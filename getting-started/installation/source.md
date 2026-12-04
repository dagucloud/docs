---
description: Build Dagu from source with Go, Node.js, and pnpm to run a specific commit or work on Dagu itself.
---

# Build from Source

Build the `dagu` binary from a checkout to run a specific commit or to work on Dagu itself. The build embeds the Web UI, so the result works like a release binary.

## Requirements

- [Go](https://go.dev/doc/install) 1.27.4 or later
- [Node.js](https://nodejs.org/) 20 or later and [pnpm](https://pnpm.io/installation) 10
- `git` and `make`

With [Nix](https://nixos.org/download/), `nix develop` in the repository provides these tools from its flake.

## Install

```bash
git clone https://github.com/dagucloud/dagu.git
cd dagu
make build                              # build the Web UI, then the binary
sudo install .local/bin/dagu /usr/local/bin/
```

`make build` writes the binary to `.local/bin/dagu`. Copy it to any directory on your `PATH`.

## Verify

```bash
dagu version
```

A source build prints the output of `git describe --tags` for the checkout, such as `v2.28.1-12-g490f2e5`.

## Development Targets

| Target | What it does |
| --- | --- |
| `make bin` | Build only the Go binary, with the Web UI assets already in the tree |
| `make ui` | Install frontend dependencies, build the Web UI, and copy it into the binary's assets |
| `make run` | Build the Web UI if needed, then run `dagu start-all` with debug logging |
| `make api` | Regenerate the REST API server code from `api/v1/api.yaml` |
| `make proto` | Lint the protobuf files and regenerate the gRPC code |

For a frontend change loop, run `pnpm dev` in `ui/`. It serves the UI on port 8081 and proxies API calls to a backend on port 8080, such as `dagu start-all` in another terminal.

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). The full development workflow, tests, and checks are in [CONTRIBUTING.md](https://github.com/dagucloud/dagu/blob/main/CONTRIBUTING.md).
