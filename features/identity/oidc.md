---
description: Give a DAG a signed token for any service that accepts OpenID Connect tokens, such as an API of your own, and see the four things that the service must check.
---

# Set Up Other OIDC Services

With `oidc`, a step gets the signed token itself, in a file. It sends the token to a service that can check it, such as an API of your own.

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

This page was tested with a small service that makes the four checks below.

## 1. Name the Audience

Save this DAG as `call`:

```yaml
identity:
  oidc: https://api.example.com

steps:
  - id: call
    run: |
      curl -fsS -H "Authorization: Bearer $(cat "$DAG_RUN_IDENTITY_TOKEN_FILE")" \
        https://api.example.com/v1/reports
```

The value after `oidc` is the audience, the `aud` of the token. Use the value that your service expects.

A token lasts 15 minutes, and Dagu replaces the file in time. Read the file for each request.

## 2. Configure the Service {#checks}

[Connect the server and your terminal](/features/identity/#before-you-start), then print what the service must accept:

```bash
dagu identity setup call
```

```text
Issuer:    https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:   server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:call
Provider:  oidc
Audience:  https://api.example.com
Scope:     dag

Configure the service that takes the tokens to accept only this issuer, subject, and audience. Then run 'dagu identity test call --context plant'.
```

The service must check all four of these. A JWT library does it for you once you give it the values:

| Check | Value |
|---|---|
| Signature | RS256, with the keys at the `jwks_uri` in `<issuer>/.well-known/openid-configuration` |
| `iss` | The issuer above |
| `aud` | The audience above |
| `sub` | The subject above. **Without this check, every DAG of the server gets in** |

The library must also refuse a token after its `exp`. Let it fetch the keys again when it meets a key ID that it does not know, so that a [key rotation](/features/identity/operate) needs no work from you.

## 3. Run

```bash
dagu start call
```

`dagu identity test` sends nothing for `oidc`, because only your service can say whether it accepts the token. To see a token and check it yourself, go to [Verify a Token](/features/identity/verify).

## Add or Remove a DAG

Add the `sub` of the DAG to the list in your service, or take it out. `dagu identity setup <dag>` prints it.
