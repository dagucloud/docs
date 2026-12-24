---
description: What decides an approval of workload identity. What a DAG author, a worker, and Dagu Cloud can do, where the signing key lies, how to stop a stolen identity, what is logged, and what happens in an outage.
---

# Security Model

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

Seven facts decide whether workload identity fits. The worst comes first.

1. **DAG authors share all identities of their server.** Whoever can write a DAG can get a token for any other DAG of that server. They can also copy the signing key and sign tokens elsewhere until you replace it. Running on workers does not change this.
2. **Every worker can get tokens for any run that waits for a worker.** Labels and `worker_selector` route runs. They do not protect them.
3. **AWS and Azure trust the keys that Dagu Cloud publishes.** Whoever controls Dagu Cloud can publish a key there and sign tokens that your roles accept. Google Cloud and Vault take the keys from you alone.
4. **Cloud credentials outlive the token.** The token lasts 15 minutes, the credentials [an hour or more](#stop-a-stolen-identity). Replacing the signing key does not end them.
5. **The cloud trusts the path of a DAG file, not its content.** A new DAG at the path of a deleted one gets its access, until you [remove the old trust](/features/identity/trust-policies#remove).
6. **The signing key is a file on the server.** By default, the key that encrypts it lies in the same data directory. Dagu supports no KMS or HSM for it.
7. **Dagu writes no audit entry for each token.** Your [cloud's log](#logs) can show each use.

In return, no cloud key is stored on your hosts, credentials expire by themselves, and AWS CloudTrail names the DAG and the run.

## Separate Teams

Give each group of people who must not use each other's roles **its own Dagu server**, with its own data directory, encryption key, and workers, on hosts where the steps of one server cannot read the files of another.

Within one server, a trust on one DAG prevents mistakes and shows which DAG acted. It does not stop another author.

## Who Can Do What

| Who | Can | Cannot |
|---|---|---|
| Can write a DAG: in the UI, the API, Git, or on a host | Everything in facts 1 and 2 | Use another server's identities |
| Took over a [worker](#workers) | Start DAGs, and get tokens for any run that waits for a worker | Read the signing key, which is not on a worker. Use another server's identities |
| Controls Dagu Cloud | Sign in to AWS and Azure as any of your DAGs, or stop publishing your keys | Read the signing key, a token, or a credential |
| Has your Dagu Cloud license key | Cut the server off from Dagu Cloud | Replace keys that are published |
| Has a token | Use it until it expires, more than once | Get another one |

## Workers {#workers}

Workers join with an [invite](/server-admin/distributed/transport-security#add-workers-with-invites). You decide who reaches the coordinator's port. With [`coordinator.require_token`](/server-admin/distributed/transport-security#peer-token), it accepts only callers with a credential.

## The Signing Key {#signing-key}

The key is in `identity/keys.json` in the [data directory](/server-admin/backup-restore), and the key that encrypts it is in `auth/encryption_key` there. Only Dagu's OS user can read them. On its own, Dagu sends neither of them to a worker or to Dagu Cloud. DAG authors can still copy both.

Tokens are signed with a 2048-bit RSA key (RS256). You can [check the published keys](/features/identity/verify) yourself.

**A backup that holds both files holds the signing key.** To keep the encryption key out of the directory and its backups, set `DAGU_ENCRYPTION_KEY` from your secret manager. This does not protect the signing key from DAG authors.

## Stop a Stolen Identity {#stop-a-stolen-identity}

**1. Start in the cloud.** Only the cloud can end credentials that are in use.

| | Credentials last, by default | Refuse new tokens | End credentials in use |
|---|---|---|---|
| AWS | [1 hour](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRoleWithWebIdentity.html) | [Delete the OIDC provider](https://docs.aws.amazon.com/IAM/latest/APIReference/API_DeleteOpenIDConnectProvider.html) of the server, for all its roles at once | [**Revoke active sessions**](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_revoke-sessions.html) on each role. This hits everyone who uses it |
| Google Cloud | [1 hour](https://docs.cloud.google.com/docs/security/compromised-credentials) | Disable the pool. This also ends direct access | A service account's token [cannot be revoked](https://docs.cloud.google.com/docs/security/compromised-credentials). Block the account with an IAM deny policy |
| Azure | [60 to 90 minutes](https://learn.microsoft.com/en-us/entra/identity-platform/configurable-token-lifetimes) | Delete the federated credential | Remove the role assignments. This takes [up to 10 minutes](https://learn.microsoft.com/en-us/azure/role-based-access-control/troubleshooting) |
| Vault | [32 days](https://developer.hashicorp.com/vault/docs/concepts/tokens), or the role's `token_ttl` | Delete the role | `vault token revoke -mode=path auth/jwt` |

**2. Take away the thief's access** to your DAGs and hosts. Otherwise they copy the new key too.

**3. Replace the signing key** if they could have read it. The [runbook](/features/identity/operate#leaked-key) has each step.

## What Dagu Cloud Receives

- **From the first use on:** the server's public keys, its license ID, and its server ID.
- **Never:** the signing key, a token, a cloud credential, or the name of a DAG.
- **After you disconnect the server:** it stops publishing the keys and keeps its copy. No date of deletion is set.

## If Dagu Cloud Is Down {#outage}

Your server goes on signing, and Google Cloud and Vault go on accepting its tokens.

**AWS and Azure refuse new tokens once their copy of the keys has expired.** Neither documents when that is. Dagu Cloud allows them to keep it for five minutes. Steps that have credentials go on until these expire.

Dagu Cloud publishes no availability target. For a DAG that must run through an outage, use the [role of its host](/features/identity/access-keys).

## What Is Logged {#logs}

| Where | What |
|---|---|
| Dagu's [audit log](/web-ui/events), with a Team or Pro license | Key rotations, keys at Dagu Cloud that differ from the server's, tests of a trust, and changes to identity connections |
| The run's status file in the data directory | Role, `sub`, number of tokens, and the ID of the first one. The UI does not show them |
| AWS CloudTrail | [`AssumeRoleWithWebIdentity`](https://docs.aws.amazon.com/IAM/latest/UserGuide/cloudtrail-integration.html) with the `sub`. Later calls carry the session name `dagu-<dag>-<run ID>` |
| Google Cloud | [`ExchangeToken`](https://docs.cloud.google.com/iam/docs/audit-logging/examples-workload-identity) with the `sub`, once you enable Data Access logs for the IAM and the Security Token Service API |
| Azure | [Service principal or managed identity sign-ins](https://learn.microsoft.com/en-us/entra/identity/monitoring-health/concept-service-principal-sign-ins), which are two separate logs |
| Vault | Every request, once you enable an [audit device](https://developer.hashicorp.com/vault/docs/audit). Most values are hashed by default |

Tokens are masked in step logs, unless a step encodes them first.

## Report a Vulnerability

Write to `company@descarty.com`, as the [security policy](https://github.com/dagucloud/dagu/blob/main/SECURITY.md) describes.
