---
description: Read a secret, or one field of a JSON secret, from Google Secret Manager with the gcp provider.
---

# Google Secret Manager Provider

The `gcp` provider reads a secret version from Google Secret Manager. `key` is a secret ID or a full resource name, and `options.field` picks one field of a JSON secret.

```yaml
secrets:
  - name: DB_PASSWORD
    provider: gcp
    key: production-database
    options:
      project_id: my-project
      field: password

steps:
  - id: migrate
    run: ./migrate.sh
```

Given the secret value `{"username": "app", "password": "s3cret"}`, steps get `DB_PASSWORD=s3cret`.

## Requirements and Credentials

Dagu uses [Application Default Credentials](https://cloud.google.com/docs/authentication/application-default-credentials) (ADC) of the process that runs the DAG. Credentials never appear in the DAG or in Dagu's configuration. ADC checks, in order:

1. The file in `GOOGLE_APPLICATION_CREDENTIALS`: a service account key or a Workload Identity Federation configuration
2. Local credentials from `gcloud auth application-default login`, which differs from `gcloud auth login`
3. The service account attached to the runtime, such as Compute Engine, Cloud Run, or GKE with [Workload Identity Federation for GKE](https://cloud.google.com/kubernetes-engine/docs/concepts/workload-identity)

Prefer an attached service account or federation over key files. The identity needs `secretmanager.versions.access` on each secret, which the role `roles/secretmanager.secretAccessor` grants. On Compute Engine and GKE, the instance or node also needs the `cloud-platform` OAuth scope.

On a distributed worker, the worker reads the secret, so set up ADC on each worker.

Set a default project, and a location for regional secrets, in `config.yaml`:

```yaml
secrets:
  gcp:
    project_id: my-project
    location: us-central1   # omit for global secrets
```

The environment variables are `DAGU_SECRETS_GCP_PROJECT_ID` and `DAGU_SECRETS_GCP_LOCATION`. See [Secret Providers](/server-admin/reference#secret-providers).

## Fields

| Field | Meaning |
|---|---|
| `key` | Secret ID or resource name. Required |
| `options.project_id` | Project of a secret ID. Default: `secrets.gcp.project_id` |
| `options.location` | Location of a regional secret ID. Default: `secrets.gcp.location` |
| `options.version` | Version number or alias. Default: `latest` |
| `options.field` | Top-level field of a JSON secret to return |

Any other option is an error. Options are literal; `${VAR}` is not expanded.

### Key Forms

| `key` | Reads |
|---|---|
| `production-api-token` | That secret in the project from `project_id`, at `version` |
| `projects/my-project/secrets/production-api-token` | A global secret, at `version` |
| `projects/my-project/secrets/production-api-token/versions/5` | Version 5 |
| `projects/my-project/locations/us-central1/secrets/production-api-token` | A regional secret, at `version` |
| `projects/my-project/locations/us-central1/secrets/production-api-token/versions/5` | Version 5 of a regional secret |

A resource name already holds its project and location, so it cannot be combined with `options.project_id` or `options.location`. A version resource cannot be combined with `options.version`. A regional secret is read from that region's endpoint.

### Values

- **Without `field`**: the whole payload.
- **With `field`**: a string field without its JSON quotes. A number, object, or other value as compact JSON. Field names match exactly.
- Dagu verifies the payload's CRC32C checksum when Secret Manager returns one.

## Troubleshooting

| Error | Fix |
|---|---|
| `project ID is required for GCP Secret Manager secret "<key>"` | Set `options.project_id` or `secrets.gcp.project_id`, or use a resource name |
| `GCP Secret Manager secret "<resource>" was not found` | Check the ID, project, and location. A regional secret needs `location` |
| `failed to read GCP Secret Manager secret ...: ... PermissionDenied` | Grant `roles/secretmanager.secretAccessor` on the secret, and check the `cloud-platform` scope |
| `... could not find default credentials` | Set up ADC for the process that runs the DAG |
| `project_id and location options cannot be used with a GCP Secret Manager resource name` | Remove those options, or use a secret ID |
| `options.version conflicts with the GCP Secret Manager version resource name` | Remove `options.version`, or drop `/versions/<n>` from `key` |
| `GCP Secret Manager secret ID must not contain slashes` | Use a secret ID alone, or a full resource name starting with `projects/` |
| `secret value is not a JSON object` | `field` needs a JSON object secret. Remove `field` to read the whole value |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Secret Providers](/server-admin/reference#secret-providers): server configuration
