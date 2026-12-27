---
description: Run the same DAG against dev, staging, or prod by choosing a named set of variables and secrets at launch, with default layers, selection rules, and precedence.
---

# Runtime Profiles

A runtime profile is a named set of environment variables and secrets, such as `dev` or `prod`, that you choose when a run starts. The same DAG then runs against different services without copying values into the YAML.

In the UI, create a profile under **Profiles & Secrets**, then pick it in the start dialog of a workflow. [Profiles](/web-ui/profiles) shows how. With the CLI:

```bash
dagu profile create prod --description "Production settings"
dagu profile set-var prod API_BASE_URL https://api.example.com
printf '%s\n' "$PROD_API_TOKEN" |
  dagu profile set-secret prod API_TOKEN --value-stdin

dagu start deploy.yaml --profile prod
```

Every step of that run gets `API_BASE_URL` and `API_TOKEN` as environment variables, and the token is masked in logs.

Profiles are stored on the server, not in the DAG file. They change the values a run receives, not where it runs: the scheduler, workers, queues, and storage stay shared. Use [separate deployments](/server-admin/deployment/multi-environment) when environments need isolated infrastructure.

## When to Use a Profile

| The value | Put it in |
| --- | --- |
| Depends on the target environment, and the operator picks it at launch | A runtime profile |
| Is shared by every DAG, or every DAG of a team | A [default layer](#default-layers) |
| Belongs to the workflow itself | DAG [`env`](/writing-workflows/environment-variables) |
| Is one run's business input, such as a date or an account ID | [`params`](/writing-workflows/parameters) |
| Is a credential the DAG always reads from the same place | DAG [`secrets`](/writing-workflows/secrets) |

## Start a Run With a Profile

In the UI, pick a profile in the start dialog:

![Start workflow dialog with the Profile selector open, listing dev, prod (Protected), and staging](/runtime-profile-start-dialog.png)

From the CLI, `start`, `enqueue`, and `dry` take `--profile`:

```bash
dagu start etl.yaml --profile prod -- DATE=2026-06-01
dagu enqueue etl.yaml --profile prod -- DATE=2026-06-01
dagu dry etl.yaml --profile prod
```

`--profile` works only in the local context. Against a [remote context](/getting-started/cli#remote-contexts), use the UI or the REST API.

Through the REST API, send `profile` to `start`, `start-sync`, `enqueue`, `backfills`, or the inline `/dag-runs` endpoints:

```bash
curl -X POST "http://localhost:8080/api/v1/dags/etl.yaml/start" \
  -H "Content-Type: application/json" \
  -d '{"profile": "prod", "params": "{\"DATE\":\"2026-06-01\"}"}'
```

Omit `profile` to use the [default selection](#how-a-run-gets-its-profile). Send `""` to run without a selected profile.

### Webhook Runs

An admin lists which profiles a DAG's webhook may use. The caller then picks one with the `X-Dagu-Profile` header:

```bash
curl -X POST http://localhost:8080/api/v1/webhooks/etl.yaml \
  -H "Authorization: Bearer $WEBHOOK_TOKEN" \
  -H "X-Dagu-Profile: prod"
```

A request without the header uses the default selection. Webhook credentials can select every profile on the list, protected ones included, so list only what the integration needs. When each caller must stay on its own profile, issue a profile token per caller instead. See [Select a Runtime Profile](/server-admin/authentication/webhooks#select-a-runtime-profile) and [Profile Tokens](/server-admin/authentication/webhooks#profile-tokens).

## How a Run Gets Its Profile

Dagu picks the selected profile in this order and stops at the first match:

1. **Chosen at launch**: `--profile` on the CLI, `profile` in the REST API, the **Profile** selector in the UI, or a webhook's profile header or token.
2. **The DAG's default profile**: set in the workflow's **Overview** tab under **Runtime profile**, or with `PUT /api/v1/dags/<file>/settings` and `{"profile": "prod"}`.
3. **The workspace's default profile**: set on the **Profiles** tab with the workspace selected, or with `PATCH /api/v1/profiles/_workspaces/<name>` and `{"defaultProfile": "prod"}`.
4. Otherwise the run has no selected profile and receives only the default layers.

The profile must exist and be active. The run records its profile name, shown as `${context.profile.name}`, and which entries it received. Values are read again at the start of every attempt.

## Default Layers

Default layers are profile values that a run gets without anybody selecting them.

| Layer | Applies to | Manage it in |
| --- | --- | --- |
| Global defaults | Every run | UI **Global environment** row, or `/api/v1/profiles/_global` |
| Workspace defaults | Runs of DAGs labeled `workspace=<name>` | UI with that workspace selected, or `/api/v1/profiles/_workspaces/<name>` |

```yaml
labels:
  - workspace=ops
```

A DAG with this label receives Global defaults, then `ops` defaults. A DAG without a workspace label receives only Global defaults. The CLI manages named profiles only.

## Which Value Wins {#how-values-are-layered}

A run can receive values from the Global defaults, the workspace defaults, and the selected profile, beside the values that the DAG sets itself. When two of them set the same key, the later one in this order wins:

```mermaid
flowchart TB
    G["Global defaults"]
    W["Workspace defaults"]
    D["DAG params, env, dotenv"]
    P["Selected profile"]
    S["DAG secrets"]
    G --> W --> D --> P --> S
```

- **Default layers** apply only where nothing else sets the key. DAG `params`, `env`, and dotenv values override them.
- **The selected profile** overrides DAG `env` and dotenv values of the same name, but not DAG `secrets`.
- **Step `env`** overrides all of them for that step.
- Dagu-managed variables such as `DAG_RUN_ID` cannot be replaced by any layer.

The full order, including step-level layers, is in [Variable Precedence](/writing-workflows/template-variables#variable-precedence).

## Profile Entries {#profile-entries}

| Kind | Stored as | In the run |
| --- | --- | --- |
| Variable | Plain text | A normal environment variable |
| Secret | A write-only, Dagu-managed secret | An environment variable masked in logs and run status |

- **Keys** are environment variable names, `^[A-Za-z_][A-Za-z0-9_]*$`. Keys starting with `DAGU_` are reserved.
- **Profile names** have up to 128 characters: a lowercase letter or digit, then lowercase letters, digits, `.`, `_`, or `-`.
- **Secret values** are never returned. The API, CLI, and UI show only the key and kind.

## Scheduled Runs

A schedule entry with `profile` starts runs only on a server where the DAG's default profile has that name. The default profile is the DAG's own, or else that of its workspace. The scheduled run then uses it.

```yaml
schedule:
  - expression: "*/20 * * * *"
    profile: prod
  - expression: "30 */2 * * *"
    profile: dev
  - "0 3 * * *"
```

On a server where the DAG's default profile is `prod`, the first and third entries start runs. With no default profile, only the third does. The `profile` of an entry does not choose the profile of the run.

## Retries

A retry keeps the profile of the run it retries. `dagu retry` has no `--profile` flag, and no other retry path can switch profiles. The retry reads the profile's current values, so a rotated secret applies to it. A retry fails if its profile was disabled or deleted.

## Sub-DAGs

A sub-DAG run uses its parent's selected profile, and its retries keep it. The default layers are those of the child DAG, so a child in another workspace receives that workspace's defaults.

## Distributed Runs

In a [distributed run](/server-admin/distributed/), the worker asks the coordinator for the profile values when an attempt starts. Workers need no copy of the profiles or of Dagu-managed secrets. Profile secrets cross the coordinator connection, so configure [TLS or mTLS](/server-admin/distributed/transport-security) for it.

## Protected Profiles

Mark a profile as protected for production credentials or other high-risk values.

| Action | Non-protected profile | Protected profile |
| --- | --- | --- |
| Create, view, edit, delete | Manager or admin | Admin |
| Select explicitly for a run | Anyone who can run the DAG | Admin |
| Set as a DAG's default | Manager or admin | Admin |
| Set as a workspace default | Developer or higher in that workspace | Admin |

Protection controls who may choose a profile. A run that receives a protected profile as the DAG's or workspace's default, or keeps it on retry, uses it whoever starts that run. Protection is not an approval step; use [audit logs](/server-admin/server#audit-logging) to review changes.

## Profiles and DAG Secrets

Profile secrets and DAG `secrets` both become masked environment variables, but they are chosen differently:

- **DAG `secrets`** are part of the workflow. The DAG always reads the same reference, such as `ref: prod/db-password`.
- **Profile secrets** follow the profile the operator picks.

Manage profile secrets through the profile CLI, API, or UI, not as standalone secret references, so the entry and its value stay together.

## REST API

All paths are under `/api/v1`. A named profile, the Global defaults, and a workspace's defaults share the same entry routes:

| Method and path | Purpose |
| --- | --- |
| `GET`, `POST` `/profiles` | List, or create a named profile |
| `GET`, `PATCH`, `DELETE` `/profiles/{name}` | Read, update description, status, or protection, or delete |
| `GET`, `PATCH` `/profiles/_global` | Read or update Global defaults |
| `GET`, `PATCH` `/profiles/_workspaces/{workspace}` | Read or update a workspace's defaults and default profile |
| `PUT` `{layer}/variables/{key}` | Set a variable |
| `PUT` `{layer}/secrets/{key}` | Set or rotate a secret |
| `DELETE` `{layer}/entries/{key}` | Delete an entry |

`{layer}` is one of `/profiles/{name}`, `/profiles/_global`, or `/profiles/_workspaces/{workspace}`.

```bash
curl -X POST "http://localhost:8080/api/v1/profiles" \
  -H "Content-Type: application/json" \
  -d '{"name": "prod", "protected": true}'

curl -X PUT \
  "http://localhost:8080/api/v1/profiles/_global/variables/REGION" \
  -H "Content-Type: application/json" \
  -d '{"value": "us-east-1"}'
```

The full schema is in the [REST API reference](/web-ui/api).

## Related Pages

- [Profiles](/web-ui/profiles): managing profiles in the UI
- [Variables Reference](/writing-workflows/template-variables): where profile values sit in the full precedence order
- [Secrets](/writing-workflows/secrets): DAG `secrets` and providers
- [Workspaces](/web-ui/workspaces): workspace labels and their defaults
- [Multi-Environment Deployments](/server-admin/deployment/multi-environment): separate infrastructure per environment
