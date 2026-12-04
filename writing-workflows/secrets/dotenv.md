---
description: Load variables from .env files into a DAG, control which files load, and read a dotenv value as a masked secret.
---

# Dotenv Loading

`dotenv:` loads `KEY=value` files into the DAG environment before secrets resolve. The values are ordinary variables: they are not masked unless a `secrets:` entry reads them.

```dotenv
# .env
API_HOST=https://staging.example.com
LOG_LEVEL=info
```

```dotenv
# .env.production
API_HOST=https://api.example.com
```

```yaml
dotenv: .env.production

steps:
  - id: show
    run: printenv API_HOST LOG_LEVEL
```

```text
https://api.example.com
info
```

## Which Files Load

`.env` always loads first, unless `dotenv` is an empty list. Later files override earlier ones.

| `dotenv` | Files loaded, in order |
|---|---|
| Omitted | `.env` |
| `.env.production` | `.env`, `.env.production` |
| `[.env.defaults, .env.production]` | `.env`, `.env.defaults`, `.env.production` |
| `[]` | None |

A path listed twice loads once.

## File Lookup

- **Relative paths**: looked up in the DAG `working_dir`, then in the DAG file's directory.
- **Absolute and `~` paths**: used as written.
- **Variables**: `${HOME}`, `${params.NAME}`, and other references in a path resolve from DAG `env:`, params, and the Dagu process environment. Backticks and `$()` stay literal.

```yaml
dotenv:
  - ${HOME}/.config/my-app/.env
  - ${PROJECT_DIR}/.env.local
```

## Read a Dotenv Value as a Secret

Read the value with the [`env` provider](/writing-workflows/secrets/env-provider) to have it masked:

```dotenv
# .env
PROD_DB_PASSWORD=secret-from-dotenv
```

```yaml
dotenv: .env

secrets:
  - name: DB_PASSWORD
    provider: env
    key: PROD_DB_PASSWORD

steps:
  - id: migrate
    run: ./migrate.sh
```

Steps get `DB_PASSWORD` as a secret, and its value is masked in logs. `PROD_DB_PASSWORD` stays an ordinary variable of the DAG.

## Troubleshooting

| Symptom | Cause |
|---|---|
| A variable from the file is missing | The file was not found. A missing file is skipped without an error. Check the lookup order above |
| The run logs `failed to load .env file` | The file has a syntax error. The run continues without that file |
| `${SECRET_PATH}` from `.env` is not expanded in `secrets[].key` | Secret keys and options are literal. Write the path in `key`, or put the secret itself in `.env` and read it with `provider: env` |
| `dagu exec --dotenv` fails with `dotenv file "<path>" not found` | `dagu exec` requires each `--dotenv` file to exist |

## Related

- [Environment Variables](/writing-workflows/environment-variables): how `env`, dotenv, and params combine
- [Secrets](/writing-workflows/secrets): resolution and masking
- [Container Environment Files](/writing-workflows/container#environment-files): load a dotenv file into one container
