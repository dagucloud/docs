---
description: Connect any OAuth 2.0 server from the UI or the CLI, with the authorization code, device code, or client credentials grant, and bind its token to the hosts you name.
---

# Connect an OAuth 2.0 Server

Connect any service that uses OAuth 2.0 by the URLs of its sign-in server. You name the permissions to ask for, called *scopes*, and the *bound hosts*, the only hosts that Dagu sends the token to.

What can use the connection:

- [`http.request`](/features/connections/steps#http-request) calls the API of the service.
- [`mcp.call`](/features/connections/steps#mcp-call) calls an MCP server on a bound host.
- [Mail accounts and `smtp`](/features/connections/mail) sign in to mail servers.
- Scripts can read the token, once an admin allows the [export](#token-export).

Setting up takes two parts:

1. An admin [registers a client at the provider](#register-the-client-at-the-provider) and adds it to Dagu as an [OAuth app](/features/connections/#oauth-apps-and-connections).
2. A manager of the namespace [adds a connection](#from-the-web-ui) on that app and signs in.

## Choose How to Sign In {#grants}

OAuth 2.0 has several ways to get a token, called *grants*. Pick one by who the steps act as:

| Grant | Steps act as | Sign-in | Client type |
| --- | --- | --- | --- |
| Authorization code | The account that signs in | [In a browser](/features/connections/#sign-in), which then returns to Dagu | `web` or `desktop` |
| [Device code](#device-code) | The account that signs in | A code entered on any device. No browser returns to Dagu | `public` |
| [Client credentials](#client-credentials) | The client itself | None. Dagu fetches the client's token | `web` or `desktop`, with a secret |

## Register the Client at the Provider

Create an OAuth client in the developer console of the provider. Note its client ID, its client secret if it has one, and the authorization URL and token URL of the provider.

For the authorization code grant, also register a redirect URI.

### Redirect URIs {#redirect-uris}

After the sign-in, the provider sends the browser to the redirect URI. The UI and the CLI show the exact URI before you sign in. It depends on the client type and on where you sign in:

| Mode | Used for | Redirect URI |
| --- | --- | --- |
| Server callback | A `web` client. The server needs a public URL, which the browser that signs in must reach | `<public URL>/oauth/callback`, such as `https://dagu.example.com/oauth/callback` |
| Loopback | A `desktop` client, when you sign in with the CLI on a machine that has a browser | `http://127.0.0.1:<port>/oauth/callback`, on a random port. The provider must accept any port (RFC 8252, section 7.3) |
| Paste | A `desktop` client, when you sign in from the UI or with `--no-browser` | `http://127.0.0.1:1/oauth/callback`. This page does not load. Copy its address from the browser into the UI or the CLI |

Without a public URL, use a `desktop` client, and register both of its URIs. The public URL of the server is the first of these that exists:

1. `public_url` in `config.yaml`. A server behind a reverse proxy needs it.
2. The URL of the [tunnel](/server-admin/tunnel).
3. The `localhost` address of a server without a proxy. If you open the UI at `http://localhost:8080`, or use the CLI with the `local` context, the redirect URI is `http://localhost:8080/oauth/callback`.

## Add the Connection From the UI {#from-the-web-ui}

1. Open **Connections** in the namespace that will own the connection, and click **New connection**.
2. Pick **Custom OAuth2**.
3. Pick an app that fits this server. When none exists, an admin sees the **Register an OAuth2 app** form at once. When apps exist, an admin clicks **Register another app**. Fill in the [app fields](#oauth-app-fields) and click **Register app**. A manager who finds no app sees what to ask an admin for.
4. Enter the name, such as `work-api`, the [scopes](#scopes), and the [bound hosts](#bound-hosts). All are required. An admin also picks the grant. A manager gets the grant that the app allows: **Sign in an account** when the server can receive its redirect, else **Sign in with a code**.
5. Click **Create and sign in**, then allow the access in the popup, or enter the code that the dialog shows, and confirm the account. With client credentials, click **Create**: the connection page opens with the token already fetched.

To change the scopes and bound hosts later, click **Edit scopes and hosts** on the connection page. New scopes of a signed-in connection need a [reconnect](/features/connections/#reconnect).

## Add the Connection From the CLI {#from-the-cli}

As an admin, register a new app and sign in with one command:

```bash
dagu connection add oauth2 work-api --namespace ops \
  --scopes openid,offline_access,read \
  --bound-host api.example.com \
  --authorize-url https://auth.example.com/authorize \
  --token-url https://auth.example.com/token \
  --revoke-url https://auth.example.com/revoke \
  --client-id dagu
```

As a manager, use an app that an admin already registered:

```bash
dagu connection add oauth2 work-api --namespace ops --app example \
  --scopes openid,offline_access,read --bound-host api.example.com
```

The CLI prints the client ID and the redirect URI, waits for the sign-in, asks you to confirm the account, and prints the result. Ctrl-C before you confirm cancels the sign-in and discards its tokens.

On a terminal, the CLI asks for what the [flags](#cli-flags) leave out. It also asks for the client secret of a new app, without echo. Leave it empty for a client without a secret. With `--device-code`, it asks for none.

To read the secret from a file or a pipe, add `--client-secret-stdin`, and give every other value as a flag. The CLI still needs a terminal for the sign-in, to confirm the account or paste the address. Without one, the authorization code grant fails before it registers the app.

## Scopes {#scopes}

A scope is one word of printable ASCII, without quotes or backslashes. In the UI, separate scopes with spaces. In the CLI, use commas or spaces, or repeat `--scopes`.

Besides the scopes of the API that you call, you usually need two more:

- **For a refresh token**, often `offline_access`. If the provider returns an access token that expires and no refresh token, the sign-in fails. An access token without an expiry needs no refresh token.
- **For the account name**, `openid`. The server then returns an ID token, and Dagu shows its email, preferred username, name, or subject as the account. Dagu accepts only an ID token that was issued to this client (`aud`). Without `openid`, the connection has no account.

The provider may grant fewer scopes than you asked for. The connection page shows the granted scopes.

## Bound Hosts {#bound-hosts}

Dagu sends the token only to the bound hosts, and only over HTTPS, or over TLS for mail. A bound host is a hostname, such as `api.example.com`, or `host:port`, such as `api.example.com:8443`. It has no scheme, path, or wildcard.

- The hostname matches without regard to case, ignoring one trailing dot.
- A subdomain does not match. `api.example.com` does not cover `eu.api.example.com`.
- An IP address matches only the same IP address.
- An entry without a port matches only port 443. An entry with a port matches only that port. Mail servers have [other default ports](/features/connections/mail#what-the-connection-needs).

No step field, parameter, or tool argument changes a connection's bound hosts. A [token export](#token-export) is the exception: a script that receives the token can send it anywhere.

## Sign In With a Device Code {#device-code}

With this grant (RFC 8628), the owner of the account enters a code on any device, such as a phone. Use it for a server with no public URL, or for a CLI over SSH with no browser on its host:

```mermaid
sequenceDiagram
    participant Y as You
    participant D as Server
    participant P as Provider
    Y->>D: Create and sign in
    D->>P: request a device code
    D->>Y: code and verification URL
    Y->>P: enter the code on any device
    loop until signed in
        D->>P: ask for the token
    end
    D->>Y: show the signed-in account
    Y->>D: confirm
```

The app needs a `public` client, with no client secret, and a device authorization URL.

- **In the UI:** Register the app as **Public client (device code)**. The grant is **Sign in with a code**. After **Create and sign in**, the dialog shows the code and where to enter it. **Reconnect** shows a new code.
- **In the CLI:** Add `--device-code`. To register the app too, also give the URLs and the client ID:

```bash
dagu connection add oauth2 lab-api --namespace ops --device-code \
  --scopes openid,offline_access,read --bound-host api.example.com \
  --device-url https://auth.example.com/device \
  --token-url https://auth.example.com/token --client-id dagu-cli
```

```text
On any device, open https://example.com/device and enter the code WDJB-MJHT
```

This command and `dagu connection reconnect` also print a URL that already holds the code, if the provider gives one.

- The sign-in ends after 10 minutes, or when the code expires, if that is sooner. You confirm the account as in other sign-ins.
- Dagu asks the provider for the token again and again, at the interval that the provider sets and at least 5 seconds apart. It slows down when the provider says so.
- A Dagu process waits for at most 16 of these sign-ins at once. Another start fails with `rate_limited`.

## Use Client Credentials {#client-credentials}

With the client credentials grant, no person signs in. The connection acts as the client, with no account and no refresh token. Only an admin adds one, or changes its scopes or bound hosts, and the app needs a client secret:

```bash
dagu connection add oauth2 reports --namespace ops --grant client_credentials \
  --app example --scopes reports.read --bound-host reports.example.com
```

The CLI asks no question after it creates the connection, so the command can run without a terminal. To register the app there too, read the secret from stdin:

```bash
dagu connection add oauth2 reports --namespace ops --grant client_credentials \
  --token-url https://auth.example.com/token --client-id reports-bot \
  --scopes reports.read --bound-host reports.example.com \
  --client-secret-stdin < client-secret.txt
```

- Dagu fetches the client's token when the connection is created, and again whenever it expires. When the first fetch fails, the connection stays **Not connected**, with the provider's error.
- **Reconnect** fetches a new token.
- New scopes take effect at once: Dagu discards the stored token and fetches one for the new scopes.
- When the provider refuses to give a token, the step fails, and the connection keeps its status. When the provider refuses the client itself (`invalid_client` or `unauthorized_client`), the [app becomes `invalid`](/features/connections/#status).

## Export the Token to a Script {#token-export}

`http.request` and `mcp.call` need no export. They keep the token out of the step's environment and send it only to bound hosts, so prefer them. For another program that takes a bearer token, read the connection's access token as a secret with `provider: connection`:

```yaml
secrets:
  - name: API_TOKEN
    provider: connection
    key: work-api

steps:
  - id: profile
    run: |
      curl -fsS -H "Authorization: Bearer $API_TOKEN" https://api.example.com/v1/me
```

`key` is the name of a connection in the run's namespace. It cannot be a reference, and `options` is not allowed for an `oauth2` connection.

An admin must first allow the export for the connection. Otherwise, the run fails before its first step, and the error names the connection. The UI and the CLI have no switch for it, so use the REST API:

```bash
curl -X PATCH "https://dagu.example.com/api/v1/connections/work-api?namespace=ops" \
  -H "Authorization: Bearer $DAGU_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"allowTokenExport": true}'
```

`dagu connection show` prints whether the export is on.

- **The script can send the token to any host.** The bound hosts do not apply. Dagu masks the exact value in logs like any secret, but nothing more.
- **The token is fetched once,** when the run starts. It stays valid for at least 50 minutes, or half the provider's token lifetime when that is shorter. For a step that runs longer, use `http.request` with `connection`, which asks for a fresh token when it needs one.
- **A connection that needs a reconnect fails the whole run,** because Dagu reads secrets before the first step. In a [base config](/server-admin/base-config), such a secret would fail every run of the namespace, so keep it in the DAG.

## Reference

### OAuth App Fields

| Field | Required | Meaning |
| --- | --- | --- |
| Name | Yes | Shown where you pick an app |
| Authorization URL | For the authorization code grant | Where the account signs in. Leave it empty for an app used only with the client credentials or device code grant |
| Token URL | Yes | Where Dagu fetches tokens |
| Revocation URL | No | Where Dagu revokes the refresh token of a removed connection (RFC 7009). Without it, Dagu revokes nothing |
| Device authorization URL | For the device code grant | Where Dagu asks for the code (RFC 8628) |
| Client ID | Yes | The client's ID at the provider |
| Client secret | For the client credentials grant | Leave it empty for a client without one. Dagu stores it encrypted and never shows it again |
| Client type | Yes | **Web application** (`web`) for the server callback, **Desktop app** (`desktop`) for a loopback or paste sign-in, or **Public client (device code)** (`public`) for the device code grant |
| PKCE | On by default | Protects the sign-in with a one-time code challenge (`S256`). Turn it off only for a server that rejects PKCE |
| Token auth | `client_secret_basic` by default | How the client sends its secret to the token and revocation URLs: HTTP Basic, or `client_secret_post` in the form. Dagu never tries the other way, so set it as the provider expects |
| Authorization parameters | No | Up to 16 more `key=value` parameters for the sign-in link, such as `access_type=offline`. They are not secret: every sign-in link shows them. Dagu refuses names that it sets itself, such as `client_id`, and names of credentials. For `accounts.google.com`, Dagu sends `access_type=offline` and `prompt=consent` unless you set them |

Every URL is HTTPS, or plain HTTP to a loopback address for local testing. A URL may not hold a user name, a password, a fragment, or a credential in its query.

### Flags of `dagu connection add oauth2` {#cli-flags}

| Flag | Meaning |
| --- | --- |
| `--namespace` | The namespace that owns the connection. Default: `DAGU_NAMESPACE`, else the namespace of the current directory, else `default`. With a remote context, the current directory does not count |
| `--scopes` | Scopes, separated by commas or spaces. Repeat it for more. Required |
| `--bound-host` | A host that may receive the token. Repeat it, or give a comma-separated list. Required |
| `--grant` | `authorization_code` (default), `device_code`, or `client_credentials` |
| `--device-code` | The same as `--grant device_code`. With the flags for a new app, it registers a `public` client, which takes no `--client-type` or client secret |
| `--app` | An existing `oauth2` app, by ID or name. `dagu connection apps list` lists them. Cannot be combined with the flags for a new app |
| `--no-browser` | Print the sign-in URL instead of opening a browser |

These flags register a new app, named after the connection, and need an admin:

| Flag | Meaning |
| --- | --- |
| `--authorize-url`, `--token-url`, `--revoke-url`, `--device-url` | The URLs of the [app](#oauth-app-fields) |
| `--client-id` | The client ID |
| `--client-secret-stdin` | Read the client secret from the first line of stdin |
| `--client-type` | `web` or `desktop`. Default: `web` for client credentials, or when the server has a usable public URL, including `localhost` on the `local` context; otherwise `desktop` |
| `--no-pkce` | Turn PKCE off for a server that rejects it |
| `--token-auth` | `basic` (default) or `post` |
| `--auth-param` | An authorization parameter, as `key=value`. Repeat it for more |
