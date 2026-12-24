---
description: Let a DAG sign in to AWS, Google Cloud, Azure, Vault, or any service that accepts OIDC tokens as itself, without a stored key. Set up the first DAG in four commands or in the web UI.
---

# Workload Identity

A cloud key that is stored on a server can be copied, and it works until someone replaces it. With a workload identity, a DAG needs no stored key: the Dagu server signs a token that names the DAG, and the cloud exchanges it for credentials that expire.

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

This page sets up one DAG with AWS. For another provider, follow its page instead: [Google Cloud](/features/identity/google-cloud), [Azure](/features/identity/azure), [HashiCorp Vault](/features/identity/vault), or [any service that accepts OIDC tokens](/features/identity/oidc).

## Before You Start

- **Connect the server to Dagu Cloud**, which publishes the server's public keys to the clouds. A free license is enough. See [Connect a Server](/overview/self-host-license#connect-a-server).
- **Connect your terminal to the server.** Use a Unix shell where the cloud's CLI is signed in as an admin. On Windows, that is WSL:

  ```bash
  dagu context add prod --server https://dagu.example.com/api/v1
  dagu context use prod
  ```

  The first command asks for an [API key](/server-admin/authentication/api-keys) with the role manager or above. On the server's own host, leave out `context use` and add `--context prod` to each command below.
- **Install [jq](https://jqlang.org) there too** if the AWS role exists already, or the auth mount or the role in Vault. The script edits those with it. New ones, Google Cloud, and Azure need none.
- **Install the cloud's CLI** where the DAG's steps run, if they call it.

## 1. Name a Role in the DAG

The role need not exist yet. Save this DAG as `etl`:

```yaml
identity:
  aws: arn:aws:iam::111122223333:role/dagu-etl

steps:
  - id: whoami
    run: aws sts get-caller-identity --query Arn --output text
```

## 2. Let AWS Trust the DAG

`dagu identity setup` prints a script. Save it, read it, and run it. It runs with your admin rights in AWS:

```bash
dagu identity setup etl > setup.sh
sh setup.sh   # read it first
```

```text
Issuer:    https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:   server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:etl
Provider:  aws
Role ARN:  arn:aws:iam::111122223333:role/dagu-etl
Audience:  sts.amazonaws.com
Scope:     dag
...
Once per server: IAM accepts the tokens of this Dagu server.
...
Per DAG: the new role trusts its sub.
```

Dagu itself changes nothing in your account. Prefer Terraform? Add `--format terraform`.

## 3. Test the Trust

The server sends AWS the token that a run gets. The DAG does not run.

```bash
dagu identity test etl
```

```text
Issuer:       https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:      server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:etl
Audience:     sts.amazonaws.com
Accepted as:  arn:aws:sts::111122223333:assumed-role/dagu-etl/dagu-identity-test
```

If it says `Failed`, look the message up in [Troubleshooting](/features/identity/troubleshooting).

## 4. Run the DAG

```bash
dagu start etl
```

The log of the step shows the role that it works as. AWS CloudTrail shows the same name, with the DAG and the run, on every call:

```text
arn:aws:sts::111122223333:assumed-role/dagu-etl/dagu-etl-035K6dCTQQzfN4VuzSG6JH
```

The new role may do nothing yet. [Give it permissions](/features/identity/aws#permissions).

## In the Web UI

1. Open the DAG, and choose **Workflow** > **Overview**.
2. Under **Identities**, open the identity.
3. Copy the script and run it in a terminal that is signed in to AWS.
4. Click **Test**.

![The identity of the DAG etl in the web UI: the script to copy, the Test button, and the answer that AWS accepted the token as the role dagu-etl](/identity-dag.png)

## Before You Rely on It

A server and its workers are one trust domain: whoever can write DAGs on the server can get a token for any of its DAGs. Give teams that must not share access their own Dagu servers. The [Security Model](/features/identity/security) has the rest.
