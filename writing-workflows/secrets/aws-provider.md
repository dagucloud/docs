---
description: Read a secret, or one field of a JSON secret, from AWS Secrets Manager with the aws provider.
---

# AWS Secrets Manager Provider

The `aws` provider reads a secret from AWS Secrets Manager. `key` is the secret's name or ARN, and `options.field` picks one field of a JSON secret.

```yaml
secrets:
  - name: DB_PASSWORD
    provider: aws
    key: production/database
    options:
      region: us-east-1
      field: password

steps:
  - id: migrate
    run: ./migrate.sh
```

Given the secret value `{"username": "app", "password": "s3cret"}`, steps get `DB_PASSWORD=s3cret`.

## Requirements and Credentials

Dagu uses the [AWS SDK default credential chain](https://docs.aws.amazon.com/sdk-for-go/v2/developer-guide/configure-gosdk.html) of the process that runs the DAG. Credentials never appear in the DAG or in Dagu's configuration. The chain checks, in order:

- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_SESSION_TOKEN`
- The shared `config` and `credentials` files, with the profile in `AWS_PROFILE`, including IAM Identity Center profiles
- Web identity, such as IAM roles for service accounts on Amazon EKS
- Amazon ECS task roles and Amazon EC2 instance roles

Prefer a role over long-lived access keys. The identity needs [`secretsmanager:GetSecretValue`](https://docs.aws.amazon.com/secretsmanager/latest/apireference/API_GetSecretValue.html) on each secret, and `kms:Decrypt` on the key of a secret encrypted with a customer-managed KMS key.

The profile applies to the whole process; a secret cannot choose its own. On a distributed worker, the worker reads the secret, so give each worker credentials. The SDK also honors `AWS_ENDPOINT_URL`.

## Region

Dagu uses the first region it finds:

1. The region in the ARN, when `key` is an ARN
2. `options.region`
3. `secrets.aws.region` in `config.yaml`, or `DAGU_SECRETS_AWS_REGION`
4. The SDK default, such as `AWS_REGION` or the profile's region

`options.region` that differs from the ARN's region is an error.

## Fields

| Field | Meaning |
|---|---|
| `key` | Secret name, such as `production/database`, or full ARN. Required |
| `options.region` | Region for a secret name |
| `options.field` | Top-level field of a JSON secret to return |
| `options.version_id` | Version ID to read |
| `options.version_stage` | Version stage to read, such as `AWSPREVIOUS`. Default: `AWSCURRENT` |

Any other option is an error. Options are literal; `${VAR}` is not expanded.

### Values

- **Without `field`**: the whole secret string.
- **With `field`**: a string field without its JSON quotes. A number, object, or other value as compact JSON. Field names match exactly.
- **Binary secret**: the bytes, base64-encoded.

```yaml
secrets:
  - name: API_TOKEN
    provider: aws
    key: arn:aws:secretsmanager:ap-northeast-1:123456789012:secret:production/api-token-AbCdEf
    options:
      version_stage: AWSPREVIOUS
```

## Troubleshooting

| Error | Fix |
|---|---|
| `AWS Secrets Manager secret "<key>" was not found` | Check the name and the region. A name is looked up in one region only |
| `failed to read AWS Secrets Manager secret ...: ... AccessDeniedException` | Grant `secretsmanager:GetSecretValue`, and `kms:Decrypt` for a customer-managed key |
| `failed to read AWS Secrets Manager secret ...: ... failed to refresh cached credentials` | The process found no credentials. Check the credential chain on the host or worker that runs the DAG |
| `options.region "<a>" conflicts with AWS Secrets Manager ARN region "<b>"` | Drop `options.region`, or make it match the ARN |
| `unsupported option "<name>"` | Use only the options in the table above |
| `secret value is not a JSON object` | `field` needs a JSON object secret. Remove `field` to read the whole value |
| `field "<field>" was not found in secret value` | Field names are case-sensitive and match exactly |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Secret Providers](/server-admin/reference#secret-providers): server configuration
