---
description: Which part of workload identity holds what, how a step gets a token on the server and on a worker, which connections it opens, and how a signing key is replaced.
---

# Architecture

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

Your Dagu server signs the tokens. Dagu Cloud only publishes the server's public keys, so that a cloud can check a token without reaching your network.

## Who Holds What

```mermaid
flowchart TB
    D["<b>Dagu server</b><br/>private signing key"]
    P["<b>Dagu Cloud</b><br/>public keys"]
    S["<b>Step</b><br/>token, then credentials"]
    A["<b>AWS, Azure,<br/>OIDC services</b>"]
    G["<b>Google Cloud,<br/>Vault</b>"]

    D -->|"public keys"| P
    D -->|"token"| S
    P -->|"public keys"| A
    S -->|"token"| A
    S -->|"token"| G
    D -.->|"public keys,<br/>sent by you"| G

    style D stroke:#f59e0b,stroke-width:1.6px
    style S stroke:#f59e0b,stroke-width:1.6px
    style P stroke:#22c55e,stroke-width:1.6px
    style A stroke:#3b82f6,stroke-width:1.6px
    style G stroke:#3b82f6,stroke-width:1.6px
```

Orange runs on your hosts, on the Dagu server or on a worker. The cloud answers a valid token with credentials.

The two kinds of clouds differ in who must be up and whom they trust:

| | AWS, Azure, OIDC services | Google Cloud, Vault |
|---|---|---|
| Take the keys from | Dagu Cloud | You, at setup |
| Trust Dagu Cloud | Yes | No |
| At a key rotation | Fetch the new key | Need it [from you](/features/identity/operate#rotate) first |

## How a Step Gets Its Credentials

On a worker, the coordinator signs each token. Dagu does not send the key to the worker:

```mermaid
sequenceDiagram
    participant C as Coordinator
    participant W as Worker
    participant A as Cloud

    W->>C: May this run use its identities?
    C-->>W: Yes
    loop Each step with an identity
        W->>C: Token for this step
        Note over C: Sets sub from<br/>its own records, signs
        C-->>W: Token, 15 minutes
        Note over W: Writes the token file,<br/>then starts the step
        W->>A: Step sends the token
        Note over A: Checks signature,<br/>iss, aud, sub
        A-->>W: Credentials
        W->>C: New token before<br/>the old one expires
        Note over W: Step ends,<br/>file is deleted
    end
```

Without workers, the same happens inside the Dagu server. Signing needs no network.

A worker gets tokens only for runs that it holds. It can take [any run that waits](/features/identity/security), though.

## Connections to Allow

Workload identity needs no connection into your network.

| From | To | Carries |
|---|---|---|
| Dagu server | `console.dagu.sh`, port 443 | Public keys, license ID, server ID |
| Step | The cloud's token service and APIs, port 443 | The token, then calls with the credentials |
| Worker | The coordinator, port 50055 | Requests for tokens, and the tokens |
| AWS, Azure, OIDC services | `console.dagu.sh`, port 443 | A public download of the public keys |

## The Life of a Key

```text
Planned rotation
           add     activate   +20 min
           |   1 h+   |          |
old key ━━━━━━━━━━━━━━┄┄┄┄┄┄┄┄┄┄┄
new key    ┄┄┄┄┄┄┄┄┄┄┄━━━━━━━━━━━━━━

A key leaked
         replace
           |
old key ━━━  withdrawn
new key    ━━━━━━━━━━━━━━━━━━━━━━━━━

━━━ signs, published   ┄┄┄ published only
```

- **The hour** gives the clouds time to learn the new key. Dagu refuses to activate it earlier.
- **The 20 minutes** cover every token that the old key signed, plus five minutes for clocks that differ.
- **After a leak,** `replace` withdraws all keys at once and signs with a new one. Until a cloud has the new key, it trusts the old ones and refuses new tokens. AWS and Azure fetch it by themselves. Google Cloud and Vault get it only [from you](/features/identity/operate#leaked-key).

Dagu never rotates a key by itself. The [runbooks](/features/identity/operate) have the commands.
