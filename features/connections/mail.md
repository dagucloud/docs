---
description: Sign in to IMAP and SMTP with a connection's token in mail accounts, a DAG's smtp, and the notification SMTP settings, with no password or refresh token in YAML.
---

# Use Connections for Mail

A connection signs in to your mail servers, so the DAG holds no password or refresh token. When the sign-in ends, one reconnect repairs every DAG that uses it. You can name a connection in three places:

| Where | Field | Used by |
| --- | --- | --- |
| [Mail accounts](#mail-accounts) | `mail_accounts.<address>.connection` | `mail.search`, `mail.organize`, and `mail.send` with `mailbox` |
| [A DAG's `smtp`](#a-dag-s-smtp) | `smtp.connection` | `mail.send` without `mailbox`, and the DAG's `mail_on` emails |
| [Notification SMTP settings](#notification-smtp-settings) | The notification connection | Email channels of the UI's notification rules |

## What the Connection Needs

[Add an `oauth2` connection](/features/connections/oauth2) with these settings:

- **Scopes**: whatever the mail server's IMAP and SMTP sign-in needs, plus `openid` to show the account and the scope that returns a refresh token, such as `offline_access`.
- **Bound hosts**: each IMAP and SMTP host. A bound host without a port matches IMAP on 993, and SMTP on 465 or 587. Add `host:port` for any other port, such as `mail.example.com:143` for IMAP with STARTTLS.

The mail server must accept the token through `XOAUTH2`. Dagu sends the token only to a server on the bound hosts, over TLS with a verified certificate. It checks both first, and does not sign in to a server that fails either check.

Do not name an `mcp` connection for mail. Its token is only for its MCP server, and the editor warns about it.

## Mail Accounts

Name the connection in place of `password` or `oauth`:

```yaml
labels:
  - workspace=ops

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

- `connection` cannot be combined with `password` or `oauth`, even an empty one.
- The account keeps its `provider`, `imap`, and `smtp` blocks, as [Mail Accounts](/step-types/mailbox#mail-accounts) describes. An `imap` account needs `imap.host`, and `smtp.host` to send. A `google` or `microsoft` account takes its provider's servers.
- `skip_tls_verify` and `tls_cert_sha256` cannot be combined with `connection`, since either lets another server take the token. Validation fails.
- `username` is the user that signs in. It defaults to the address.
- A `google` account with `connection` reads mail over IMAP and SMTP, not the [Gmail API](/step-types/mailbox#gmail-api) that a `google` account with `oauth` uses. See [Gmail](#gmail).
- Dagu does not check that the address belongs to the connection's account. The mail server decides which mailboxes the token opens.

`mail_accounts` in a [base config](/server-admin/base-config#mail-accounts) can name a connection too. Each run then uses the connection of that name in its own workspace.

### Gmail

Gmail's IMAP and SMTP accept only a token with the scope `https://mail.google.com/`. Add an `oauth2` connection with:

- **App:** Google's authorization URL, `https://accounts.google.com/o/oauth2/v2/auth`. Dagu then asks Google for a refresh token by itself.
- **Scopes:** `openid`, `email`, and `https://mail.google.com/`.
- **Bound hosts:** `imap.gmail.com` and `smtp.gmail.com`.

```yaml
labels:
  - workspace=ops

mail_accounts:
  ops@example.com:
    provider: google
    connection: ops-mail

steps:
  - id: find
    action: mail.search
    with:
      mailbox: ops@example.com
      within: 24h
```

`provider: google` sets the servers `imap.gmail.com:993` and `smtp.gmail.com:465`.

Do not use a **Google Workspace** connection here. Its `gmail` service is for the Gmail API and Gmail's MCP server, and asks for neither the scope `https://mail.google.com/` nor the IMAP and SMTP hosts.

## A DAG's `smtp`

`smtp.connection` signs in `mail.send` steps without `mailbox`, and the emails that `mail_on` sends:

```yaml
labels:
  - workspace=ops

smtp:
  host: smtp.example.com
  username: alerts@example.com
  connection: alerts-mail

mail_on:
  failure: true

error_mail:
  from: alerts@example.com
  to: oncall@example.com

steps:
  - id: report
    action: mail.send
    with:
      from: alerts@example.com
      to: team@example.com
      subject: Nightly report
      message: The nightly run finished.
```

- `host` and `username` are required. `password` and `oauth` are not allowed.
- `port` defaults to 587. The port picks the transport: TLS from the first byte on 465, and STARTTLS on any other port.
- `host` must be one of the connection's bound hosts.
- A DAG's `smtp` that names a connection replaces a base config's `smtp` as a whole, as an `oauth` block does. When a base config has `smtp.connection`, each run uses the connection of that name in its own workspace.

## Notification SMTP Settings

The email channels of the UI send through the **Email delivery** settings on the Notifications page. These settings can sign in through a connection of their own, the notification connection:

- It is one `oauth2` connection that belongs to no workspace. No DAG can name it.
- Whoever may change the notification settings manages it: `developer` or above, or `admin` when namespaces are on.
- It takes the authorization code [grant](/features/connections/oauth2#grants) or, added by an admin, the client credentials grant. It does not take the device code grant.

To set it up:

1. On **Notifications**, click **Configure** on the **Email delivery** card, and pick **Notification connection** under **SMTP authentication**.
2. Enter the SMTP host, port, username, and default sender, all required, and save. The host must be one of the connection's bound hosts. The port picks TLS or STARTTLS as [a DAG's `smtp`](#a-dag-s-smtp) does.
3. The **Notification connection** panel appears. Pick an `oauth2` app, enter the scopes and the bound hosts, which include the SMTP host, and click **Create**. An admin also picks the grant.
4. Click **Connect** and sign in as [Sign In](/features/connections/#sign-in) describes. A client credentials connection fetches its token on create instead.

The panel shows the connection's status, account, and bound hosts:

- **Reconnect** signs in again. For a client credentials connection it fetches a new token, and only an admin sees it.
- **Remove** deletes the connection and its tokens. Email notifications that sign in through it then fail until a new one is connected.
- The **Notifications** navigation item has a badge while the connection needs a reconnect.

When it breaks or works again, the global rules send **Connection needs attention** or **Connection restored** to every channel except email, since email would sign in through the broken connection. The message names the notification settings page as the place to reconnect.

The REST API serves it at `/notification-settings/connection`, with `authorization` paths that work as those of `/connections/{name}`. `POST /notification-settings/connection/token` fetches a client credentials token again and needs `admin`. `dagu connection` does not manage it.

## When a Mail Connection Fails {#checks-at-use}

A run does not check mail connections before its first step. Dagu checks one when a step or an email signs in with it:

- **No connection of that name in the run's workspace:** The step or email fails. A DAG that never sends or reads mail through the account or `smtp` runs without the connection.
- **The connection needs a sign-in:** A `pending` or `needs_reconnect` connection, or one whose app is `invalid`, fails the step with `reconnect required: connection "<name>": <reason>`, without calling the provider.
- **The server is not on the bound hosts, or has no verified certificate:** The step fails before Dagu sends the token.
- **The server refuses the token:** Dagu refreshes the token once, if it is still the stored one and over a minute old, and signs in again. A second refusal fails the step.

Steps that depend on a failed step do not run and are marked `aborted`, unless [`continue_on`](/writing-workflows/continue-on) says otherwise. Steps that do not depend on it keep running.

A `mail_on` email uses the connection only when it is sent. A failed email is logged as `Mail notification failed`, and the run's status does not change.

No mail step prints the token, and its errors show none.

## Move From `oauth` Blocks

An `oauth` block in a mail account or in `smtp` keeps working. While connections are on, the editor marks it deprecated, except a `google_service_account` block, which no connection replaces. To turn its refresh token into a connection without a new sign-in, see [Move From `oauth` Blocks](/features/connections/import).
