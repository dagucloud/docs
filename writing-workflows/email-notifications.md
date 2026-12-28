---
description: Email a DAG's run status with mail_on, error_mail, info_mail, and wait_mail, configure SMTP with a password or OAuth 2.0, and send custom mail from steps.
---

# Email Notifications

A DAG can email its own status: when a run fails, succeeds, or waits for a person, and when a chosen step fails. These settings live in the DAG file or in `base.yaml`, so they travel with the workflow. To manage email, Slack, Teams, Telegram, and webhook routing from the UI instead, use [Notifications](/web-ui/notifications); for PagerDuty or SolarWinds incidents, use [Incident Routing](/web-ui/incidents).

```mermaid
flowchart LR
    F["run failed"] --> EM["error_mail"]
    SF["step failed,<br/>mail_on_error"] --> EM
    S["run succeeded"] --> IM["info_mail"]
    W["run waiting"] --> WM["wait_mail"]
    EM --> SMTP["smtp server"]
    IM --> SMTP
    WM --> SMTP
```

## Quick Start

Put the SMTP server in the namespace's `base.yaml`, so every DAG of the namespace can use it. This one is the default namespace's; another namespace reads `base.yaml` in its DAG directory:

```yaml
# ~/.config/dagu/base.yaml
env:
  - SMTP_PASSWORD: ${SMTP_PASSWORD}  # from the server environment

smtp:
  host: smtp.example.com
  port: "587"
  username: alerts@example.com
  password: "${env.SMTP_PASSWORD}"
```

Then turn on the mail you want in the DAG:

```yaml
mail_on:
  failure: true

error_mail:
  from: dagu@example.com
  to: oncall@example.com
  prefix: "[dagu]"

steps:
  - id: sync
    run: curl -fsS -X POST https://api.example.com/sync
```

Saved as `orders-sync.yaml`, a failed run sends `oncall@example.com` a mail titled `[dagu] orders-sync (failed)`, with a summary of the run and its steps.

## Which Mail Is Sent {#which-mail-is-sent}

| Event | Turn it on with | Uses |
| --- | --- | --- |
| The run ends `failed` | `mail_on.failure: true` | `error_mail` |
| The run ends `succeeded` or `partially_succeeded` | `mail_on.success: true` | `info_mail` |
| The run starts waiting for a [human task](/writing-workflows/human-tasks) or [approval](/writing-workflows/approval) | `mail_on.wait: true` | `wait_mail` |
| A step fails | `mail_on_error: true` on that step | `error_mail` |

- An event whose mail block is missing sends nothing. `mail_on.success` without `info_mail` sends no mail.
- `mail_on_error` works without `mail_on`, but needs `error_mail`.
- The run mail goes out after the [lifecycle handlers](/writing-workflows/lifecycle-handlers) finish.
- With a DAG-level [`retry_policy`](/writing-workflows/durable-execution#root-retry-policy), which runs the whole DAG again after a failure, every failed attempt sends failure mail.
- The runs of a [backfill](/writing-workflows/backfill#summary-notification) send only wait mail. To get the backfill summary by email, use an [email channel](/web-ui/notifications#email-delivery).

## Mail Settings

`error_mail`, `info_mail`, and `wait_mail` take the same fields:

| Field | Description |
| --- | --- |
| `from` | Sender address |
| `to` | One address, or a list |
| `prefix` | Text placed before the subject |
| `attach_logs` | Attach each step's stdout log |

The subject is `<prefix> <DAG name> (<status>)`. The HTML body lists the run ID, name, start and finish times, status, parameters, and error, followed by a table of the steps.

```yaml
mail_on:
  failure: true
  success: true
  wait: true

error_mail:
  from: dagu@example.com
  to: [oncall@example.com, data-team@example.com]
  prefix: "[FAILED]"
  attach_logs: true

info_mail:
  from: dagu@example.com
  to: data-team@example.com
  prefix: "[OK]"

wait_mail:
  from: dagu@example.com
  to: approvers@example.com
  prefix: "[ACTION REQUIRED]"

steps:
  - id: load
    run: curl -fsS -X POST https://api.example.com/load
    mail_on_error: true
```

## SMTP Configuration {#smtp-configuration}

| Field | Description |
| --- | --- |
| `host`, `port` | SMTP server. Use the submission port, usually `587`. |
| `username` | Account to sign in as. Required for OAuth. |
| `password` | Password or app password. |
| `oauth` | OAuth 2.0 credentials, in place of `password`; see [OAuth 2.0](#oauth-2-0). |
| `connection` | A [connection](/features/connections/mail#a-dag-s-smtp) whose token signs in. |

Dagu opens a plain connection and upgrades it with STARTTLS when the server offers it. Implicit TLS on port `465` is not supported for `password` or `oauth`. The same `smtp` block sends `mail_on` notifications and [`mail.send`](/step-types/mail) steps.

### Share SMTP Settings Between DAGs {#base-configuration}

An `smtp` block in a namespace's [base configuration](/server-admin/base-config), `base.yaml`, applies to every DAG of that namespace, and a DAG's own `smtp` overrides it. `error_mail`, `info_mail`, `wait_mail`, and `mail_on` can be set there too.

### Credentials From Environment or Secrets

Pass credentials to the DAG with `env:` or [`secrets:`](/writing-workflows/secrets), and reference them in `smtp`, as in the [Quick Start](#quick-start). There are no `DAGU_*` environment variables for `smtp` and the mail blocks. Keep passwords, client secrets, refresh tokens, and service-account JSON out of the DAG file.

### OAuth 2.0

| Provider | `provider` | Required fields | SMTP endpoint |
| --- | --- | --- | --- |
| Microsoft 365 application | `microsoft` | `tenant_id`, `client_id`, `client_secret` | `smtp.office365.com:587` |
| Google Workspace service account | `google_service_account` | `service_account_json` | `smtp.gmail.com:587` |
| Google user refresh token | `google_refresh` | `client_id`, `client_secret`, `refresh_token` | `smtp.gmail.com:587` |

- `smtp.username` is required. It is the mailbox Dagu signs in as and, for a service account, the delegated user.
- The endpoint is fixed. Omit `host` and `port`, or set them to the endpoint above.
- `oauth` cannot be combined with `password`. Dagu requires STARTTLS, signs in with XOAUTH2 only when the server offers it, and never falls back to a password.
- When the `smtp` block of the base configuration or of the DAG uses OAuth or a `connection`, Dagu does not combine the two. If the DAG sets any `smtp` field, only its own block counts, so it must contain the full `smtp` settings.

See [SMTP Providers](#smtp-providers) for setup per provider.

## Which Settings a Retry Uses {#run-snapshots-and-retries}

When you change `smtp` in `base.yaml`, the change also applies to retries, restarts, and queued runs, because Dagu does not store this block with a run. It combines the current one with any `smtp` in the original DAG YAML, also on [distributed workers](/server-admin/distributed/). Other saved settings, such as `env`, recipients, and `mail_on`, stay as they were when the run started. See [Retries Keep the Settings of Their Run](/server-admin/base-config#saved-runs).

When neither provides `smtp`, notifications are skipped and the run still runs. A `mail.send` step fails instead.

::: warning
The original DAG YAML stays in the run's history, including any SMTP credentials written directly in it. Stored `env` values, the data sent to distributed workers, and bundles of [file dependencies](/writing-workflows/file-dependencies) can also keep credentials. Pass credentials as shown in [Credentials From Environment or Secrets](#credentials-from-environment-or-secrets).
:::

## Send Custom Mail From a Step

For a message of your own, use the [`mail.send`](/step-types/mail) action, for example in a failure handler:

```yaml
handler_on:
  failure:
    action: mail.send
    with:
      from: dagu@example.com
      to: oncall@example.com
      subject: "${context.dag.name} failed"
      message: |
        Run ${context.run.id} failed.
        Log: ${context.paths.log_file}
      attachments:
        - ${context.paths.log_file}

steps:
  - id: sync
    run: curl -fsS -X POST https://api.example.com/sync
```

`mail.send` uses the same `smtp` block, or a mail account with `with.mailbox`; see [Mailbox](/step-types/mailbox#send-and-reply). Status notifications always use `smtp`.

## SMTP Providers

### Microsoft 365 Application

Uses the OAuth client-credentials grant for unattended delivery.

```yaml
env:
  - SMTP_TENANT_ID: ${SMTP_TENANT_ID}
  - SMTP_CLIENT_ID: ${SMTP_CLIENT_ID}
  - SMTP_CLIENT_SECRET: ${SMTP_CLIENT_SECRET}

smtp:
  username: alerts@contoso.com
  oauth:
    provider: microsoft
    tenant_id: "${env.SMTP_TENANT_ID}"
    client_id: "${env.SMTP_CLIENT_ID}"
    client_secret: "${env.SMTP_CLIENT_SECRET}"
```

1. Register an application in Microsoft Entra ID.
2. Grant it the Office 365 Exchange Online `SMTP.SendAsApp` application permission, with admin consent.
3. Register the application's service principal in Exchange Online and give it access to the sender mailbox.
4. Enable SMTP AUTH for the organization and the mailbox.

See Microsoft's [SMTP OAuth guide](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth#authenticate-connection-requests) and [SMTP AUTH settings](https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/authenticated-client-smtp-submission).

### Gmail and Google Workspace {#choosing-gmail-authentication}

| Setup | Authentication |
| --- | --- |
| Personal Gmail, or one manually managed mailbox | Gmail app password |
| Centrally managed Google Workspace automation | Google Workspace service account |
| An existing OAuth client and refresh token, or a policy that prohibits app passwords | Google refresh token |

**App password.** Turn on 2-Step Verification for the account and create a [Google app password](https://myaccount.google.com/apppasswords). Never use the account's normal password. App passwords can be unavailable for some work or school accounts, accounts that use only security keys, and Advanced Protection accounts; see [Google's documentation](https://support.google.com/accounts/answer/185833).

```yaml
env:
  - GMAIL_APP_PASSWORD: ${GMAIL_APP_PASSWORD}

smtp:
  host: smtp.gmail.com
  port: "587"
  username: alerts@gmail.com
  password: "${env.GMAIL_APP_PASSWORD}"
```

**Service account.** Impersonates the mailbox in `smtp.username` through domain-wide delegation, for Google Workspace domains only. Authorize the service account's numeric client ID in the Google Admin console with the `https://mail.google.com/` scope. See Google's [delegation guide](https://developers.google.com/identity/protocols/oauth2/service-account#delegatingauthority) and [XOAUTH2 guide](https://developers.google.com/workspace/gmail/imap/xoauth2-protocol).

```yaml
env:
  - GMAIL_SERVICE_ACCOUNT_JSON: ${GMAIL_SERVICE_ACCOUNT_JSON}

smtp:
  username: alerts@example.com
  oauth:
    provider: google_service_account
    service_account_json: "${env.GMAIL_SERVICE_ACCOUNT_JSON}"
```

**Refresh token.** Dagu refreshes access tokens but does not run the browser sign-in that creates the refresh token. The token must come from the same OAuth client, with offline access and the `https://mail.google.com/` scope; see Google's [offline access guide](https://developers.google.com/identity/protocols/oauth2/web-server#offline).

```yaml
env:
  - GMAIL_CLIENT_ID: ${GMAIL_CLIENT_ID}
  - GMAIL_CLIENT_SECRET: ${GMAIL_CLIENT_SECRET}
  - GMAIL_REFRESH_TOKEN: ${GMAIL_REFRESH_TOKEN}

smtp:
  username: alerts@gmail.com
  oauth:
    provider: google_refresh
    client_id: "${env.GMAIL_CLIENT_ID}"
    client_secret: "${env.GMAIL_CLIENT_SECRET}"
    refresh_token: "${env.GMAIL_REFRESH_TOKEN}"
```

### SendGrid

```yaml
smtp:
  host: smtp.sendgrid.net
  port: "587"
  username: apikey
  password: "${env.SENDGRID_API_KEY}"
```

### Amazon SES

```yaml
smtp:
  host: email-smtp.us-east-1.amazonaws.com
  port: "587"
  username: "${env.SES_SMTP_USERNAME}"
  password: "${env.SES_SMTP_PASSWORD}"
```

## Related Pages

- [Notifications](/web-ui/notifications)
- [Mail Action](/step-types/mail)
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers)
- [Error Handling](/writing-workflows/error-handling)
- [Base Configuration](/server-admin/base-config)
