---
description: Reach the UI and REST API from anywhere through Dagu's embedded Tailscale node, with no open port, reverse proxy, or VPN setup.
---

# Tunnel (Tailscale)

The tunnel lets you open the UI and the REST API from your other devices, with no open port and no firewall change. `dagu server --tunnel` joins your private Tailscale network, the **tailnet**, as a device of its own, which Tailscale calls a node. Devices on your tailnet then reach Dagu at `http://dagu.<tailnet>.ts.net`. With Tailscale Funnel, Dagu is also reachable from the internet.

```mermaid
flowchart LR
    B[Browser on a<br/>tailnet device] -- WireGuard --> N
    subgraph P[dagu server process]
        N["Tailscale node<br/>:80 or :443"] --> S["UI and API"]
    end
```

The tunnel carries UI and API traffic only. Coordinator and worker traffic uses its own gRPC port; see [Network Setup](/server-admin/distributed/networking).

## Start the Tunnel

::: warning `dagu server` only
`dagu start-all` does not start the tunnel, and the installer's service runs `start-all`. To use the tunnel, run `dagu server --tunnel` and `dagu scheduler` as separate processes.
:::

1. Start the server with the tunnel:

   ```bash
   dagu server --tunnel
   ```

2. On the first start, open the login link that Tailscale prints and approve the node:

   ```text
   To start this tsnet server, go to: https://login.tailscale.com/a/…
   ```

3. When the node is connected, the server prints the address:

   ```text
   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
     TUNNEL ACTIVE - Server is Private (tailnet only) accessible
   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
     Provider: tailscale (direct)
     URL:      http://dagu.example-tailnet.ts.net
     Auth:     Builtin (enabled)
     Terminal: Sandboxes only
   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   ```

   The `Terminal` line says which shells administrators can open: `Disabled` without built-in sign-in, `Sandboxes only`, or `Host shell and sandboxes`.

The node's identity is saved in `data/tailscale/`, so later starts connect without a login. Keep that directory on persistent storage.

To check the tunnel later, open **System Status** and look at the **Tunnel Service** card. `GET /api/v1/services/tunnel` returns the same status, URL, and mode, and needs the developer role or higher. The server also writes the URL to `data/tunnel_url` each time the tunnel connects.

## Access Modes

| Mode | Start with | URL | Who can connect | Tailscale setup |
| --- | --- | --- | --- | --- |
| Tailnet, HTTP | `--tunnel` | `http://dagu.<tailnet>.ts.net` | Devices on your tailnet | None |
| Tailnet, HTTPS | `--tunnel --tunnel-https` | `https://dagu.<tailnet>.ts.net` | Devices on your tailnet | HTTPS certificates turned on |
| Funnel | `--tunnel --tunnel-funnel` | `https://dagu.<tailnet>.ts.net` | Anyone on the internet | Funnel allowed for the node |

In the default mode, Tailscale encrypts the traffic between devices with WireGuard, so the node serves plain HTTP on port 80. The HTTPS and Funnel modes serve TLS on port 443 with a certificate from Tailscale.

- **HTTPS:** turn on HTTPS certificates under DNS in the Tailscale admin console (https://login.tailscale.com/admin/dns).
- **Funnel:** add the `funnel` node attribute for the node in the tailnet policy file (https://login.tailscale.com/admin/acls).

::: danger Funnel makes the server public
With Funnel, anyone who has the URL reaches the sign-in page. Keep [authentication](/server-admin/authentication/) on, and never use `auth.mode: none` with Funnel. The banner's `Auth:` line shows the mode in use.
:::

## Log In Without a Browser

On a server with no one to open the login link, use a Tailscale auth key, created at https://login.tailscale.com/admin/settings/keys:

```bash
export DAGU_TUNNEL_TAILSCALE_AUTH_KEY=tskey-auth-…
dagu server --tunnel
```

`--tunnel-token` and `tunnel.tailscale.auth_key` set the same key. The key is needed only until the node is registered, since the node then logs in with its saved state.

## Configuration

```yaml
# config.yaml, with the defaults
tunnel:
  enabled: false        # --tunnel
  tailscale:
    hostname: dagu      # node name and first label of the URL
    https: false        # --tunnel-https
    funnel: false       # --tunnel-funnel
    auth_key: ""        # --tunnel-token
    state_dir: ""       # empty: <paths.data_dir>/tailscale
```

| Key | Environment variable |
| --- | --- |
| `tunnel.enabled` | `DAGU_TUNNEL_ENABLED` |
| `tunnel.tailscale.hostname` | `DAGU_TUNNEL_TAILSCALE_HOSTNAME` |
| `tunnel.tailscale.https` | `DAGU_TUNNEL_TAILSCALE_HTTPS` |
| `tunnel.tailscale.funnel` | `DAGU_TUNNEL_TAILSCALE_FUNNEL` |
| `tunnel.tailscale.auth_key` | `DAGU_TUNNEL_TAILSCALE_AUTH_KEY` |
| `tunnel.tailscale.state_dir` | `DAGU_TUNNEL_TAILSCALE_STATE_DIR` |

## Limit Access Through the Tunnel {#limit-access}

```yaml
# config.yaml
tunnel:
  allowed_ips:            # who may connect; empty: ip_access applies
    - 100.64.0.0/10
  rate_limiting:          # failed sign-ins of each client
    enabled: true
    login_attempts: 5
    window_seconds: 300
    block_duration_seconds: 900
  allow_terminal: false   # shell of the server's host
```

| Setting | What it does |
| --- | --- |
| `allowed_ips` | A client whose address is not in the list gets `403`. For the tunnel, it replaces [`ip_access.allowed_ips`](/server-admin/server#ip-access-allowlist). When it is empty, that list applies. |
| `rate_limiting` | After `login_attempts` failed sign-ins within `window_seconds`, the client is refused for at least `block_duration_seconds`. Other clients can still sign in. It needs `auth.mode: builtin`. When it is off, each client has the server's own limit: 5 failures in 15 minutes. |
| `allow_terminal` | Lets an administrator open a shell on the server's host through the tunnel. `terminal.enabled` must be on too. The terminal of a [sandbox](/writing-workflows/sandbox/manage) needs neither. |

The address is the one that Tailscale reports: the tailnet address of the device or, with Funnel, the visitor's public address. Dagu ignores forwarding headers such as `X-Forwarded-For` on these requests. While a list applies, a client whose address Tailscale does not report is refused.

::: warning v2.31.1 and earlier
Those releases read these settings but do not enforce them. A server with `terminal.enabled` opens the host's shell to administrators through the tunnel, whatever `allow_terminal` says. To limit clients by address there, set `ip_access.allowed_ips` and add `127.0.0.1` to `ip_access.trusted_proxies`.
:::

## Addresses, Links, and Failures {#how-it-behaves}

- **The server's own address does not matter.** The tunnel works whatever `host` and `port` are. The access and audit logs show the address of the client.
- **Links in messages.** When `public_url` is not set, notifications and OAuth callbacks use the tunnel URL.
- **If the tunnel fails.** When the node is not connected within 60 seconds, the server logs `Tunnel failed to start (server will continue without tunnel)` and keeps serving on its own port.

## Related

- [Server Configuration](/server-admin/server): `host`, `port`, and `public_url`
- [Authentication](/server-admin/authentication/)
- [Network Setup](/server-admin/distributed/networking)
