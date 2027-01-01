---
description: Highlights of recent Dagu releases with their dates, and where to find the full release notes for every version.
---

# Changelog

This page summarizes recent Dagu releases. The full notes for every version, with each change and its contributors, are on [GitHub Releases](https://github.com/dagucloud/dagu/releases).

Dates are the UTC dates of each release tag's commit. Patch releases are grouped under their minor version.

| Version | Released | Main changes |
| --- | --- | --- |
| [v2.32](#v2-32) | 2026-12-26 | Sandboxed steps, workload identity, chat with coding agents, acting on a running run |
| [v2.31](#v2-31) | 2026-12-20 | `fail_on`, chat steps, MCP diagnosis and upgrades, ACP sessions |
| [v2.30](#v2-30) | 2026-12-16 | ssh-agent sign-in, child DAG mocks in tests, Oh My Pi |
| [v2.29](#v2-29) | 2026-12-14 | Dagu Desktop, model connections, MCP servers in steps, service accounts |
| [v2.28](#v2-28) | 2026-11-29 | Workflow tests, node inventories, worker invites, security fixes |
| [v2.27](#v2-27) | 2026-11-16 | Backfills, schedule slots and dates, upgrades from the UI |
| [v2.26](#v2-26) | 2026-11-07 | DAG `restart_policy`, editor references, signed Windows binaries |
| [v2.25](#v2-25) | 2026-11-01 | Redesigned UI, business calendars |
| [v2.24](#v2-24) | 2026-10-27 | Watched folders, computer step replay |
| [v2.23](#v2-23) | 2026-10-26 | Model usage per step, browser write gate |
| [v2.22](#v2-22) | 2026-10-22 | ACP agents, command notifications, `allowed_hosts` check |
| [v2.21](#v2-21) | 2026-10-18 | ClickHouse step, per-run worker selection |

## v2.32

**v2.32.0** 2026-12-26

- **[Sandboxed steps](/writing-workflows/sandbox/) (beta):** with `sandbox`, a command or a coding agent runs apart from the host, with gVisor on Linux and a virtual machine on a Mac with Apple silicon. [`network`](/writing-workflows/sandbox/network) limits where it connects, [`cpus`, `memory`, and `disk`](/writing-workflows/sandbox/resources) limit what it takes, and the [**Sandboxes** page](/writing-workflows/sandbox/manage) lists sandboxes and opens a terminal in one.
- **[Workload identity](/features/identity/) (beta):** with `identity`, a DAG signs in to AWS, Google Cloud, Azure, Vault, or another service that accepts OIDC tokens, without a stored key. The server must be connected to Dagu Cloud.
- **[Chat with coding agents](/writing-workflows/chat-steps#let-the-agent-ask):** `chat: true` on a `harness.run` step lets a person talk with Claude Code in the run. With `ask_user`, the agent asks only when it needs an answer, and with [`conversation`](/writing-workflows/chat-steps#continue-a-conversation-across-steps), a later step continues where an earlier one stopped.
- **Running runs:** while other branches still run, you can [retry a failed step](/web-ui/fix-a-failed-run#retry-step), decide a waiting one, or [hold](/web-ui/hold-a-step) one that has not started. A step that you finished by hand can be [marked as done](/web-ui/fix-a-failed-run#set-status) with its outputs.
- **Coding agents:** the log of a Claude Code or Codex step [shows its messages and tool calls](/step-types/harness/#live) as they happen.
- **[Computer steps](/step-types/computer):** `computer.run` and `computer.extract` work on Linux X11 desktops.
- **[Backfill](/writing-workflows/backfill#in-the-web-ui):** the workflow list marks DAGs that missed scheduled runs, and backfills several at once.
- **[MCP tools](/mcp/tools):** `dagu_sync` [publishes, pulls, and discards](/mcp/tools#dagu-sync) Git Sync changes. Clients can also [chat with agents](/mcp/tools#chat-steps), [hold steps](/mcp/tools#step-control), and [manage sandboxes](/mcp/tools#sandboxes).
- **Connections:** [SSH steps](/step-types/ssh#connect-to-a-vm-over-vsock) reach virtual machines over vsock, and an [A2A agent](/ai/a2a/tasks#reply-with-plain-text) can reply in plain text.

Before you upgrade:

- A DAG whose `depends` entries form a cycle is refused when it loads.
- A model step whose API key variable is not set fails before it calls the provider.
- Over the [tunnel](/server-admin/tunnel#limit-access), the terminal of the host needs `tunnel.allow_terminal: true`, and `tunnel.rate_limiting` needs the built-in sign-in.
- A proxy on another host in [`trusted_proxies`](/server-admin/server#ip-access-allowlist) must set or append `X-Forwarded-For`, so that the limit on failed sign-ins counts each client.
- In state steps, `with.namespace` is now `with.store`. The old name still works, with a warning.

## v2.31

**v2.31.0**, **v2.31.1** 2026-12-20

- **`fail_on` (v2.31.1):** fails a step whose command succeeded, on exit code 0 or on a line of its stdout or stderr that matches a pattern, so `retry_policy`, `continue_on`, and `handler_on.failure` apply.
- **[Chat steps](/writing-workflows/chat-steps) (v2.31.1):** with `chat: true`, a `chat.completion` step waits for a person after each reply. The REST API can send messages and end the chat.
- **[MCP tools](/mcp/tools):** `dagu_watch` waits for a run or a DAG to change, and `diagnose` finds the failures across a run and its child runs. A retry can target a step in a child run, and `dryRun` previews it. In v2.31.1, admins can [upgrade the server](/mcp/tools#upgrading-dagu).
- **Coding agents:** `harness.run` passes [CLI options in `args`](/step-types/harness/options#with-to-flag-mapping). `harness.run` and `agent.run` can continue and configure an [ACP session](/step-types/harness/acp#sessions), and local ACP agents accept `mcp_servers`.
- **A2A agents:** a run reads a stable key of its authenticated conversation as `${context.a2a.context_key}`, and `stream_progress: true` [streams](/ai/a2a/tasks#stream-a-task) ACP tool progress to clients.
- **Access:** the server configuration can [declare service accounts](/server-admin/authentication/service-accounts#declare-accounts-in-the-configuration) and their API keys. A server without a license can [manage admin users](/server-admin/authentication/user-management).
- **Workflows:** lifecycle handlers get the names of failed steps in [`DAG_FAILED_STEPS`](/writing-workflows/lifecycle-handlers), and the REST API returns [model usage](/step-types/llm/reference#model-usage) for runs and steps.
- **UI and Dagu Desktop:** runtime profiles have [**Copy profile**](/web-ui/profiles), a dismissed backfill notice is hidden for every user, and Dagu Desktop notifies you when an update is ready.

## v2.30

**v2.30.1** 2026-12-16, the first published v2.30 release. The v2.30.0 tag has no release.

- **ssh-agent keys:** [SSH steps](/step-types/ssh#keys-in-ssh-agent), [`git.checkout`](/step-types/git#authenticate), and [Git Sync](/server-admin/git-sync) can sign in with a key that ssh-agent holds, when the key setting points to its `.pub` file. An SSH connection without a key or password tries the default keys in `~/.ssh`, then those in ssh-agent.
- **[Workflow tests](/writing-workflows/workflow-tests):** the `children` key mocks or runs the steps of a child DAG that a real step starts, and the report lists steps and handlers that no case reaches or asserts.
- **Coding agents:** `harness.run` and `agent.run` can run the Oh My Pi CLI (`omp`).
- **A2A agents:** a run reads the message's `contextId` as `${context.a2a.context_id}` and `DAGU_A2A_CONTEXT_ID`.
- **UI:** one dialog creates an API key and shows how to [connect an AI agent](/mcp/quickstart#connect-from-the-ui) over MCP.
- **Dagu Desktop:** **Settings** switches between your shell's Dagu profile and a [separate one](/getting-started/installation/desktop#where-data-lives), and a run notification can mute its workflow or workspace.

## v2.29

**v2.29.1** 2026-12-14, the first published v2.29 release. The v2.29.0 tag has no release.

- **[Dagu Desktop](/getting-started/installation/desktop):** an app for macOS, Windows, and Linux that runs Dagu in the background for your user, with a menu bar or tray icon, run notifications, updates, and setup of the `dagu` CLI and MCP clients.
- **[Model connections](/features/connections/models):** keep a provider API key on the server and name the connection from `chat.completion` and from Claude Code, Codex, OpenCode, and Pi `harness.run` steps. A model gateway adds the key to each request, so steps and workers never hold it. Admins can share one key across workspaces, and `ai.require_connections` makes every model step use a connection.
- **MCP servers in steps:** `mcp_servers` gives [`chat.completion`](/features/chat/tool-calling#call-mcp-tools) and [Claude Code `harness.run`](/step-types/harness/claude#mcp-servers) steps the tools of MCP servers, through an `mcp` connection or an inline entry. MCP connections can hold a [static token or headers](/features/connections/mcp-servers).
- **Connections** are on by default. Set `experimental_connections: false` to turn them off.
- **`harness.run`:** [`prompt_files`](/step-types/harness/options#prompt-files) builds the prompt from Markdown files, and [`skills`](/step-types/harness/skills) installs Agent Skills from GitHub before each attempt.
- **Access:** [service accounts](/server-admin/authentication/service-accounts), API keys that expire, DAGs published as [A2A agents](/ai/a2a/), and an opt-in [external authorization](/server-admin/authentication/external-authorization) hook that hands API, live-update, and MCP access decisions to an AuthZEN policy decision point.
- **Workflows:** run params must be [declared](/writing-workflows/parameters#override-at-start), `queue` can [read params](/writing-workflows/queues#queue-names-from-params), outputs can [show as links](/writing-workflows/outputs#show-a-url-as-a-link), and `dagu status --format json` prints a run as JSON.
- **Operations:** [server-wide run retention](/server-admin/delete-old-runs#server-wide-retention), and a read-only Git sync server can pull on demand.
- **Distribution:** signed [apt and dnf repositories](/getting-started/installation/linux#apt-and-dnf), SBOMs and attested container images (see [Verify Releases](/server-admin/verify-releases)), and a standard image on Ubuntu 26.04 LTS.

## v2.28

**v2.28.0** 2026-11-29 · **v2.28.1** 2026-11-30. v2.28.0 includes security fixes; upgrading is recommended.

- **[Workflow tests](/writing-workflows/workflow-tests):** `dagu test` runs a DAG's test files with step mocks and assertions, with `--init`, `--update`, and a JUnit XML report. `dagu schema test` prints the test file schema.
- **[Node targeting](/writing-workflows/node-targeting):** `dagu nodes` commands and a Nodes page manage node inventories. The step field `nodes` and the DAG field `node` run work on SSH and worker nodes, one child run per node.
- **Worker enrollment:** `dagu peer init` creates a peer CA. Workers join with `dagu worker invite` or the Add worker dialog on System status, and renew their certificates automatically.
- **Workflows:** [`a2a.send` and `a2a.get_task`](/step-types/a2a) call remote agents. A root-level `outputs` field declares a run's result.
- **UI:** German and French, and run history for service DAGs.
- **Security:** closes run ID, remote proxy, env, and webhook gaps, authenticates coordinator peers with a shared token, and keeps archive extraction inside its destination.
- **v2.28.1:** `dagu test --init` writes `default_mock: {}`. `dagu test` and `dagu validate` select DAGs the way server discovery does. The MCP endpoint serves protocol revision `2026-07-28` without a session.

## v2.27

**v2.27.0** 2026-11-16

- **[Backfills](/writing-workflows/backfill):** plan, start, and watch backfills over a range of schedule slots from the CLI, API, MCP, or the Run menu. Slots missed while a DAG was paused or Dagu was down are recorded and offered for backfill.
- **[Schedule dates](/writing-workflows/schedule-dates):** `--scheduled-at` starts a run for a specific slot. A `dates` block resolves the dates each run loads as `${dates.NAME}`.
- **Operations:** admins can upgrade Dagu from the UI, and runs continue through a service restart.
- **Steps:** the [`mcp.call`](/step-types/mcp) action calls MCP tools directly, and a rerun can run only the steps that changed since an earlier run.

## v2.26

**v2.26.0** 2026-11-07

- **DAG restart policy:** DAGs can set `restart_policy`. The MCP `dagu_execute` tool can select a runtime profile.
- **Editor:** reference suggestions cover foreach, build, and step env references, and the editor warns when model output is written into a shell.
- **Windows:** binaries and the installer are signed with Azure Artifact Signing, and a Scoop manifest is published.
- **Fixes:** a step retry blocked by a failed upstream fails, and runs started with `--name` stay visible in the UI.

## v2.25

**v2.25.0** 2026-11-01 · **v2.25.1** 2026-11-02 · **v2.25.2** 2026-11-03 · **v2.25.3**, **v2.25.4** 2026-11-04 · **v2.25.5** to **v2.25.8** 2026-11-05

- **UI:** a redesigned interface, designed and built by contributor @SCcagg5.
- **[Business calendars](/writing-workflows/business-calendars):** schedules can follow business calendars, with an API, a page to browse and edit them, Git sync, and a preview of each DAG's next runs.
- **Operations:** server secrets can be read from files (`password_file`, `secret_file`, `token_file`). Nix support. `defaults.max_concurrent` limits fan-out steps.
- **Patches:** v2.25.1 through v2.25.8 are mostly fixes for the redesigned UI. v2.25.3 also lets `xlsx` write set a number format per column and adds `tls_cert_sha256` for pinning a mail server certificate.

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
- **CLI:** `dagu dry --format json`. `dagu server` and `dagu start-all` exit when the UI port is taken or the TLS certificate cannot be loaded.

## Older Releases

Releases before v2.21 are listed on [GitHub Releases](https://github.com/dagucloud/dagu/releases).

## Related

- [Upgrades](/server-admin/upgrades)
- [Support Policy](/server-admin/support-policy)
- [Verify Releases](/server-admin/verify-releases)
