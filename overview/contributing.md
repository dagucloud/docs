---
title: Contributing
description: How to make a first contribution to Dagu, from claiming an issue to a merged pull request, with the build and test commands for each area.
outline: [2, 3]
---

# Contributing

Dagu accepts code, documentation, examples, bug reports, reviews, and answers to other users' questions. A first pull request can be small: change only the files the issue needs and run the narrowest check for them. You do not need to learn the whole repository or run the full test suite first.

## First Pull Request

1. Fork and clone [dagucloud/dagu](https://github.com/dagucloud/dagu). Documentation lives in a separate repository, [dagucloud/docs](https://github.com/dagucloud/docs).
2. Pick a small issue and comment on it to claim the work. If you are stuck for 20 minutes, ask on [Discord](https://discord.gg/gpahPUjGRk).
3. Make the change on a branch and run the first check for your area, listed in [Where to Start](#where-to-start).
4. Open a pull request and fill in the template.

## Where to Start

- **Documentation**: Markdown files in [dagucloud/docs](https://github.com/dagucloud/docs). Preview with `pnpm install && pnpm dev`, and check workflow examples with `pnpm validate:examples`.
- **Example DAGs**: `examples/`. Check with `dagu validate <file>`.
- **Web UI**: `ui/`. Check with `cd ui && pnpm test`.
- **An action**: `internal/runtime/builtin/<name>`. Check with `make test TEST_TARGET=./internal/runtime/builtin/<name>`.
- **REST API**: `api/v1/api.yaml` and `internal/service/frontend/api/v1`. Check with `make test TEST_TARGET=./internal/service/frontend/api/v1`.
- **CLI**: `internal/cmd`. Check with `make test TEST_TARGET=./internal/cmd`.

The repository map in [AGENTS.md](https://github.com/dagucloud/dagu/blob/main/AGENTS.md) lists what each top-level directory owns.

## Prerequisites

- **Go** 1.27.4 or newer, the version in `go.mod`, for backend changes. The UI development loop also needs Go, because it builds the server.
- **Node.js** 20 or newer and [pnpm](https://pnpm.io/installation) for UI and documentation changes.
- Documentation-only changes do not need Go.

With [Nix](https://nixos.org/download/), `nix develop` provides Go, Node.js, pnpm, `make`, and the host tools the Makefile calls, on x86-64 and Arm64 Linux and Apple silicon macOS. The Makefile installs its own Go tools and `protoc` into `.local`. Docker and Zig, used only by the image and keepalive targets, are not included.

## Build and Run

| Command | Result |
| --- | --- |
| `make bin` | Builds the binary at `.local/bin/dagu` |
| `make ui` | Builds the frontend and copies the assets into the server |
| `make build` | Runs `make ui`, then `make bin` |
| `make run-server` | Builds the binary and starts the server on port 8080 |

For UI work, run the backend and the hot-reloading frontend side by side:

```bash
make run-server
```

```bash
cd ui
pnpm install
pnpm dev
```

Open http://localhost:8081. The development server proxies API calls to the backend on port 8080.

## Testing

Run the narrowest check first. For a Go package, pass its path through `TEST_TARGET`:

```bash
make test TEST_TARGET=./path/to/changed/package
```

| Change | Check |
| --- | --- |
| Go code | `make test TEST_TARGET=...`, then `make fmt` and review its diff |
| Workflow semantics or CLI behavior | `make conformance` |
| UI | `cd ui && pnpm test && pnpm typecheck` |
| Documentation or examples | No Go tests; validate changed DAGs with `dagu validate` |

`make test` without `TEST_TARGET` runs every Go package except conformance, with the race detector. `make check` runs the format and lint checks for Linux, Windows, and macOS. CI runs both, so run them locally only when practical.

For a bug fix, add a focused regression test first and confirm it fails without the fix. Test behavior and public contracts rather than implementation details, and extend the test file that already owns the behavior.

## Generated Code

Do not edit generated files by hand. Change the source, then regenerate:

| Source | Regenerate |
| --- | --- |
| `api/v1/api.yaml` | `make api`, then `cd ui && pnpm gen:api` |
| `proto/**/*.proto` | `make proto` |
| `skills/dagu/` | `make llms`, which rewrites `llms.txt` |
| Frontend assets served by the binary | `make ui` |

Commit the generated diff together with the source change.

## Pull Requests

The pull request template asks for these sections:

- **Summary**: the problem and why it matters.
- **Changes**: one change per line, with user-visible behavior before and after.
- **Core change**: the mechanism and the few lines of code that decide it.
- **Testing**: what shows the change works. For a bug fix, the test that failed before.
- **Performance**: either "no risk" with a one-line reason, or the cost of the change. See the Performance section in [AGENTS.md](https://github.com/dagucloud/dagu/blob/main/AGENTS.md).

Write commit messages following the [Go commit message guidelines](https://go.dev/wiki/CommitMessage).

### CI and Review

- **Every push** runs the light checks the change covers: Go lint, Linux unit and integration tests, the frontend build, and the chart and image scans.
- **Heavy checks** (Windows tests, conformance, browser and desktop E2E) run when a maintainer adds the `full-ci` label, usually after review. The Windows tests also run for Go code built only for Windows, or with the `windows-ci` label.
- **Draft pull requests** run no checks. Marking one ready for review starts them.

[Maintainers](https://github.com/dagucloud/dagu/graphs/contributors) review every pull request. Reviews from other community members are welcome.

### Credit

When a maintainer builds on your pull request, patch, or idea, the commit names you in a `Co-authored-by` line, and the release notes credit you. People who shipped a feature or helped over time are listed on the [Credits](/overview/credits) page.

## Issues

Open issues from the [templates on GitHub](https://github.com/dagucloud/dagu/issues/new/choose).

- **Bug report**: Dagu version, OS, installation method, steps to reproduce with the DAG YAML (secrets removed), expected and actual behavior, and logs or error messages.
- **Feature request**: the problem, the solution you want, alternatives you considered, and the use case.

## License

By contributing to Dagu, you agree that your contributions are licensed under the **GNU General Public License v3.0 or later**, or under the **MIT License** for the files that [LICENSING.md](https://github.com/dagucloud/dagu/blob/main/LICENSING.md) lists as MIT-licensed.
