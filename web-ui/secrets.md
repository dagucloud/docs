---
description: Create, rotate, and disable Dagu-managed secrets of a namespace on the Secret refs tab, and reference them from DAG YAML with ref.
---

# Secrets Stored in Dagu {#dag-secret-refs}

The **Secret refs** tab of **Profiles & Secrets** stores secrets that DAGs read by name. The name, such as `prod/db-password`, is called a **ref**. A DAG lists the ref, and the run receives the value as an environment variable that is masked in logs. The value never appears in the DAG file.

![Secret refs tab of the Billing namespace, listing Dagu Managed refs such as prod/db-password with status, version, and rotation time](/secret-refs.png)

```yaml
secrets:
  - name: DB_PASSWORD
    ref: prod/db-password
```

For values that depend on the environment you pick when you start a run, such as `dev` or `prod`, use [Profiles](/web-ui/profiles) instead.

The logins of SSH, SFTP, and [container registries](/step-types/docker#registry-authentication) read a ref with `{ secret: <ref> }`, without exporting it as a variable. See [Secrets That No Step Gets](/writing-workflows/secrets#dagu-only).

## Create a Secret {#create-a-secret}

1. [Select the namespace](/web-ui/namespaces#select-a-namespace), open **Profiles & Secrets**, and select **Secret refs**.
2. Select **Add secret ref**.
3. Keep **Provider** on **Dagu Managed**.
4. Enter the **Ref**, such as `prod/db-password`: lowercase letters, digits, and `-`, in segments separated by `/`.
5. Enter the **Value** and select **Save**.

For a value with line breaks, such as a PEM key, select **Multi-line or file**, then paste it under **Text** or choose it under **File**. The page shows only a chosen file's name and size.

The value is write-only. The page and the API return the ref, status, version, and rotation time, never the value. On the Dagu host, [`dagu secret resolve`](/getting-started/cli#secret) prints it.

## Namespaces

Each [namespace](/web-ui/namespaces) has its own secret refs, and the tab shows the selected namespace's. The same ref can hold different values in different namespaces.

A DAG reads a ref only in its own namespace, never in another namespace or a server-wide store. A ref the namespace lacks fails the run before any step. Write only the ref in YAML, never the namespace name.

## Rotate, Disable, and Delete

The row's actions menu has:

| Action | Effect |
| --- | --- |
| **Rotate** | Writes a new version. New runs and retries read it. Steps already running keep the value they started with. |
| **Disable** | New runs that reference the secret fail before any step starts. |
| **Enable** | Makes a disabled secret usable again. |
| **Edit** | Changes the description. |
| **Delete** | Removes the secret and its versions. |

## External Providers

Vault, Kubernetes, and cloud secret managers show as **By request** in **Provider**. Use **Request access** to contact the Dagu team.

A DAG can also read Vault, Kubernetes, cloud secret managers, environment variables, and files itself, with `provider:` in its YAML. See [Use a Secret from Another Store](/writing-workflows/secrets#direct-provider-refs).

## Profile Secrets

Secret entries on profiles and profile defaults belong to the profile. Create and rotate them on the **Profiles** tab, not here. A runtime profile never reads a secret ref.

## Storage and Backups

Values are encrypted and versioned under `<data_dir>/namespaces/<name>/settings/secrets`, one directory per namespace. The encryption key is `<data_dir>/auth/encryption_key`, or `DAGU_ENCRYPTION_KEY`. Without the key, stored secrets cannot be read, so back it up with the data directory. See [Backup and Restore](/server-admin/backup-restore).

## Permissions

Creating, rotating, enabling, disabling, and deleting secrets need the `manager` role or higher in the namespace.

## Related

- [Workflow Secrets](/writing-workflows/secrets)
- [Profiles](/web-ui/profiles)
- [Namespaces](/web-ui/namespaces)
