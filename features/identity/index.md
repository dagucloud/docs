---
description: Let a DAG sign in to AWS, Google Cloud, Azure, Vault, or any service that accepts OIDC tokens as itself, without a stored key. Set up the first DAG in the web UI or with the CLI.
---

# Workload Identity

With a workload identity, a DAG signs in to your cloud without a stored key. The Dagu server signs a token that names the DAG, and the cloud exchanges it for credentials that expire.

To compare it with a stored key and with the role of the host, see [Replace Access Keys](/features/identity/access-keys).

This page sets up one DAG with AWS. For another provider, see [Google Cloud](/features/identity/google-cloud), [Azure](/features/identity/azure), [HashiCorp Vault](/features/identity/vault), or [any service that accepts OIDC tokens](/features/identity/oidc).

## Before You Start

- [Connect the server to Dagu Cloud](/overview/console-connect). A free license is enough.
- Have a terminal where the AWS CLI is signed in as an admin. On Windows, use WSL. If the role exists already, install [jq](https://jqlang.org) there too.
- Install the AWS CLI where the DAG's steps run. This example calls it.

## 1. Name a Role in the DAG

In the web UI, create a DAG named `etl`. Use your own account number. The role need not exist yet:

```yaml
identity:
  aws: arn:aws:iam::111122223333:role/dagu-etl

steps:
  - id: whoami
    run: aws sts get-caller-identity --query Arn --output text
```

## 2. Let AWS Trust the DAG

1. On the DAG's page, choose **Workflow** > **Overview**.
2. Under **Identities**, open **AWS**.
3. Copy the script, read it, and run it in the terminal that is signed in to AWS.

The script creates the role and makes it trust this DAG. Dagu itself changes nothing in your account.

![The identity of the DAG etl in the web UI: the script to copy, the Test button, and the answer that AWS accepted the token as the role dagu-etl](/identity-dag.png)

## 3. Test the Trust

Click **Test**. The DAG does not run. **Accepted as** and the role mean that AWS trusts the DAG. If the test fails, look the message up in [Troubleshooting](/features/identity/troubleshooting).

## 4. Run the DAG

Run the DAG. The log of the step shows the role that it works as:

```text
arn:aws:sts::111122223333:assumed-role/dagu-etl/dagu-etl-035K6dCTQQzfN4VuzSG6JH
```

The new role may do nothing yet. [Give it permissions](/features/identity/aws#permissions).

[Workload Identity in the Web UI](/features/identity/web-ui) also covers connections and Terraform.

## Use the CLI Instead {#cli}

Skip this if you use the web UI. The `dagu` command does steps 2 to 4 from a terminal.

First, sign the command in to your Dagu server. `prod` is a name that you choose:

```bash
dagu context add prod --server https://dagu.example.com/api/v1
dagu context use prod
```

It asks for a Dagu [API key](/server-admin/authentication/api-keys), with the role manager or above. The key only lets this command call your Dagu server. AWS never sees it, and the DAG does not use it.

On the server's own host, leave out `context use` and add `--context prod` to each command below.

Then, in a terminal that is signed in to AWS:

```bash
dagu identity setup etl > setup.sh
sh setup.sh   # read it first
dagu identity test etl
dagu start etl
```

The [Reference](/features/identity/reference) lists every command and flag.

## Before You Rely on It

Whoever can write DAGs on a server can get a token for any of its DAGs. Give teams that must not share access their own Dagu servers. See the [Security Model](/features/identity/security).
