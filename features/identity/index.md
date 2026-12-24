---
description: Let DAG steps reach AWS, Google Cloud, Azure, Vault, and any service that accepts OIDC tokens without a stored key. Connect the server, set up the trust, and name an identity.
---

# Workload Identity

A step can work in a cloud without a stored key. The Dagu server signs a token that says which DAG runs. The cloud checks the token and gives the step credentials that expire.

```yaml
identity:
  aws: arn:aws:iam::111122223333:role/dagu-etl

steps:
  - id: extract
    run: aws s3 cp s3://example-raw/today.csv .
```

```mermaid
flowchart LR
    D["Dagu server"] -->|"signed token, 15 minutes"| S["Step"]
    S -->|"token"| C["Cloud"]
    C -->|"credentials"| S
    D -->|"public keys"| P["Dagu Cloud"]
    C -->|"checks the token"| P

    style D stroke:#f59e0b,stroke-width:1.6px
    style C stroke:#22c55e,stroke-width:1.6px
```

The private key stays on your server. Dagu Cloud publishes only the public keys, so that a cloud can check the tokens.

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

## Set Up AWS

You need an AWS admin who can create a role. The host that runs a step needs the CLI that the step calls, here `aws`. Run the `dagu` commands on the server's host, as the user that runs the Dagu server. With Docker, run them in the server's container.

### 1. Connect the Server to Dagu Cloud

A free license is enough. Open **Plan & features** in the UI and connect the server, or run:

```bash
dagu license activate
```

See [Connect a Server](/overview/self-host-license#connect-a-server). An offline license does not connect a server.

### 2. Name the Role in the DAG

The role need not exist yet. Save this as `etl.yaml` in your DAGs directory, with your account's number:

```yaml
identity:
  aws: arn:aws:iam::111122223333:role/dagu-etl

steps:
  - id: whoami
    run: aws sts get-caller-identity --query Arn --output text
```

### 3. Create the Trust

`dagu identity setup` prints a script for the AWS CLI. It changes nothing itself.

```bash
dagu identity setup aws \
  --role-arn arn:aws:iam::111122223333:role/dagu-etl \
  --dag etl.yaml --format cli > setup.sh
```

The terminal shows what AWS will trust:

```text
Issuer:          https://console.dagu.sh/oidc/servers/01a2a315-5b02-7493-b7ec-83ac2dd219bb
Subject:         server:01a2a315-5b02-7493-b7ec-83ac2dd219bb:namespace:default:dag:etl
Audience:        sts.amazonaws.com
Server ID:       01a2a315-5b02-7493-b7ec-83ac2dd219bb
Data directory:  /home/dagu/.config/dagu/data


The setup creates the IAM OIDC provider of the issuer. If an earlier setup of this server did, pass --provider-exists.
```

The first time, the command also says that it created the server's first signing key.

Read `setup.sh`, then run it where the AWS CLI is signed in as an admin of the account:

```bash
sh setup.sh
```

It creates an IAM OIDC provider for your server, and the role `dagu-etl`, which trusts only this DAG. If the role exists already, the script stops and leaves its trust as it was. See [Change a Trust](/features/identity/reference#change-a-trust).

Prefer Terraform or CloudFormation? Use `--format terraform` or `--format cloudformation`.

### 4. Give the Role Its Permissions

The new role may do nothing yet. Attach the policies that the DAG needs, for example:

```bash
aws iam attach-role-policy --role-name dagu-etl \
  --policy-arn arn:aws:iam::aws:policy/AmazonS3ReadOnlyAccess
```

### 5. Run the DAG

```bash
dagu start etl
```

The step prints the role that it works as:

```text
arn:aws:sts::111122223333:assumed-role/dagu-etl/dagu-etl-035Jh6XDXnGMThwPqTR2Qy
```

The last part names the DAG and the run. AWS CloudTrail shows it on each call.

If AWS refuses the token, see [When a Cloud Refuses the Token](#when-a-cloud-refuses-the-token).

### Another DAG or Role

Run `dagu identity setup` again for each DAG. The account now has the OIDC provider of your server, so add `--provider-exists`:

```bash
dagu identity setup aws \
  --role-arn arn:aws:iam::111122223333:role/dagu-report \
  --dag report.yaml --format cli --provider-exists > setup.sh
```

To let one role serve many DAGs, use a wider [scope](/features/identity/reference#scopes).

## Google Cloud

```yaml
identity:
  gcp:
    pool_provider: projects/123456789/locations/global/workloadIdentityPools/dagu/providers/plant
    service_account: dagu-etl@example-plant.iam.gserviceaccount.com
    project: example-plant

steps:
  - id: load
    run: gcloud storage ls gs://example-raw
```

`pool_provider` holds the number of the project, not its ID. The setup creates the pool and the provider, so choose their names. The service account must exist. Save the DAG as `load.yaml`, then:

```bash
dagu identity setup gcp \
  --pool-provider projects/123456789/locations/global/workloadIdentityPools/dagu/providers/plant \
  --service-account dagu-etl@example-plant.iam.gserviceaccount.com \
  --dag load.yaml --format cli > setup.sh
```

Run `setup.sh` where `gcloud` is signed in as an admin of the project. The project needs the APIs `iam.googleapis.com`, `cloudresourcemanager.googleapis.com`, `iamcredentials.googleapis.com`, and `sts.googleapis.com`. Steps then use `gcloud`, `bq`, and Google's client libraries without a login.

Google Cloud holds a copy of the server's public keys. During each key rotation, [send it the new key](/features/identity/reference#send-the-keys).

## Azure

```yaml
identity:
  azure:
    tenant_id: 11111111-2222-3333-4444-555555555555
    client_id: 66666666-7777-8888-9999-000000000000

steps:
  - id: list
    run: |
      az login --service-principal -u "$AZURE_CLIENT_ID" -t "$AZURE_TENANT_ID" \
        --federated-token "$(cat "$AZURE_FEDERATED_TOKEN_FILE")"
      az storage blob list --account-name exampleraw --container-name daily --auth-mode login
```

The client ID is that of an existing app registration:

```bash
dagu identity setup azure \
  --tenant-id 11111111-2222-3333-4444-555555555555 \
  --client-id 66666666-7777-8888-9999-000000000000 \
  --format cli > setup.sh
```

- Run `setup.sh` where `az` is signed in to the tenant.
- The setup gives the app no role. Assign one yourself, such as **Storage Blob Data Reader** on the storage account.
- For a managed identity, add `--managed-identity <name>` and `--resource-group <group>`.
- The Azure SDKs read the token file. The Azure CLI does not, so the step logs in first.
- By default, Azure trusts **every DAG of the server that has no `workspace` label**, or every DAG of one workspace, and not one DAG. For one DAG, set `scope: dag` in the DAG and add `--scope dag --dag <file>` to the setup.

## HashiCorp Vault

```yaml
identity:
  vault:
    address: https://vault.example.com
    role: dagu-etl
    audience: https://vault.example.com

steps:
  - id: read
    run: vault kv get -field=password kv/etl/db
```

Save the DAG as `read.yaml`, then:

```bash
dagu identity setup vault \
  --address https://vault.example.com --role dagu-etl \
  --dag read.yaml --format cli > setup.sh
```

- Run `setup.sh` with `VAULT_ADDR=https://vault.example.com` and a Vault token of an admin. `VAULT_ADDR` must equal `--address`.
- Then give the role its `token_policies`. A new role has only Vault's default policy.
- Dagu logs in to Vault for the step and sets `VAULT_ADDR` and `VAULT_TOKEN`. It ends the Vault token after the step.
- The setup turns on the auth method `jwt` for this server alone. If `jwt` is in use, pass another path with `--mount`, and set the same `mount` in the DAG.

Vault holds a copy of the server's public keys. During each key rotation, [send it the new key](/features/identity/reference#send-the-keys).

## Any Service That Accepts OIDC Tokens {#oidc}

With `oidc`, the step gets the token itself, in a file. Save this DAG as `call.yaml`:

```yaml
identity:
  oidc: https://api.example.com

steps:
  - id: call
    run: |
      curl -fsS -H "Authorization: Bearer $(cat "$DAG_RUN_IDENTITY_TOKEN_FILE")" \
        https://api.example.com/v1/reports
```

The text after `oidc` is the token's `aud`. Use the value that your service expects. Dagu replaces the token in the file before it expires, so read the file for each request.

Your service must check four things:

| Check | Value |
|---|---|
| Signature | RS256, with the keys that the issuer's `/.well-known/openid-configuration` names |
| `iss` | The issuer of your server. `dagu identity show` prints it |
| `sub` | The DAGs that you allow, such as `server:<server-id>:namespace:default:dag:call` |
| `aud` | The audience in the DAG |

Do not leave out the check of `sub`. The [claims](/features/identity/reference#claims) also name the run and the step.

## Read a Secret With an Identity

The [secret providers](/writing-workflows/secrets) `aws`, `gcp`, `azure`, and `vault` use the DAG's identity of the same provider:

```yaml
identity:
  aws: arn:aws:iam::111122223333:role/dagu-etl

secrets:
  - name: DB_PASSWORD
    provider: aws
    key: etl/db-password

steps:
  - id: load
    run: ./load.sh
```

See [Secrets](/features/identity/reference#secrets) for other choices.

## Keep the Settings Out of the DAG

An identity connection gives the settings a name. It holds no secret.

```bash
dagu connection add aws etl-role --role-arn arn:aws:iam::111122223333:role/dagu-etl
dagu identity setup --connection etl-role --dag etl.yaml --format cli > setup.sh
```

```yaml
identity: etl-role

steps:
  - id: extract
    run: aws s3 cp s3://example-raw/today.csv .
```

In the UI, open **Connections**, click **New connection**, and pick the cloud. The connection's page shows the setup under **Trust this server** and the YAML under **Use it in a DAG**.

## When a Cloud Refuses the Token

The log of a failed step ends with the token's claims and what the cloud must hold:

```text
aws: [ERROR]: An error occurred (AccessDenied) when calling the AssumeRoleWithWebIdentity operation: Not authorized to perform sts:AssumeRoleWithWebIdentity
identity: aws arn:aws:iam::111122223333:role/dagu-etl got a token with iss=https://console.dagu.sh/oidc/servers/01a2a315-5b02-7493-b7ec-83ac2dd219bb sub=server:01a2a315-5b02-7493-b7ec-83ac2dd219bb:namespace:default:dag:etl aud=sts.amazonaws.com. If it was refused: The trust policy of arn:aws:iam::111122223333:role/dagu-etl must accept ...
```

1. Compare `iss`, `sub`, and `aud` with the trust in the cloud. With the scope `dag`, a DAG file that was moved or renamed has another `sub`.
2. If they differ, [change the trust](/features/identity/reference#change-a-trust).
3. If they are equal and the server's key is new, wait. A cloud can take up to an hour to accept a new key.

[Errors](/features/identity/reference#errors) lists the other messages.

## Before You Rely on It

Read the [Security Model](/features/identity/security). The most important limit: **a server and its workers are one trust domain.** Whoever can write a DAG the server runs can obtain a token for any of its DAGs, also when every run goes to workers. A condition on one DAG prevents mistakes; it does not separate authors. To separate authors, give each trust domain its own Dagu server.
