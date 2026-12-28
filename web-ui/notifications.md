---
description: Send run events to Slack, Microsoft Teams, email, Telegram, webhooks, or a local command, with channels set once for the server and rules set per namespace or per DAG.
---

# Notifications

Notifications send run events, such as a failed run or a step waiting for approval, to Slack, Microsoft Teams, email, Telegram, a webhook, or a local command. You set them up once in the UI instead of in every DAG file. Open **Notifications** under **Monitor**.

For PagerDuty or SolarWinds Incident Response, which open and resolve incidents, use [Incident Routing](/web-ui/incidents). To alert on several servers from one place, connect them to [Dagu Cloud](/overview/console-monitoring-alerts).

![Notification rules of the Billing namespace: Platform Slack notified on Failed, Aborted, Rejected, and Waiting, and On-call email on Failed](/notification-rules-light.png)

A **channel** is a destination, such as a Slack webhook or an email list. A **rule** sends chosen events to one channel. Channels belong to the server, and rules belong to a [namespace](/web-ui/namespaces).

## Set It Up

1. As an admin, open the **Channels** tab, select **Add channel**, pick a type, and fill in its destination.
2. Select **Test** on the channel to send a sample notification.
3. [Select the namespace](/web-ui/namespaces#select-a-namespace), open the **Rules** tab, and select **Add rule**.
4. Pick the channel under **Send to**, tick the events under **Notify on**, and select **Save changes**.

Adding a channel sends nothing until a rule uses it.

![Channels tab listing Incident relay, On-call email, Ops Teams, and Platform Slack, with Email delivery not configured](/notification-channels.png)

## Events

| Event | Sent when a run |
| --- | --- |
| **Failed** | Fails. With DAG-level auto retry left, only the last failed attempt notifies. |
| **Aborted** | Is stopped |
| **Rejected** | Has a step whose [approval](/writing-workflows/approval) was rejected |
| **Waiting** | Waits for a person: an approval, a [human task](/writing-workflows/human-tasks), or a step [on hold](/web-ui/hold-a-step) |
| **Partially succeeded** | Finishes with some steps failed but allowed to fail |
| **Succeeded** | Succeeds |

A new rule starts with **Failed**, **Aborted**, **Rejected**, and **Waiting** ticked.

With [connections](/features/connections/) turned on, rules also offer **Connection needs attention** and **Connection restored**. See [Get Notified](/features/connections/#badge-and-notifications).

## Rules {#rules}

A rule has one channel under **Send to**, the events under **Notify on**, and an **Enabled** switch. Changes apply after **Save changes**. You can set rules at two levels:

| Level | Where | Choices |
| --- | --- | --- |
| Namespace | **Rules** tab, for the selected namespace | Used by every DAG of the namespace without its own rules |
| DAG | The **Notifications** tab of a workflow's **Workflow** panel | Override off to inherit, or on with its own channels and events |

Keep most DAGs inheriting. Override a DAG only when it needs a different destination or event set than its namespace.

### Which Rules Apply to a Run {#how-routing-works}

Only one level applies to a run. A DAG override replaces the namespace's rules:

```mermaid
flowchart LR
  ev["Run event"] --> dag{"DAG override<br/>on?"}
  dag -->|yes| dagr["DAG rules"]
  dag -->|no| nsr["Namespace rules"]
  dagr --> ch["Matching channels"]
  nsr --> ch
```

A DAG override with no rules sends nothing. It does not fall back to the namespace's rules.

## Channels

| Type | Destination | Notes |
| --- | --- | --- |
| **Slack** | **Slack webhook URL** | HTTPS only |
| **Microsoft Teams** | **Teams webhook URL** from a Teams Workflow or legacy connector | HTTPS only. Sent as a MessageCard. |
| **Email** | Recipients, with optional Cc, Bcc, and **Attach logs** | Needs [Email Delivery](#email-delivery) |
| **Telegram** | **Bot token**, **Chat ID**, and optional **Telegram topic ID** | The topic ID targets a forum topic. |
| **Generic Webhook** | **Webhook endpoint URL**, with optional headers and HMAC secret | See [Webhook Payload](#generic-webhook-payload) |
| **Local command** | A shell command on the Dagu server | See [Local Commands](#local-commands). |

For Google Chat or another service without its own type, use **Generic Webhook** with a [custom JSON body](#custom-json-body).

Dagu encrypts webhook URLs, tokens, HMAC secrets, and SMTP credentials at rest. After saving, the page shows only whether each is set, or a shortened preview. Editing a channel without retyping a secret keeps it.

A local command is not a secret. Every admin can read it, so keep credentials out of it.

### Microsoft Teams

1. In Microsoft Teams, open **Workflows** and create one from an incoming-webhook template for a chat or channel. See [Microsoft's guide](https://support.microsoft.com/en-US/Workflows/send-messages-in-teams-using-incoming-webhooks).
2. Copy the webhook URL it generates.
3. Add a **Microsoft Teams** channel in Dagu, paste the URL, and select **Test**.

The default message ends with <code v-pre>{{run.link}}</code>, which needs [`public_url`](#dag-run-links) to hold a link.

### Send to an Internal Webhook {#webhook-safety}

A **Generic Webhook** URL must use HTTPS and must not point at the host that Dagu runs on (a loopback address) or at a private address. To send to an internal receiver, turn on **Allow HTTP** or **Allow private network** on the channel.

### Email Delivery {#email-delivery}

**Email delivery** at the bottom of the **Channels** tab sets the SMTP server and default sender that every email channel uses. Select **Configure** and choose the **SMTP authentication**:

| Authentication | Enter |
| --- | --- |
| **Password** | **SMTP host**, **Port**, **Username**, **Password**, and **Default sender** |
| **OAuth 2.0** | **OAuth provider**, **Sender mailbox**, the provider's credentials, and **Default sender** |
| **Notification connection** | SMTP host, port, username, and sender. A [notification connection](/features/connections/mail#notification-smtp-settings) signs in, and Dagu refreshes its token. Shown while [connections](/features/connections/) are on, which is the default. |

| OAuth provider | Credentials |
| --- | --- |
| **Microsoft 365** | **Microsoft tenant ID**, **Client ID**, **Client secret**. Sends through `smtp.office365.com:587`. |
| **Google Workspace service account** | **Service-account JSON** with domain-wide delegation. Sends through `smtp.gmail.com:587`. |
| **Google refresh token** | **Client ID**, **Client secret**, **Refresh token**. Sends through `smtp.gmail.com:587`. |

OAuth sends over STARTTLS with XOAUTH2, and Dagu fills in the host and port. Changing the provider, sender mailbox, tenant ID, or client ID drops the stored credentials, so enter them again. Switching to **Password** and saving removes the OAuth settings.

For personal Gmail, **Password** with a Google app password is the shortest path. See [Choosing Gmail Authentication](/writing-workflows/email-notifications#choosing-gmail-authentication) and [SMTP Providers](/writing-workflows/email-notifications#smtp-providers) for provider setup.

### Local Commands

A **Local command** channel runs a shell command on the Dagu server for each event, such as a desktop notifier or a script.

- Only admins can create, edit, or test one. Developers and managers can add an existing one to rules.
- The server, and a scheduler that runs as its own process, must keep `permissions.write_dags` and `permissions.run_dags` on, as by default. Otherwise Dagu hides the type and fails deliveries.

The command runs with `sh -c` on Unix and PowerShell (`pwsh`, else `powershell`) on Windows. Template tokens are not replaced; run values arrive as environment variables:

| Variable | Value |
| --- | --- |
| `DAG_NAME`, `DAG_RUN_ID`, `ATTEMPT_ID` | DAG name, run ID, attempt ID |
| `STATUS`, `EVENT_TYPE` | Run status and event type |
| `ERROR` | Same as <code v-pre>{{run.error}}</code> |
| `FAILED_STEPS`, `PARTIALLY_SUCCEEDED_STEPS`, `ABORTED_STEPS`, `SUCCEEDED_STEPS` | Comma-separated steps with that status |
| `RUN_PATH`, `RUN_URL`, `RUN_LINK` | Run path, and the absolute URL and `Run: ...` line when [`public_url`](#dag-run-links) is set |
| `STARTED_AT`, `FINISHED_AT`, `OBSERVED_AT` | Run start, finish, and event times |
| `NAMESPACE_NAME`, `NAMESPACE_DISPLAY_NAME` | The run's [namespace](/web-ui/namespaces) and its display name |
| `WORKSPACE`, `WORKER_ID` | The run's `workspace` label and worker, when present |
| `EXECUTION_LOG` | Temporary file with up to 1 MiB of the run's logs, ending in `# log truncated` when cut |

```bash
notify-send "Dagu" "DAG $DAG_NAME finished with status: $STATUS"
```

Quote variables, as in `"$ERROR"`, so a value never runs as a command. PowerShell reads them as `$env:ERROR`.

| Rule | Behavior |
| --- | --- |
| Host | The Dagu server or scheduler that delivers notifications, not a worker |
| Environment | The same filtered environment as steps, without Dagu's own credentials. See [Environment Variables That Reach Steps](/server-admin/operations#environment-variable-filtering). |
| Result | A non-zero exit fails the delivery and shows the start of stderr. Stdout is discarded. |
| Timeout | 30 seconds. Processes the command left behind are stopped too. |
| Retries | Failed deliveries retry. A command cut off by the timeout or a shutdown can run again, so make it safe to repeat. |

**Test** runs the command once with a sample failed run of a DAG named `channel-test`.

## Message Templates

Each channel except **Local command** has a message template, and email channels have a subject and body template. Tokens in <code v-pre>{{...}}</code> are replaced:

| Token | Value |
| --- | --- |
| <code v-pre>{{dag.name}}</code> | DAG name |
| <code v-pre>{{run.id}}</code>, <code v-pre>{{run.attemptId}}</code> | Run ID, attempt ID |
| <code v-pre>{{run.status}}</code> | Run status |
| <code v-pre>{{run.error}}</code> | Run error, or each failed step's error as `step: message`, one per line |
| <code v-pre>{{run.failed_steps}}</code>, <code v-pre>{{run.partially_succeeded_steps}}</code>, <code v-pre>{{run.aborted_steps}}</code>, <code v-pre>{{run.succeeded_steps}}</code> | Comma-separated steps with that status, or empty |
| <code v-pre>{{run.path}}</code> | Relative UI path of the run |
| <code v-pre>{{run.url}}</code>, <code v-pre>{{run.link}}</code> | Absolute run URL, and a `Run: ...` line, when [`public_url`](#dag-run-links) is set |
| <code v-pre>{{run.startedAt}}</code>, <code v-pre>{{run.finishedAt}}</code> | Run start and finish times |
| <code v-pre>{{namespace.name}}</code>, <code v-pre>{{namespace.displayName}}</code> | The run's [namespace](/web-ui/namespaces) and its display name |
| <code v-pre>{{workspace}}</code>, <code v-pre>{{worker.id}}</code> | The run's `workspace` label and worker, when present |
| <code v-pre>{{event.type}}</code>, <code v-pre>{{event.observedAt}}</code> | Event type and time |

The camelCase forms <code v-pre>{{dagName}}</code>, <code v-pre>{{dagRunId}}</code>, <code v-pre>{{status}}</code>, <code v-pre>{{error}}</code>, <code v-pre>{{runPath}}</code>, <code v-pre>{{runUrl}}</code>, <code v-pre>{{runLink}}</code>, <code v-pre>{{attemptId}}</code>, and <code v-pre>{{eventType}}</code> also work. A fan-out step appears once per item, such as `process[customer-a]`.

```text
DAG {{dag.name}} {{run.status}}
Error: {{run.error}}
Failed steps: {{run.failed_steps}}
{{run.link}}
```

Email bodies and Slack messages escape token values, so `<`, `>`, and `&` in an error show as written. Markup in the template itself is kept.

### Namespace Names {#namespace-names}

Namespaces share the server's channels, so a notification of a run in a namespace other than the default one names the namespace by its display name:

- The title, such as a Teams card's title, starts with it: `Ops Team / daily-report failed`, and so does a backfill summary's. An email's default subject reads `[DAGU] Ops Team / daily-report failed`.
- The default text starts with a `Namespace: Ops Team` line.
- A subject or message template that places neither namespace token is led the same way. A template that places one, and an HTML email body that starts with its doctype, render as written.

The default namespace's notifications name no namespace. A changed display name applies to the next notification, without a restart.

## Link to the Run in Messages {#dag-run-links}

A message can link to its run once Dagu knows the address of its UI. Set `public_url` to the UI address recipients open, including any reverse-proxy subpath:

```yaml
public_url: "https://dagu.example.com"
```

The environment variable is `DAGU_PUBLIC_URL`, and the Helm value is `config.publicUrl`. Without it, <code v-pre>{{run.url}}</code> and <code v-pre>{{run.link}}</code> are empty, and <code v-pre>{{run.path}}</code> still works. Each run path and link names the run's namespace with `?namespace=`. A scheduler that runs as its own process, as `dagu scheduler` or in the Helm chart, reads `public_url` from its own configuration, so set it there too.

## Generic Webhook Payload

With **Webhook JSON body template** blank, a webhook channel POSTs a batch of events, with the rendered message template in `message`.

::: details Default payload
```json
{
  "version": "v1",
  "message": "DAG daily-report failed: exit status 1\nRun: https://dagu.example.com/dag-runs/daily-report/019e3...?namespace=default",
  "events": [
    {
      "eventType": "dag.run.failed",
      "dagName": "daily-report",
      "dagRunId": "019e3...",
      "runPath": "/dag-runs/daily-report/019e3...?namespace=default",
      "runUrl": "https://dagu.example.com/dag-runs/daily-report/019e3...?namespace=default",
      "status": "failed",
      "error": "exit status 1",
      "observedAt": "2026-05-17T10:00:00Z"
    }
  ]
}
```
:::

In a namespace other than the default one, each event also carries `namespace`, the namespace's name, and the message names the namespace as [Namespace Names](#namespace-names) describes. With **HMAC secret** set, `X-Dagu-Signature` signs the exact request body.

### Custom JSON Body

Set **Webhook JSON body template** when the receiver expects another shape. Many chat webhooks take a single `text` field:

```json
{
  "text": "{{message}}"
}
```

The template takes every [message token](#message-templates), plus <code v-pre>{{message}}</code> for the rendered message. Values are escaped as JSON string content, so keep string tokens inside quotes.

- Dagu sends one request per event, and a transient failure retries only that request.
- Every body in a batch must render as valid JSON before the first is sent. Invalid JSON fails the delivery without retrying.
- Headers and HMAC signing still apply.

## Backfill Summaries {#backfill-summaries}

A [backfill](/writing-workflows/backfill#summary-notification) that ends succeeded or failed sends one summary instead of one notification per run. It goes to the channels a run of that DAG with the same outcome would notify, except local commands.

::: details Webhook payload of a backfill summary
```json
{
  "type": "backfill.ended",
  "backfill": {
    "id": "3f9a1c2e",
    "dag": "daily-report",
    "succeeded": false,
    "slots": 28,
    "succeededSlots": 25,
    "failedSlots": 3,
    "skippedSlots": 0,
    "notRunSlots": 0,
    "durationSeconds": 6000,
    "failures": [
      {"step": "load", "error": "connection refused", "slots": 2, "slot": "2026-10-02T02:00:00Z", "runId": "backfill-3f9a1c2e-0-20261002T020000Z"}
    ]
  },
  "message": "Backfill 3f9a1c2e of daily-report failed: 28 slots, 25 succeeded, 3 failed, in 1h40m\n..."
}
```
:::

## Delivery

The Dagu server sends notifications from the run events it records, not from a workflow step. Runs on distributed workers notify the same way. The server remembers what it delivered, so a restart does not resend old events. Failed deliveries retry with backoff.

## Permissions

Managing rules needs the `developer` role or higher in the namespace. Channels and **Email delivery** are server-wide, and only admins create, edit, delete, or test them. Other users see a channel's name and type, not its settings.

## Related

- [Incident Routing](/web-ui/incidents)
- [Namespaces](/web-ui/namespaces)
- [Email Notifications](/writing-workflows/email-notifications)
- [Lifecycle Handlers](/writing-workflows/lifecycle-handlers)
