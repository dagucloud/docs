---
description: What each line of the trust policy checks, how the iss and sub of a Dagu token are built, which variants let too much in, and how to limit what a stolen credential can do.
---

# Trust Policies

The trust policy in your cloud decides which DAGs may use a role. `dagu identity setup` prints it. This page explains it line by line, so that you can review it.

## The Two Claims That Matter {#iss-and-sub}

```text
iss  https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
sub  server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:etl
```

- **`iss`** names one Dagu server, so a trust never lets in someone else's.
- **`sub`** names the DAG by the path of its file in the DAGs directory, without `.yaml`. It does not say what the file contains, who changed it, or who started the run.

The `scope` in the DAG sets how much the `sub` names. A trust for one scope refuses the tokens of another:

| `scope` | `sub` | Lets in |
|---|---|---|
| `dag`, the default | `server:<id>:namespace:default:dag:etl` | One DAG file |
| `namespace`, the default of Azure | `server:<id>:namespace:default` | Every DAG without a `workspace` label |
| `server` | `server:<id>` | Every DAG of the server |

A DAG with the label `workspace=ops` has `namespace:ops` in its `sub`. The label is text in the DAG, so any author can write it.

## AWS

`ISSUER` stands for the `iss` without `https://`, and `ID` for the server ID:

```json
{
  "Effect": "Allow",
  "Principal": {
    "Federated": "arn:aws:iam::111122223333:oidc-provider/ISSUER"
  },
  "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": {
    "StringEquals": {
      "ISSUER:aud": "sts.amazonaws.com",
      "ISSUER:sub": [
        "server:ID:namespace:default:dag:etl",
        "server:ID:namespace:default:dag:report"
      ]
    }
  }
}
```

| Line | Checks | If it is missing or wider |
|---|---|---|
| `Federated` | The token's `iss`: this server | |
| `:aud` | The token was made for AWS | A token that a step sent to another service may work here, if the OIDC provider lists that audience |
| `:sub` | The DAG, one of the list | **Every DAG of the server can use the role** |

`dagu identity setup` keeps one such statement for each server, and adds each DAG to its list. To let in a folder, write the condition yourself with `StringLike` and `...:dag:finance/*`. Keep the `/`: `...:dag:finance*` also lets in `finance-test`.

## Google Cloud

| Setting | Checks | Too wide |
|---|---|---|
| The provider's `issuer-uri` and keys | This server | |
| The provider's attribute condition | The `sub` starts with this server's ID | No condition |
| The member of the role binding, `principal://.../subject/<sub>` | The DAG | `principalSet://.../*`: everything in the pool |

Use a pool for this server alone. Providers in one pool [share its subjects](https://docs.cloud.google.com/iam/docs/best-practices-for-using-workload-identity-federation).

## Azure

A federated credential holds `issuer`, `subject`, and `audiences`, and Azure compares them exactly. It has no wildcards. By default, the `subject` is that of the scope `namespace`, because an app or managed identity takes [at most 20 credentials](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations). For one DAG, set `scope: dag`.

## Vault

| Setting of the role | Checks | Too wide |
|---|---|---|
| `bound_claims.iss` | This server | |
| `bound_audiences` | The token was made for this Vault | |
| `bound_claims.sub` | The DAG, one of the list | Missing: every DAG of the server |

## What Breaks a Trust {#what-breaks-a-trust}

The cloud refuses the DAG after a change to its `iss` or `sub`. Run `dagu identity setup <dag>` again when:

- **the DAG file is moved or renamed**, with the scope `dag`
- **the `workspace` label changes**, with the scope `dag` or `namespace`
- **the server ID or `license.cloud_url` changes.** This breaks every trust. A lost data directory means a new server ID, so [back it up](/server-admin/backup-restore). See [The Data Directory Is Lost](/features/identity/operate#lost).

The setup adds the new trust and leaves the old one.

A rename in the web UI or [over MCP](/mcp/tools#change-types) warns you when it can break a trust. [Changing an identity connection](/features/identity/reference#change-a-connection) can also need a new trust.

## Remove the Trust of a DAG That Is Gone {#remove}

::: warning
With the scope `dag`, the trust names the path of the DAG file. After you delete, move, or rename a DAG, a new DAG at the old path gets its access.
:::

Dagu does not change your cloud, so remove the old `sub` there yourself. The steps are on the pages of [AWS](/features/identity/aws#remove), [Google Cloud](/features/identity/google-cloud#remove), [Azure](/features/identity/azure#remove), and [Vault](/features/identity/vault#remove).

## Limit What a Stolen Credential Can Do {#limits}

The trust policy does not separate the authors of one server ([why](/features/identity/security)). These limits hold for them too:

- **Permissions.** Give each role only what its DAGs need. Use a role for each job rather than one for all.
- **Network.** Accept credentials only from your own addresses:

| | How |
|---|---|
| AWS | A [`Deny` on `aws:SourceIp`](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_examples_aws_deny-ip.html) in the role's permissions |
| Azure | [Conditional Access for workload identities](https://learn.microsoft.com/en-us/entra/identity/conditional-access/workload-identity). It needs a Workload Identities Premium license and does not cover managed identities |
| Vault | [`token_bound_cidrs`](https://developer.hashicorp.com/vault/api-docs/auth/jwt) on the role |
