---
description: Read a secret, or one field of a JSON secret, from Alibaba Cloud KMS Secrets Manager with the alibaba provider.
---

# Alibaba Cloud KMS Provider

The `alibaba` provider reads a secret from Alibaba Cloud Key Management Service (KMS). `key` is the secret's name or ARN, and `options.field` picks one field of a JSON secret.

```yaml
secrets:
  - name: DB_PASSWORD
    provider: alibaba
    key: production/database
    options:
      region: cn-hangzhou
      field: password

steps:
  - id: migrate
    run: ./migrate.sh
```

Given the secret value `{"username": "app", "password": "s3cret"}`, steps get `DB_PASSWORD=s3cret`.

## Requirements and Credentials

Dagu uses the [Alibaba Cloud default credential chain](https://www.alibabacloud.com/help/en/sdk/developer-reference/v2-manage-go-access-credentials) of the process that runs the DAG. Credentials never appear in the DAG or in Dagu's configuration. The chain checks:

- `ALIBABA_CLOUD_ACCESS_KEY_ID`, `ALIBABA_CLOUD_ACCESS_KEY_SECRET`, and `ALIBABA_CLOUD_SECURITY_TOKEN`
- OIDC RAM roles
- Alibaba Cloud CLI profiles in `~/.aliyun/config.json`, with the profile in `ALIBABA_CLOUD_PROFILE`
- ECS instance RAM roles
- Credential URIs

Prefer RAM roles over long-lived AccessKey pairs. The identity needs [`kms:GetSecretValue`](https://www.alibabacloud.com/help/en/kms/key-management-service/developer-reference/api-getsecretvalue) on each secret, and `kms:Decrypt` on the key of a secret protected by a customer-managed key.

The profile applies to the whole process; a secret cannot choose its own. On a distributed worker, the worker reads the secret, so give each worker credentials.

## Region and Endpoint

Dagu uses the first region it finds:

1. The region in the ARN, when `key` is an ARN
2. `options.region`
3. `secrets.alibaba.region` in `config.yaml`, or `DAGU_SECRETS_ALIBABA_REGION`

A secret name with no region from any of these fails. Without an endpoint, the SDK uses the region's public KMS endpoint. Inside a VPC, or for a dedicated KMS instance, set the endpoint for the server:

::: code-group

```yaml [VPC endpoint]
secrets:
  alibaba:
    region: cn-hangzhou
    endpoint: kms-vpc.cn-hangzhou.aliyuncs.com
```

```yaml [Dedicated gateway]
secrets:
  alibaba:
    region: cn-hangzhou
    endpoint: kst-example.cryptoservice.kms.aliyuncs.com
    ca_file: /etc/dagu/alibaba-kms-ca.pem
```

:::

- `endpoint` is a host name, without `https://` or a path. It applies to every Alibaba secret the process reads, so a secret cannot name another region.
- `ca_file` is the dedicated instance's CA certificate, from its details page in the KMS console. A relative path is resolved from the Dagu process's working directory. It requires `endpoint`.
- The environment variables are `DAGU_SECRETS_ALIBABA_ENDPOINT` and `DAGU_SECRETS_ALIBABA_CA_FILE`. See [Secret Providers](/server-admin/reference#secret-providers).

## Fields

| Field | Meaning |
|---|---|
| `key` | Secret name, up to 192 characters, or ARN such as `acs:kms:cn-hangzhou:1234567890123456:secret/production/api-token`. Required |
| `options.region` | Region for a secret name |
| `options.field` | Top-level field of a JSON secret to return |
| `options.version_id` | Version ID to read |
| `options.version_stage` | Version stage to read, such as `ACSPrevious`. Default: `ACSCurrent` |

Any other option is an error. Options are literal; `${VAR}` is not expanded.

### Values

- **Without `field`**: the whole secret value.
- **With `field`**: a string field without its JSON quotes. A number, object, or other value as compact JSON. Field names match exactly.

## Troubleshooting

| Error | Fix |
|---|---|
| `region is required for Alibaba Cloud KMS secret "<key>"` | Set `options.region` or `secrets.alibaba.region`, or use an ARN |
| `failed to read Alibaba Cloud KMS secret "<key>": ...` | Read the cause after the colon. For a permission error, grant `kms:GetSecretValue`, and `kms:Decrypt` for a customer-managed key. For a credentials error, set up the credential chain on the host or worker that runs the DAG |
| `failed to create Alibaba Cloud credential provider` | The credential chain is misconfigured. Check the variables and profile above |
| `options.region "<a>" conflicts with Alibaba Cloud KMS ARN region "<b>"` | Drop `options.region`, or make it match the ARN |
| `reference region "<a>" conflicts with configured Alibaba Cloud KMS endpoint region "<b>"` | With an endpoint set, every secret uses its region |
| `endpoint for Alibaba Cloud KMS must be a hostname without a URL scheme` | Remove `https://` from `endpoint` |
| `CA file for Alibaba Cloud KMS requires a configured endpoint` | Set `endpoint` with `ca_file` |
| `unsupported option "<name>"` | Use only the options in the table above |
| `secret value is not a JSON object` | `field` needs a JSON object secret. Remove `field` to read the whole value |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Secret Providers](/server-admin/reference#secret-providers): server configuration
