---
description: Every setting of identity, which steps and secrets get one, scopes and what each trusts, the variables of a step, the dagu identity commands, identity connections, the identity recorded in a run, and workers.
---

# Workload Identity Reference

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
        pool_provider: projects/123456789/locations/global/workloadIdentityPools/dagu/providers/prod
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
- **`foreach`** cannot pass an identity to the steps of its body, so such a DAG does not load. Move the work to a DAG with its own `identity`, and [call it](/writing-workflows/sub-dags). If the steps need no identity, set `identity: false` on the `foreach` step.
- **Child DAGs** do not get the parent's identity. Write `identity` in the child. The child's own file is then in the token.
- **Handlers** in `handler_on` follow the rules of the table.
- **[Workflow tests](/writing-workflows/workflow-tests)** get no token, because it would act as the DAG. Mock the step.

### Base Config

`identity` in the [base config](/server-admin/base-config) applies to every DAG. A DAG's own `identity` replaces it whole; the two are never merged. `defaults` does not take `identity`.

Every run whose steps inherit it then needs a server that is connected to Dagu Cloud.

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

| `scope` | `sub` | DAGs that can use a target that trusts it |
|---|---|---|
| `dag`, the default | `server:<server-id>:namespace:default:dag:etl/daily` | One DAG file |
| `namespace`, the default of `azure` | `server:<server-id>:namespace:default` | Every DAG without a `workspace` label, or every DAG of one workspace |
| `server` | `server:<server-id>` | Every DAG of the server |

- No scope separates the people who can write DAGs on the server. See the [Security Model](/features/identity/security).
- The path is that of the file in the DAGs directory, without `.yaml`. A `.yml` file keeps its extension.
- **With the scope `dag`, moving or renaming the file changes the `sub`.** Run `dagu identity setup` again, and [remove the old one](/features/identity/trust-policies#what-breaks-a-trust). A retry of an earlier run keeps the old `sub`.
- A file behind a symbolic link has the path that the DAGs directory shows, as in a mounted Kubernetes ConfigMap. The path stays when the link is pointed elsewhere.
- For a DAG with the label `workspace=ops`, the `sub` has `namespace:ops` in place of `namespace:default`.
- A DAG in the library directory has `library:` in place of `dag:`. A DAG that is in neither directory, or a spec sent to the API, has `inline:` and its name.
- A path may hold only letters, digits, `-`, `_`, `.`, and `/`. Another character means no token.
- Google Cloud takes a `sub` of at most 127 bytes. Shorten the path, or use a wider scope.
- `dagu identity setup` and `test` do not find a DAG in a subdirectory. Give such DAGs the scope `namespace`, or write the `sub` into the trust yourself.

A trust for one scope refuses the tokens of another. After you change `scope`, run the setup again.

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

## Commands {#commands}

The commands ask the running server, over the API. Add `--context <name>` for a server that is not the current one. The column "Role" is the [role](/server-admin/authentication/) that the API key needs.

| Command | Does | Role |
|---|---|---|
| `dagu identity setup <dag>` | Prints the script or the Terraform configuration that makes the cloud trust the DAG. It changes nothing itself | Viewer. For the first use with Google Cloud or Vault: manager |
| `dagu identity test <dag>` | Sends the cloud the token that a run gets, and prints the answer. A Vault token is ended at once | Developer |
| `dagu identity show` | Prints the issuer, the server ID, and the public keys | Admin |
| `dagu identity rotate add` | Adds the next key, which does not sign yet | Admin |
| `dagu identity rotate activate` | Lets the next key sign, one hour after Dagu Cloud got it | Admin |
| `dagu identity rotate replace` | Replaces every key at once, after a leak. Without a terminal, add `--yes` | Admin |

`setup` and `test` take these flags:

| Flag | Meaning |
|---|---|
| `--format` | `setup` only: `cli`, the default, `terraform`, or `keys`. `keys` sends only the server's public keys, to Google Cloud or Vault |
| `--identity <name>` | Which identity, when the DAG has several: a connection, or a target such as the ARN of a role. Without a DAG: a connection with the scope `namespace` or `server` |
| `--workspace <name>` | The workspace that owns the connection |
| `--library` | The DAG is one of the library |

The document goes to stdout, and everything else to stderr, so `dagu identity setup etl > setup.sh` saves only the script.

The script is for a Unix shell. On Windows, that is WSL. It needs [jq](https://jqlang.org) to edit what exists: a role in AWS, and a mount or a role in Vault. `--format keys` always needs it for Vault. A new role or mount, Google Cloud, and Azure need none.

The [runbooks](/features/identity/operate) show how to rotate a key. An AI client does what `setup` and `test` do [over MCP](/mcp/tools#identities).

## Identity Connections

An identity connection holds the settings of a target under a name. It holds no secret, and nobody signs in.

```bash
dagu connection add aws etl-role --role-arn arn:aws:iam::111122223333:role/dagu-etl
```

```yaml
identity: etl-role

steps:
  - id: extract
    run: aws s3 cp s3://example-raw/today.csv .
```

Then run `dagu identity setup <dag>` as for any other identity.

- `add` takes `aws`, `gcp`, `azure`, `vault`, or `oidc`. `dagu connection add <provider> --help` lists the settings.
- In the web UI, open **Connections**, click **New connection**, and pick the cloud. See [Workload Identity in the Web UI](/features/identity/web-ui#connection).
- `dagu connection remove etl-role` does not remove the trust in the cloud.
- Creating or changing one needs the role manager or above.

### Change a Connection {#change-a-connection}

```bash
dagu connection update etl-role --role-arn arn:aws:iam::111122223333:role/dagu-load
```

`update` takes the settings that `add` takes for the same provider. A setting that you leave out keeps its value. An empty value, such as `--region ""`, clears an optional one. The name and the provider cannot change. In the web UI, click [**Edit**](/features/identity/web-ui#edit) on the page of the connection.

**The cloud must trust the new settings.** Run the `dagu identity setup` command that `update` prints. With the scope `dag`, run it for each DAG that uses the connection. A change of these settings needs no new trust:

- `region`, `authority_host`, and `ca_cert`
- `project`, when the connection has a `service_account`

The old trust stays in the cloud until you [remove it there](/features/identity/trust-policies#remove).

**The change also reaches runs in progress:**

- A step that starts after the change uses the new settings. So does a retry.
- A step that is running keeps its target, such as the role. The next token that Dagu gives it has the new scope and audience, so after a change of one of these, the cloud can refuse the step.

## The Identity of a Step in a Run {#step-identities}

A run records which identities each step used. The web UI shows them in the [details of the step](/features/identity/web-ui#step), and `GET /dag-runs/{name}/{dagRunId}` returns them on each entry of `nodes`:

```json
"identities": [
  {
    "provider": "aws",
    "target": "arn:aws:iam::111122223333:role/dagu-etl",
    "subject": "server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:etl",
    "tokenId": "01a2a6ce-de70-7186-a522-48c0b7b19848",
    "tokens": 1
  }
]
```

| Field | Value |
|---|---|
| `target` | `aws`: the role ARN. `gcp`: the service account, or the `pool_provider` without one. `azure`: the tenant and the client ID. `vault`: the address, the mount, and the role. `oidc`: the audience |
| `subject` | The `sub` of the tokens |
| `tokenId` | The [`jti`](/features/identity/verify#claims) of the first token |
| `tokens` | How many tokens the step got. A long step gets several |

- The list covers the latest attempt of the step. A later change of the DAG does not change it.
- It holds each identity that has a token, also one that the cloud refused.
- A step without a token has no `identities`. An identity that only reads secrets is not listed.

## Workers {#workers}

A worker holds no key. For a run on a [worker](/server-admin/distributed/), the coordinator signs each token, and the worker asks it.

- **Upgrade every worker before any DAG names an identity.** A run whose DAG has the key `identity` goes only to workers that know it. When only older workers match, a direct start waits for [`coordinator.worker_wait_timeout`](/server-admin/distributed/#how-a-run-reaches-a-worker), two minutes by default, and then fails. A run from a queue, such as one of `dagu enqueue`, does not fail. It stays `queued`, and starts once an upgraded worker is up.
- **Let the coordinator read the DAG files.** It checks that the run's definition is the one in the file. The user that runs the coordinator needs read access to the DAGs directory.
- **Add workers with an [invite](/server-admin/distributed/transport-security#add-workers-with-invites).** On Kubernetes, put a reusable invite in a Secret and name it in [`worker.inviteSecret`](/server-admin/deployment/kubernetes#worker-tls). A step on such a worker that calls a child DAG with an identity must name the DAG literally.

## Related

- [Troubleshooting](/features/identity/troubleshooting)
- [What each claim of a token says](/features/identity/verify#claims)
- [Secrets](/writing-workflows/secrets)
- [Connections](/features/connections/)
