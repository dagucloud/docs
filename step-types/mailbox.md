---
description: Find, organize, and reply to email in an IMAP or Gmail mailbox with mail.search, mail.organize, and mail.send, using accounts defined in mail_accounts.
---

# Mailbox

Mailbox actions work in an existing mailbox: find email, mark or move it, and send or reply from it. Define each account once under `mail_accounts`, then name it by address in each step.

| Action | Use it to |
| --- | --- |
| `mail.search` | Find email in a folder, with its sender, subject, text, and attachments. |
| `mail.organize` | Mark email read, unread, flagged, or unflagged, and move it to a folder, the archive, or the trash. |
| `mail.send` with `mailbox` | Send from the account, or reply to an email it received. |

They work with Gmail, Google Workspace, Microsoft 365, Outlook.com, and any other mailbox that offers IMAP. Dagu reads mail over IMAP and sends it over SMTP. A `google` account that signs in with OAuth uses the [Gmail API](#gmail-api) instead.

For emails about run status, use [Email Notifications](/writing-workflows/email-notifications), which never use `mail_accounts`.

## Quick Start

Every five minutes, create a ticket for each unread support email, then mark that email read:

```yaml
secrets:
  - name: SUPPORT_MAIL_PASSWORD
    ref: mail/support

mail_accounts:
  support@example.com:
    provider: google
    password: ${SUPPORT_MAIL_PASSWORD}

schedule: "*/5 * * * *"

steps:
  - id: find
    action: mail.search
    with:
      mailbox: support@example.com
      unread: true

  - id: each
    depends: find
    foreach:
      items: ${steps.find.outputs.messages}
      as: email
      key: ${foreach.email.id}
      max_concurrent: 1
      steps:
        - id: ticket
          run: ./create-ticket.sh "$SUBJECT" "$SENDER"
          env:
            - SUBJECT: ${foreach.email.subject}
            - SENDER: ${foreach.email.from_address}

        - id: done
          depends: ticket
          action: mail.organize
          with:
            mailbox: support@example.com
            emails: ${foreach.email.id}
            mark: read
```

```mermaid
flowchart LR
    S[mail.search<br/>unread: true] --> W[foreach email:<br/>create ticket]
    W -->|succeeded| M[mail.organize<br/>mark: read]
    W -->|failed| U[Stays unread:<br/>next run retries it]
```

- `mail.search` publishes the unread emails as `messages`, oldest first. Searching never marks email read.
- `foreach` runs its `steps` once per email. Read fields as `${foreach.email.subject}`, always with the `foreach.` prefix.
- The email's text reaches the script through `env`, never inside the command; see [Safety](#safety).
- Marking read comes last, so an email whose ticket fails stays unread for the next run. See [Process Each Email Once](#process-each-email-once).

## Mail Accounts

`mail_accounts` is a DAG-level map keyed by email address. A step names an account by that address in `with.mailbox`, compared case-insensitively.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `provider` | No | `imap` | `google`, `microsoft`, or `imap`. Sets the default servers. |
| `imap` | For an `imap` account | Provider default | IMAP server. See [Servers](#providers-and-servers). |
| `smtp` | To send through an `imap` account | Provider default | SMTP server, with the same fields as `imap`. |
| `username` | No | The address | Login name for a password, and the user an OAuth token signs in as. |
| `password` | One of `password`, `oauth`, `connection` | | Password or app password. |
| `oauth` | One of `password`, `oauth`, `connection` | | Refresh-token credentials. See [OAuth](#oauth). |
| `connection` | One of `password`, `oauth`, `connection` | | A connection whose token signs in. See [Connection](#connection). |

Read passwords and tokens from [secrets](/writing-workflows/secrets), which are masked in logs. References in account fields are filled in when the run starts.

The mailbox decides which sign-in works:

| Mailbox | Sign-in |
| --- | --- |
| Gmail, Google Workspace | `provider: google`, and `password` with an app password, which you create on the provider's site. [`connection`](#connection) and [`oauth`](#oauth) also work. |
| iCloud, Yahoo, Fastmail | `password` with an app password, and the provider's servers in `imap` and `smtp` |
| Microsoft 365, Outlook.com | `provider: microsoft`, and [`connection`](#connection) or [`oauth`](#oauth). They do not accept passwords over IMAP. |
| Any other mail server | `password` or [`connection`](#connection), and the server in `imap` and `smtp`. See [Mail Servers](#providers-and-servers). |

To use an account in every DAG of a [namespace](/web-ui/namespaces), define it in the namespace's [base config](/server-admin/base-config#mail-accounts), the file with the settings that its DAGs share. An entry in a DAG replaces the whole base entry for the same address.

## Find Email

`mail.search` lists email in one folder. An email matches when it meets every filter given. The oldest matches come first, so a backlog is worked through in order.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `mailbox` | Yes | | Address of an account in `mail_accounts`. |
| `folder` | No | `INBOX` | Folder to search. |
| `unread` | No | `false` | Only unread email. |
| `from` | No | | Part of the sender's name or address, case-insensitive. |
| `subject` | No | | Part of the subject, case-insensitive. |
| `within` | No | | Only email received within a duration such as `30m`, `24h`, or `7d`. |
| `has_attachments` | No | `false` | Only email with at least one attachment. |
| `save_attachments` | No | `false` | Save attachments to the run's artifacts. See [Attachments](#attachments). |
| `limit` | No | `20` | Most emails to return, from 1 to 50. |

### Search Outputs

Read the results as `${steps.<step-id>.outputs.<name>}`. The outputs are fixed, so a `mail.search` or `mail.organize` step does not declare `output`, `outputs`, or `stdout.outputs`.

| Output | Type | Description |
| --- | --- | --- |
| `messages` | array | The emails found, oldest first. |
| `count` | integer | How many emails `messages` holds. |
| `truncated` | boolean | Whether any text was shortened, or any email left out, to fit the output limit. |

Each email in `messages` has these fields:

| Field | Description |
| --- | --- |
| `id` | The email, for `mail.organize` and `in_reply_to`. See [Email IDs](#email-ids). |
| `message_id` | The Message-ID header without angle brackets, or empty. |
| `folder` | The folder the email is in. |
| `from_name`, `from_address` | Sender's display name and address. |
| `to`, `cc` | Arrays of recipient and copied addresses. |
| `subject` | Subject. |
| `date` | When the email was sent, as the email itself says, or when it was received if it has no date. RFC 3339. |
| `unread`, `flagged` | Booleans. |
| `text` | The plain-text body, or the HTML body converted to text, at most 10,000 characters. |
| `attachments` | `{name, content_type, size, path}` for each attachment. `path` is set only when attachments are saved. |

The output limit is 900 KiB, or the DAG's `max_output_size` less 64 KiB when that is smaller. Over it, `text` values are shortened further, then the newest emails are left out, so the oldest stay first in line for the next run.

### Attachments

With `save_attachments: true`, the step writes each attachment under `mail/<step name>/` in the run's [artifacts](/writing-workflows/artifacts), and `path` holds the saved file's absolute path. File names are made safe for the file system and numbered to stay unique. An attachment larger than 25 MiB is cut there without an error, and `size` is then the size of the cut file. Writing `save_attachments: true` turns on artifact storage for the run.

```yaml
secrets:
  - name: BILLING_MAIL_PASSWORD
    ref: mail/billing

mail_accounts:
  billing@example.com:
    provider: google
    password: ${BILLING_MAIL_PASSWORD}

steps:
  - id: invoices
    action: mail.search
    with:
      mailbox: billing@example.com
      subject: invoice
      has_attachments: true
      save_attachments: true

  - id: record
    depends: invoices
    run: ./record-invoices.sh
    env:
      - INVOICES: ${steps.invoices.outputs.messages}
```

To have a model read the saved attachments, pass the same `messages` output to the [`files`](/step-types/llm/files) of a `chat.completion` step.

## Organize Email

`mail.organize` marks email, moves it, or both. For each email it applies `mark`, then `move`. Nothing is deleted permanently.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `mailbox` | Yes | | Address of an account in `mail_accounts`. |
| `emails` | Yes | | One email or a list. See below. |
| `mark` | One of `mark`, `move` | | `read`, `unread`, `flagged`, or `unflagged`. |
| `move` | One of `mark`, `move` | | `folder`, `archive`, or `trash`. |
| `folder` | For `move: folder`, unless each email has `move_to` | | Destination folder, created when missing. |
| `dry_run` | No | `false` | Report what would change and change nothing. |

- **`emails`** takes email IDs, or objects with an `id`, such as emails from `mail.search`. Pass a whole search result with `${steps.<id>.outputs.messages}`, or one email of a loop with `${foreach.<as>}`. Any other text that holds a JSON object or array works too.
- **`move_to`** in an object replaces `folder` for that email. The object's own `folder` field says where the email is, not where to move it.
- **`archive`** moves to the account's archive folder, or to its folder for all mail when there is none, as on Gmail. **`trash`** moves to its trash folder. The mail server says which folders these are, so their names do not matter.
- An email someone already moved or deleted is skipped and listed in `missing`. It does not fail the step.

| Output | Type | Description |
| --- | --- | --- |
| `changed` | integer | How many emails changed, or with `dry_run`, how many would. |
| `missing` | array | IDs of emails that were no longer in their folder. |

A step that decides where each email goes can hand its answer straight to `mail.organize`. Here a script writes `moves=` and a JSON list of `{"id": ..., "move_to": ...}` to its [output file](/writing-workflows/outputs):

```yaml
secrets:
  - name: TEAM_MAIL_PASSWORD
    ref: mail/team

mail_accounts:
  team@example.com:
    provider: google
    password: ${TEAM_MAIL_PASSWORD}

steps:
  - id: find
    action: mail.search
    with:
      mailbox: team@example.com
      unread: true

  - id: route
    depends: find
    run: ./choose-folders.sh >> "$DAGU_OUTPUT_FILE"
    env:
      - MESSAGES: ${steps.find.outputs.messages}
    outputs:
      - name: moves

  - id: file
    depends: route
    action: mail.organize
    with:
      mailbox: team@example.com
      emails: ${steps.route.outputs.moves}
      mark: read
      move: folder
```

## Send and Reply

`mail.send` with `mailbox` sends through that account's SMTP server, or through the [Gmail API](#gmail-api), instead of the DAG-level `smtp` block. `from` defaults to the account's address. The other fields work as in [Mail](/step-types/mail).

`in_reply_to` makes the message a reply to one email of the account. It takes an email ID or an email object. Before sending, the action reads that email without changing it:

- `to` defaults to the email's Reply-To address, or its sender.
- `subject` defaults to `Re: ` and the email's subject, unless it already starts with `Re:`.
- The reply carries `In-Reply-To` and `References`, so mail clients show it in the same conversation. On Gmail, it also joins the Gmail conversation.

An explicit `to` or `subject` replaces the default.

```yaml
secrets:
  - name: SUPPORT_MAIL_PASSWORD
    ref: mail/support

mail_accounts:
  support@example.com:
    provider: google
    password: ${SUPPORT_MAIL_PASSWORD}

steps:
  - id: find
    action: mail.search
    with:
      mailbox: support@example.com
      unread: true

  - id: each
    depends: find
    foreach:
      items: ${steps.find.outputs.messages}
      as: email
      key: ${foreach.email.id}
      max_concurrent: 1
      steps:
        - id: acknowledge
          action: mail.send
          with:
            mailbox: support@example.com
            in_reply_to: ${foreach.email.id}
            message: Thanks for writing. We will get back to you within a day.

        - id: done
          depends: acknowledge
          action: mail.organize
          with:
            mailbox: support@example.com
            emails: ${foreach.email.id}
            mark: read
```

## Process Each Email Once

Search with `unread: true`, and mark each email read, or move it, once its work is done:

- **Work per email**, such as a ticket or a reply: put `mail.organize` last inside the `foreach`, as in the [Quick Start](#quick-start). A failed email stays unread and the next run retries it alone. The `foreach` step is then partially succeeded, so the steps after it still run.
- **Work on the whole batch**, such as a daily summary: one `mail.organize` step at the end with `emails: ${steps.<search-id>.outputs.messages}`.

Marking after the loop instead of inside it leaves every email unread when one fails, so the next run repeats work already done. A step that succeeds just before its mark fails runs again next time.

### Email IDs

The `id` of an email has no meaning of its own. It stays valid for the same account while the email stays in its folder. After the email moves, or the server renumbers the folder, the ID no longer finds it.

`message_id` does not change when the email moves. Compare it against a record of handled emails to recognize one seen before, for example after someone marks it unread again.

## Safety

The sender of an email controls its subject, text, names, and attachment file names.

- Do not put email fields inside `run` or `command`. A substituted value becomes part of the command, so a subject with shell syntax would run on the host. Pass fields through `env` and read `"$NAME"`, as the examples on this page do.
- Treat email text as untrusted input to an AI agent that can run commands or change files. A [model call](/step-types/llm/) that only answers is safer.
- `save_attachments` writes files the sender chose. Inspect them before opening them with other tools.

## Sign In Without a Password

### Connection

A [connection](/features/connections/mail) is a sign-in that Dagu keeps under a name. You sign in once, in the UI or the CLI, and the account names the connection. Dagu refreshes the token, saves a new refresh token when the provider sends one, and sends the token only to IMAP and SMTP servers on the connection's bound hosts, with a verified certificate:

```yaml
mail_accounts:
  support@example.com:
    imap:
      host: mail.example.com
    smtp:
      host: mail.example.com
    connection: support-mail

steps:
  - id: find
    action: mail.search
    with:
      mailbox: support@example.com
      unread: true
```

`connection` cannot be combined with `skip_tls_verify` or `tls_cert_sha256`. A `google` account with `connection` uses IMAP and SMTP, not the Gmail API. To move an `oauth` block's refresh token into a connection, see [Move From `oauth` Blocks](/features/connections/import).

### OAuth

Use `oauth` when you already have a refresh token, the value that a provider gives out after a person signed in. Before each IMAP or SMTP connection, the action exchanges it for an access token and signs in with `XOAUTH2`. Access tokens never appear in logs, outputs, or run status.

`oauth.provider` decides the other fields:

- **`google_refresh`** needs `client_id`, `client_secret`, and `refresh_token`. It takes no `scopes`.
- **`microsoft_refresh`** needs `client_id` and `refresh_token`. `tenant_id` (default `common`), `client_secret`, and `scopes` are optional. Without `scopes`, it asks for the mail permissions that were granted, `https://outlook.office.com/.default`. `offline_access` is always added.

```yaml
secrets:
  - name: SUPPORT_MAIL_TOKEN
    ref: mail/support-token

mail_accounts:
  support@contoso.com:
    provider: microsoft
    oauth:
      provider: microsoft_refresh
      client_id: 00000000-0000-0000-0000-000000000000
      refresh_token: ${SUPPORT_MAIL_TOKEN}
      scopes:
        - https://outlook.office.com/IMAP.AccessAsUser.All
        - https://outlook.office.com/SMTP.Send

steps:
  - id: find
    action: mail.search
    with:
      mailbox: support@contoso.com
      unread: true
```

A Microsoft 365 shared mailbox signs in as its own address with the token of a member who can open it, so leave `username` unset.

::: warning Keeping a refresh token current
Dagu does not store a new refresh token that the provider returns, so the configured one must stay valid. Getting the token, through the provider's consent screen, happens outside Dagu. Microsoft ends a refresh token after 90 days, so replace the secret before then, or use a [connection](#connection), which stores new tokens.
:::

### Gmail API

A `google` account with `oauth` reaches its mailbox through the Gmail API instead of IMAP and SMTP. All three actions use the API.

- The account has no servers. Setting `imap`, `smtp`, or `username` fails validation.
- Folders are Gmail labels. The names Gmail shows over IMAP, such as `[Gmail]/Sent Mail` or `[Gmail]/Trash`, map to their labels. Searching a folder other than Spam or Trash leaves out email in either.
- A search examines at most the newest 2,000 emails that match `folder`, `unread`, `within`, and `has_attachments`, and returns the oldest matches among them. `truncated` is `true` when Gmail lists more.
- The refresh token must grant `https://www.googleapis.com/auth/gmail.modify` or `https://mail.google.com/`, and the Google Cloud project of `client_id` must have the Gmail API enabled.

```yaml
secrets:
  - name: OPS_MAIL_CLIENT_SECRET
    ref: mail/ops-client-secret
  - name: OPS_MAIL_TOKEN
    ref: mail/ops-token

mail_accounts:
  ops@example.com:
    provider: google
    oauth:
      provider: google_refresh
      client_id: 1234567890-abc.apps.googleusercontent.com
      client_secret: ${OPS_MAIL_CLIENT_SECRET}
      refresh_token: ${OPS_MAIL_TOKEN}

steps:
  - id: find
    action: mail.search
    with:
      mailbox: ops@example.com
      folder: "[Gmail]/Sent Mail"
      within: 24h
```

## Mail Servers {#providers-and-servers}

A `google` or `microsoft` account needs no server settings. For any other account, name the server that Dagu reads from in `imap`, and the one it sends through in `smtp`:

```yaml
secrets:
  - name: BILLING_MAIL_PASSWORD
    ref: mail/billing

mail_accounts:
  billing@example.com:
    username: billing
    imap:
      host: mail.example.com
    smtp:
      host: mail.example.com
      security: starttls
    password: ${BILLING_MAIL_PASSWORD}

steps:
  - id: find
    action: mail.search
    with:
      mailbox: billing@example.com
      within: 24h
```

Every connection uses TLS. An account with no SMTP server can find and organize email but not send it.

The other two providers have these servers by default:

| Provider | IMAP | SMTP |
| --- | --- | --- |
| `google` | `imap.gmail.com:993`, `tls` | `smtp.gmail.com:465`, `tls` |
| `microsoft` | `outlook.office365.com:993`, `tls` | `smtp.office365.com:587`, `starttls` |

An `imap` or `smtp` block overrides the provider default field by field:

| Field | Default | Description |
| --- | --- | --- |
| `host` | Provider default | Server host name. |
| `port` | Standard port | 993 for IMAP or 465 for SMTP with `tls`; 143 or 587 with `starttls`. Changing only `security` switches to that mode's port. |
| `security` | `tls` | `tls` connects with TLS. `starttls` upgrades the connection and fails when the server does not offer STARTTLS. |
| `skip_tls_verify` | `false` | Accept any server certificate. Prefer `tls_cert_sha256`. |
| `tls_cert_sha256` | | Accept only the certificate with this SHA-256 fingerprint: 64 hex characters, colons allowed. The chain is not verified. Wins over `skip_tls_verify`. |

### Servers With Their Own Certificate

A server with a self-signed or private-CA certificate fails the default check. Pin its certificate with `tls_cert_sha256` rather than accepting any certificate with `skip_tls_verify`, which also accepts one from an attacker on the network path:

```yaml
secrets:
  - name: OPS_MAIL_PASSWORD
    ref: mail/ops

mail_accounts:
  ops@example.com:
    imap:
      host: mail.internal.example.com
      tls_cert_sha256: 9f2c4e71a0b85d36c1e7f40a29b6d8e53c7a1f04b9e2d6c8a3f5170e4b9d2c6a
    password: ${OPS_MAIL_PASSWORD}

steps:
  - id: find
    action: mail.search
    with:
      mailbox: ops@example.com
      within: 24h
```

Print the fingerprint with OpenSSL, adding `-starttls imap` or `-starttls smtp` for a STARTTLS port, and copy the value after `Fingerprint=`:

```bash
openssl s_client -connect mail.internal.example.com:993 </dev/null 2>/dev/null \
  | openssl x509 -noout -fingerprint -sha256
```

Update the pin when the server's certificate is renewed. Until then, connections fail with `server certificate SHA-256 <hash> does not match tls_cert_sha256`.

## Troubleshooting

| Error | Cause | Fix |
| --- | --- | --- |
| `mail account "<address>" is not configured` | `mailbox` names an address missing from `mail_accounts`. | Add the account to the DAG or its base config. |
| `set exactly one of password or oauth` | The account has both, or no sign-in at all. | Set one of them, or `connection`. |
| `imap.host is required` | An `imap` account without an IMAP server. | Set `imap.host`, or set `provider`. |
| `sign-in is no longer valid (invalid_grant)` | The provider revoked or expired the refresh token. | Get a new token and update the secret. |
| `the sign-in does not grant Gmail access` | A Gmail API token without the Gmail scope. | Grant `gmail.modify` or `https://mail.google.com/`. |
| `save_attachments requires artifact storage` | The DAG sets `artifacts.enabled: false`, or `save_attachments` comes from a reference, which does not turn storage on. | Remove `artifacts.enabled: false`, or set it to `true`. |
| `in_reply_to requires mailbox` | A reply without `with.mailbox`. | Name the account the email was found in. |
| `in_reply_to: the email is no longer in its folder` | The email moved or was deleted before the reply. | Reply before moving the email. |
| `mail.organize requires with.mark or with.move` | The step neither marks nor moves. | Set `mark`, `move`, or both. |

A step fails when nothing moves between Dagu and the mailbox for two minutes. Changes that `mail.organize` already made stay.
