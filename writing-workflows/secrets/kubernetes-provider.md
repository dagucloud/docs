---
description: Read one data key of a Kubernetes Secret through the Kubernetes API with the kubernetes provider.
---

# Kubernetes Provider

The `kubernetes` provider reads one data key of a Kubernetes Secret through the Kubernetes API. `key` is `secret-name/data-key`.

```yaml
secrets:
  - name: DB_PASSWORD
    provider: kubernetes
    key: app-secrets/db-password
    options:
      namespace: production

steps:
  - id: migrate
    run: ./migrate.sh
```

To read a Secret mounted as a file instead, use the [`file` provider](/writing-workflows/secrets/file-provider).

## Requirements and Credentials

The identity Dagu uses needs `get` on Secrets in the namespace:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: dagu-secret-reader
  namespace: production
rules:
  - apiGroups: [""]
    resources: ["secrets"]
    verbs: ["get"]
```

Dagu finds the cluster the way `kubectl` does: a configured kubeconfig, then `KUBECONFIG`, then `~/.kube/config`. With none of them, it uses the in-cluster service account of its pod. Set defaults for the server in `config.yaml`:

```yaml
secrets:
  kubernetes:
    namespace: production
    kubeconfig: /etc/dagu/kubeconfig
    context: prod-cluster
```

Each setting also has an environment variable, such as `DAGU_SECRETS_KUBERNETES_NAMESPACE`; see [Secret Providers](/server-admin/reference#secret-providers). On a distributed worker, the worker reads the Secret, so it needs this access.

## Fields

| Field | Meaning |
|---|---|
| `key` | `secret-name/data-key`, or only the data key when `options.secret_name` is set. Required |
| `options.namespace` | Namespace. Default: the configured namespace, then `default` |
| `options.secret_name` | Secret name. `options.name` also works |
| `options.field` | Data key, when `key` is the Secret name. `options.secret_key` also works |
| `options.kubeconfig` | Kubeconfig file for this secret |
| `options.context` | Kubeconfig context for this secret |

These three entries read the same value:

```yaml
secrets:
  - name: A
    provider: kubernetes
    key: app-secrets/db-password
  - name: B
    provider: kubernetes
    key: db-password
    options:
      secret_name: app-secrets
  - name: C
    provider: kubernetes
    key: app-secrets
    options:
      field: db-password
```

The value is the decoded data, unchanged. A trailing newline stored in the Secret is part of the value.

## Troubleshooting

| Error | Fix |
|---|---|
| `kubernetes secret "<name>" not found in namespace "default"` | The namespace defaults to `default`, also inside a cluster. Set `options.namespace` or `secrets.kubernetes.namespace` |
| `key "<key>" not found in kubernetes secret ...` | Use a data key the Secret has: `kubectl get secret <name> -o jsonpath='{.data}'` |
| `permission denied reading kubernetes secret ...` | Grant `get` on `secrets` to Dagu's identity in that namespace |
| `secret name and data key are required; use key as secret-name/data-key or set options.secret_name` | Write `key` as `secret-name/data-key` |
| `kubeconfig error: ...` | Check the kubeconfig path and context. Outside a cluster, Dagu needs a kubeconfig |

## Related

- [Secrets](/writing-workflows/secrets): resolution, masking, and other providers
- [Secret Providers](/server-admin/reference#secret-providers): server configuration
