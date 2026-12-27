---
description: Connect a harness.run step to a coding agent over the Agent Client Protocol, through a local adapter process or a remote WebSocket or HTTP endpoint.
---

# ACP Agents

The [Agent Client Protocol](https://agentclientprotocol.com/) (ACP) is an open protocol between clients and coding agents. Use it, for example, for an agent that runs on another host, or when a later step must continue the session of an earlier one.

With ACP, a `harness.run` step opens a session with the agent, sends the prompt, answers the agent's permission requests, and saves the reply as the step's stdout.

```mermaid
sequenceDiagram
  participant D as Dagu step
  participant A as ACP agent
  D->>A: initialize, session/new (cwd)
  D->>A: session/prompt
  A-->>D: session/update (message text becomes stdout)
  A->>D: session/request_permission
  D-->>A: allow_once or reject (acp_permission)
  A-->>D: stop reason end_turn
```

Select ACP with `protocol: acp` in a named [custom harness definition](./custom). The agent runs in one of three places:

| `transport` | Agent runs | Endpoint |
|-------------|------------|----------|
| `stdio` (default) | On the Dagu host, as a local adapter process | `binary` |
| `websocket` | On another host | `ws://` or `wss://` URL |
| `http` | On another host, behind ACP Streamable HTTP | `http://` or `https://` URL |

## Local Adapter

Install and authenticate an ACP adapter on the host that runs the step, such as `codex-acp` from `npm install -g @agentclientprotocol/codex-acp`:

```yaml
working_dir: /srv/repos/app

harnesses:
  coding-agent:
    protocol: acp
    binary: codex-acp

steps:
  - id: review
    action: harness.run
    with:
      provider: coding-agent
      prompt: Summarize the modules in this repository without modifying files.
    output: REVIEW
```

- The adapter process inherits the step's environment, working directory, and resource limits. The session's working directory is the step's.
- `binary`, `prefix_args`, `flag_style`, and `option_flags` control how the adapter starts. `with.args` passes arguments to the adapter, after the flags of `model` and `effort` that `option_flags` maps, as described in [Passing Options](./options#with-to-flag-mapping).
- The prompt travels over the protocol, so ACP definitions reject `prompt_mode`, `prompt_flag`, and `prompt_position`. `with.stdin` is appended to the prompt after a blank line.

## Permissions

ACP agents ask the client before running tools that need approval. `with.acp_permission` sets the answer:

| Value | Behavior |
|-------|----------|
| `deny` (default) | Selects the agent's reject option and fails the attempt, even if the agent then ends its turn normally |
| `allow` | Selects an offered `allow_once` option; never grants persistent approval |

With `allow`, a request that offers no `allow_once` option is still rejected and fails the attempt.

```yaml
working_dir: /srv/repos/app

harnesses:
  coding-agent:
    protocol: acp
    binary: codex-acp

steps:
  - id: fix
    action: harness.run
    with:
      provider: coding-agent
      acp_permission: allow
      prompt: Fix the failing unit test.
```

This policy answers the protocol's permission requests only. It is not a sandbox around the agent's own tools; use a remote host or the agent's own sandbox settings for isolation.

## Output

The agent's message text becomes step stdout, so it works with `output:`, `outputs:`, and [`output_schema`](./output#structured-json-output). Protocol messages, thoughts, and tool events are left out. The step succeeds only when the agent ends its turn with `end_turn`; any other stop reason, such as a refusal, fails the attempt.

## Sessions

Each attempt opens a new session, unless `with.session` names one to continue. To continue a session in a later step, declare the output `session_id` on the step that opens it:

```yaml
working_dir: /srv/repos/app

harnesses:
  coding-agent:
    protocol: acp
    binary: codex-acp

steps:
  - id: explain
    action: harness.run
    with:
      provider: coding-agent
      prompt: Read the failing test in ./internal/invoice and explain the cause.
    outputs:
      - name: session_id

  - id: fix
    action: harness.run
    with:
      provider: coding-agent
      session: ${steps.explain.outputs.session_id}
      prompt: Fix the cause you found. Do not change the tests.
```

If the agent cannot load the session, the step fails, and no `fallback` entry runs.

`with.session_config` sets options of the session before the prompt, such as its model or mode. It is a list of single-key maps, applied in order:

```yaml
working_dir: /srv/repos/app

harnesses:
  coding-agent:
    protocol: acp
    binary: codex-acp

steps:
  - id: plan
    action: harness.run
    with:
      provider: coding-agent
      session_config:
        - model: gpt-5.5
      prompt: Plan the migration of the invoice module, without changing files.
```

Option IDs and values are the agent's own. The step fails when the agent does not offer the option or the value.

## MCP Servers {#mcp-servers}

A local agent can use the tools of MCP servers through Dagu's gateway. `mcp_servers` takes the same entries as for [Claude Code](./claude#mcp-servers):

```yaml
working_dir: /srv/repos/app

harnesses:
  coding-agent:
    protocol: acp
    binary: claude-agent-acp

steps:
  - id: triage
    action: harness.run
    with:
      provider: coding-agent
      prompt: Find the cause of the newest open bug.
      mcp_servers:
        - connection: tracker
          tools: [search_issues, get_issue]
          unattended: [search_issues, get_issue]
```

- The agent must support MCP over HTTP. Otherwise the step fails with `gateway_unavailable` before the prompt is sent.
- Dagu accepts the permission requests of `claude-agent-acp` for these tools. With another adapter, [`acp_permission`](#permissions) decides.
- A turn that never calls the gateway fails the step with `gateway_unavailable`, and no fallback runs.
- The step runs on the server's host, not on a worker, in a container, or with a remote agent.

## Remote Agent

A remote definition connects to an agent that another host runs. It needs a `url` and `cwd`, the absolute working directory on the **agent host**:

```yaml
working_dir: /srv/repos/app

harnesses:
  remote-agent:
    protocol: acp
    transport: websocket          # http for an ACP Streamable HTTP endpoint
    url: wss://acp.example.com/acp
    cwd: /srv/project
    headers:
      Authorization: Bearer ${ACP_TOKEN}

steps:
  - id: review
    action: harness.run
    timeout_sec: 600
    with:
      provider: remote-agent
      prompt: Review the project without modifying files.
    output: REVIEW
```

- A remote step accepts only `provider`, `fallback`, and `acp_permission` under `with`. Any other key, `args` included, fails the step, because a remote agent takes no CLI options.
- `binary`, `prefix_args`, `flag_style`, and `option_flags` are rejected in a remote definition.
- `url`, `cwd`, `headers`, and `ca_file` accept workflow variables. A `url` or `cwd` with a variable is validated after it resolves.
- Dagu passes `cwd` to the agent as written. It never creates or translates the remote directory.
- Certificate and hostname verification always stay on. `ca_file` adds PEM roots for this connection, alongside the system roots; a relative path resolves from the step's working directory.
- Redirects are refused, and network errors omit credentials and response bodies.
- Headers sent over `ws://` or `http://` to a non-loopback host produce a warning in the step log.

Keep tokens in [secrets](/writing-workflows/secrets) rather than in the DAG file.

### WebSocket

The WebSocket transport offers the `acp.v1` subprotocol, sends `headers` with the upgrade request, and uses ping frames to keep idle connections open through proxies.

Bearer tokens stay in the `Authorization` header. Set `bearer_subprotocol: true` only for a bridge that requires the token as a `bearer.<token>` subprotocol; the token must then be a valid HTTP token, so tokens containing `/` or `=` cannot use it.

### Streamable HTTP

`transport: http` follows the experimental Streamable HTTP profile of the ACP TypeScript SDK. The endpoint must implement that profile: `initialize` returns JSON with an `Acp-Connection-Id` header, later POSTs return `202 Accepted`, and replies and agent requests arrive on server-sent event streams. Dagu keeps cookies for affinity and deletes the connection when the step ends. This is not the MCP Streamable HTTP transport.

## Fallbacks

ACP and CLI providers can share one [fallback](./retries#fallbacks) list. Text from a failed attempt never reaches the output of a later successful attempt.

```yaml
working_dir: /srv/repos/app

harnesses:
  coding-agent:
    protocol: acp
    binary: codex-acp

steps:
  - id: review
    action: harness.run
    with:
      provider: coding-agent
      prompt: Review this repository.
      fallback:
        - provider: claude
```

## DAG-Level Defaults

[DAG-level `harness:` defaults](./options#dag-level-defaults) apply to ACP steps, with two differences:

- A remote ACP step inherits only `provider` and `acp_permission`, also when a variable such as `${PROVIDER}` selects the provider.
- `acp_permission` affects only ACP steps. CLI providers never receive it as a flag, so one DAG can set it alongside CLI steps.

```yaml
working_dir: /srv/repos/app

harnesses:
  remote-agent:
    protocol: acp
    transport: http
    url: https://acp.example.com/acp
    cwd: /srv/project

harness:
  provider: claude
  model: sonnet
  acp_permission: allow

steps:
  - id: local_review
    action: harness.run
    with:
      prompt: Review the staged changes.

  - id: remote_review
    action: harness.run
    with:
      provider: remote-agent
      prompt: Review the deployment manifests.
```

`local_review` runs Claude Code with `--model sonnet`. `remote_review` gets `acp_permission: allow` but not `model`.

## Stopping and Timeouts

| Event | Behavior | Exit code |
|-------|----------|-----------|
| Stop | Sends `session/cancel` and waits for the agent to end its turn | `143`, or `128` + the signal number |
| Forced stop, including when `max_clean_up_time_sec` elapses | Sends `session/cancel`, then ends the local process tree or closes the remote connection | `137` |
| `timeout_sec` reached | Sends `session/cancel`, then interrupts the transport | `124` |

A stop skips the remaining fallback providers, even when it arrives while the agent is still starting. A remote agent must honor `session/cancel`; Dagu closes the connection but does not own the remote process.

When a local adapter crashes or exits after a failed turn, the step keeps the adapter's exit code, so [`retry_policy`](/writing-workflows/error-handling) and `continue_on` rules can match it. Recent adapter stderr is included in the error.

## Definition Fields

| Field | Applies to | Description |
|-------|------------|-------------|
| `protocol` | all | `acp` selects ACP; `cli` or omitted keeps CLI invocation |
| `transport` | ACP | `stdio` (default), `websocket`, or `http` |
| `binary` | stdio | Adapter binary name or path; required |
| `prefix_args` | stdio | Arguments placed before generated flags |
| `flag_style` | stdio | `gnu_long` or `single_dash` for generated flags |
| `option_flags` | stdio | Flag of `model` and `effort`, and of each key of the [deprecated form](./reference#options-as-keys) |
| `url` | remote | Endpoint: `ws://`/`wss://` for WebSocket, `http://`/`https://` for HTTP; required |
| `cwd` | remote | Absolute working directory on the agent host; required |
| `headers` | remote | Request headers, such as `Authorization` |
| `ca_file` | remote | Extra PEM certificate roots for this connection |
| `bearer_subprotocol` | WebSocket | Also send the bearer token as a `bearer.<token>` subprotocol; default `false` |

## Limits

- Adapters must be installed and authenticated beforehand; interactive authentication is not available.
- ACP steps cannot run in a container. A step-level `container:` fails the step; a DAG-level `container:` fails local adapters and is ignored by remote agents.
- The client does not offer filesystem or terminal callbacks to the agent.
- A dropped connection is not reconnected or replayed.
- ACP agents do not report model usage; the step records the provider under `notReported`.

Need one of these? [Request it](https://github.com/dagucloud/dagu/issues).

## Related

- [Coding Agents](./): step contract, fallbacks, and DAG-level defaults
- [Hermes Agent](./hermes): also available as an ACP agent with `hermes acp`
- [Agent Client Protocol](https://agentclientprotocol.com/)
