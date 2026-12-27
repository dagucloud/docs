---
description: Create, rotate, and disable Dagu-managed secrets on the Secret refs tab, scope them to a workspace, and reference them from DAG YAML with ref.
---

# Secrets Stored in Dagu {#dag-secret-refs}

The **Secret refs** tab of **Profiles & Secrets** stores secrets that DAGs read by name. The name, such as `prod/db-password`, is called a **ref**. A DAG lists the ref, and the run receives the value as an environment variable that is masked in logs. The value never appears in the DAG file.

![Secret refs tab with the Global scope selected, listing Dagu Managed refs such as prod/db-password with status, version, and rotation time](/secret-refs.png)

```yaml
secrets:
  - name: DB_PASSWORD
    ref: prod/db-password
```

For values that depend on the environment you pick when you start a run, such as `dev` or `prod`, use [Profiles](/web-ui/profiles) instead.

The logins of SSH, SFTP, and [container registries](/step-types/docker#registry-authentication) read a ref with `{ secret: <ref> }`, without exporting it as a variable. See [Secrets That No Step Gets](/writing-workflows/secrets#dagu-only).

## Create a Secret {#create-a-secret}

1. Open **Profiles & Secrets**, select **Secret refs**, and pick the scope: **Global** or a workspace.
2. Select **Add secret ref**.
3. Keep **Provider** on **Dagu Managed**.
4. Enter the **Ref**, such as `prod/db-password`: lowercase letters, digits, and `-`, in segments separated by `/`.
5. Enter the **Value** and select **Save**.

For a value with line breaks, such as a PEM key, select **Multi-line or file**, then paste it under **Text** or choose it under **File**. The page shows only a chosen file's name and size.

The value is write-only. The page and the API return the ref, status, version, and rotation time, never the value. On the Dagu host, [`dagu secret resolve`](/getting-started/cli#secret) prints it.

## Scopes

The scope list starts on the workspace selected in the navigation. The same ref can hold different values in **Global** and in each workspace.

```mermaid
flowchart LR
  dag["payments DAG<br/>needs prod/db-password"] --> ws{"In payments?"}
  ws -->|yes| use["Use it"]
  ws -->|no| global{"In Global?"}
  global -->|yes| use
  global -->|no| fail["Run fails before any step"]
```

A DAG without a workspace label reads only **Global**. A DAG never reads another workspace's secrets. Write only the ref in YAML, never the scope or workspace name.

## Rotate, Disable, and Delete

The row's actions menu has:

| Action | Effect |
| --- | --- |
| **Rotate** | Writes a new version. New runs and retries read it. Steps already running keep the value they started with. |
| **Disable** | New runs that reference the secret fail before any step starts. A disabled workspace secret also blocks the fallback to **Global**. |
| **Enable** | Makes a disabled secret usable again. |
| **Edit** | Changes the description. |
| **Delete** | Removes the secret and its versions. |

## External Providers

Vault, Kubernetes, and cloud secret managers show as **By request** in **Provider**. Use **Request access** to contact the Dagu team.

A DAG can also read Vault, Kubernetes, cloud secret managers, environment variables, and files itself, with `provider:` in its YAML. See [Use a Secret from Another Store](/writing-workflows/secrets#direct-provider-refs).

## Profile Secrets

Secret entries on profiles and default layers belong to the profile. Create and rotate them on the **Profiles** tab, not here. A runtime profile never reads a secret ref.

## Storage and Backups

Values are encrypted and versioned under `<data_dir>/secrets`. The encryption key is `<data_dir>/auth/encryption_key`, or `DAGU_ENCRYPTION_KEY`. Without the key, stored secrets cannot be read, so back it up with the data directory. See [Backup and Restore](/server-admin/backup-restore).

## Permissions

Creating, rotating, enabling, disabling, and deleting secrets need the `manager` role or higher in the selected scope.

## Related

- [Workflow Secrets](/writing-workflows/secrets)
- [Profiles](/web-ui/profiles)
- [Workspaces](/web-ui/workspaces)
