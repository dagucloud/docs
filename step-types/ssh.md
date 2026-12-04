---
description: Run commands on a remote host over SSH with ssh.run or a DAG-level ssh block, with keys from secrets, bastion hosts, and host key checks.
---

# SSH

`ssh.run` runs commands on a remote host over SSH. A DAG-level `ssh` block makes every `run:` step of the DAG run on that host instead.

To copy files to or from the host, use [SFTP](/step-types/sftp). To run a step on every host that matches a label, use [Node Targeting](/writing-workflows/node-targeting).

## Basic Usage

```yaml
steps:
  - id: disk_usage
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command: df -h /var/log
```

Dagu connects, checks the host key against `~/.ssh/known_hosts`, and sends the command to the remote `/bin/sh` as one script on standard input. The remote stdout and stderr stream into the step log, and a non-zero remote exit status fails the step. Commands start in the remote user's home directory; set an absolute `working_dir` on the step to start elsewhere.

## Run Every Step on One Host

A DAG-level `ssh` block holds the connection once. Each `run:` step of the DAG then runs on that host:

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }

steps:
  - id: health_check
    run: curl -f http://localhost:8080/health

  - id: restart_app
    depends: health_check
    run: sudo systemctl restart myapp
```

A step that sets any `with` field other than `command` inherits nothing from DAG-level `ssh`: its `with` must hold the whole connection. Steps with another action, such as `http.request`, still run on the Dagu host.

## Run Several Commands

A list in `command` runs in one SSH session, as one script:

```yaml
steps:
  - id: remote_checks
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command:
        - systemctl status nginx
        - systemctl status myapp
        - df -h /var/log
```

- A directory change or exported variable carries over to later commands.
- The script runs with `set -e`, so the first failing command stops the rest and fails the step.

## Connect Through a Bastion

`bastion` connects through a jump host. Dagu signs in to the bastion, opens a tunnel from it to the target, and signs in to the target through that tunnel:

```mermaid
sequenceDiagram
    participant D as Dagu
    participant B as Bastion
    participant T as Target
    D->>B: SSH sign-in (bastion user and key)
    D->>B: Open a tunnel to target:22
    B->>T: TCP connection
    D->>T: SSH sign-in through the tunnel (target user and key)
    D->>T: Script on stdin
    T-->>D: stdout, stderr, exit code
```

```yaml
steps:
  - id: private_host
    action: ssh.run
    with:
      user: deploy
      host: db-1.internal
      key: { secret: ssh/deploy-key }
      bastion:
        host: bastion.example.com
        user: jump
        key: { secret: ssh/bastion-key }
      command: hostname
```

Both host keys are checked against the same known hosts file. A bastion with neither `key` nor `password` tries the default keys.

## Credentials from Secrets

`key`, `password`, and `passphrase` can read their values from Dagu's [secret registry](/web-ui/secrets), so the private key lives neither on the Dagu host nor in the DAG file:

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }
  passphrase: { secret: ssh/deploy-passphrase }
  bastion:
    host: jump.example.com
    user: jump
    password: { secret: ssh/jump-password }

steps:
  - id: show_host
    run: hostname
```

The same forms work in DAG-level `ssh`, under `with` for `ssh.run`, `sftp.upload`, and `sftp.download`, and in each `bastion`:

| Field | Forms |
| --- | --- |
| `key` | A path, `{ file: <path> }`, or `{ secret: <ref> }` |
| `password` | A string or `{ secret: <ref> }` |
| `passphrase` | A string or `{ secret: <ref> }` |

`<ref>` names a Dagu-managed secret, such as `ssh/deploy-key`. It resolves in the DAG's workspace first and then in **Global**, as [`secrets[].ref`](/writing-workflows/secrets#registry-refs) does. The ref is literal: Dagu does not resolve `${...}` inside it.

### Authentication Method

Each hop, the target and its bastion, signs in with one method:

1. A set `key`, unlocked with `passphrase` when the key is encrypted.
2. Otherwise a set `password`.
3. Otherwise the first default key that exists: `~/.ssh/id_rsa`, `id_ecdsa`, `id_ed25519`, then `id_dsa`, unlocked with `passphrase` when encrypted.

### Storing a Private Key

A private key must keep its line breaks. In the Web UI, select **Multi-line or file** when you create or rotate the secret, then paste the key or choose the key file. See [Create A Secret](/web-ui/secrets#create-a-secret).

When a key read from a secret does not parse, the error names the ref and never includes the value. A key that lost its line breaks is reported as not a private key.

### Resolution and Masking

- Each ref that a sign-in method uses resolves once when the run starts, together with `secrets:`. A ref no method uses, such as a password next to a key, is not resolved.
- A ref that fails to resolve fails the run before any step starts. The error names the field and the ref.
- Resolved values are [masked](/writing-workflows/secrets#masking) like `secrets:` values. They are not exported as environment variables, so step processes cannot read them.
- On a [distributed worker](/server-admin/distributed/workers/shared-nothing), the coordinator resolves the refs. It answers only refs that the DAG declares in `secrets:` or uses for SSH.
- `dagu validate` rejects a credential object with an unknown field, with both `secret` and `file`, or with an invalid `secret`. The error names the field, such as `steps.deploy.with.key.secret`.

### Inheritance

A credential set in a DAG's `ssh`, or in a workspace `base.yaml`, replaces the one inherited from a [base config](/server-admin/base-config#ssh-configuration), whatever the form of either. Setting `key` also drops the inherited `passphrase`. Setting `password` replaces only the password.

## Host Keys

`strict_host_key` is `true` by default: Dagu refuses a host whose key is not in `known_host_file` (`~/.ssh/known_hosts`), which stops a man-in-the-middle from receiving your credentials. Add a host's key before the first run:

```bash
ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts
```

`strict_host_key: false` accepts any host key. Use it only against a test host. Hosts in a [node inventory](/writing-workflows/node-inventory#host-keys) check their keys against the inventory instead.

## Shell and Variables

Without `shell`, the remote `/bin/sh` runs the script. Set `shell` to use another interpreter or add flags, such as Bash with `pipefail`:

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }
  shell: ["/bin/bash", "-o", "pipefail"]

steps:
  - id: app_status
    run: systemctl status myapp | head -n 20
```

The shell comes from the first of: `with.shell` on the step (a string), DAG-level `ssh.shell` (a string or list), the step's own `shell` field, then `/bin/sh`.

Dagu resolves DAG values, such as `${env.NAME}`, `${params.NAME}`, secrets, and step outputs, before sending the script. Other variables, such as `$HOME` or `$FILE`, pass through for the remote shell:

```yaml
env:
  - DEPLOY_BRANCH: main

steps:
  - id: deploy
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command: |
        cd $HOME/app
        git checkout ${env.DEPLOY_BRANCH}
        for FILE in *.log; do echo "$FILE"; done
```

- A local OS variable is not expanded either. Import it in `env:` first, such as `- LOCAL_HOME: ${HOME}`, and read `${env.LOCAL_HOME}`. The same applies to `with` fields such as `key`.
- Write `\$` for a literal `$`. With `shell` set, the remote shell handles the escape; without it, Dagu removes the backslash before sending.

## Run on Several Hosts

`foreach` runs the same command on each host in a list:

```yaml
steps:
  - id: uptime_all
    foreach:
      items:
        - web-1.example.com
        - web-2.example.com
      as: host
      max_concurrent: 2
      steps:
        - id: uptime
          action: ssh.run
          with:
            user: deploy
            host: ${foreach.host}
            key: { secret: ssh/deploy-key }
            command: uptime
```

To keep hosts in one place and select them by label, add them to a [node inventory](/writing-workflows/node-inventory) and set [`nodes`](/writing-workflows/node-targeting) on the step instead.

## Configuration

`ssh.run` takes these `with` fields. DAG-level `ssh` takes the same fields except `command`, `ip`, and `shell_args`, and its `shell` also accepts a list.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `command` | Yes | | Command, multi-line script, or list of commands to run in one session. |
| `host` | Yes | | Host name or IP address. |
| `ip` | No | | Alias for `host`. |
| `user` | Yes | | SSH user. |
| `port` | No | `22` | SSH port. |
| `key` | No | Default keys | Private key: a path, `{ file: <path> }`, or `{ secret: <ref> }`. |
| `password` | No | | Password: a string or `{ secret: <ref> }`. Used only when no `key` is set. |
| `passphrase` | No | | Passphrase of an encrypted key: a string or `{ secret: <ref> }`. |
| `strict_host_key` | No | `true` | Check the host key against `known_host_file`. |
| `known_host_file` | No | `~/.ssh/known_hosts` | Known hosts file. |
| `shell` | No | `/bin/sh` | Remote shell with flags, as a string such as `"/bin/bash -e"`. |
| `shell_args` | No | | Extra shell arguments, after those in `shell`. |
| `timeout` | No | `30s` | Time to connect and sign in, such as `1m`. |
| `bastion` | No | | Jump host. See below. |

`bastion` fields:

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `host` | Yes | | Bastion host name. |
| `user` | Yes | | Bastion user. |
| `port` | No | `22` | Bastion SSH port. |
| `key` | No | Default keys | Private key: a path, `{ file: <path> }`, or `{ secret: <ref> }`. |
| `password` | No | | Password: a string or `{ secret: <ref> }`. Used only when no `key` is set. |
| `passphrase` | No | | Passphrase of the encrypted key: a string or `{ secret: <ref> }`. |

## Errors and Limits

- Missing `command` fails validation. `dagu validate` does not contact the host or need the key file to exist.
- `timeout` bounds only connecting and signing in. The step's `timeout_sec` covers the whole operation, including the remote command. On a timeout or a stop, Dagu closes the SSH connection so the step ends promptly.
- `no SSH key specified and no default keys found` means no `key`, no `password`, and none of the default key files exists.
- A host key missing from the known hosts file fails the connection. Add it with `ssh-keyscan`.
