---
description: Find the exact error text of workload identity, from the dagu identity commands, the setup scripts, the clouds, the checks of a DAG, and a failed run, with its cause and what to do.
---

# Troubleshooting

Search this page for a part of the message.

## A Cloud Refuses the Token {#refused}

`dagu identity test <dag>` prints what the token says, the answer of the cloud, and what the trust must hold:

```text
Issuer:    https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:   server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:report
Audience:  vault
Failed:    vault login to role "dagu-etl" at auth/jwt/login: 400: error validating claims: claim "sub" does not match any associated bound claim values
```

A failed step ends its log with the same facts. In most cases, the cause is one of four:

- **The DAG has no trust yet,** its file was renamed, or its [connection was changed](/features/identity/reference#change-a-connection). Run the script that `dagu identity setup <dag>` prints.
- **The server's key is new.** AWS and Azure can take up to an hour to accept it. The test says so when the key is younger than that.
- **Dagu Cloud does not have the server's keys,** such as after its license was revoked. AWS, Azure, and OIDC services read the keys there. The test sends the keys again and, if that fails, tells an admin why.
- **Google Cloud or Vault holds the old key** after a rotation. Run the script that `dagu identity setup <dag> --format keys` prints.

| Message | Cause | What to do |
|---|---|---|
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | The role does not trust the `sub`, or does not exist | Run the setup of the DAG. If it says that the trust policy lists the `sub` already, another condition or a `Deny` in that policy refuses it |
| `No OpenIDConnect provider found in your account` | The account does not know this server | Run the setup of the DAG |
| `Incorrect token audience` | The OIDC provider in IAM does not list the audience | Run the setup of the DAG |
| `Couldn't retrieve verification key from your identity provider` | AWS cannot read the keys at the issuer | Run `dagu identity test <dag>` as an admin. It says why Dagu Cloud does not have the keys |
| `iam.serviceAccounts.getAccessToken` | The service account does not let the DAG in | Run the setup of the DAG |
| `AADSTS70021` | No federated credential matches, or it is some minutes old | Repeat the test. If it goes on, run the setup |
| `claim "sub" does not match any associated bound claim values` | The Vault role does not trust the DAG | Run the setup of the DAG |
| `no known key successfully validated the token signature` | The Vault holds the old key | Run the script that `dagu identity setup <dag> --format keys` prints |
| `role "<role>" could not be found` | The Vault role does not exist | Run the setup of the DAG |
| `auth/<mount>/login: 403: permission denied` | The Vault has no auth method at that path | Compare `mount` in the DAG with `vault auth list`, or run the setup |

**The test passes, but the step is denied.** The trust is right, and the permissions are not. Attach them to the [AWS role](/features/identity/aws#permissions), the service account, the [Azure application](/features/identity/azure), or the [Vault role](/features/identity/vault#policies).

**The test passes, but the run is refused.** The server sends the test. The step may run on a worker that cannot reach the cloud, or that finds other credentials, such as a `[default]` profile in `~/.aws/config`.

## The Server Cannot Sign

| Message | What to do |
|---|---|
| `this server cannot sign identity tokens: it is not connected to Dagu Cloud` | [Connect the server](/overview/console-connect). A free license is enough. An offline license does not connect it |
| `this server has no signing key yet, and the setup for this provider must hold it` | Your role may not create the first key. Repeat the setup as a manager or an admin |
| `this server does not have the keys that Dagu Cloud has for it` | The data directory is older than the last rotation. See [The Data Directory Is Lost](/features/identity/operate#lost) |
| `the clock of this server is wrong, so Dagu Cloud does not take its new keys` | Set the clock. The server then sends its keys by itself |

## dagu identity

| Message | What to do |
|---|---|
| `401 Unauthorized` and `The server needs an API key` | Add a [context with an API key](/features/identity/#cli) |
| `the server at <url> does not serve workload identity` | The server is older than this feature. Upgrade it |
| `There is no DAG <name>` | Use the name of the DAG's file, without `.yaml`. A DAG in a subdirectory is not found |
| `The DAG <name> is in the file <file>. Use the name of the file` | The DAG has another `name` than its file. Use the file's |
| `the server finds a DAG by its name, not by a path` | Leave out the path and `.yaml` |
| `The DAG <name> names no identity` | Add `identity` to the DAG |
| `The DAG <name> has several identities` | Choose one with `--identity`, as the message lists them |
| `holds no identity <name>, and there is no connection of that name` | Correct the name after `identity`, or [add the connection](/features/identity/reference#identity-connections) |
| `the provider <name> holds no keys of this server` | `--format keys` is for Google Cloud and Vault only |
| `verifiers may not know the next key yet` | Wait until the time in the message |
| `the key set already has a next key; activate it first` | A rotation is under way. [Finish it](/features/identity/operate#rotate) |

## The Setup Script

The script stops before it changes something that is not its own.

| Message | What to do |
|---|---|
| `The role is in account <a>, and the AWS CLI is signed in to <b>.` | Sign in to the account of the role |
| `The DAG names the role <a>, and the account has <b>.` | The role has a path. Write its full ARN into the DAG |
| `The identity is in the Vault at <a>, and VAULT_ADDR is <b>.` | Set `VAULT_ADDR` to the `address` in the DAG |
| `The auth mount <path> serves another issuer` | Something else uses the mount. Set another `mount` in the DAG |
| `The provider trusts another issuer` | Another server uses the provider. Name another provider in the DAG |
| `<role or mount> exists, and this script needs jq to edit it.` | Install [jq](https://jqlang.org), and run the script again. The role or the mount is unchanged |
| `<role> exists, and it is not as this setup makes one.` | Name another Vault role in the DAG |
| `Vault did not keep all settings of <path>.` | Vault reset the settings that the message lists, and a second run does not show them. Read the others with `vault read <path>`, then write all of them again, with the values from the message. A write to a mount's configuration replaces all of it |
| `The auth mount <path> holds no keys that this could replace: it fetches them.` | The mount fetches keys itself. Set another `mount` in the DAG |
| `DAGU_ROLE: is not set` | Name the role for the DAG: `... \| DAGU_ROLE=<role> sh` |
| `If it has none, run 'az ad sp create ...' first.` | The app registration has no service principal. Run that command |

## The DAG Does Not Load

| Message | What to do |
|---|---|
| `unknown field "identity"` | This Dagu is too old. Upgrade it |
| `step "<step>" cannot have the key "identity"` | The step cannot get one. See [Steps](/features/identity/reference#steps) |
| `the identity of the DAG does not reach "<step>" in foreach.steps`, or `the key "identity" is not valid in a step of foreach.steps` | Move the work to a DAG of its own, and [call it](/writing-workflows/sub-dags). If the steps need no identity, set `identity: false` on the `foreach` step |
| `role_arn must be a literal value, not a reference` | Write the value into the DAG, or use an [identity connection](/features/identity/reference#identity-connections) |
| `pool_provider ... must be projects/<number>/...` | Use the number of the project, not its ID |
| `the provider aws occurs two times` | A step gets at most one identity per provider. Give each step its own |
| `step "<step>" gets an aws identity, so it cannot also have with.access_key_id` | Remove the static keys, or set `identity: false` on the step |

## The Run Fails or Waits

| Message | What to do |
|---|---|
| `connection "<name>": connection not found` | Add the connection. A DAG with a `workspace` label uses the connections of that workspace |
| `the DAG "<path>" gets no identity token: its path may hold only letters, digits, ...` | Rename the file or its directory |
| `the DAG uses an identity, so the matching workers must support it: upgrade older ones` | [Upgrade the workers](/features/identity/reference#workers), then start the run again |
| `The DAG-run cannot start because its DAG uses an identity, which no healthy matching worker supports.` | The queued run waits. Upgrade the workers, and it starts |
