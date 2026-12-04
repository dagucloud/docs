---
description: Read a secret from a local file, such as a Docker or Kubernetes mounted secret, with the file provider.
---

# `file` Provider

The `file` provider reads the whole contents of one file, such as a Docker secret or a Kubernetes Secret mounted as a volume.

```yaml
secrets:
  - name: POSTGRES_PASSWORD
    provider: file
    key: /run/secrets/postgres-password

steps:
  - id: import
    run: ./import.sh
    env:
      - DATABASE_URL: postgres://etl:${env.POSTGRES_PASSWORD}@db/warehouse
```

## Requirements

The Dagu process that runs the DAG must be able to read the file. On a distributed worker, the file must exist on the worker. No credentials are involved.

## Fields

| Field | Meaning |
|---|---|
| `key` | Path of the file. Required |
| `options` | Not used |

### Path Lookup

- **Absolute path**: used as written.
- **Relative path**: looked up in the DAG `working_dir`, then in the DAG file's directory. The first match wins.

```yaml
working_dir: /srv/app

secrets:
  - name: DB_PASSWORD
    provider: file
    key: secrets/db-password   # /srv/app/secrets/db-password

steps:
  - id: migrate
    run: ./migrate.sh
```

### Contents

The value is the file's bytes, unchanged. A trailing newline in the file is part of the value. An empty file gives an empty value.

## Troubleshooting

| Error or symptom | Fix |
|---|---|
| `secret file not found: <path>` | Check the path. For a relative path, check `working_dir` and the DAG file's directory. On a worker, check the worker's filesystem |
| `permission denied reading secret file: <path>` | Give the user that runs Dagu read access |
| The value ends with a newline | Write the file without one, such as with `printf '%s' "$VALUE" > file` |
| `~/secrets/token` is not found | `~` is not expanded. Use an absolute path |
| `${SECRET_FILE}` in `key` is not expanded | `key` is literal. Write the path itself |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Kubernetes Provider](/writing-workflows/secrets/kubernetes-provider): read a Secret through the Kubernetes API instead of a mount
