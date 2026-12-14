---
description: Highlights of recent Dagu releases with their dates, and where to find the full release notes for every version.
---

# Changelog

This page summarizes recent Dagu releases. The full notes for every version, with each change and its contributors, are on [GitHub Releases](https://github.com/dagucloud/dagu/releases).

Dates are the UTC dates of each release tag's commit. Patch releases are grouped under their minor version.

| Version | Released | Main changes |
| --- | --- | --- |
| [v2.29](#v2-29) | 2026-12-14 | Dagu Desktop, model connections, MCP servers in steps, service accounts |
| [v2.28](#v2-28) | 2026-11-29 | Workflow tests, node inventories, worker invites, security fixes |
| [v2.27](#v2-27) | 2026-11-16 | Backfills, schedule slots and dates, upgrades from the Web UI |
| [v2.26](#v2-26) | 2026-11-07 | DAG `restart_policy`, editor references, signed Windows binaries |
| [v2.25](#v2-25) | 2026-11-01 | Redesigned Web UI, business calendars |
| [v2.24](#v2-24) | 2026-10-27 | Watched folders, computer step replay |
| [v2.23](#v2-23) | 2026-10-26 | Model usage per step, browser write gate |
| [v2.22](#v2-22) | 2026-10-22 | ACP agents, command notifications, `allowed_hosts` check |
| [v2.21](#v2-21) | 2026-10-18 | ClickHouse step, per-run worker selection |

## v2.29

**v2.29.1** 2026-12-14, the first published v2.29 release. The v2.29.0 tag has no release.

- **[Dagu Desktop](/getting-started/installation/desktop) (beta):** an app for macOS, Windows, and Linux that runs Dagu in the background for your user, with a menu bar or tray icon, run notifications, updates, and setup of the `dagu` CLI and MCP clients.
- **[Model connections](/features/connections/models):** keep a provider API key on the server and name the connection from `chat.completion` and from Claude Code, Codex, OpenCode, and Pi `harness.run` steps. A model gateway adds the key to each request, so steps and workers never hold it. Admins can share one key across workspaces, and `ai.require_connections` makes every model step use a connection.
- **MCP servers in steps:** `mcp_servers` gives [`chat.completion`](/features/chat/tool-calling#call-mcp-tools) and [Claude Code `harness.run`](/step-types/harness/claude#mcp-servers) steps the tools of MCP servers, through an `mcp` connection or an inline entry. MCP connections can hold a [static token or headers](/features/connections/mcp-servers).
- **Connections** are on by default. Set `experimental_connections: false` to turn them off.
- **`harness.run`:** [`prompt_files`](/step-types/harness/#prompt-files) builds the prompt from Markdown files, and [`skills`](/step-types/harness/#skills) installs Agent Skills from GitHub before each attempt.
- **Access:** [service accounts](/server-admin/authentication/service-accounts), API keys that expire, DAGs published as [A2A agents](/ai/a2a-agents), and an opt-in [external authorization](/server-admin/authentication/external-authorization) hook that hands API, live-update, and MCP access decisions to an AuthZEN policy decision point.
- **Workflows:** run params must be [declared](/writing-workflows/parameters#override-at-start), `queue` can [read params](/writing-workflows/queues#queue-names-from-params), outputs can [show as links](/writing-workflows/outputs#show-a-url-as-a-link), and `dagu status --format json` prints a run as JSON.
- **Operations:** [server-wide run retention](/server-admin/operations#server-wide-retention), and a read-only Git sync server can pull on demand.
- **Distribution:** signed [apt and dnf repositories](/getting-started/installation/linux#apt-and-dnf), SBOMs and attested container images (see [Verify Releases](/server-admin/verify-releases)), and a standard image on Ubuntu 26.04 LTS.

## v2.28

**v2.28.0** 2026-11-29 · **v2.28.1** 2026-11-30. v2.28.0 includes security fixes; upgrading is recommended.

- **[Workflow tests](/writing-workflows/workflow-tests):** `dagu test` runs a DAG's test files with step mocks and assertions, with `--init`, `--update`, and a JUnit XML report. `dagu schema test` prints the test file schema.
- **[Node targeting](/writing-workflows/node-targeting):** `dagu nodes` commands and a Nodes page manage node inventories. The step field `nodes` and the DAG field `node` run work on SSH and worker nodes, one child run per node.
- **Worker enrollment:** `dagu peer init` creates a peer CA. Workers join with `dagu worker invite` or the Add worker dialog on System status, and renew their certificates automatically.
- **Workflows:** [`a2a.send` and `a2a.get_task`](/step-types/a2a) call remote agents. A root-level `outputs` field declares a run's result.
- **Web UI:** German and French, and run history for service DAGs.
- **Security:** closes run ID, remote proxy, env, and webhook gaps, authenticates coordinator peers with a shared token, and keeps archive extraction inside its destination.
- **v2.28.1:** `dagu test --init` writes `default_mock: {}`. `dagu test` and `dagu validate` select DAGs the way server discovery does. The MCP endpoint serves protocol revision `2026-07-28` without a session.

## v2.27

**v2.27.0** 2026-11-16

- **[Backfills](/writing-workflows/backfill):** plan, start, and watch backfills over a range of schedule slots from the CLI, API, MCP, or the Run menu. Slots missed while a DAG was paused or Dagu was down are recorded and offered for backfill.
- **[Schedule dates](/writing-workflows/schedule-dates):** `--scheduled-at` starts a run for a specific slot. A `dates` block resolves the dates each run loads as `${dates.NAME}`.
- **Operations:** admins can upgrade Dagu from the Web UI, and runs continue through a service restart.
- **Steps:** the [`mcp.call`](/step-types/mcp) action calls MCP tools directly, and a rerun can run only the steps that changed since an earlier run.

## v2.26

**v2.26.0** 2026-11-07

- **DAG restart policy:** DAGs can set `restart_policy`. The MCP `dagu_execute` tool can select a runtime profile.
- **Editor:** reference suggestions cover foreach, build, and step env references, and the editor warns when model output is written into a shell.
- **Windows:** binaries and the installer are signed with Azure Artifact Signing, and a Scoop manifest is published.
- **Fixes:** a step retry blocked by a failed upstream fails, and runs started with `--name` stay visible in the Web UI.

## v2.25

**v2.25.0** 2026-11-01 · **v2.25.1** 2026-11-02 · **v2.25.2** 2026-11-03 · **v2.25.3**, **v2.25.4** 2026-11-04 · **v2.25.5** to **v2.25.8** 2026-11-05

- **Web UI:** a redesigned interface, designed and built by contributor @SCcagg5.
- **[Business calendars](/writing-workflows/business-calendars):** schedules can follow business calendars, with an API, a page to browse and edit them, Git sync, and a preview of each DAG's next runs.
- **Operations:** server secrets can be read from files (`password_file`, `secret_file`, `token_file`). Nix support. `defaults.max_concurrent` limits fan-out steps.
- **Patches:** v2.25.1 through v2.25.8 are mostly fixes for the redesigned Web UI. v2.25.3 also lets `xlsx` write set a number format per column and adds `tls_cert_sha256` for pinning a mail server certificate.

## v2.24

**v2.24.0** 2026-10-27

- **[Watched folders](/writing-workflows/watched-folders):** each file that arrives in a watched folder starts a run.
- **Computer steps:** replay clicks elements as the recorded act made them, works in macOS sheets and combo boxes, and never operates windows with a protected title.
- **Model steps:** a model step can read files with its prompt.

## v2.23

**v2.23.0** 2026-10-26

- **Model usage:** each step keeps its model usage, including cached tokens, reasoning, and cost, and a run's details show it. Decision steps, coding agents, sub-runs, and foreach bodies count toward their step.
- **Browser steps:** writes are rehearsed behind a write gate, approved writes are recorded and the rest blocked, and the step asks before commit operations.

## v2.22

**v2.22.0** 2026-10-22 · **v2.22.1**, **v2.22.2** 2026-10-23 · **v2.22.3** 2026-10-25 · **v2.22.4** 2026-10-26

- **Upgrade note:** requests that need no login (`auth.mode: none` and `POST /api/v1/auth/setup`) return HTTP 400 for an unrecognized `Host`. Add public or custom domains to `allowed_hosts` or `DAGU_ALLOWED_HOSTS`.
- **Security:** built with Go 1.27.3, which refuses TLS chains through eight compromised eMudhra intermediate CAs.
- **Agents:** `harness.run` talks to ACP agents over stdio, WebSocket, or Streamable HTTP.
- **Notifications:** a command channel runs a local shell command when a rule matches.
- **`wait.until`:** accepts `HH:MM[:SS]` clock times with `offset`, `timezone`, and `if_past`.
- **Dagu Console:** an `errors` report level sends failed steps' error messages. With `cloud.remote_access` on, AI apps connected to Dagu Cloud can call a self-hosted server's MCP endpoint.

## v2.21

**v2.21.0** 2026-10-18

- **ClickHouse:** a `clickhouse.query` step over the HTTP interface.
- **Distributed execution:** a per-run worker selector on start and enqueue. The coordinator holds a dispatch until a matching worker registers, up to `coordinator.worker_wait_timeout` (default 2m).
- **Shared volumes:** a scheduler on NFS, EFS, or CephFS picks up DAG changes made on another host within seconds.
- **Security:** credential settings such as `DAGU_ENCRYPTION_KEY` no longer reach step environments. A DAG that needs one requests it through `secrets` with `provider: env`.
- **CLI:** `dagu dry --format json`. `dagu server` and `dagu start-all` exit when the Web UI port is taken or the TLS certificate cannot be loaded.

## Older Releases

Releases before v2.21 are listed on [GitHub Releases](https://github.com/dagucloud/dagu/releases).

## Related

- [Upgrades](/server-admin/upgrades)
- [Support Policy](/server-admin/support-policy)
- [Verify Releases](/server-admin/verify-releases)
