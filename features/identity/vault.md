---
description: Let a DAG log in to HashiCorp Vault with a short-lived token instead of a stored one. Create the role with a script or Terraform, set its policies and token_ttl, add a second DAG, and remove the trust.
---

# Set Up HashiCorp Vault

Dagu logs in to Vault for the DAG, and ends the Vault token after the step. No Vault token is stored anywhere.

This page was tested with Vault 2.2.3.

## Before You Start

- [Connect the server to Dagu Cloud](/overview/self-host-license#connect-a-server). A free license is enough.
- In a terminal, set `VAULT_ADDR` and sign in the Vault CLI. On Windows, use WSL. You need the right to create auth methods, roles, and policies.
- Install [jq](https://jqlang.org) where you run the script. A new mount and a new role need none, but a second DAG and each new key of the server do.
- Install the Vault CLI where the steps run, if they call it.

## 1. Name the Vault Role

Save this DAG as `etl`. The role need not exist yet:

```yaml
identity:
  vault:
    address: https://vault.example.com:8200
    role: dagu-etl
    audience: vault

steps:
  - id: read
    run: vault kv get -field=password kv/etl/db
```

- **`address`** must be the same as your `VAULT_ADDR`. The script stops if it differs.
- **Private CA:** add `ca_cert` with the path of its certificate. The file must exist on the server and on every host that runs the steps.
- **`jwt` is in use for something else:** add `mount: jwt-dagu`, or another path. The mount serves one Dagu server.

## 2. Create the Trust {#trust}

1. Open the DAG in the web UI, and choose **Workflow** > **Overview**.
2. Under **Identities**, open **HashiCorp Vault**.
3. Copy the script, read it, and run it in the terminal that is signed in to Vault.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

```bash
dagu identity setup etl > setup.sh
sh setup.sh   # read it first
```

```text
Success! Data written to: auth/jwt/config
Once per server: the auth mount accepts the tokens of this Dagu server.
Success! Data written to: auth/jwt/role/dagu-etl
Per DAG: the new role trusts its sub.
```

:::

You can run the script again at any time. A role that it made keeps its policies and the other DAGs that it trusts.

## 3. Give the Role Policies and a Short Life {#policies}

A new role has only Vault's `default` policy. Write a policy for what the DAG reads:

```bash
vault policy write etl - <<'EOF'
path "kv/data/etl/*" {
  capabilities = ["read"]
}
EOF
```

Then attach it, and limit how long the Vault token lives:

```bash
vault write auth/jwt/role/dagu-etl \
  role_type=jwt token_policies=etl token_ttl=1h
```

Set `token_ttl` a little longer than your longest step. Dagu does not renew the token. If a host fails before Dagu can end the token, `token_ttl` ends it. Without `token_ttl`, that takes Vault's default of 32 days.

## 4. Test and Run

Click **Test** below the script. **Accepted as** means that Vault trusts the DAG. Then run the DAG.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

```bash
dagu identity test etl
```

```text
Issuer:       https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:      server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:etl
Audience:     vault
Accepted as:  the role dagu-etl with the policies default, etl
```

```bash
dagu start etl
```

:::

The step finds `VAULT_ADDR` and `VAULT_TOKEN` in its environment.

To hand a step the secret and not a Vault token, let Dagu read it:

```yaml
identity:
  vault:
    address: https://vault.example.com:8200
    role: dagu-etl
    audience: vault

secrets:
  - name: DB_PASSWORD
    provider: vault
    key: kv/data/etl/db/password

steps:
  - id: load
    identity: false
    run: ./load.sh
```

Dagu masks the value in logs.

## Add Another DAG

Name the same role in the second DAG, here `report`, and [create its trust](#trust) in the same way.

```text
Once per server: the auth mount accepts the tokens of this Dagu server.
Adding to the bound_claims of auth/jwt/role/dagu-etl: server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:report
Success! Data written to: auth/jwt/role/dagu-etl
Per DAG: the bound_claims list its sub now. dagu identity test shows if the role accepts it.
```

Run that test too: another claim that the role checks can still refuse the DAG. Both DAGs have the same policies. For others, name another role.

## Use Terraform

Choose the **Terraform** tab above the script and copy the configuration. With the CLI:

```bash
dagu identity setup etl --format terraform > dagu-etl.tf
```

The file has a part per server, the auth mount, and a part per DAG, the role. Keep the first part in one configuration only. Write `token_policies` and `token_ttl` into the role's block, not with `vault write`.

## When the Server's Key Changes {#keys}

Vault holds a copy of the server's public keys. It never fetches them, so it does not depend on Dagu Cloud, and it must get the new key from you at each rotation:

Choose the **Keys only** tab above the script, and run what it shows. With the CLI:

```bash
dagu identity setup etl --format keys > keys.sh
sh keys.sh   # read it first
```

The script needs [jq](https://jqlang.org). Once for each auth mount is enough, with any DAG that uses it. The [runbooks](/features/identity/operate) say when.

## Remove the Trust {#remove}

**One DAG**, here `report`. Use the `sub` that `dagu identity test` prints:

```bash
vault read -format=json auth/jwt/role/dagu-etl |
  jq --arg sub "<sub>" \
    '{role_type: "jwt", bound_claims: (.data.bound_claims | .sub -= [$sub])}' |
  vault write auth/jwt/role/dagu-etl -
```

**The role:**

```bash
vault delete auth/jwt/role/dagu-etl
```

**The whole server.** This deletes every role of the mount and ends every Vault token that it gave:

```bash
vault auth disable jwt
```
