---
description: Read one field of a HashiCorp Vault secret, from a KV v1 or KV v2 engine, with the vault provider.
---

# HashiCorp Vault Provider

The `vault` provider reads one field of a HashiCorp Vault secret. The last segment of `key` names the field.

```yaml
secrets:
  - name: DB_PASSWORD
    provider: vault
    key: kv/data/prod/db/password   # path kv/data/prod/db, field password

steps:
  - id: migrate
    run: ./migrate.sh
```

## Requirements and Credentials

Dagu signs in to Vault with a token. The token's policy needs `read` on each path that DAGs reference. To sign in with another Vault auth method, such as AppRole or Kubernetes, [request it](https://github.com/dagucloud/dagu/issues).

Set the address and token for the server in `config.yaml`:

```yaml
secrets:
  vault:
    address: https://vault.example.com
    token_file: /run/secrets/vault-token   # or token: hvs....
    ca_cert: /etc/dagu/certs/vault-ca.pem  # for a private CA
```

Each setting also has an environment variable, such as `DAGU_SECRETS_VAULT_ADDRESS`; see [Secret Providers](/server-admin/reference#secret-providers) for the full list, including client certificates for mutual TLS. Dagu reads `token_file` at startup.

For each setting, Dagu uses the first value it finds:

1. The secret's `options`, such as `vault_address`
2. Dagu's `secrets.vault` configuration
3. `VAULT_ADDR` and `VAULT_TOKEN` in the environment of the Dagu process
4. The Vault client default address, `https://127.0.0.1:8200`

On a distributed worker, the worker reads Vault, so set this on each worker.

## Fields

| Field | Meaning |
|---|---|
| `key` | Vault path, ending with the field name unless `options.field` is set. Required |
| `options.field` | Field to return. `key` is then the whole path |
| `options.vault_address` | Vault address for this secret |
| `options.vault_token` | Token for this secret |
| `options.vault_ca_cert` | CA certificate path |
| `options.vault_client_cert`, `options.vault_client_key` | Client certificate and key paths for mutual TLS |

### How `key` Maps to a Path and Field

| `key` | `options.field` | Reads path | Returns field |
|---|---|---|---|
| `kv/data/prod/db/password` | | `kv/data/prod/db` | `password` |
| `kv/data/prod/db` | `password` | `kv/data/prod/db` | `password` |
| `secret/slack/token` | | `secret/slack` | `token` |
| `app-token` | | `app-token` | `value` |

- **KV v2**: write `/data/` in the path yourself, as in `kv/data/prod/db`. Dagu unwraps the nested `data` object of the response.
- **KV v1**: use the path as Vault exposes it, as in `secret/slack`.
- A string field is returned as is. Other values, such as numbers, are returned as text.

## Troubleshooting

| Error | Fix |
|---|---|
| `secret not found at path "<path>" (Note: for KV v2 engines, path must include '/data/')` | Add `/data/` after the mount, such as `kv/data/prod/db`, or fix the path |
| `field "<field>" not found in vault secret "<path>" (available fields: ...)` | Use one of the listed fields, in `key` or `options.field` |
| `vault read error: ... permission denied` | Grant the token's policy `read` on the path |
| `vault read error: ... connection refused` to `127.0.0.1:8200` | No address is configured. Set `secrets.vault.address` |
| `failed to configure vault TLS` | Check the CA and client certificate paths |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Secret Providers](/server-admin/reference#secret-providers): server configuration
