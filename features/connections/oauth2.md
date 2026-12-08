---
description: Connect any OAuth 2.0 server from the Web UI or the CLI, with the authorization code, device code, or client credentials grant, and bind its token to the hosts you name. Experimental.
---

# Connect an OAuth 2.0 Server

::: warning Experimental
Connections are experimental and off by default. Turn them on with `experimental_connections: true` in `config.yaml`, or `DAGU_EXPERIMENTAL_CONNECTIONS=true`. See [Turn Connections On](/features/connections/#turn-connections-on).
:::

The `oauth2` provider connects any OAuth 2.0 server by its endpoints. You name the scopes to ask for and the hosts that may receive the token. Steps then call the server's API with [`http.request`](/features/connections/steps#http-request), or an MCP server on a bound host with [`mcp.call`](/features/connections/steps#mcp-call), mail accounts and `smtp` [sign in to mail servers](/features/connections/mail), and scripts can [export the token](#token-export).

Setting up takes two parts:

1. An admin registers the client at the provider and adds it to Dagu as an OAuth app.
2. A manager of the workspace creates a connection on that app and signs in.

Pick the grant by who the steps act as:

| Grant | Steps act as | Sign-in | Client type |
| --- | --- | --- | --- |
| [Authorization code](#authorization-code) | The account that signs in | Consent in a browser, then a redirect back | `web` or `desktop` |
| [Device code](#device-code) | The account that signs in | A code entered on any device. No redirect | `public` |
| [Client credentials](#client-credentials) | The client itself | None. Dagu fetches the client's token | `web` or `desktop`, with a secret |

## Register the Client at the Provider

Create an OAuth client in the provider's developer console. Register the redirect URI that fits your server:

- **Web client**, for a server with a [usable public URL](/features/connections/#redirect-modes): `<public URL>/oauth/callback`, such as `https://dagu.example.com/oauth/callback`. The browser that consents must reach this URL. A server reached at `localhost` without a proxy counts, so the UI at `http://localhost:8080` and the CLI on the `local` context use `http://localhost:8080/oauth/callback`. See [Localhost Callbacks](#localhost-callbacks).
- **Desktop client**, for a server without one. Register both loopback URIs:
  - `http://127.0.0.1:<port>/oauth/callback`, where the CLI listens on a random port. The provider must accept any port on a loopback redirect (RFC 8252, section 7.3).
  - `http://127.0.0.1:1/oauth/callback`, the paste URI. It fails to load, and you paste the address the browser lands on into the UI or the CLI.

The UI and the CLI show the exact redirect URI before consent. Note the authorization URL, token URL, client ID, and client secret, if the provider issues one.

### Localhost Callbacks

On a server without `public_url` or a tunnel URL, a `web` app keeps the localhost callback it was created with, such as `http://localhost:8080/oauth/callback`. This applies to an app created over plain HTTP from the computer that runs Dagu, at `localhost` or a loopback address, including from the [Dagu Desktop](/getting-started/installation/desktop) window. Register that callback at the provider; the connect dialog shows it.

- A sign-in started from that computer, at `localhost` or a loopback address, redirects to that callback, whatever port you reached Dagu at.
- When Dagu no longer listens at the callback's address, as after a port change, it listens there while a sign-in waits for consent, for that callback only.
- When another program holds that address, the sign-in of that app fails with an error that names the callback, such as `redirect mode is not available: OAuth app "Google" receives its sign-in at http://localhost:8080/oauth/callback, where this server cannot listen: <error>. Free that address and try again`. Apps with other callbacks still connect.
- A sign-in started from another computer needs a usable public URL. HTTPS callbacks are not kept.

## OAuth App Fields

| Field | Required | Meaning |
| --- | --- | --- |
| Name | Yes | Shown in pickers |
| Authorization URL | For the authorization code grant | The authorization endpoint. Leave it empty for an app used only with the client credentials or device code grant |
| Token URL | Yes | The token endpoint |
| Revocation URL | No | The revocation endpoint (RFC 7009), where a removed connection's refresh token is revoked. Without it, Dagu revokes nothing |
| Device authorization URL | For the device code grant | The device authorization endpoint (RFC 8628) |
| Client ID | Yes | The client's ID at the provider |
| Client secret | No | Leave it empty for a public client. Dagu stores it encrypted and never shows it again. The client credentials grant needs one |
| Client type | Yes | `web` for the server callback, `desktop` for a loopback or paste sign-in, or `public` for the device code grant. The UI labels them **Web application**, **Desktop app**, and **Public client (device code)** |
| PKCE | On by default | Sends a PKCE challenge (`S256`) with every authorization request. Turn it off only for a server that rejects PKCE |
| Token auth | `client_secret_basic` by default | How the client sends its secret to the token and revocation endpoints: HTTP Basic, or `client_secret_post` in the form. Dagu never tries the other way, so set it as the provider expects |

Every URL is HTTPS, or plain HTTP to a loopback address for local testing. A URL may not hold a user name, a password, a fragment, or a credential in its query.

## Connection Fields

| Field | Required | Meaning |
| --- | --- | --- |
| Name | Yes | The name DAGs use, such as `work-api` |
| App | Yes | The `oauth2` app to sign in through |
| Scopes | Yes | The scopes to ask for |
| Bound hosts | Yes | The hosts that may receive the token |
| Grant | Picked from the app | `authorization_code` signs in an account. `device_code` signs in an account with a code entered on another device. `client_credentials` uses the client's own token, and needs an admin |

### Scopes

Each scope is a scope token of RFC 6749: one word of printable ASCII, without quotes or backslashes. The UI separates scopes with spaces. The CLI takes commas or spaces, and `--scopes` repeats.

Add the scopes the server needs for two things Dagu relies on:

- **A refresh token.** When the access token expires, the sign-in must return a refresh token, or the session fails. Many servers return one only for a scope such as `offline_access`. An access token without an expiry needs no refresh token.
- **The account.** With `openid`, the server returns an OpenID Connect ID token, which must name the app's client in `aud`. Dagu shows its email, preferred username, name, or subject as the account. Without `openid`, the connection has no account.

The provider may grant fewer scopes than you asked for. The connection page shows the granted scopes.

### Bound Hosts

A bound host is a hostname, such as `api.example.com`, or `host:port`, such as `api.example.com:8443`. It has no scheme, path, or wildcard. Dagu sends the token only over HTTPS to a URL whose host matches one:

- The hostname matches without regard to case, ignoring one trailing dot.
- A subdomain does not match. `api.example.com` does not cover `eu.api.example.com`.
- An IP address matches only the same IP address.
- An entry without a port matches only port 443. An entry with a port matches only that port.

No step field, parameter, or tool argument changes a connection's bound hosts. A [token export](#token-export) is the exception: a script that receives the token can send it anywhere.

## Grants

### Authorization Code

The connection signs in one account, as [Sign In](/features/connections/#sign-in) describes. Steps act as that account. A manager of the workspace creates, reconnects, and changes it.

### Device Code

The connection signs in one account with a code that its owner enters on any device (RFC 8628). It suits a server with no public URL, or a CLI over SSH with no browser on its host:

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
        D->>P: poll the token URL
    end
    D->>Y: show the signed-in account
    Y->>D: confirm
```

- The app has a `public` client, with no client secret, and a device authorization URL. Register it in the UI as **Public client (device code)**, or with `--device-code` and the endpoint flags in the CLI.
- In the UI, the grant is **Sign in with a code**. After **Create and sign in**, the dialog shows the code to enter and where. **Reconnect** shows a new code.
- In the CLI, `dagu connection add oauth2 --device-code` and `dagu connection reconnect` print the verification URL and the code, and, when the provider gives one, a URL that holds the code.
- The server polls the token URL until you sign in. It waits the provider's interval between polls, at least 5 seconds, and 5 seconds more after each `slow_down`.
- The session ends after 10 minutes, or when the device code expires, if sooner. You confirm the account as in other sign-ins.
- A Dagu process polls at most 16 device code sessions at once. Another start fails with `rate_limited`.

```bash
dagu connection add oauth2 lab-api --workspace ops --device-code \
  --scopes openid,offline_access,read --bound-host api.example.com \
  --device-url https://auth.example.com/device \
  --token-url https://auth.example.com/token --client-id dagu-cli
```

```text
On any device, open https://example.com/device and enter the code WDJB-MJHT
```

### Client Credentials

The connection acts as the client itself, with no account and no refresh token:

- Only an admin adds one, or changes its scopes or bound hosts.
- The app needs a client secret.
- Dagu fetches the client's token when the connection is created, and again whenever it expires. When the first fetch fails, the connection stays `pending` with the provider's error.
- **Reconnect** fetches a new token.
- New scopes take effect at once: Dagu discards the stored token and fetches one for the new scopes.
- A refused grant fails the step, and the connection keeps its status. When the provider refuses the client itself (`invalid_client` or `unauthorized_client`), the app becomes `invalid`.

## From the Web UI

1. Open **Connections** in the workspace that will own the connection, and click **New connection**.
2. Pick **Custom OAuth2**.
3. Pick an app that fits this server. When none exists, an admin sees the **Register an OAuth2 app** form at once. When apps exist, an admin clicks **Register another app**. Fill in the [app fields](#oauth-app-fields) and click **Register app**. A manager who finds no app sees what to ask an admin for.
4. Enter the name, scopes, and bound hosts. An admin also picks the grant. A manager gets the grant the app allows: **Sign in an account** when the server can receive its redirect, else **Sign in with a code**.
5. Click **Create and sign in**, then consent in the popup, or enter the code the dialog shows, and confirm the account. With client credentials, click **Create**: the connection page opens with the token already fetched.

On the connection page, **Edit scopes and hosts** changes the scopes and bound hosts. New scopes of a signed-in connection need a reconnect. Only an admin edits a client credentials connection.

## From the CLI

Register a new app and sign in, as an admin, on a terminal:

```bash
dagu connection add oauth2 work-api --workspace ops \
  --scopes openid,offline_access,read \
  --bound-host api.example.com \
  --authorize-url https://auth.example.com/authorize \
  --token-url https://auth.example.com/token \
  --revoke-url https://auth.example.com/revoke \
  --client-id dagu
```

On a terminal, the CLI asks for what its flags leave out, including the client secret of a new app, without echo. Leave the secret empty for a public client. With `--device-code` it asks for none.

`--client-secret-stdin` reads the secret from a redirected stdin instead. The sign-in's questions, the account confirmation and, in paste mode, the pasted address, then go to the terminal. Without a terminal, the authorization code grant fails before it registers the app.

Use an app an admin already registered, as a manager:

```bash
dagu connection add oauth2 work-api --workspace ops --app example \
  --scopes openid,offline_access,read --bound-host api.example.com
```

Add a client credentials connection, as an admin:

```bash
dagu connection add oauth2 reports --workspace ops --grant client_credentials \
  --app example --scopes reports.read --bound-host reports.example.com
```

A client credentials connection asks no question after it is created, so it can run without a terminal. To register its app there too, read the secret from stdin:

```bash
dagu connection add oauth2 reports --workspace ops --grant client_credentials \
  --token-url https://auth.example.com/token --client-id reports-bot \
  --scopes reports.read --bound-host reports.example.com \
  --client-secret-stdin < client-secret.txt
```

| Flag | Meaning |
| --- | --- |
| `--workspace` | The workspace that owns the connection. Default: `global` |
| `--scopes` | Scopes, separated by commas or spaces. Repeat it for more. Required |
| `--bound-host` | A host that may receive the token. Repeat it, or give a comma-separated list. Required |
| `--grant` | `authorization_code` (default), `device_code`, or `client_credentials` |
| `--device-code` | The same as `--grant device_code`. With the endpoint flags, registers a `public` client, which takes no `--client-type` or client secret |
| `--app` | An existing `oauth2` app, by ID or name. `dagu connection apps list` lists them. Cannot be combined with the flags below that register a new app |
| `--authorize-url`, `--token-url`, `--revoke-url`, `--device-url`, `--client-id` | Register a new app, named after the connection. Needs admin. `--device-url` is the device authorization endpoint, which the device code grant needs |
| `--client-secret-stdin` | Read the new app's client secret from the first line of stdin |
| `--client-type` | For a new app: `web` or `desktop`. Default: `web` for client credentials, or when the server has a usable public URL, including `localhost` on the `local` context; otherwise `desktop` |
| `--no-pkce` | For a new app: turn PKCE off for a server that rejects it |
| `--token-auth` | For a new app: `basic` (default) or `post` |
| `--no-browser` | Print the sign-in URL instead of opening a browser |

The CLI prints the client ID and the redirect URI before consent, waits for the sign-in, asks you to confirm the account, and prints the result. Ctrl-C before the confirm cancels the session and discards its tokens.

## Token Export

A script or CLI that takes a bearer token can read the connection's access token from a secret with `provider: connection`:

```yaml
labels:
  - workspace=ops

secrets:
  - name: API_TOKEN
    provider: connection
    key: work-api

steps:
  - id: profile
    run: |
      curl -fsS -H "Authorization: Bearer $API_TOKEN" https://api.example.com/v1/me
```

- It works only when an admin has allowed token export on the connection. Otherwise the run fails before its first step, naming the connection.
- `key` is the connection's name, a literal, in the run's workspace.
- `options` is not allowed for an `oauth2` connection.
- The token is fetched once, when the run starts, and stays valid for at least 50 minutes, or half the provider's token lifetime when that is shorter. A step that runs longer should use `http.request` with `connection`, which asks for a fresh token when it needs one.
- The value is masked in logs like any secret. Masking hides the exact value, nothing more: the script can send the token to any host, and the bound hosts do not apply.
- Like other secrets, it resolves before the first step, so a connection that needs reconnecting fails the whole run. In a [base config](/server-admin/base-config), it would fail the runs of every workspace without the connection, so keep it in the DAG.

Token export has no switch in the UI or the CLI yet. `dagu connection show` prints whether it is on. An admin turns it on through the REST API:

```bash
curl -X PATCH "https://dagu.example.com/api/v1/connections/work-api?workspace=ops" \
  -H "Authorization: Bearer $DAGU_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"allowTokenExport": true}'
```

Prefer a connection-aware step. `http.request` and `mcp.call` need no export, keep the token out of the step's environment, and send it only to bound hosts.
