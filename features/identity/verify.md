---
description: Check for yourself that the published keys are those of your server, and that a Dagu token is signed by it and says what it should. With a script that needs only Node.js, and the meaning of every claim.
---

# Verify a Token

You need not take Dagu's word for what a token says. This page checks the published keys and a real token with other tools.

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

## Check the Published Keys

`dagu identity show` lists the keys that your server has. It needs an API key of an admin:

```bash
dagu identity show
```

```text
Issuer:      https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Server ID:   01a2a6c1-6296-7acd-93df-e82be1f00761
Dagu Cloud:  has the keys since 2026-12-24 15:33 JST

KEY                                          STATE    AGE
x9_3MQqu9UNHIOezQzlCP5rVcW3MKwSY7BrZOamXvTM  current  4s
```

The clouds see the keys that the issuer publishes. Anyone can read them:

```bash
curl -fsS https://console.dagu.sh/oidc/servers/<server-id>/jwks.json | jq -r '.keys[].kid'
```

```text
x9_3MQqu9UNHIOezQzlCP5rVcW3MKwSY7BrZOamXvTM
```

**Both lists must be the same.** AWS, Azure, and OIDC services trust every key that the issuer publishes. If it publishes one that your server does not have, someone else can sign tokens for your DAGs. [Delete the OIDC provider](/features/identity/security#stop-a-stolen-identity) in the cloud first, then [report it](/features/identity/security#report-a-vulnerability).

The ID of a key is its [SHA-256 thumbprint](https://www.rfc-editor.org/rfc/rfc7638), so two keys never share one.

## Check a Token

This script does what a service must do. It needs only Node.js. Save it as `verify.mjs`:

```js
import { createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [issuer, sub, aud] = process.argv.slice(2);
const token = readFileSync(process.env.DAG_RUN_IDENTITY_TOKEN_FILE, 'utf8').trim();
const [head, body, signature] = token.split('.');
const parse = (part) => JSON.parse(Buffer.from(part, 'base64url'));
const getJSON = async (url) => (await fetch(url)).json();

const { jwks_uri } = await getJSON(`${issuer}/.well-known/openid-configuration`);
const { keys } = await getJSON(jwks_uri);
const jwk = keys.find((key) => key.kid === parse(head).kid);
if (!jwk) throw new Error('the issuer does not publish the key of this token');

const claims = parse(body);
const now = Date.now() / 1000;
const checks = {
  signature: verify('RSA-SHA256', Buffer.from(`${head}.${body}`),
    createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url')),
  iss: claims.iss === issuer,
  sub: claims.sub === sub,
  aud: claims.aud === aud,
  time: claims.nbf <= now && now < claims.exp,
};
console.log(JSON.stringify(claims, null, 2));
console.log(checks);
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
```

Save this DAG as `verify`, with your server ID and the path of the script:

```yaml
env:
  - ISSUER: https://console.dagu.sh/oidc/servers/<server-id>

identity:
  oidc: https://api.example.com

steps:
  - id: verify
    run: >-
      node /opt/dagu/verify.mjs "$ISSUER"
      "server:<server-id>:namespace:default:dag:verify" https://api.example.com
```

The log of a run holds the claims and the result of each check:

```text
{
  "iss": "https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761",
  "sub": "server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:verify",
  "exp": 1798095804,
  "nbf": 1798094844,
  "iat": 1798094904,
  "jti": "01a2a6ce-de70-7186-a522-48c0b7b19848",
  "aud": "https://api.example.com",
  "server_id": "01a2a6c1-6296-7acd-93df-e82be1f00761",
  "namespace": "default",
  "dag": "dag:verify",
  "run_id": "035K6ev0mE5C8pqB1WKfnj",
  "attempt_id": "6e7778",
  "root_dag": "dag:verify",
  "root_run_id": "035K6ev0mE5C8pqB1WKfnj",
  "step": "verify",
  "step_retry": 0,
  "identity": "oidc"
}
{ signature: true, iss: true, sub: true, aud: true, time: true }
```

## What Each Claim Says {#claims}

| Claim | Says |
|---|---|
| `iss` | Which Dagu server signed the token |
| `sub` | Which DAG it is for, as wide as the [scope](/features/identity/reference#scopes) |
| `aud` | Which service it is for |
| `iat`, `nbf`, `exp` | When it was signed, and that it lasts 15 minutes. `nbf` is one minute early, for clocks that differ |
| `jti` | The ID of the token |
| `server_id`, `namespace` | The parts of the `sub`, one by one |
| `dag` | The DAG of this run |
| `root_dag`, `root_run_id` | The DAG and run that started it. They differ from `dag` and `run_id` in a child run |
| `run_id`, `attempt_id` | The run, and which attempt of it |
| `step`, `step_retry` | The step, and its retry. A token for a secret has no `step` |
| `identity` | The identity connection, or the provider |

- **Trust `iss`, `sub`, and `aud`.** Use the others for logs and extra conditions.
- `sub`, `dag`, and `root_dag` name a DAG by its file, as `dag:etl`. A spec that was sent to the API and is no file has `inline:` instead.
- On a worker, `step`, `step_retry`, and the `run_id` of a child run are what the worker reported.
