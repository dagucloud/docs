---
description: Decide whether workload identity is safe enough. What a DAG author, a worker, and Dagu Cloud can do with it, where the signing key lies, how to stop a stolen identity, what is logged, and what happens in an outage.
---

# Security Model

With [workload identity](/features/identity/), your hosts store no cloud key. The credentials that a DAG gets expire by themselves, and AWS CloudTrail names the DAG and the run that used them.

In return, you must trust everyone who can write a DAG on the server, everyone who controls a worker, and, for AWS and Azure, Dagu Cloud. This page says what each of them can do, and how to stop a stolen identity.

## Who Must Be Trusted

### DAG Authors

**All DAGs of a server share its identities.** Whoever can write a DAG, whether in the UI, through the API, in Git, or on a host, can get a token for any other DAG of that server, also of another [namespace](/web-ui/namespaces). They can also copy the signing key and sign tokens elsewhere until you replace it. Running the DAGs on workers does not change this.

A trust that names one DAG prevents mistakes and shows which DAG acted. It does not stop another author.

A cloud also trusts the path of a DAG file, not its content. After you delete a DAG, a new one at the same path gets its access until you [remove the old trust](/features/identity/trust-policies#remove).

### Workers {#workers}

Whoever controls a worker can start DAGs, and can get tokens for any run that waits for a worker. Labels and `worker_selector` route runs, but do not protect them. The signing key is not on a worker.

Workers join with an [invite](/server-admin/distributed/transport-security#add-workers-with-invites). Limit who can reach the coordinator's port, and set [`coordinator.require_token`](/server-admin/distributed/transport-security#peer-token) so that the coordinator accepts only callers with a credential.

### Dagu Cloud

AWS and Azure trust the keys that Dagu Cloud publishes for your server. Whoever controls Dagu Cloud can publish a key of their own there and sign in as any of your DAGs. They can also stop publishing your keys. Google Cloud and Vault take the keys from you alone.

Dagu Cloud never gets the signing key, a token, or a credential. [Security and Data Flow](/overview/security#workload-identity) lists what it receives and keeps.

Someone who has only your Dagu Cloud license key can cut the server off from Dagu Cloud. They cannot replace keys that are published.

## Separate Teams

Give each group of people who must not use each other's roles **its own Dagu server**. Each server needs its own data directory, encryption key, and workers, on hosts where the steps of one server cannot read the files of another. The authors and workers of one server cannot use the identities of another.

## The Signing Key {#signing-key}

The signing key is a file on the server, `identity/keys.json` in the [data directory](/server-admin/backup-restore). By default, the key that encrypts it is in the same directory, in `auth/encryption_key`. Dagu supports no KMS or HSM for the signing key.

Only Dagu's OS user can read the two files. On its own, Dagu sends neither of them to a worker or to Dagu Cloud. DAG authors can still copy both.

**A backup that holds both files holds the signing key.** To keep the encryption key out of the directory and its backups, set `DAGU_ENCRYPTION_KEY` from your secret manager. This does not protect the signing key from DAG authors.

Tokens are signed with a 2048-bit RSA key (RS256). You can [check the published keys](/features/identity/verify) yourself.

## Stop a Stolen Identity {#stop-a-stolen-identity}

A token lasts 15 minutes. Until it expires, whoever has it can use it more than once, but cannot get another one with it. The cloud credentials that a token was exchanged for last longer, and replacing the signing key does not end them.

**1. Start in the cloud.** Only the cloud can end credentials that are in use. First refuse new tokens, then end the credentials:

- **AWS**
  - Credentials last [1 hour](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRoleWithWebIdentity.html) by default.
  - Refuse new tokens: [delete the OIDC provider](https://docs.aws.amazon.com/IAM/latest/APIReference/API_DeleteOpenIDConnectProvider.html) of the server. This affects all its roles at once.
  - End credentials: choose [**Revoke active sessions**](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_revoke-sessions.html) on each role. This ends the sessions of everyone who uses the role.
- **Google Cloud**
  - Credentials last [1 hour](https://docs.cloud.google.com/docs/security/compromised-credentials) by default.
  - Refuse new tokens: disable the pool. This also ends the access of DAGs that use [no service account](/features/identity/google-cloud#without-a-service-account).
  - End credentials: block the service account with an IAM deny policy. Its tokens [cannot be revoked](https://docs.cloud.google.com/docs/security/compromised-credentials).
- **Azure**
  - Credentials last [60 to 90 minutes](https://learn.microsoft.com/en-us/entra/identity-platform/configurable-token-lifetimes) by default.
  - Refuse new tokens: delete the federated credential.
  - End credentials: remove the role assignments. This takes [up to 10 minutes](https://learn.microsoft.com/en-us/azure/role-based-access-control/troubleshooting).
- **Vault**
  - Credentials last for the `token_ttl` of the role, or [32 days](https://developer.hashicorp.com/vault/docs/concepts/tokens) without one.
  - Refuse new tokens: delete the role.
  - End credentials: run `vault token revoke -mode=path auth/jwt`.

**2. Take away the thief's access** to your DAGs and hosts. Otherwise they copy the new key too.

**3. Replace the signing key** if they could have read it. The [runbook](/features/identity/operate#leaked-key) has each step.

To prepare for this case, [limit what a stolen credential can do](/features/identity/trust-policies#limits).

## If Dagu Cloud Is Down {#outage}

Your server goes on signing tokens, and steps that have credentials go on until these expire. Whether a new token is accepted depends on the cloud provider:

- **Google Cloud and Vault** go on accepting them.
- **AWS and Azure** refuse them once their own copy of your public keys has expired. Neither documents when that is. Dagu Cloud allows them to keep the copy for five minutes.

Dagu Cloud publishes no availability target. For a DAG that must run through an outage, use the [role of its host](/features/identity/access-keys).

## What Is Logged {#logs}

Dagu writes no audit entry for each token. The log of your cloud can show each use.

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
