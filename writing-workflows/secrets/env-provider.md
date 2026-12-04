---
description: Read a secret from an environment variable of the DAG or the Dagu process, such as a CI variable or a dotenv value, with the env provider.
---

# `env` Provider

The `env` provider reads one environment variable and exposes it to steps as a secret, under the name you choose. Use it for values that reach Dagu as variables: CI variables, values exported before `dagu start`, and [dotenv](/writing-workflows/secrets/dotenv) values.

```bash
export PROD_SLACK_TOKEN=xoxb-...
dagu start notify.yaml
```

```yaml
secrets:
  - name: SLACK_TOKEN
    provider: env
    key: PROD_SLACK_TOKEN

steps:
  - id: notify
    run: ./notify.sh       # reads $SLACK_TOKEN
```

`SLACK_TOKEN` is masked in logs. The step usually does not see `PROD_SLACK_TOKEN` itself, because steps get only a [filtered copy](/writing-workflows/environment-variables#host-variables) of the Dagu process environment.

## Requirements

The variable must be set where the run executes: in the DAG, in its runtime profile, or in the environment of the Dagu process that runs the DAG. On a distributed worker, that is the worker process. No credentials are involved.

## Fields

| Field | Meaning |
|---|---|
| `key` | Name of the variable to read. Required |
| `options` | Not used |

`name` and `key` may differ, which renames the variable, or be the same.

### Lookup Order

1. DAG `env:`, values loaded by `dotenv:`, and the run's [runtime profile](/writing-workflows/runtime-profiles) entries
2. The environment of the Dagu process

The value is returned unchanged, without trimming. A variable set to an empty string resolves to an empty value, which is not masked.

## Read a Dotenv Value

```dotenv
# .env
PROD_API_TOKEN=token-from-dotenv
```

```yaml
dotenv: .env

secrets:
  - name: API_TOKEN
    provider: env
    key: PROD_API_TOKEN

steps:
  - id: deploy
    run: ./deploy.sh
```

Steps get `API_TOKEN` as a secret. `PROD_API_TOKEN` stays an ordinary variable of the DAG.

## Troubleshooting

| Error or symptom | Fix |
|---|---|
| `environment variable "<key>" is not set` | Set the variable in the DAG, the profile, or the environment of the process that runs the DAG. A scheduler or worker started as a service does not see variables exported in your shell |
| `${SOURCE_NAME}` in `key` is not expanded | `key` is literal. Write the variable name itself |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Dotenv Loading](/writing-workflows/secrets/dotenv)
