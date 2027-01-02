---
description: Set environment variables for a workflow or one step, reference them in YAML, load .env files, and see which host variables reach steps.
---

# Environment Variables

`env` sets environment variables for every step of a workflow, or for one step. Commands read them as `$NAME`, and YAML fields read them as `${env.NAME}`.

```mermaid
flowchart LR
  subgraph runscope["run environment"]
    direction TB
    host["host env, filtered"]
    base["base config env"]
    dag["DAG env, .env files"]
    secrets["secrets"]
  end
  subgraph stepscope["added for each step"]
    direction TB
    outputs["earlier step outputs"]
    stepenv["step env"]
  end
  runscope --> step(["step process"])
  stepscope --> step
```

Each run builds one environment from the host, the base config, the DAG, and its secrets. Each step adds earlier step outputs and its own `env` on top. A later or more specific source wins; see [Precedence](#precedence).

## Set Variables

```yaml
env:
  - DATA_DIR: /var/data
  - OUTPUT_DIR: ${env.DATA_DIR}/output
  - LOG_LEVEL: info

steps:
  - id: process
    run: ./process.sh --out "$OUTPUT_DIR"

  - id: debug_run
    env:
      - LOG_LEVEL: debug
    run: ./process.sh --verbose
```

`LOG_LEVEL` is `debug` in `debug_run` only. Other steps keep `info`.

All of these forms are accepted, at the top level and in a step:

```yaml
# List of single-key maps
env:
  - KEY1: value1
  - KEY2: ${env.KEY1}_suffix

# Map
env:
  KEY1: value1
  KEY2: value2

# KEY=value strings, as in docker-compose
env:
  - KEY1=value1
  - KEY2=value2
```

- Entries resolve in the order written, so a later entry can use an earlier one.
- Names match `^[A-Za-z_][A-Za-z0-9_]*$`.
- Numbers and booleans become strings: `8080` becomes `"8080"`.

## Reference Values

In an `env` value you can use:

| Reference | Reads |
| --- | --- |
| `${env.NAME}` | An earlier entry, or a variable already in the environment. |
| `${params.name}` | A [parameter](/writing-workflows/parameters). |
| `${consts.name}` | A constant. |
| `$NAME` or `${NAME}` | A variable in the environment. In top-level `env`, this also reads the Dagu process's environment. |

```yaml
params:
  - name: base
    default: /data

env:
  - DIR: ${params.base}/orders
  - REPORT: ${env.DIR}/report.csv

steps:
  - run: echo "$REPORT"     # /data/orders/report.csv
```

`env` values do not run commands: backticks and `$(...)` stay as text. Compute a value with a parameter [`eval`](/writing-workflows/parameters#dynamic-defaults-with-eval), then copy it into `env`:

```yaml
params:
  - name: git_commit
    eval: "`git rev-parse --short HEAD`"

env:
  - GIT_COMMIT: ${params.git_commit}

steps:
  - run: echo "building $GIT_COMMIT"
```

Inside `run`, Dagu resolves `${env.NAME}` before the command starts. It leaves `$NAME` to a POSIX shell on the host or in a sandbox. In a container, over SSH, or with another shell, Dagu fills in `$NAME` when the workflow sets `NAME`. See [References in `run`](/writing-workflows/quoting-and-escaping#quotes-that-reach-dagu).

### Read Host Variables {#referencing-system-variables}

Steps receive only a filtered copy of the Dagu process's environment (see [Host Variables](#host-variables)). To use another host variable, copy it in top-level `env`, which can read the full process environment:

```yaml
env:
  - AWS_REGION: ${AWS_REGION}
  - DATABASE_HOST: ${DATABASE_HOST}

steps:
  - run: ./sync.sh --region "$AWS_REGION"
```

Do this only for values that are not secret. For credentials, use `secrets:` so the value is masked in logs:

```yaml
secrets:
  - name: DATABASE_URL
    provider: env
    key: PROD_DATABASE_URL

steps:
  - run: ./migrate.sh     # DATABASE_URL is set, and masked in logs
```

See [Secrets](/writing-workflows/secrets) for Vault, Kubernetes, cloud, and file providers.

## Load .env Files

Dagu loads a `.env` file when one exists, looking in the DAG's `working_dir` and then next to the DAG file. List more files with `dotenv`; later files override earlier ones:

```yaml
working_dir: .
dotenv:
  - .env.production

steps:
  - run: ./deploy.sh
```

`.env` is still loaded first. Set `dotenv: []` to load no file. See [Dotenv Loading](/writing-workflows/secrets/dotenv) for lookup rules.

## Share Variables Across Workflows

`env` in the [base config](/server-admin/base-config) applies to every DAG of its [namespace](/web-ui/namespaces). A DAG's own `env` is added after it, so a DAG entry with the same name wins:

```yaml
# base.yaml
env:
  - API_ENDPOINT: https://api.example.com
  - ENVIRONMENT: production
```

```yaml
# report.yaml
env:
  - ENVIRONMENT: staging    # overrides the base value

steps:
  - run: echo "$API_ENDPOINT $ENVIRONMENT"   # https://api.example.com staging
```

To pick a set of values when a run starts, such as `dev`, `staging`, or `prod`, use [Runtime Profiles](/writing-workflows/runtime-profiles).

## Precedence

When the same name comes from several sources, the later source wins. In short, from lowest to highest:

- **Run scope**, built once at run start: host environment, runtime profile defaults, parameters, DAG `env` (base config first) and `.env` files, the selected runtime profile, then secrets.
- **Step scope**, added for each step: outputs of earlier steps, step `env`, then container `env` and `env_file`.

Variables Dagu manages for a run, such as `DAG_RUN_ID` and `DAG_RUN_WORK_DIR`, cannot be replaced by `env`, `.env` files, or profiles. Only [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir) can. [Variable Precedence](/writing-workflows/template-variables#variable-precedence) has the full ordered list, and [Runtime Variables](/writing-workflows/runtime-variables) lists the managed variables.

## Host Variables

Dagu forwards only these variables from its own process environment to steps and sub-DAG runs:

::: code-group

```text [Linux and macOS]
PATH HOME USER SHELL TMPDIR TERM EDITOR VISUAL LANG LC_ALL LC_CTYPE TZ
LD_LIBRARY_PATH XDG_CONFIG_HOME XDG_DATA_HOME XDG_CACHE_HOME
XDG_STATE_HOME XDG_RUNTIME_DIR DISPLAY XAUTHORITY
DBUS_SESSION_BUS_ADDRESS SSH_AUTH_SOCK DOCKER_HOST DOCKER_TLS_VERIFY
DOCKER_CERT_PATH DOCKER_API_VERSION
Prefixes: DAGU_ DAG_ LC_ KUBERNETES_
```

```text [Windows]
USERPROFILE SYSTEMROOT WINDIR SYSTEMDRIVE COMSPEC PATHEXT TEMP TMP PATH
PSMODULEPATH HOME TZ APPDATA LOCALAPPDATA USERNAME USERDOMAIN PROGRAMFILES
PROGRAMFILES(X86) PROGRAMDATA SSH_AUTH_SOCK SSH_AGENT_PID
DOCKER_HOST DOCKER_TLS_VERIFY DOCKER_CERT_PATH DOCKER_API_VERSION
Prefixes: DAGU_ DAG_ LC_ KUBERNETES_
```

:::

- [Dagu's own credentials](#dagu-credentials) are never forwarded, even though they start with `DAGU_`.
- Names are case-sensitive on Linux and macOS, and case-insensitive on Windows.
- When the server sets `tz` or `DAGU_TZ`, steps receive that value as `TZ`. See [Timezone](/server-admin/server#timezone).

To forward more host variables to every step, add them to the server config. They must already exist in Dagu's environment:

```yaml
# config.yaml
env_passthrough:
  - SSL_CERT_FILE
  - HTTPS_PROXY
  - NO_PROXY
env_passthrough_prefixes:
  - AWS_
```

The same settings are available as `DAGU_ENV_PASSTHROUGH` and `DAGU_ENV_PASSTHROUGH_PREFIXES`, each a comma-separated list.

### Dagu's Own Credentials {#dagu-credentials}

Dagu never passes these variables to steps or expands them in a DAG, and `env_passthrough` does not change this:

- `DAGU_AUTH_BASIC_PASSWORD`, `DAGU_AUTH_OIDC_CLIENT_SECRET`, `DAGU_AUTH_TOKEN_SECRET`, `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD`
- `DAGU_ENCRYPTION_KEY`, `DAGU_SECRETS_VAULT_TOKEN`, `DAGU_LICENSE`, `DAGU_LICENSE_KEY`, `DAGU_CLOUD_RUN_KEY`
- `DAGU_PEER_TOKEN`, `DAGU_WORKER_INVITE`, `DAGU_TUNNEL_TAILSCALE_AUTH_KEY`
- `DAGU_GITSYNC_AUTH_TOKEN`, `DAGU_GITSYNC_AUTH_SSH_PASSPHRASE`, `DAGU_XLSX_PASSWORD`, `DAGU_MCP_API_KEY`
- The `_FILE` forms that name a file holding one of these, such as `DAGU_AUTH_BASIC_PASSWORD_FILE`. See [Secrets From Files](/server-admin/configuration#secrets-from-files).

Dagu's own processes, such as the `dagu start` process that runs a DAG, still receive them. A secret with `provider: env` cannot read them either, and the run fails. To give a step such a value, set it in Dagu's environment under another name too, and declare that name as a secret, which also masks the value in logs:

```yaml
secrets:
  - name: VAULT_TOKEN
    provider: env
    key: WORKFLOW_VAULT_TOKEN

steps:
  - id: read_config
    run: vault kv get secret/app
```

See [Secrets](/writing-workflows/secrets) for providers and masking.

## Unset Variables

What happens to an undefined `$NAME` depends on who expands it:

| Where | Result |
| --- | --- |
| `run` with a POSIX shell | The shell expands it to an empty string. `${NAME:-default}` and other shell forms work. |
| Action inputs under `with` | Dagu keeps the text, such as `$HOME`, unchanged. |
| SSH and container command text | Kept for the remote shell or container to expand. |
| `template.render` `with.template` | Never expanded by Dagu. Pass values through `with.data`. |

## Child DAG Runs

A child run started with `dag.run` gets its parameters and its own `env`. A child in the parent's process also sees the parent's environment; a child on a worker does not. To send extra values to a child on a worker, use [`pass_env`](/writing-workflows/sub-dags#passing-environment-values).

## Related

- [Runtime Variables](/writing-workflows/runtime-variables): `DAG_RUN_ID`, `DAG_RUN_WORK_DIR`, and other variables Dagu sets.
- [Secrets](/writing-workflows/secrets): masked values from external providers.
- [Runtime Profiles](/writing-workflows/runtime-profiles): select environment values at start time.
- [Variables Reference](/writing-workflows/template-variables): every reference form.
- [Quoting & Escaping](/writing-workflows/quoting-and-escaping): YAML, Dagu, and shell evaluation together.
