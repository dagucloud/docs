---
description: Declare secrets in a DAG, read them from the Dagu secret registry or an external provider, limit them to the steps that need them, and keep them out of logs.
---

# Secrets

`secrets:` declares environment variables whose values Dagu reads from a secret store when a run starts. The DAG file holds only a reference, and Dagu replaces each value with `*******` in logs and stored run status.

```yaml
secrets:
  - name: DB_PASSWORD
    ref: prod/db-password   # managed in Dagu
  - name: STRIPE_KEY
    provider: aws           # AWS Secrets Manager
    key: prod/stripe

steps:
  - id: migrate
    run: ./migrate.sh       # sees $DB_PASSWORD and $STRIPE_KEY
```

When a step prints a secret, the log shows the mask:

![A step log shows the secret value as seven asterisks](/secret-masked-log.png)

For a set of variables and secrets chosen when a run starts, such as staging or production, see [Runtime Profiles](/writing-workflows/runtime-profiles).

## How a Run Resolves Secrets {#resolution-time}

```mermaid
flowchart LR
    S["secrets: in the DAG"] --> R{"Run starts:<br/>resolve every secret"}
    R -- one fails --> F["Run fails,<br/>no step runs"]
    R -- all resolve --> E["Step environment"]
    E --> M["Logs and run status<br/>show *******"]
```

1. Dagu loads `dotenv` files into the DAG environment.
2. It resolves every entry in `secrets:`, once per run.
3. Each value becomes an environment variable of the steps. Containers and SSH hosts do not get it. [Secrets in `run`](/writing-workflows/quoting-and-escaping#secrets-in-run) shows how to use a secret there, and how to keep its value out of a script.
4. Steps start only when every secret resolved. A secret that fails stops the run before the first step, with an error naming the secret and the provider.

| Command | Contacts the secret store |
|---|---|
| `dagu start`, scheduled and API runs | Yes. A failure fails the run |
| `dagu dry` | Yes, but a failure is only a warning |
| `dagu validate` | No. It checks the YAML shape, not whether a secret exists |

A rotated value reaches new runs. A running step keeps the value it started with.

## Registry Refs {#registry-refs}

`ref` reads a Dagu-managed secret, created on the **Profiles & Secrets** page. See [DAG Secret Refs](/web-ui/secrets) to create, rotate, and disable one.

```yaml
labels:
  - workspace=payments

secrets:
  - name: DB_PASSWORD
    ref: prod/db-password
```

| DAG | Looks up `prod/db-password` in |
|---|---|
| With a `workspace=payments` label | The `payments` workspace, then **Global** |
| Without a workspace label | **Global** only |

- A DAG never reads another named workspace. Do not put the workspace in `ref`.
- A disabled secret fails the run. When the workspace's secret is disabled, Dagu does not fall back to a **Global** secret with the same ref.

### Secrets That No Step Gets {#dagu-only}

Some credentials are for Dagu alone. These fields read a registry ref with `{ secret: <ref> }`, without an entry in `secrets:`:

| Field | Credential |
|---|---|
| `key`, `password`, `passphrase` of [SSH and SFTP](/step-types/ssh#credentials-from-secrets) | The login to the host |
| `password`, `auth` in [`registry_auths`](/step-types/docker#registry-authentication) | The login to a container registry |

```yaml
registry_auths:
  ghcr.io:
    username: my-user
    password: { secret: ci/ghcr-token }
```

The value resolves at run start and is masked like any secret, but it is never an environment variable.

## Direct Provider Refs {#direct-provider-refs}

`provider` and `key` read a secret straight from an external store, from where the run executes.

| `provider` | Reads |
|---|---|
| [`env`](/writing-workflows/secrets/env-provider) | An environment variable of the DAG or of the Dagu process |
| [`file`](/writing-workflows/secrets/file-provider) | The contents of one file |
| [`vault`](/writing-workflows/secrets/vault-provider) | One field of a HashiCorp Vault secret |
| [`kubernetes`](/writing-workflows/secrets/kubernetes-provider) | One data key of a Kubernetes Secret |
| [`aws`](/writing-workflows/secrets/aws-provider) | An AWS Secrets Manager secret |
| [`gcp`](/writing-workflows/secrets/gcp-provider) | A Google Secret Manager secret |
| [`azure`](/writing-workflows/secrets/azure-provider) | An Azure Key Vault secret |
| [`alibaba`](/writing-workflows/secrets/alibaba-provider) | An Alibaba Cloud KMS secret |
| `connection` | Experimental. The access token of a [connection](/features/connections/) whose admin allows [token export](/features/connections/oauth2#token-export) |

```yaml
secrets:
  - name: API_TOKEN
    provider: file
    key: /run/secrets/api-token
  - name: STRIPE_WEBHOOK_SECRET
    provider: kubernetes
    key: payments/stripe-webhook-secret
    options:
      namespace: prod
```

To read a value from a dotenv file as a secret, see [Dotenv Loading](/writing-workflows/secrets/dotenv).

## Fields {#secret-reference-schema}

Each entry has `name` and exactly one of `ref`, or `provider` with `key`.

| Field | Required | Meaning |
| --- | --- | --- |
| `name` | Yes | Environment variable the steps receive |
| `ref` | For registry refs | Registry ref, such as `prod/db-password` |
| `provider` | For direct refs | Provider name from the table above |
| `key` | For direct refs | What to read; the format depends on the provider |
| `options` | No | Provider-specific strings. Not allowed with `ref` |

`dagu validate` rejects an entry when:

- `name` is not a valid variable name (`[A-Za-z_][A-Za-z0-9_]*`), repeats another entry's name, starts with `DAGU_`, or is a Dagu run variable such as `DAG_NAME` or `DAG_RUN_ID`.
- `ref` is not lowercase segments separated by `/`, each a letter or digit followed by letters, digits, or `-`.
- `ref` is combined with `provider`, `key`, or `options`, or a direct ref lacks `provider` or `key`.

An unknown provider passes validation and fails the run with `unknown secret provider: <name>`.

### Literal Keys and Options

`key` and `options` are passed to the provider as written. `${VAR}` in them is not expanded:

```yaml
env:
  - SECRET_FILE_PATH: /run/secrets/api-token

secrets:
  - name: API_TOKEN
    provider: file
    key: ${SECRET_FILE_PATH}   # not expanded
```

## Limit a Secret to Some Steps {#step-secrets}

By default, every step gets every secret. Add `secrets:` to a step to change that: once any step has the key, each step gets only the secrets it lists, and a step without the key gets none.

```yaml
secrets:
  - name: GIT_TOKEN
    ref: ci/git-token
  - name: DB_PASSWORD
    ref: prod/db-password

steps:
  - id: migrate
    secrets: [DB_PASSWORD]
    run: ./migrate.sh

  - id: push
    depends: [migrate]
    secrets: [GIT_TOKEN]
    run: git push origin HEAD

  - id: lint
    run: make lint                # gets neither secret
```

`dagu validate` rejects a reference to a secret the step does not get. If `lint` ran `make lint TOKEN=${GIT_TOKEN}`:

```text
field 'steps[2].run': step "lint" refers to the secret "GIT_TOKEN", which it does not get; add GIT_TOKEN to the secrets of the step
```

- The list names entries of the DAG's `secrets:` block. An unknown or repeated name fails validation.
- `secrets` is not allowed in `defaults`, on a `foreach` step, or on a step in `foreach.steps`.
- Once a step lists secrets, DAG-level `env`, `dotenv`, `params`, `working_dir`, `shell`, `container`, and `preconditions` cannot reference a secret, since they reach every step. Fields only Dagu reads, such as the SSH login, `smtp`, and `registry_auths`, still can.
- Every secret of the run is still masked in every log.

## Run Agent-Written Code Without Secrets {#agent-written-code}

After a coding agent changes a repository, a step that runs its tests runs code the agent wrote. That step runs as the Dagu process user, with every secret it gets. List secrets only on the steps that need them, so the step that runs the agent's code gets none:

```yaml
secrets:
  - name: GIT_TOKEN
    ref: ci/git-token

steps:
  - id: checkout
    action: git.checkout
    with:
      repository: https://github.com/example/app.git
      path: ./app

  - id: fix
    depends: [checkout]
    working_dir: ./app
    action: harness.run
    with:
      provider: codex
      prompt: Fix the failing unit test.

  - id: test
    depends: [fix]
    working_dir: ./app
    run: npm test               # runs the agent's code, gets no secret

  - id: push
    depends: [test]
    working_dir: ./app
    secrets: [GIT_TOKEN]
    run: git push origin HEAD
```

- `test` lists no secret, so the code the agent wrote cannot read `GIT_TOKEN`.
- `test` still runs as the Dagu process user, with that user's files and network. Dagu does not isolate it.

## Variable Precedence

A secret overrides a DAG `env:` or dotenv variable with the same name. A step's own `env:` overrides the secret for that step. From highest to lowest:

1. Step `env:`
2. Output variables of earlier steps
3. Secrets
4. DAG `env:`, dotenv values, and params
5. The Dagu process environment

## Distributed Runs

| Reference | Resolved by | The worker needs |
|---|---|---|
| Registry ref | The coordinator, which sends the value over gRPC | Nothing else |
| Direct provider ref | The worker | The provider's credentials, files, and network access |

- The coordinator sends only the secrets that the DAG declares or uses for SSH credentials. It looks up the refs of a child DAG in the workspace of that child.
- When steps [list their secrets](#step-secrets), the worker gets the value of a registry secret only when a step that lists it starts. At run start, it only checks that the secret can be read, and the run fails when it cannot.
- Outside an isolated network, protect the traffic of the coordinator with [TLS or mTLS](/server-admin/distributed/transport-security).

## Masking {#masking}

Dagu replaces each non-empty secret value with `*******` in:

- Step stdout and stderr logs, and their redirect files
- The run log, such as the error of a failed attempt before a retry
- `outputs.json`, and stored run status: errors, output variables, published outputs (including `DAGU_OUTPUT_FILE`), and step configuration
- Chat step messages, before they reach the model provider

It also masks a value in its escaped form inside JSON text, such as the error body of a provider. SSH credentials from the registry are masked too.

A child run masks its own secrets and those that it inherits from its parent. When a child run fails, the error that it returns to the parent shows no secret of the child.

### What Masking Does Not Cover

Masking changes what Dagu shows and stores. The process of a step gets the real value, and can write it to a file, a database, or an API.

Dagu looks for the whole value. It does not find a part of a secret, or a value that a program has changed, for example to Base64.

Dagu shows or stores these values in plain text:

| Not masked | Use instead |
| --- | --- |
| A variable from `env:` or `dotenv:` that no `secrets:` entry reads | An entry in `secrets:` |
| An `env` entry built from a variable of Dagu's environment, such as `URL: postgres://app:${DB_PW}@db`. It is not masked even when a secret named `DB_PASSWORD` reads `DB_PW`. | The secret in the command of the step, such as `psql "postgres://app:${DB_PASSWORD}@db"` |
| A param of a [sub-DAG](/writing-workflows/sub-dags) that holds a secret. The child run stores its params as they are. | A `secrets:` entry in the child DAG |
| One field of a JSON secret, such as `${DB.password}` when `DB` holds `{"user": "app", "password": "..."}`. | An entry for each sensitive field, as in the example below |

The AWS, Google Cloud, Azure, and Alibaba providers read one field of a JSON secret with `options.field`:

```yaml
secrets:
  - name: DB_PASSWORD
    provider: aws
    key: production/database
    options:
      field: password
```

The Vault and Kubernetes providers always read one field. For the other providers, store the field as a secret of its own.

### Secrets in Step Outputs

A later step of the same run reads an output that holds a secret with its real value. Only the stored copy is masked.

A run works with the stored copy when it does not run the earlier step again, for example after a retry, or when it resumes after an [approval](/writing-workflows/approval) or a [human task](/writing-workflows/human-tasks). A step that refers to such an output then fails with this error:

```text
reads output "TOKEN" of step "login", which was stored masked because it holds a secret; step "login" has to run again, together with the steps after it, to produce it
```

In a step after an approval or a human task, read the secret itself, not the output of an earlier step.

## Related

- [DAG Secret Refs](/web-ui/secrets): create, rotate, and store Dagu-managed secrets
- [Runtime Profiles](/writing-workflows/runtime-profiles): secrets chosen at run start
- [Backup and Restore](/server-admin/backup-restore): the encryption key for stored secrets
- [Worker Deployment](/server-admin/distributed/workers/shared-nothing)
