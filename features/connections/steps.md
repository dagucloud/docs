---
description: Name a connection in mcp.call, http.request, and chat.completion steps. Covers admission checks, the reconnect_required, insufficient_scope, rate_limited, and confirmation_required errors, and quotas.
---

# Use Connections in Steps

Name a [connection](/features/connections/) in a step, and Dagu signs in for the step. The DAG holds no token or key:

```yaml
steps:
  - id: me
    action: http.request
    with:
      connection: work-api
      method: GET
      url: https://api.example.com/v1/me
```

The run page shows the connection and the account that each step used.

## Where You Can Name a Connection {#where}

| Where | Field | Kind of connection |
| --- | --- | --- |
| [`mcp.call`](#mcp-call) | `with.connection` | `mcp` with a sign-in, `oauth2` with a `url` on its bound hosts, or Google Workspace with a [`server`](/step-types/mcp#configuration) or such a `url` |
| [`http.request`](#http-request) | `with.connection` | `oauth2` or Google Workspace, with a `url` on its bound hosts |
| [Mail](/features/connections/mail) | `mail_accounts.<address>.connection` and `smtp.connection` | `oauth2`, with the mail servers on its bound hosts |
| [`chat.completion`](/features/connections/models#use-in-chat-completion) | `with.connection`, a `model` entry's `connection`, and `llm.connection` | `model` |
| [`harness.run`](/step-types/harness/connections) | `with.connection` and a `fallback` entry's `connection` | `model`, for the CLIs with protocols in the [support table](/step-types/harness/reference#cli-support) |
| [`mcp_servers`](/features/chat/tool-calling#call-mcp-tools) | An entry's name, or its `connection` | `mcp`, with a sign-in or a [fixed token](/features/connections/mcp-servers#static-token-or-headers) |
| [`identity`](/features/identity/reference#identity-connections) | A name in `identity` | `aws`, `gcp`, `azure`, `vault`, or `oidc` |
| [Token export](/features/connections/oauth2#token-export) | `secrets` with `provider: connection` | `oauth2`, Google Workspace, or `mcp` with a sign-in, when an admin allows the export |

- **Write the name out.** A reference such as `connection: ${CONN}` fails validation. The [DAG editor](/features/connections/authoring) completes the names and warns about problems.
- **Keys and fixed tokens never reach the step.** Dagu itself adds the key of a `model` connection, and the token or headers of a [static](/features/connections/mcp-servers#static-token-or-headers) `mcp` connection, to each request. It does this in its [model gateway](/features/connections/models#the-model-gateway) and in the MCP gateway of [`mcp_servers`](/features/chat/tool-calling#call-mcp-tools). Nothing outside their rows in the table can use these two kinds.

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
- `headers` can set other headers, but not `Authorization`.
- `server` names a service of a provider that has several, such as Google Workspace. A run that sets `server` with an `mcp` or `oauth2` connection fails before its first step.
- Dagu never follows a redirect.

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

- **URL:** It must be HTTPS on one of the connection's bound hosts. A URL that is written out is checked before the run, and a wrong one fails the run before its first step. A URL built from a reference is checked when the step sends it, and a wrong one fails the step before any request.
- **Redirects:** Dagu follows a redirect only to HTTPS on the same host and port. Any other redirect fails the request, and its target receives no token.
- **`mcp` connections:** The token of an `mcp` connection is only for its MCP server. The editor warns, and the step fails before any request: `with.connection cannot use an mcp connection; its token is only for its MCP server, which mcp.call calls`.
- **Not allowed with `connection`:** `debug: true`, `skip_tls_verify: true`, an `Authorization` or `Host` header, and `command` or `args`. Validation fails.

The other fields are those of [HTTP](/step-types/http).

## How Dagu Sends the Token {#how-dagu-sends-the-token}

For each request of `mcp.call` and `http.request`, Dagu gives the step a token that still works, and refreshes it when needed. Mail follows [rules of its own](/features/connections/mail#checks-at-use).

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

- **Lifetime:** The token stays valid for at least 5 minutes, or half its lifetime when the provider issues tokens that live under 10 minutes. A token without an expiry is always used.
- **Bound hosts:** Dagu sends the token only to them, and only over HTTPS.
- **After a 401:** Dagu refreshes the token once and sends the request again. If the stored token is less than a minute old, or already newer than the one that the server refused, Dagu sends it without a refresh. A second 401 fails `mcp.call` with the error kind `auth`. In `http.request`, it is the response of the step. After a redirect, `http.request` does not send the request again, since the server may have acted on the first one.
- **After a 403:** Dagu does not refresh the token.
- **Masking:** Dagu masks the token in the step's logs, run status, and outputs.

## Checks Before the Run

Before its first step, and before it reads its secrets, a run checks the connections that its DAG names:

- The workspace of the run has a connection of this name.
- A `server` is one of the connection's services.
- A URL that is written out in `http.request` is HTTPS and on the connection's bound hosts.
- A model connection serves a protocol of each step that names it. Otherwise, the check fails with `protocol_mismatch`. See [Which Protocol a Step Uses](/features/connections/models#which-protocol-a-step-uses).
- An `mcp_servers` entry that names a connection names an `mcp` one. An entry with a URL of its own names none.

A failed check fails the run before its first step. The error lists every failed check with its connection.

`dagu validate` reads no connections, so it cannot tell whether a connection exists or fits the step.

A run does not check two things before its first step:

- **Whether a connection is signed in.** The checks read no tokens. When a connection is `pending` or `needs_reconnect`, each step that uses it fails. Steps that depend on that step do not run and are marked `aborted`. Steps that do not depend on it keep running. A `provider: connection` secret is the exception: Dagu reads secrets before the first step, so such a connection fails the whole run.
- **A connection that only mail accounts or `smtp` name.** It is [checked when mail is sent or read](/features/connections/mail#checks-at-use).

## Errors

| Error | Cause | Fix |
| --- | --- | --- |
| `reconnect_required` | The connection is `pending` or `needs_reconnect`, or its app is `invalid`. The step fails without calling the provider | [Reconnect](/features/connections/#reconnect) the connection. For an `invalid` app, an [admin fixes the app](/features/connections/#status) |
| `insufficient_scope` | The server answered 403 and said that the token lacks a scope | Add the missing scope to the connection, then reconnect |
| `rate_limited` | The server answered HTTP 429 | Wait, or lower the request rate. See [Rate Limits and Quotas](#rate-limits-and-quotas) |
| `confirmation_required` | The MCP server asked a person to confirm the action | See [Confirmation Requests](#confirmation-requests) |

**In `mcp.call`,** `rate_limited` and `confirmation_required` are values of `kind`. `reconnect_required` and `insufficient_scope` are values of `detail` in an error of the kind `auth`. That error also has the connection's name and, for `insufficient_scope`, the missing `scope`:

```json
{"error": {"kind": "auth", "message": "...", "connection": "tracker", "detail": "insufficient_scope", "scope": "issues:write"}}
```

A `rate_limited` error has the provider's message and, when the server sent one, `retry_after` as sent. Every `mcp.call` reports HTTP 429 as `rate_limited` and not as `transport`, with or without a connection.

**In `http.request`,** a connection that needs a reconnect fails the step before any request, with an error that names the connection. A 403 or 429 is the server's response: the step fails unless `status_exit_codes` maps the status.

**When a refresh fails for a reason that can pass,** such as an HTTP 503 of the provider, the call fails with the provider's error. The connection keeps its status, and the step's `retry_policy` applies.

## Confirmation Requests

An MCP server can ask a person to confirm a sensitive action, such as sending a message or sharing a file. It sends a form for this, which MCP calls *form elicitation*. Dagu never accepts such a form on its own. Only a person can.

`mcp.call` has no person to ask. With a connection, it declines the request at once and fails with kind `confirmation_required`. Without one, it tells the server from the start that nobody can confirm. To let the action through:

- **Approve it once with [Try it](/features/connections/authoring#try-it-and-copy-as-step)** on the connection page, or with `dagu connection call` on a terminal. Both show the server's form and send your answer. When the form offers to remember the approval, save it, so later calls pass.
- **Ask the MCP server's admin** to change its confirmation rules.
- **Call the provider's REST API** with `http.request` and an `oauth2` connection, when the provider offers one. Confirmation requests belong to the MCP server.

Try it and `dagu connection call` call the tool again. They do not resume the failed step, so check the result of that call before you retry the run. Otherwise, the action can happen twice.

## Rate Limits and Quotas

Providers limit requests per client or project, and often per account too. Check the quota page and the usage dashboard of your provider. Dagu reports the provider's errors as they come, and HTTP 429 as [`rate_limited`](#errors).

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

Define the queue in `config.yaml`, as [Queues](/server-admin/queues) shows. A `retry_policy` on `mcp.call` runs the tool again, so set one only for tools that are safe to call twice.
