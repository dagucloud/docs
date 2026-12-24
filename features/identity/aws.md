---
description: Let a DAG assume an IAM role without an access key. Create the trust with a script or Terraform, give the role its permissions, add a second DAG, and remove the trust again.
---

# Set Up AWS

A DAG assumes an IAM role with its own token. No access key is stored anywhere.

This page was tested with the AWS CLI against a stand-in for AWS, not with an AWS account.

## Before You Start

- [Connect the server to Dagu Cloud](/overview/self-host-license#connect-a-server). A free license is enough.
- In a terminal, sign in the AWS CLI to the account of the role. On Windows, use WSL. You need the right to create IAM roles and OIDC providers.
- If the role exists already, install [jq](https://jqlang.org) where you run the script. The script edits the trust policy with it.
- Install the AWS CLI where the steps run, if they call it.

## 1. Name the Role

Save this DAG as `etl`. The role need not exist yet:

```yaml
identity:
  aws: arn:aws:iam::111122223333:role/dagu-etl

steps:
  - id: extract
    run: aws s3 cp s3://example-raw/today.csv .
```

## 2. Create the Trust {#trust}

1. Open the DAG in the web UI, and choose **Workflow** > **Overview**.
2. Under **Identities**, open **AWS**.
3. Copy the script, read it, and run it in the terminal that is signed in to AWS.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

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

:::

The script first looks up what exists, so you can run it again at any time:

- **Once per server**, it creates an IAM OIDC provider.
- **Per DAG**, it creates the role, or adds the DAG to the trust policy of a role that exists. That role keeps its permissions and whatever else it trusts.

## 3. Give the Role Permissions {#permissions}

The setup grants none. Attach the policies that the DAG needs, for example:

```bash
aws iam attach-role-policy --role-name dagu-etl \
  --policy-arn arn:aws:iam::aws:policy/AmazonS3ReadOnlyAccess
```

## 4. Test and Run

Click **Test** below the script. **Accepted as** means that AWS trusts the DAG. Then run the DAG.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

```bash
dagu identity test etl
```

```text
Issuer:       https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:      server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:etl
Audience:     sts.amazonaws.com
Accepted as:  arn:aws:sts::111122223333:assumed-role/dagu-etl/dagu-identity-test
```

```bash
dagu start etl
```

:::

The test does not check the permissions of the role. A run does.

The credentials last one hour. The AWS CLI and SDKs renew them by themselves during a long step.

## Add Another DAG

Name the same role in the second DAG, here `report`, and [create its trust](#trust) in the same way.

The role exists now, so the script needs [jq](https://jqlang.org).

```text
...
Per DAG: the trust policy lists its sub now. dagu identity test shows if the role accepts it.
```

Run that test too: another condition or a `Deny` in the policy of an older role can still refuse the DAG. Both DAGs have the same permissions. For others, name another role.

To trust every DAG at once, set a wider [scope](/features/identity/reference#scopes).

## Use Terraform

Choose the **Terraform** tab above the script and copy the configuration. With the CLI:

```bash
dagu identity setup etl --format terraform > dagu-etl.tf
```

The file has two parts:

- **Once per server:** the OIDC provider. Keep this part in one configuration only.
- **Per DAG:** the role. For another DAG with the same role, add its `sub` to the list in this part.

Do not run the script for a role that Terraform manages. The next `terraform apply` would undo the change.

## Remove the Trust {#remove}

**One DAG.** Save the trust policy, take the `sub` of the DAG out of its list, and put it back:

```bash
aws iam get-role --role-name dagu-etl \
  --query Role.AssumeRolePolicyDocument > trust.json
# edit trust.json, then:
aws iam update-assume-role-policy --role-name dagu-etl \
  --policy-document file://trust.json
```

**The role.** Detach its policies first:

```bash
aws iam detach-role-policy --role-name dagu-etl \
  --policy-arn arn:aws:iam::aws:policy/AmazonS3ReadOnlyAccess
aws iam delete-role --role-name dagu-etl
```

**The whole server.** AWS then refuses every new token of this server. `dagu identity show` prints the server ID:

```bash
aws iam delete-open-id-connect-provider --open-id-connect-provider-arn \
  arn:aws:iam::111122223333:oidc-provider/console.dagu.sh/oidc/servers/<server-id>
```

Credentials that a step already has work until they expire. To end them now, see [Stop a Stolen Identity](/features/identity/security#stop-a-stolen-identity).
