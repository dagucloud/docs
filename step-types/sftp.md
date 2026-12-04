---
description: Copy files and directories between the Dagu host and a remote host over SFTP with sftp.upload and sftp.download, reusing SSH connection settings.
---

# SFTP

`sftp.upload` copies a file or directory from the Dagu host to a remote host over SFTP. `sftp.download` copies one back. Both connect like [SSH](/step-types/ssh): same fields, credentials, bastion, and host key checks.

To run commands on the remote host, use [`ssh.run`](/step-types/ssh). To move files through object storage instead, use [S3](/step-types/s3).

```mermaid
flowchart LR
    L[Dagu host: local path] -->|sftp.upload| R[Remote host: remote path]
    R -->|sftp.download| L
```

## Basic Usage

```yaml
steps:
  - id: upload_release
    action: sftp.upload
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      source: /srv/build/release.tar.gz
      destination: /opt/app/releases/release.tar.gz
```

`source` is a local path for an upload and a remote path for a download; `destination` is the other side. The step log gets one line per file, such as `Uploaded /srv/build/release.tar.gz (1048576 bytes) to /opt/app/releases/release.tar.gz`.

## Use the DAG-Level Connection

When `with` holds only `source`, `destination`, and `direction`, the step uses the DAG-level `ssh` block:

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }

steps:
  - id: upload_config
    action: sftp.upload
    with:
      source: /etc/dagu/app/config.yaml
      destination: /opt/app/config.yaml

  - id: download_log
    depends: upload_config
    action: sftp.download
    with:
      source: /var/log/app/app.log
      destination: /var/lib/dagu/logs/app.log
```

A step that sets any connection field in `with` uses only its own connection, with nothing merged from DAG-level `ssh`.

## Transfer a Directory

A directory is copied recursively, with its subdirectories:

```yaml
ssh:
  user: deploy
  host: backup.example.com
  key: { secret: ssh/deploy-key }

steps:
  - id: upload_site
    action: sftp.upload
    with:
      source: /srv/site/public
      destination: /var/www/site

  - id: download_backup
    action: sftp.download
    with:
      source: /backups/nightly
      destination: /var/lib/dagu/backups/nightly
```

A download refuses an entry the server names outside the source directory, so nothing is written outside `destination`.

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `source` | Yes | | Local path for an upload, remote path for a download. A file or a directory. |
| `destination` | Yes | | Remote path for an upload, local path for a download. |
| `direction` | No | From the action | `upload` or `download`. Must match the action name. |
| `user`, `host`, `ip`, `port` | Yes, unless DAG-level `ssh` is used | Port `22` | Connection, as in [SSH](/step-types/ssh#configuration). |
| `key`, `password`, `passphrase` | No | Default keys | Credentials, including `{ secret: <ref> }`. See [Credentials from Secrets](/step-types/ssh#credentials-from-secrets). |
| `strict_host_key` | No | `true` | Check the host key against `known_host_file`. |
| `known_host_file` | No | `~/.ssh/known_hosts` | Known hosts file. |
| `timeout` | No | `30s` | Time to connect and sign in. |
| `bastion` | No | | Jump host, as in [SSH](/step-types/ssh#connect-through-a-bastion). |

## Behavior and Limits

- **Uploads are atomic per file.** Each file is written to `<destination>.dagu-tmp-<random>`, then renamed over the destination. A copy that fails leaves the existing destination file unchanged.
- **Downloads write in place.** A failed download can leave a partial local file.
- **Missing directories are created** on the destination side. File permissions are copied when the server allows it.
- **Use absolute local paths.** A relative local path is read from the Dagu process's working directory, not the step's `working_dir`. A relative remote path starts at the SFTP server's start directory, usually the user's home.
- **Timeouts.** `timeout` bounds only connecting. The step's `timeout_sec` covers the whole transfer; on a timeout or a stop, Dagu closes the connection so the transfer ends promptly.
- A missing `source` or `destination` fails the step before it connects. A `direction` that contradicts the action name fails validation.
