---
description: Every setting of identity, which steps and secrets get one, scopes and what each trusts, token claims, the dagu identity commands, key rotation, workers, and errors.
---

# Workload Identity Reference

New to workload identity? Start with the [guide](/features/identity/).

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

## Settings

`identity` on a DAG or a step takes one of:

- a map from a provider to its target
- the name of an [identity connection](#identity-connections)
- a list of either
- `false`, on a step only: the step gets no identity

```yaml
identity:                         # the DAG's identity
  aws: arn:aws:iam::111122223333:role/dagu-etl

steps:
  - id: extract
    run: aws s3 cp s3://example-raw/today.csv .

  - id: load
    identity:                     # replaces the DAG's identity for this step
      gcp:
        pool_provider: projects/123456789/locations/global/workloadIdentityPools/dagu/providers/plant
        project: example-plant
    run: bq load plant.readings today.csv

  - id: notify
    identity: false               # no identity
    run: ./notify.sh
```

| Provider | Required | Optional | Short form | Default `audience` |
|---|---|---|---|---|
| `aws` | `role_arn` | `region` | `role_arn` | `sts.amazonaws.com` |
| `gcp` | `pool_provider` | `service_account`, `project` | `pool_provider` | `https://iam.googleapis.com/` and the `pool_provider` |
| `azure` | `tenant_id`, `client_id` | `authority_host` | | `api://AzureADTokenExchange` |
| `vault` | `address`, `role`, `audience` | `mount` (default `jwt`), `vault_namespace`, `ca_cert` | | |
| `oidc` | `audience` | | `audience` | |

- A target written as text sets the setting of the short form.
- Every target also takes `audience` and [`scope`](#scopes).
- A step gets at most one identity per provider.
- Every value is literal. `${VAR}` is an error.
- `pool_provider` holds the number of the project, not its ID.
- `address` and `authority_host` are HTTPS URLs.

## Where It Applies

### Steps

Dagu hands the credentials to a process that it starts. A step whose work happens elsewhere gets none.

| Step | Can have `identity` | Inherits the DAG's |
|---|---|---|
| `run`, also in a container that Dagu starts | Yes | Yes |
| `container.run`, `docker.run` with an image | Yes | Yes |
| `s3.*` | Yes | Yes |
| `harness.run`, `agent.run` | Yes | **No** |
| Every other step | No | No |

- **`harness.run` and `agent.run`** get an identity only when the step names it. An AI agent then acts in the cloud with it, so name one only for an agent that needs it.
- **Other steps** include `http.request`, `ssh.run`, `sftp.*`, `kubernetes.run`, steps with `nodes`, `human.task`, and steps in a container that was there before the run.
- **`foreach`** and the steps of its body get no identity. A body step that runs `aws` uses the credentials of the Dagu process, if there are any, and no error says so. Move the work to a child DAG with its own `identity`, and call it with [`parallel`](/writing-workflows/sub-dags).
- **Child DAGs** do not get the parent's identity. Write `identity` in the child. The child's own file is then in the token.
- **Handlers** in `handler_on` follow the rules of the table.
- **[Workflow tests](/writing-workflows/workflow-tests)** get no token, because it would act as the DAG. Mock the step.

### Base Config

`identity` in the [base config](/server-admin/base-config) applies to every DAG. A DAG's own `identity` replaces it whole; the two are never merged. `defaults` does not take `identity`.

::: warning
A base config with `identity` gives one to every step that inherits it, in every DAG. Those runs then need a server that is connected to Dagu Cloud, and an upgraded worker.
:::

### Secrets

A secret of the provider `aws`, `gcp`, `azure`, or `vault` is read with the DAG's identity of that provider. `options.identity` changes that for one secret:

```yaml
identity:
  aws: arn:aws:iam::111122223333:role/dagu-etl

secrets:
  - name: DB_PASSWORD             # the DAG's aws identity
    provider: aws
    key: etl/db-password
  - name: BILLING_KEY             # the identity connection billing-vault
    provider: vault
    key: kv/data/billing/key
    options:
      identity: billing-vault
  - name: PROXY_PASSWORD          # the credentials of the Dagu process
    provider: aws
    key: shared/proxy-password
    options:
      identity: none

steps:
  - id: load
    run: ./load.sh
```

- The identity of a step does not count. Dagu reads secrets before the first step.
- A secret with `ref` gets no identity.
- A secret whose identity fails is not read in another way. The run fails before its first step.
- A leased Vault secret, such as a database account that Vault makes for the read, is refused with an identity. It would end when Dagu ends the Vault token.

### S3 Actions

An [`s3.*`](/step-types/s3) step with an `aws` identity works with the credentials of that role only. It takes no `access_key_id`, `secret_access_key`, `session_token`, or `profile`, neither in `with` nor in the DAG's `s3` block. For a step that needs static keys, set `identity: false`.

## Scopes {#scopes}

`scope` says how much the token's `sub` names. A wider scope needs fewer trusts, and lets more DAGs use each of them.

| `scope` | `sub` | Who can use a target that trusts it |
|---|---|---|
| `dag`, the default | `server:<server-id>:namespace:default:dag:etl/daily` | One DAG file |
| `namespace`, the default of `azure` | `server:<server-id>:namespace:default` | Every DAG without a `workspace` label, or every DAG of one workspace |
| `server` | `server:<server-id>` | Every DAG of the server |

- The path is that of the file in the DAGs directory, without `.yaml`. A `.yml` file keeps its extension.
- **With the scope `dag`, moving or renaming the file changes the `sub`.** [Change the trust](#change-a-trust). A retry of an earlier run keeps the old one. The other scopes do not name the file.
- A file behind a symbolic link has the path that the DAGs directory shows, as in a mounted Kubernetes ConfigMap. The path stays when the link is pointed elsewhere.
- For a DAG with the label `workspace=ops`, the `sub` has `namespace:ops` in place of `namespace:default`.
- A DAG in the library directory has `library:` in place of `dag:`. A DAG that is in neither directory, or a spec sent to the API, has `inline:` and its name.
- A path may hold only letters, digits, `-`, `_`, `.`, and `/`. Another character means no token.
- Google Cloud takes a `sub` of at most 127 bytes. Shorten the path, or use a wider scope.

The trust in the cloud and the `scope` in the DAG must match. `dagu identity setup` takes both from the same settings.

## Claims {#claims}

This is a token of the DAG `oidc.yaml`:

```json
{
  "iss": "https://console.dagu.sh/oidc/servers/01a2a313-c0ca-7243-bf08-38ee2d2290af",
  "sub": "server:01a2a313-c0ca-7243-bf08-38ee2d2290af:namespace:default:dag:oidc",
  "exp": 1798033254,
  "nbf": 1798032294,
  "iat": 1798032354,
  "jti": "01a2a314-6c7f-71b8-84f3-067100d0b5be",
  "aud": "https://api.example.com",
  "server_id": "01a2a313-c0ca-7243-bf08-38ee2d2290af",
  "namespace": "default",
  "dag": "oidc",
  "dag_source": "dag",
  "run_id": "035Jh4hYno9YUP0SJ2ClIP",
  "attempt_id": "573257",
  "root_dag": "dag:oidc",
  "root_run_id": "035Jh4hYno9YUP0SJ2ClIP",
  "step": "claims",
  "step_retry": 0,
  "identity": "oidc"
}
```

- A token lasts 15 minutes.
- Pin `iss`, `sub`, and `aud`. The other claims are for logs and extra conditions.
- A token for a secret has no `step`. In a token of a [test](#test-the-trust), `dag_source` is `test`.
- For a run on a worker, `step`, `step_retry`, and the `run_id` of a child run are what the worker reported.

## What the Step Gets {#files-and-variables}

| Provider | Variables |
|---|---|
| `aws` | `AWS_WEB_IDENTITY_TOKEN_FILE`, `AWS_ROLE_ARN`, `AWS_ROLE_SESSION_NAME`, `AWS_SHARED_CREDENTIALS_FILE` (an empty file); with `region`, `AWS_REGION` and `AWS_DEFAULT_REGION` |
| `gcp` | `GOOGLE_APPLICATION_CREDENTIALS`, `CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE`; with `project`, `GOOGLE_CLOUD_PROJECT` and `CLOUDSDK_CORE_PROJECT` |
| `azure` | `AZURE_FEDERATED_TOKEN_FILE`, `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_CONFIG_DIR`; with `authority_host`, `AZURE_AUTHORITY_HOST` |
| `vault` | `VAULT_ADDR`, `VAULT_TOKEN`; with `vault_namespace`, `VAULT_NAMESPACE`; with `ca_cert`, `VAULT_CACERT` |
| `oidc` | `DAG_RUN_IDENTITY_TOKEN_FILE` |

- Dagu removes variables that would win over the identity, such as `AWS_ACCESS_KEY_ID`, `AWS_PROFILE`, or `AZURE_CLIENT_SECRET`.
- Dagu replaces a token file before the token expires, so long steps keep working. It does not renew the Vault token.
- The files go away when the step ends. Each retry gets new ones.
- Tokens are masked in logs and outputs. A token that a step encodes, for example in Base64, is not.
- `AWS_CONFIG_FILE` stays, because it also holds settings such as the region. Some SDKs prefer the credentials of its `[default]` profile to the identity.

A container that Dagu starts has the files at the same path, read-only. The process in it must run as root or as the user of the Dagu process. This does not work with a remote Docker host, or on Windows.

## Commands

Run `setup` and `test` on the server's host, as the user of the Dagu server. They read the server's data directory, and the server need not run. `show` and `rotate` ask the running server and need an admin.

### Set Up the Trust {#set-up-the-trust}

```bash
dagu identity setup aws --role-arn <arn> --dag etl.yaml
dagu identity setup --connection etl-role --dag etl.yaml
```

The command prints a Terraform configuration and a script, and for AWS also a script that creates a CloudFormation stack. It changes nothing in the cloud, and the setup grants no permission.

| Flag | Meaning |
|---|---|
| `--dag <file>` | The DAG to trust. Required for the scope `dag` |
| `--format` | `terraform`, `cli`, or, for AWS, `cloudformation`. Without it, every form is printed |
| `--scope`, `--audience` | As in the DAG |
| `--provider-exists` | The cloud already trusts this server from an earlier setup |
| `--pool-exists` | The Google Cloud pool exists, and its provider does not |
| `--managed-identity`, `--resource-group` | The Azure client ID is that of a managed identity |
| `--connection` | Take the settings from an [identity connection](#identity-connections) |

`dagu identity setup <provider> --help` lists the settings of each provider. An `oidc` connection has no setup. The command prints the three claims that the service must check, and fails.

### Change a Trust {#change-a-trust}

A trust holds the `sub`. What changes the `sub` depends on the [scope](#scopes):

- `dag`: moving or renaming the DAG file, or another `workspace` label.
- `namespace`, the default of Azure: another `workspace` label.
- `server`: neither of them.

Another `scope` changes the `sub` too. Print the setup again, with `--provider-exists` for AWS, Google Cloud, and Vault. A trust that exists already is not always replaced:

| Cloud | What the script does | What is left to do |
|---|---|---|
| AWS | It stops at `aws iam create-role` with `EntityAlreadyExists`. The role keeps its old trust | Change the trust policy, as shown below |
| Google Cloud | It adds the new `sub` | Remove the old `sub` from the role binding |
| Azure | It adds a credential for the new `sub` | Delete the old federated credential |
| Vault | It stops, because the role trusts another `sub` | Delete the role in Vault, run the script again, and give the role its policies again |

**For an AWS role that exists**, also one that you made yourself, edit the last command in `setup.sh` before you run it:

```diff
-aws iam create-role \
+aws iam update-assume-role-policy \
   --role-name=dagu-etl \
-  --path=/ \
-  --assume-role-policy-document='{
+  --policy-document='{
```

This replaces the **whole** trust policy of the role, and keeps its permissions. If something else uses the role too, add the `Statement` in `setup.sh` to its policy instead.

**With Terraform**, replace the old `sub` with the new one in your configuration, and apply it. `dagu identity setup` prints the new one as `Subject`.

**With CloudFormation**, the stack exists already. Change its parameter `Subject`.

When the **server ID** changes, the issuer changes too. Leave out `--provider-exists` then.

- **Google Cloud and Vault:** a provider and a mount hold one issuer. Use a new provider name with `--pool-exists`, or a new `--mount`, and the same value in the DAG.
- **CloudFormation:** change the parameter `Issuer` as well as `Subject`. A stack with `CreateOIDCProvider=false` needs the new OIDC provider first. Update the stack that made the old one, or run only the command `aws iam create-open-id-connect-provider` from the `--format cli` script.

### Test the Trust {#test-the-trust}

```bash
dagu identity test aws --role-arn arn:aws:iam::111122223333:role/dagu-etl --scope server
```

```text
Issuer:       https://console.dagu.sh/oidc/servers/01a2a313-c0ca-7243-bf08-38ee2d2290af
Subject:      server:01a2a313-c0ca-7243-bf08-38ee2d2290af
Audience:     sts.amazonaws.com
Accepted as:  arn:aws:sts::111122223333:assumed-role/dagu-etl/dagu-identity-test
```

The command sends one token to the cloud and prints the answer. It is useful for the scopes `namespace` and `server`.

**With the scope `dag`, a correct trust refuses the test**, because the test is not the DAG. Run the DAG instead. `dagu connection test <name>` does the same for an identity connection.

For `oidc`, the test sends nothing. It prints the three claims that the service must check.

### Show the Keys {#show-the-keys}

```bash
dagu identity show
```

```text
Issuer:      https://console.dagu.sh/oidc/servers/01a2a315-5b02-7493-b7ec-83ac2dd219bb
Server ID:   01a2a315-5b02-7493-b7ec-83ac2dd219bb
Dagu Cloud:  has the keys since 2026-12-23 13:30 UTC

KEY                                          STATE                                        AGE
w01hKvMGyoHXTrRw7V5-ep9c5Onh9v8PTAPC79uk_AI  current                                      3m49s
85d0BjE_bUOWqLrhJtlH2FY4nUBt8DjTJojEX7J-Fbc  next, activatable from 2026-12-23 14:30 UTC  < 1s
```

The first use of an identity creates the first key. A server whose DAGs use no identity has none and sends nothing.

### Rotate the Key {#rotate-the-key}

Dagu never rotates the key by itself.

1. Add the next key. It does not sign yet.

   ```bash
   dagu identity rotate
   ```

2. If you use **Google Cloud or Vault**, [send them the keys](#send-the-keys). AWS and Azure read the keys from Dagu Cloud.
3. After one hour, let the next key sign:

   ```bash
   dagu identity rotate --activate
   ```

   Before that, the command is refused, because a cloud may not know the key yet:

   ```text
   Error: the identity keys cannot be rotated: verifiers may not know the next key yet, since Dagu Cloud got it less than an hour ago; it can be activated from 2026-12-23T14:25:27Z
   ```

**If a key leaked**, replace every key at once:

```bash
dagu identity rotate --activate --now
```

The command asks for confirmation. Without a terminal, add `--yes`.

Until a cloud has the new key, it trusts the old ones and refuses new tokens:

- **Google Cloud and Vault** have it once you [send them the keys](#send-the-keys). Do that at once.
- **AWS and Azure** fetch it from Dagu Cloud when their copy expires. Neither documents when that is.

### Send the Keys to Google Cloud and Vault {#send-the-keys}

Google Cloud and Vault hold a copy of the keys. Print the setup again after the key changed. Once for each pool provider or auth mount is enough. What you do depends on what made the provider or the mount:

| Made with | Print the setup with | Then |
|---|---|---|
| The script | `--format cli --provider-exists` | Run the script |
| Terraform | `--format terraform`, **without** `--provider-exists` | Copy the value of `jwks_json` (Google Cloud) or `jwt_validation_pubkeys` (Vault) into your configuration, and apply it |

For example, for Vault and the script:

```bash
dagu identity setup vault \
  --address https://vault.example.com --role dagu-etl \
  --dag read.yaml --format cli --provider-exists > setup.sh
```

::: warning
A Terraform configuration that is printed with `--provider-exists` holds **no keys**. If you apply only that one and then activate the next key, Google Cloud and Vault refuse every token.
:::

Do not send the keys with the script when Terraform made the provider or the mount. The next `terraform apply` can put the old keys back.

### Lost Keys {#lost-keys}

Dagu Cloud replaces the keys of a server only when one of the old keys signed the change. A rotation does that by itself. A server that has none of the old keys cannot, so clouds refuse its tokens. `dagu identity show` and the server's log then say:

```text
this server does not have the keys that Dagu Cloud has for it, so clouds refuse its tokens.
```

- **You have a backup.** Restore the [data directory](/server-admin/backup-restore) that has the keys.
- **You have none.** An owner of the Dagu Cloud workspace allows the new key on the page that the message names. That holds for one hour.
- **The new key may have leaked**, as after a restore of an old backup. First replace it with `dagu identity rotate --activate --now`. Then an owner allows the replacement.

The server then sends its keys again by itself. Google Cloud and Vault still hold the old keys, so [send them the new ones](#send-the-keys).

## Identity Connections

An identity connection holds the settings of a target under a name. It holds no secret, and nobody signs in.

```bash
dagu connection add aws etl-role --role-arn arn:aws:iam::111122223333:role/dagu-etl
```

```text
Added identity connection etl-role.
Role ARN:  arn:aws:iam::111122223333:role/dagu-etl
Run 'dagu connection test etl-role' to see what the trust at the provider must hold, and whether it does.
```

- `add` takes `aws`, `gcp`, `azure`, `vault`, or `oidc`. `dagu connection add <provider> --help` lists the settings.
- Name it with `identity: etl-role`, or in `options.identity` of a secret.
- `dagu connection remove etl-role` does not remove the trust in the cloud.
- Creating or changing one needs the role manager or above.

## Workers {#workers}

A worker holds no key. For a run on a [worker](/server-admin/distributed/), the coordinator signs each token, and the worker asks it.

- **Upgrade every worker before any DAG names an identity.** A run whose DAG has the key `identity` goes only to workers that know it. When only older workers match, a direct start waits for [`coordinator.worker_wait_timeout`](/server-admin/distributed/#how-a-run-reaches-a-worker), two minutes by default, and then fails. A run from a queue, such as one of `dagu enqueue`, does not fail. It stays `queued`, and starts once an upgraded worker is up.
- **Let the coordinator read the DAG files.** It checks that the run's definition is the one in the file. The user that runs the coordinator needs read access to the DAGs directory.
- **Add workers with an [invite](/server-admin/distributed/transport-security#add-workers-with-invites).** On Kubernetes, put a reusable invite in a Secret and name it in [`worker.inviteSecret`](/server-admin/distributed/transport-security#worker-pods-on-tls). A step on such a worker that calls a child DAG with an identity must name the DAG literally.

## Errors {#errors}

| Message | What to do |
|---|---|
| `this server cannot sign identity tokens: it is not connected to Dagu Cloud` | [Connect the server](/overview/self-host-license#connect-a-server). A free license is enough. An offline license does not connect it |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity`, or another refusal of a cloud | Compare the claims at the end of the step's log with the trust. See [When a Cloud Refuses the Token](/features/identity/#when-a-cloud-refuses-the-token) |
| `DAG: unknown field "identity"` | This Dagu is too old. Upgrade it |
| `the DAG uses an identity, so the matching workers must support it: upgrade older ones` | Upgrade the [workers](#workers), then start the run again |
| `The DAG-run cannot start because its DAG uses an identity, which no healthy matching worker supports. Upgrade the matching workers.` | A queued run shows this and waits. Upgrade the [workers](#workers), and it starts |
| `EntityAlreadyExists ... CreateRole`, from `setup.sh` | The AWS role exists. See [Change a Trust](#change-a-trust) |
| `connection "<name>": connection not found` | Create the connection. A DAG with a `workspace` label uses the connections of that workspace |
| `step "<step>" cannot have the key "identity": ...` | The step cannot get one. See [Steps](#steps) |
| `the key "identity" is not valid in a step of foreach.steps` | Move the work to a child DAG |
| `role_arn must be a literal value, not a reference` | Write the value into the DAG, or use an identity connection |
| `pool_provider ... must be projects/<number>/...` | Use the number of the project, not its ID |
| `the DAG "<path>" gets no identity token: its path may hold only letters, digits, ...` | Rename the file or its directory |
| `step "<step>" gets an aws identity, so it cannot also have with.access_key_id ...` | Remove the static keys, or set `identity: false` on the step |
| `this server does not have the keys that Dagu Cloud has for it` | See [Lost Keys](#lost-keys) |
| `the clock of this server is wrong, so Dagu Cloud does not take its new keys` | Set the clock. The server then sends its keys by itself |
| `verifiers may not know the next key yet` | Wait until the time in the message, then activate the key |

## Related

- [Guide](/features/identity/)
- [Security Model](/features/identity/security)
- [Secrets](/writing-workflows/secrets)
- [Connections](/features/connections/)
