---
description: Read a secret, or one field of a JSON secret, from Azure Key Vault with the azure provider.
---

# Azure Key Vault Provider

The `azure` provider reads a secret from Azure Key Vault. `key` is a secret name or a full secret URL, and `options.field` picks one field of a JSON secret.

```yaml
secrets:
  - name: DB_PASSWORD
    provider: azure
    key: production-database
    options:
      vault_url: https://my-vault.vault.azure.net
      field: password

steps:
  - id: migrate
    run: ./migrate.sh
```

Given the secret value `{"username": "app", "password": "s3cret"}`, steps get `DB_PASSWORD=s3cret`.

## Requirements and Credentials

Dagu signs in with the Azure SDK's [`DefaultAzureCredential`](https://learn.microsoft.com/azure/developer/go/sdk/authentication/credential-chains#defaultazurecredential-overview) in the process that runs the DAG. Credentials never appear in the DAG or in Dagu's configuration. The chain tries, in order:

| Source | Set up with |
|---|---|
| Environment | `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, and `AZURE_CLIENT_SECRET` for a service principal |
| Workload identity | Microsoft Entra Workload ID, such as on AKS |
| Managed identity | A system-assigned identity, or a user-assigned one with `AZURE_CLIENT_ID` set to its client ID |
| Developer tools | `az login`, `azd auth login`, or `Connect-AzAccount` |

Prefer workload or managed identity over client secrets. `AZURE_TOKEN_CREDENTIALS=prod` limits the chain to the first three sources.

The identity needs to read secrets: the **Key Vault Secrets User** role on a vault that uses Azure RBAC, or the `Get` secret permission on a vault that uses access policies.

For Azure Government or Azure China with environment credentials, set `AZURE_AUTHORITY_HOST` to `https://login.microsoftonline.us/` or `https://login.chinacloudapi.cn/`. Developer tools use the cloud they are configured for.

On a distributed worker, the worker reads the secret, so give each worker an identity.

Set a default vault in `config.yaml`, or with `DAGU_SECRETS_AZURE_VAULT_URL`:

```yaml
secrets:
  azure:
    vault_url: https://my-vault.vault.azure.net
```

## Fields

| Field | Meaning |
|---|---|
| `key` | Secret name, or secret URL. Required |
| `options.vault_url` | Vault of a secret name. Default: `secrets.azure.vault_url` |
| `options.version` | Version to read. Default: the latest |
| `options.field` | Top-level field of a JSON secret to return |

Any other option is an error. Options are literal; `${VAR}` is not expanded.

### Key Forms

| `key` | Reads |
|---|---|
| `production-api-token` | That secret in `vault_url`, at `version` |
| `https://my-vault.vault.azure.net/secrets/production-api-token` | That secret, at `version` |
| `https://my-vault.vault.azure.net/secrets/production-api-token/0123456789abcdef0123456789abcdef` | That version |

- A secret name has 1 to 127 letters, digits, or hyphens.
- A vault URL is `https://` with a host ending in `.vault.azure.net`, `.vault.usgovcloudapi.net`, or `.vault.azure.cn`, and no path.
- A secret URL cannot be combined with `options.vault_url`, and a version URL cannot be combined with `options.version`.

### Values

- **Without `field`**: the whole value.
- **With `field`**: a string field without its JSON quotes. A number, object, or other value as compact JSON. Field names match exactly.

## Troubleshooting

| Error | Fix |
|---|---|
| `vault URL is required for Azure Key Vault secret "<name>"` | Set `options.vault_url` or `secrets.azure.vault_url`, or use a secret URL |
| `secret "<name>" was not found in Azure Key Vault` | Check the name and the vault |
| `failed to read Azure Key Vault secret ...: ... Forbidden` | Grant the identity **Key Vault Secrets User**, or the `Get` secret permission, and check the vault's network rules |
| `failed to read Azure Key Vault secret ...: DefaultAzureCredential: failed to acquire a token` | No source in the chain has credentials. Set one up for the process that runs the DAG |
| `invalid Azure Key Vault vault URL: host must be an Azure Key Vault endpoint` | Use the vault's `https://<name>.vault.azure.net` URL |
| `secret name for Azure Key Vault must contain only 1-127 alphanumeric characters or hyphens` | Fix the name, or use a secret URL |
| `secret value is not a JSON object` | `field` needs a JSON object secret. Remove `field` to read the whole value |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Secret Providers](/server-admin/reference#secret-providers): server configuration
