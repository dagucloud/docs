---
description: Move the refresh token of a mail oauth block into a connection with dagu connection import, without a new consent, and replace the block with connection. Experimental.
---

# Move From `oauth` Blocks

::: warning Experimental
Connections are experimental and off by default. Turn them on with `experimental_connections: true` in `config.yaml`, or `DAGU_EXPERIMENTAL_CONNECTIONS=true`. See [Turn Connections On](/features/connections/#turn-connections-on).
:::

An `oauth` block in a [mail account](/step-types/mailbox#oauth) or in [`smtp`](/writing-workflows/email-notifications#oauth-2-0) holds a refresh token in the DAG's secrets. Dagu never stores the new refresh token a provider returns there, so each copy of the block refreshes on its own and stops working when its token expires. A [connection](/features/connections/mail) keeps one refresh token, saves each rotated one, and reports a revoked sign-in.

The `oauth` blocks keep working. They are deprecated, and the editor warns on each one.

## The Editor Warning

While connections are on, the DAG editor warns on each `oauth` block in `mail_accounts` and `smtp`, and points to its replacement:

| Block | Warning |
| --- | --- |
| `google_refresh` or `microsoft_refresh` | Move its refresh token into a connection with `dagu connection import`, and name the connection with `connection:` instead |
| `google_refresh` in a `provider: google` mail account | The same, and only when the token was granted `https://mail.google.com/`. See [The Gmail API Caveat](#the-gmail-api-caveat) |
| `microsoft` | Name an `oauth2` connection with the client credentials grant with `connection:` instead. It holds no refresh token to import |
| `google_service_account` | None. No connection replaces it yet |

- An `smtp` block without `host` also says to set the host that the `oauth` block implied, since `smtp` with `connection` needs one.
- The warnings cover the DAG's first YAML document only. A base config's blocks and a local sub-DAG's blocks get none.
- A warning blocks no save.

## Import a Refresh Token

`dagu connection import` creates a connected `oauth2` connection from a refresh token, with no consent screen. It needs `manager` or above in the namespace.

```mermaid
flowchart LR
    B["oauth block"] -->|dagu connection import| C["Connection"]
    C -->|replace the block| R["connection: in YAML"]

    style C stroke:#f59e0b,stroke-width:1.6px
    style R stroke:#22c55e,stroke-width:1.6px
```

**1. Register the client.** An admin registers the client that issued the token as an [`oauth2` app](/features/connections/oauth2#oauth-app-fields) with a `web` or `desktop` client type: its authorization URL, token URL, client ID, and client secret, if it has one, as the `oauth` block names them. The import refuses an app without an authorization URL, which a reconnect uses. For Gmail, put `access_type=offline` in it, as [Gmail](/features/connections/mail#gmail) shows. With `--device-code`, the app needs a `public` client and a device authorization URL instead.

The import refreshes the token once. A provider that rotates refresh tokens then refuses the old one, so the `oauth` blocks that hold it fail until step 3 replaces them. Pause the DAGs that use the token until then.

**2. Import the token**, naming the app, the scopes, and the mail servers as bound hosts. `--namespace` names the namespace of the DAGs that hold the token, since a DAG finds only its own namespace's connections. When DAGs of several namespaces hold it, import it into one, and [add a connection](/features/connections/#add-a-connection) in each other namespace before you resume their DAGs:

```bash
dagu connection import ops-mail --namespace ops --app mail-client \
  --scopes openid,email,https://mail.google.com/ \
  --bound-host imap.gmail.com --bound-host smtp.gmail.com \
  --refresh-token-stdin < token.txt
```

Dagu fetches a token with the refresh token once. When the provider accepts it, the connection is created `connected`, with the granted scopes from the token response:

```text
Imported connection ops-mail, signed in as ops@example.com.
Replace every oauth block that holds this refresh token with:
  connection: ops-mail
A copy left behind refreshes on its own and stops working when its token expires.
With a provider that revokes reused tokens, the two copies can break each other.
```

- The account comes from an ID token, which the provider returns only for the `openid` scope. Without one, the first line says the server names no account.
- When other connections in the namespace hold the same account through the same client, the CLI adds `Warning: <names> in this namespace hold the same account through the same client.`

**3. Replace every `oauth` block** that holds the token with `connection:`, and delete the token's secret:

```yaml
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

| Flag | Meaning |
| --- | --- |
| `--app` | The `oauth2` app of the client that issued the token, by ID or name. Required |
| `--scopes` | The scopes the connection asks for at a reconnect, separated by commas or spaces. Repeat it for more. Required |
| `--bound-host` | A host that may receive the token. Repeat it, or give a comma-separated list. Required |
| `--refresh-token-stdin` | Read the token from the first line of stdin. Without a terminal it is required. On a terminal, the CLI asks for the token without echo either way |
| `--device-code` | Create a device code connection, which [reconnects](/features/connections/oauth2#device-code) with a code. Needs an app with a `public` client and a device authorization URL |
| `--namespace` | The namespace that owns the connection. Default: `DAGU_NAMESPACE`, else the namespace of the current directory, else `default`. Not with a remote context |

`POST /connections/{name}/import` does the same through the REST API. The Web UI has no import.

## The Gmail API Caveat

A `provider: google` mail account with an `oauth` block reads mail through the [Gmail API](/step-types/mailbox#gmail-api). The same account with `connection` reads it over IMAP and SMTP, which accept only a token with the `https://mail.google.com/` scope. Import gives no new consent, so it cannot add that scope.

- When the token was granted `https://mail.google.com/`, import it, and add `--bound-host imap.gmail.com --bound-host smtp.gmail.com`.
- When it was granted only a Gmail API scope, such as `https://www.googleapis.com/auth/gmail.modify`, the import succeeds, but IMAP refuses the token. [Add a new connection](/features/connections/mail#gmail) that asks for `https://mail.google.com/` instead.

`dagu connection show` and the connection page list the granted scopes.

## When an Import Is Not Possible

| Case | What happens | Instead |
| --- | --- | --- |
| The provider refuses the token, as after a revocation or expiry | The import fails with the provider's error. Nothing is stored | Sign in with `dagu connection add oauth2` |
| The token fetch fails for a reason that may pass, such as HTTP 503 | The import fails. Nothing is stored | Run the import again |
| A connection on this server holds the token, or was imported from it | Refused, even after the provider rotated it, so two connections never share one grant | Sign in with `dagu connection add oauth2`. Some providers return the same refresh token to every consent of one account and client; see [Refresh Token Limits](/features/connections/security#refresh-token-limits) |
| No `oauth2` app for the token's client exists | Refused. An `oauth2` app is registered from its endpoints and client ID, not from a client file | Ask an admin to register the app |
| `microsoft` or `google_service_account` block | Nothing to import: neither holds a refresh token | See [The Editor Warning](#the-editor-warning) |
| A Gmail API token without `https://mail.google.com/` | Imported, but IMAP and SMTP refuse it | See [The Gmail API Caveat](#the-gmail-api-caveat) |

Imports run one at a time in each Dagu process. Two frontend replicas that import the same token at the same moment can both succeed, so import each token once.
