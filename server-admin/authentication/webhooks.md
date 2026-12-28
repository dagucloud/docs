---
description: Start a workflow from CI, GitHub, or any HTTP client with a per-workflow webhook token, HMAC request signing, and the payload passed to the run.
---

# Webhooks

A webhook lets another system start one workflow with an HTTP `POST`. Each workflow has at most one webhook, and its token can start that workflow and nothing else.

Webhooks need [builtin authentication](./builtin). The endpoint is reachable wherever the server is. To receive events from GitHub, Stripe, or Slack on a server without a public address, add a [public URL](./public-webhook-urls).

```mermaid
sequenceDiagram
  participant C as Caller (CI, GitHub, script)
  participant D as Dagu server
  participant R as Workflow run
  C->>D: POST /api/v1/webhooks/deploy-app<br/>Authorization: Bearer dagu_wh_...
  Note over D: Check token, signature, profile
  D->>R: Queue run (trigger: webhook)
  D-->>C: 200 {dagRunId, dagName}
  Note over R: Steps read WEBHOOK_PAYLOAD,<br/>WEBHOOK_PAYLOAD_FILE, WEBHOOK_HEADERS
```

## Create a Webhook

1. Open the workflow and click the **Webhook** node on its canvas.
2. Click **Create webhook**.
3. Copy the token. It starts with `dagu_wh_` and is shown once.

![Webhook panel with the endpoint URL, masked token, and Regenerate token button](/auth-webhook-endpoint.png)

The panel shows the **Endpoint** to call. **Regenerate token** replaces the token, and the switch at the top disables the webhook without deleting it. The **Webhooks** page, under **Integrations** in the sidebar, lists every webhook with its auth mode, status, and last trigger.

Users with the `developer`, `manager`, or `admin` role manage webhooks. Choosing which runtime profiles callers may select and creating profile tokens is admin-only.

Scripts create the webhook through the API. The response holds the full `token` only this once:

```bash
curl -X POST http://localhost:8080/api/v1/dags/deploy-app/webhook \
  -H "Authorization: Bearer $TOKEN"
```

## Trigger a Workflow

Send the webhook token as a bearer token. The JSON body is optional:

```bash
curl -X POST http://localhost:8080/api/v1/webhooks/deploy-app \
  -H "Authorization: Bearer $WEBHOOK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"payload": {"branch": "main", "commit": "abc123"}}'
```

```json
{ "dagRunId": "0196808c-04ff-73bb-a63e-83791b321ac0", "dagName": "deploy-app" }
```

Dagu queues the run with trigger type `webhook` and answers at once. Follow the run in the UI or with the returned `dagRunId`.

This URL starts a workflow of the default namespace. For another [namespace](/web-ui/namespaces), put its name before the workflow, as in `/api/v1/webhooks/billing/deploy-app`. The **Endpoint** in the panel shows the right URL.

## Payload Handling

The run receives the request body in three variables:

| Variable | Contents |
| --- | --- |
| `WEBHOOK_PAYLOAD` | The `payload` field when the body has one, otherwise the whole JSON body, otherwise `{}` |
| `WEBHOOK_PAYLOAD_FILE` | Path to a private file with the same payload, removed when the run ends |
| `WEBHOOK_HEADERS` | Request headers listed in the workflow's `webhook.forward_headers`, as JSON. `Authorization` is never forwarded. |

Use the `{"dagRunId": "...", "payload": {...}}` form to set the run ID without mixing it into the payload. A run ID that already exists returns `409 Conflict`, so a retried delivery does not start a second run.

A payload too large for one environment variable (128 KiB or more on Linux and macOS, more than 32,767 characters on Windows) arrives only as the file. Read the file when payloads can be large:

```yaml
webhook:
  forward_headers:
    - X-GitHub-Event

tools:
  - jqlang/jq@jq-1.7.1

steps:
  - id: route
    run: |
      event=$(printf '%s' "$WEBHOOK_HEADERS" | jq -r '."x-github-event"[0]')
      branch=$(jq -r '.branch' "$WEBHOOK_PAYLOAD_FILE")
      echo "event=$event branch=$branch"
```

The payload is input from outside: validate it before use. Request bodies are limited to `webhooks.max_payload_size` (environment variable `DAGU_WEBHOOKS_MAX_PAYLOAD_SIZE`), `1048576` bytes by default. See [Webhook Payload](/writing-workflows/runtime-variables#webhook-payload) for details.

## Sign Requests With HMAC

Signing proves that the body came from a holder of the HMAC secret and was not changed on the way. The **Auth mode** decides what callers send:

| Auth mode | API value | Caller sends |
| --- | --- | --- |
| **Token** (default) | `token_only` | The webhook token |
| **Token + HMAC** | `token_and_hmac` | The token and an `X-Dagu-Signature` header |
| **HMAC only** | `hmac_only` | Only the `X-Dagu-Signature` header |

To turn it on, open the **Authentication** card in the Webhook panel and click **Keep Token and Add HMAC** or **Use HMAC Only**. Copy the HMAC secret; it is shown once.

![Authentication card with Token + HMAC mode, Strict enforcement, and HMAC actions](/auth-webhook-hmac.png)

With **Token + HMAC**, **HMAC enforcement** set to **Observe** accepts unsigned or wrongly signed requests and logs a warning, so you can update callers before you switch to **Strict**. **HMAC only** always rejects them. **Regenerate HMAC Secret** rotates the secret, and **Disable HMAC** returns to token only. The **Generate HMAC** card shows signing code for **Shell (OpenSSL)** and **Node.js**.

The signature is HMAC-SHA256 of the exact raw body, keyed with the secret, as lowercase hex:

```bash
body='{"payload": {"table": "orders"}}'
signature=$(printf '%s' "$body" |
  openssl dgst -sha256 -hmac "$DAGU_HMAC_SECRET" -hex | sed 's/^.* //')

curl -X POST http://localhost:8080/api/v1/webhooks/etl-daily \
  -H "Authorization: Bearer $WEBHOOK_TOKEN" \
  -H "X-Dagu-Signature: sha256=$signature" \
  -H "Content-Type: application/json" \
  -d "$body"
```

Through the API, `POST /api/v1/dags/{fileName}/webhook/hmac/enable` with `{"authMode": "token_and_hmac", "enforcementMode": "observe"}` returns the secret in `hmacSecret`.

## Select a Runtime Profile

A caller can choose a [runtime profile](/writing-workflows/runtime-profiles) with the `X-Dagu-Profile` header, but only one that an admin has allowed for this webhook. Without the header, the run uses the workflow's default profile.

To allow profiles, open the **Runtime profile selection** card in the Webhook panel, select the active profiles, and click **Save profile selection**. Or through the API:

```bash
curl -X PUT http://localhost:8080/api/v1/dags/deploy-app/webhook/profile-selection \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"allowedProfiles": ["staging", "prod"]}'
```

Every listed profile must exist and be active. An empty list turns caller selection off. Changes apply to the next request.

```bash
curl -X POST http://localhost:8080/api/v1/webhooks/deploy-app \
  -H "Authorization: Bearer $WEBHOOK_TOKEN" \
  -H "X-Dagu-Profile: staging" \
  -H "Content-Type: application/json" \
  -d '{"payload": {"branch": "main"}}'
```

::: warning
A webhook credential can run the workflow with every profile in its allowlist, including protected profiles and their secrets. Keep the list short, and rotate the credential if it leaks.
:::

### Sign Requests That Select a Profile

When HMAC is on and the request carries `X-Dagu-Profile`, sign the profile and the body together, so the header cannot be changed without breaking the signature:

```text
x-dagu-profile:<profile>\n<raw body>
```

The prefix is lowercase, followed by the profile name, one newline byte, and the exact body:

```bash
profile='staging'
body='{"payload": {"branch": "main"}}'
signature=$(printf 'x-dagu-profile:%s\n%s' "$profile" "$body" |
  openssl dgst -sha256 -hmac "$DAGU_HMAC_SECRET" -hex | sed 's/^.* //')

curl -X POST http://localhost:8080/api/v1/webhooks/deploy-app \
  -H "Authorization: Bearer $WEBHOOK_TOKEN" \
  -H "X-Dagu-Profile: $profile" \
  -H "X-Dagu-Signature: sha256=$signature" \
  -H "Content-Type: application/json" \
  -d "$body"
```

## Profile Tokens

A profile token is an extra webhook token bound to one runtime profile. Use one per caller when several callers share a workflow but each may run only its own profile, for example one token per customer.

- A request with a profile token always runs with the token's profile. The allowlist does not apply.
- An `X-Dagu-Profile` header naming another profile returns `403 Forbidden`.
- Profile tokens work in **Token** and **Token + HMAC** modes. In **HMAC only** mode they cannot be created and are ignored.
- A webhook holds up to 100 profile tokens. Each can be revoked on its own, and rotating the main token leaves them unchanged.

Only admins create or revoke profile tokens, and both actions go to the audit log. In the Webhook panel, open **Profile tokens**, enter a name (1 to 100 characters), pick an active profile, and click **Create token**. The token is shown once. Through the API:

```bash
curl -X POST http://localhost:8080/api/v1/dags/deploy-app/webhook/profile-tokens \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "customer-a", "profile": "customer-a"}'
```

The response holds the updated webhook and the full `token`. The caller sends it like the main token, without a profile header. Revoke it with `DELETE /api/v1/dags/deploy-app/webhook/profile-tokens/{tokenId}`; the next request with it gets `401 Unauthorized`.

## Manage Webhooks by API

| Action | Endpoint |
| --- | --- |
| List all webhooks | `GET /api/v1/webhooks` |
| Get, create, or delete a workflow's webhook | `GET`, `POST`, `DELETE /api/v1/dags/{fileName}/webhook` |
| Replace the token | `POST /api/v1/dags/{fileName}/webhook/regenerate` |
| Enable or disable | `POST /api/v1/dags/{fileName}/webhook/toggle` with `{"enabled": false}` |
| Turn on HMAC, change modes, rotate the secret, turn off | `POST /api/v1/dags/{fileName}/webhook/hmac/enable`, `/configure`, `/regenerate`, `/disable` |
| Allowed profiles (admin) | `PUT /api/v1/dags/{fileName}/webhook/profile-selection` |
| Profile tokens (admin) | `POST /api/v1/dags/{fileName}/webhook/profile-tokens`, `DELETE .../profile-tokens/{tokenId}` |
| Public URL (admin) | See [Public Webhook URLs](./public-webhook-urls#api) |

Through a [remote node](./remote-nodes), managing a webhook needs a local admin. Trigger requests are not forwarded to remote nodes: callers send them to the server that runs the workflow.

## Rename a Workflow

A webhook moves with its workflow when you rename it in the UI, by API or MCP, or with **Move or rename** in Git Sync. The token stays valid, but the URL contains the file name: give senders the new one. A [public URL](./public-webhook-urls) does not change.

A rename in the repository that a [Git Sync pull](/server-admin/git-sync#renamed-dags) finds leaves the webhook with the old name, where requests get `404 Not Found`. Create a webhook for the new name and delete the old one.

If a deleted workflow left a webhook under the new name, a rename in the UI or by API answers `409 Conflict`. Delete that webhook first.

## Trigger Responses

| Status | Cause |
| --- | --- |
| `200 OK` | The run was queued |
| `400 Bad Request` | Invalid `X-Dagu-Profile` header or body, or the selected profile is disabled |
| `401 Unauthorized` | Missing or wrong token, no webhook for this workflow, or a missing or invalid signature with strict enforcement |
| `403 Forbidden` | The webhook is disabled, the profile is not allowed, or a profile token named another profile |
| `404 Not Found` | The workflow or selected profile does not exist, or the server does not use builtin authentication |
| `409 Conflict` | The `dagRunId` already exists, or a [service](/writing-workflows/services) workflow already has an active run |
| `413 Payload Too Large` | The body exceeds `webhooks.max_payload_size` |

## Related

- [Public Webhook URLs](./public-webhook-urls)
- [Runtime Variables](/writing-workflows/runtime-variables#webhook-payload)
- [Runtime Profiles](/writing-workflows/runtime-profiles)
- [API Keys](./api-keys)
