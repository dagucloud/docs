---
description: Move the refresh token of a mail oauth block into a connection with dagu connection import, without a new consent, and replace the block with connection.
---

# Move From `oauth` Blocks

An `oauth` block in a [mail account](/step-types/mailbox#oauth) or in [`smtp`](/writing-workflows/email-notifications#oauth-2-0) reads a refresh token from the DAG's secrets. When the provider replaces this token, Dagu cannot save the new one there. So each copy of the block stops working when its token expires.

A [connection](/features/connections/mail) keeps one refresh token, saves each new one, and tells you when the sign-in was revoked. `dagu connection import` turns the token of an `oauth` block into a connection, without a new sign-in.

The `oauth` blocks keep working. They are deprecated, and the editor [warns](#the-editor-warning) on those that a connection can replace.

## Import a Refresh Token

You need the role `manager` or above in the namespace, and an admin for the first step. The UI has no import. For a Gmail account, first [check the scope of the token](#the-gmail-api-caveat).

::: warning Pause the DAGs that use the token
The import uses the refresh token once. Some providers then replace it and refuse the old one, so the `oauth` blocks that hold it fail until step 3 replaces them.
:::

**1. Register the client.** An admin registers the client that the token was issued to as an [`oauth2` app](/features/connections/oauth2#oauth-app-fields). The app needs:

- the client ID of the `oauth` block, and its client secret, if it has one
- the authorization URL and the token URL of the provider. The import refuses an app without an authorization URL, because a later reconnect uses it
- the client type `web` or `desktop`

To reconnect later with a [device code](/features/connections/oauth2#device-code), import with `--device-code`. The app then needs a `public` client and a device authorization URL instead.

**2. Import the token.** Name the app, the scopes, and the mail servers as bound hosts. `--namespace` names the namespace of the DAGs that hold the token:

```bash
dagu connection import ops-mail --namespace ops --app mail-client \
  --scopes openid,email,https://mail.google.com/ \
  --bound-host imap.gmail.com --bound-host smtp.gmail.com \
  --refresh-token-stdin < token.txt
```

When the provider accepts the token, the connection is **Connected** at once, with the scopes that the provider reports as granted:

```text
Imported connection ops-mail, signed in as ops@example.com.
Replace every oauth block that holds this refresh token with:
  connection: ops-mail
A copy left behind refreshes on its own and stops working when its token expires.
With a provider that revokes reused tokens, the two copies can break each other.
```

- The provider names the account only for the scope `openid`. Without it, the first line says that the server names no account.
- When other connections in the namespace hold the same account through the same client, the CLI adds `Warning: <names> in this namespace hold the same account through the same client.`
- A DAG finds only the connections of its own namespace. When DAGs of several namespaces hold the token, import it into one of them. In each other namespace, [add a connection](/features/connections/#add-a-connection) with a sign-in of its own.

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
| `--namespace` | The namespace that owns the connection. Default: `DAGU_NAMESPACE`, else the namespace of the current directory, else `default`. With a remote context, the current directory does not count |

`POST /connections/{name}/import` does the same through the REST API.

## Check the Scope of a Gmail Token {#the-gmail-api-caveat}

A `provider: google` mail account with an `oauth` block reads mail through the [Gmail API](/step-types/mailbox#gmail-api). The same account with `connection` reads it over IMAP and SMTP, which accept only a token with the `https://mail.google.com/` scope. An import cannot add this scope to a token that lacks it.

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
| A Gmail API token without `https://mail.google.com/` | Imported, but IMAP and SMTP refuse it | See [Check the Scope of a Gmail Token](#the-gmail-api-caveat) |

Imports run one at a time in each Dagu process. Two frontend replicas that import the same token at the same moment can both succeed, so import each token once.

## The Editor Warning

While connections are on, the DAG editor warns on each `oauth` block in `mail_accounts` and `smtp`, and points to its replacement:

| Block | Warning |
| --- | --- |
| `google_refresh` or `microsoft_refresh` | Move its refresh token into a connection with `dagu connection import`, and name the connection with `connection:` instead |
| `google_refresh` in a `provider: google` mail account | The same, and only when the token was granted `https://mail.google.com/`. See [Check the Scope of a Gmail Token](#the-gmail-api-caveat) |
| `microsoft` | Name an `oauth2` connection with the client credentials grant with `connection:` instead. It holds no refresh token to import |
| `google_service_account` | None. No connection replaces it |

- An `smtp` block without `host` also says to set the host that the `oauth` block implied, since `smtp` with `connection` needs one.
- The warnings cover the DAG's first YAML document only. A base config's blocks and a local sub-DAG's blocks get none.
- A warning blocks no save.
