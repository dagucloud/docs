---
description: Name a connection in mcp.call, http.request, and chat.completion steps. Covers admission checks, the reconnect_required, insufficient_scope, rate_limited, and confirmation_required errors, and quotas.
---

# Use Connections in Steps

A step names a connection in place of an `Authorization` header. For each request, Dagu hands the step a live token and sends it only where the connection allows:

```mermaid
sequenceDiagram
    participant S as Step
    participant D as Dagu
    participant P as Token endpoint
    participant A as Bound host
    S->>D: connection: work-api
    opt token expires soon
        D->>P: refresh
    end
    D->>A: request with the token, HTTPS only
    opt server answers 401
        D->>P: refresh once
        D->>A: request again
    end
    A-->>S: response
```

- **Fresh enough.** The token stays valid for at least 5 minutes, or half its lifetime when the provider issues tokens that live under 10 minutes. A token without an expiry always serves.
- **Sent only to bound hosts**, over HTTPS.
- **Refreshed once on a 401**, never on a 403. A token obtained less than a minute ago is sent again instead, since a refresh would not fix what the server refused.
- **Masked** in the step's logs, run status, and outputs.

The run page shows the connection and account each step used.

These places take a connection:

| Where | Field | Connection |
| --- | --- | --- |
| [`mcp.call`](#mcp-call) | `with.connection` | `mcp` that signs in, not a [static](/features/connections/mcp-servers#static-token-or-headers) one, or another with a `url` on its bound hosts |
| [`http.request`](#http-request) | `with.connection` | `oauth2`, with a `url` on its bound hosts. Not `mcp`, whose token is only for its MCP server: the editor warns, and the step fails |
| [Mail](/features/connections/mail) | `mail_accounts.<address>.connection` and `smtp.connection` | `oauth2`, with the mail servers on its bound hosts |
| [Token export](/features/connections/oauth2#token-export) | `secrets` with `provider: connection` | `oauth2`, or `mcp` that signs in, when an admin allows export. Not `model` or a static `mcp` |
| [`chat.completion`](/features/connections/models#use-in-chat-completion) | `with.connection`, a `model` entry's `connection`, and `llm.connection` | `model` |
| [`harness.run`](/step-types/harness/connections) | `with.connection` and a `fallback` entry's `connection` | `model`, on a CLI with protocols in the [support table](/step-types/harness/#cli-support) |
| [`mcp_servers`](/features/chat/tool-calling#call-mcp-tools) | An entry's name, or its `connection` | `mcp`, signed in or [static](/features/connections/mcp-servers#static-token-or-headers) |

A model connection's key and a static `mcp` connection's values never reach the step. A gateway adds them to each request: the [model gateway](/features/connections/models#the-model-gateway), or the MCP gateway of [`mcp_servers`](/features/chat/tool-calling#call-mcp-tools). No other consumer takes such a connection.

Mail sends the token over IMAP and SMTP with TLS, and checks its connection when it signs in, not before the run; see [Use Connections for Mail](/features/connections/mail#checks-at-use).

A connection name is a literal. `connection: ${CONN}` fails validation, since Dagu checks connections before the run starts and reads no connection record while it validates. The DAG editor completes the names and warns on problems; see [Author DAGs With Connections](/features/connections/authoring).

## mcp.call

With an `mcp` connection, `connection` replaces `url` and the `Authorization` header. The step calls the connection's own MCP server:

```yaml
labels:
  - workspace=ops

steps:
  - id: open_issues
    action: mcp.call
    with:
      connection: tracker
      tool: list_issues
      arguments: { state: open }
    output: ISSUES

  - id: report
    depends: open_issues
    run: echo "${ISSUES.content[0].text}"
```

With an `oauth2` connection, set `url` to an MCP server on one of its bound hosts:

```yaml
steps:
  - id: search
    action: mcp.call
    with:
      connection: work-api
      url: https://api.example.com/mcp
      tool: search
      arguments: { query: dagu }
```

- `url`, when set, must be HTTPS on the connection's bound hosts. An `mcp` connection's only bound host is its server's host.
- `server` names a service of a provider with presets. The generic providers have none: a run that sets `server` beside an `mcp` or `oauth2` connection fails before its first step.
- `headers` may still set other headers, but not `Authorization`.
- A 401 reports the token once, takes the token Dagu returns, refreshed only if the refused token was still the stored one and is over a minute old, and sends the request again. A second 401 fails with kind `auth`.
- Redirects are never followed.

The output and the other fields are those of [MCP Call](/step-types/mcp).

## http.request

With `connection`, the request carries the connection's token as `Authorization: Bearer <token>`:

```yaml
labels:
  - workspace=ops

steps:
  - id: me
    action: http.request
    with:
      connection: work-api
      method: GET
      url: https://api.example.com/v1/me
      format: json
    output: ME
```

- The token goes only over HTTPS to one of the connection's bound hosts.
- A literal `url` off the bound hosts, or not HTTPS, fails the run before its first step. A `url` built from a reference is checked when the step sends it, and fails the step before any request.
- A redirect is followed only to HTTPS on the same host and port. Any other redirect fails the request, and its target receives no token.
- A 401 to the stored token refreshes it once, unless it is under a minute old, and sends the request again. A 401 to that request is the step's response. A 401 after a redirect is not resent, since the server may have acted on the first request.
- An `mcp` connection fails the step before any request: `with.connection cannot use an mcp connection; its token is only for its MCP server, which mcp.call calls`.
- `connection` cannot be combined with `debug: true`, `skip_tls_verify: true`, an `Authorization` or `Host` header, or a `command` or `args`. Validation fails.

The other fields are those of [HTTP](/step-types/http).

## Checks Before the Run

Before its first step, and before its secrets resolve, a run checks every connection its DAG names, except a connection that only mail accounts or `smtp` name:

- The name resolves in the run's workspace.
- A `server` is one of the connection's services. An `mcp` connection takes none.
- A literal `http.request` URL is HTTPS and on the connection's bound hosts.
- A model connection serves a protocol of each step that names it, or the check fails with `protocol_mismatch`. See [Which Protocol a Step Uses](/features/connections/models#which-protocol-a-step-uses).
- An `mcp_servers` entry that names a connection names an `mcp` one. An inline entry names none.

A failed check fails the run before its first step, naming the connection. The run reports every failed check together.

These checks read no tokens, so a `pending` or `needs_reconnect` connection passes them. Each step that uses it then fails. Steps that depend on that step do not run and are marked `aborted`. Steps that do not depend on it keep running. A `provider: connection` secret is the exception: secrets resolve once, before the first step, so such a connection fails the whole run.

## Errors

| Error | Cause | Fix |
| --- | --- | --- |
| `reconnect_required` | The connection is `pending` or `needs_reconnect`, or its app is `invalid`. The step fails without calling the provider | Reconnect the connection. For an `invalid` app, an admin fixes the app's client ID or secret |
| `insufficient_scope` | The server answered 403 with an `insufficient_scope` challenge. No refresh is tried | Add the missing scope to the connection, then reconnect |
| `rate_limited` | The server answered HTTP 429 | Wait, or lower the request rate. See [Rate Limits and Quotas](#rate-limits-and-quotas) |
| `confirmation_required` | The MCP server asked a person to confirm the action | See [Confirmation Requests](#confirmation-requests) |

In `mcp.call`, `rate_limited` and `confirmation_required` are error kinds. `reconnect_required` and `insufficient_scope` are the `detail` of an `auth` error, which also carries the connection's name and, for `insufficient_scope`, the missing `scope`:

```json
{"error": {"kind": "auth", "message": "...", "connection": "tracker", "detail": "insufficient_scope", "scope": "issues:write"}}
```

A `rate_limited` error carries the provider's message and, when the server sent one, `retry_after` as sent. Every `mcp.call` reports HTTP 429 as `rate_limited`, with or without a connection. A DAG that matched `transport` to catch rate limits must also match `rate_limited`.

In `http.request`, a connection that needs reconnecting fails the step before any request, with an error that names the connection. A 403 or 429 is the server's response: the step fails unless `status_exit_codes` maps the status.

A transient refresh failure, such as the provider's token endpoint returning HTTP 503, fails the call with the provider's error. The connection keeps its status, and the step's `retry_policy` applies.

## Confirmation Requests

An MCP server may ask a person to confirm a sensitive action, such as sending a message or sharing a file, through MCP form elicitation. An MCP client that uses a connection advertises that it can show such forms. Dagu never accepts one on its own: only a person accepts one.

`mcp.call` has no person to ask. It declines the request at once and fails with kind `confirmation_required`. To let the action through:

- **Approve it once with [Try it](/features/connections/authoring#try-it-and-copy-as-step)** on the connection page, or with `dagu connection call` on a terminal. Both show the server's form and send your answer. When the form offers to remember the approval, save it, so later calls pass.
- **Ask the MCP server's admin** to change its confirmation rules.
- **Call the provider's REST API** with `http.request` and an `oauth2` connection, when the provider offers one. Confirmation requests belong to the MCP server.

Try it and `dagu connection call` call the tool anew. They do not resume the failed step, so check that call's result before you retry the run, or the action may happen twice.

## Rate Limits and Quotas

Providers limit requests per client or project, and often per account too. These docs state no provider's numbers: they differ per provider and change. Dagu reports the provider's errors as they come, and HTTP 429 as [`rate_limited`](#errors). Check your provider's quota page and usage dashboard.

To estimate usage:

- A DAG that calls one tool every minute makes about 1,440 requests a day. Each `foreach` item and each retry is another request.
- Listing an MCP server's tools costs one request per connection per 10 minutes on each host, and only while something reads the tool list.
- Token refreshes go to the provider's token endpoint, about once per token lifetime per connection on a host, however many runs use it.

To cap concurrent use of one account, put the DAGs that use the connection in a [queue](/writing-workflows/queues) whose `max_concurrency` limits how many run at once. A per-account limit can be reached by many runs at once even within a daily quota.

```yaml
queue: tracker-api

steps:
  - id: open_issues
    action: mcp.call
    with:
      connection: tracker
      tool: list_issues
    retry_policy:
      limit: 3
      interval_sec: 60
```

Define the queue in `config.yaml`, as [Queue Configuration](/server-admin/queues) shows. A `retry_policy` on `mcp.call` runs the tool again, so set one only for tools that are safe to call twice.
