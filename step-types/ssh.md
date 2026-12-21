---
description: Run commands on a remote host over SSH with ssh.run or a DAG-level ssh block, authenticating with key files, secrets, or ssh-agent, through a bastion, with host key checks.
---

# SSH

`ssh.run` runs commands on a remote host over SSH. A DAG-level `ssh` block runs every `run:` step of the DAG on one host instead.

To copy files, use [SFTP](/step-types/sftp). To run a step on every host with a given label, use [Node Targeting](/writing-workflows/node-targeting).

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

The step:

- checks the host key against `~/.ssh/known_hosts`,
- sends the command to the remote `/bin/sh` as one script, with `set -e`, so the first failing command stops it,
- streams the remote output into the step log,
- fails if the remote exit status is not zero.

Commands start in the remote user's home directory. To start elsewhere, set an absolute `working_dir` on the step.

### Before the First Run

1. **Add the host key.** Host key checking is on by default, and it reads the known hosts file of the user that runs Dagu:

   ```bash
   ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts
   ```

   Add `-p <port>` for a port other than 22. A host behind a bastion is usually unreachable from the Dagu host, so scan it from the bastion:

   ```bash
   ssh jump@bastion.example.com \
     ssh-keyscan -H db.internal >> ~/.ssh/known_hosts
   ```

2. **Store the private key** as the secret `ssh/deploy-key`, keeping its line breaks. See [Storing a Private Key](#storing-a-private-key). A path to a key file on the Dagu host also works.

## Run Every Step on One Host

A DAG-level `ssh` block defines the connection once, and every `run:` step runs on that host:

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

An `ssh.run` step that sets only `command` also uses this connection. If it sets any other field under `with`, it uses none of the block and must define the whole connection itself. Steps with other actions, such as `http.request`, still run on the Dagu host.

## Run Several Commands

A list in `command` runs as one script in one session:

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

A `cd` or an exported variable carries over to the commands after it, and the first command that fails stops the rest.

## Shell and Variables

To use Bash, or to add flags such as `pipefail`, set `shell`:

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

The shell set on a step's `with` wins over the one in the DAG-level block, which wins over the step's own `shell` field.

References to DAG values, such as `${env.NAME}`, `${params.NAME}`, secrets, and step outputs, are resolved before the script is sent. Everything else reaches the remote shell unchanged:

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

Here `$HOME` is the remote user's home. To send a variable from the Dagu host's environment, import it first, as in `LOCAL_HOME: ${HOME}` under `env:`, and use `${env.LOCAL_HOME}`.

For a literal `$`, write `\$`. Without `shell`, the backslash is removed before the script is sent; with `shell`, the remote shell handles it.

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

To keep hosts in one place and select them by label, use a [node inventory](/writing-workflows/node-inventory) with [`nodes`](/writing-workflows/node-targeting) instead.

## Connect Through a Bastion

`bastion` reaches a private host through a jump host. The step authenticates to the bastion, opens a tunnel through it, and authenticates to the target through the tunnel:

```mermaid
sequenceDiagram
    participant D as Dagu
    participant B as Bastion
    participant T as Target
    D->>B: Authenticate as the bastion user
    D->>B: Open a tunnel to target:22
    B->>T: TCP connection
    D->>T: Authenticate as the target user
    D->>T: Script on stdin
    T-->>D: stdout, stderr, exit code
```

```yaml
steps:
  - id: private_host
    action: ssh.run
    with:
      user: deploy
      host: db.internal
      key: { secret: ssh/deploy-key }
      bastion:
        user: jump
        host: bastion.example.com
        key: { secret: ssh/bastion-key }
      command: hostname
```

The bastion has its own user and credentials, which work as described in [Authentication](#authentication). Both host keys are checked against the same known hosts file.

## Authentication

The target and the bastion each authenticate with the first of these that is set:

| Setting | Method |
| --- | --- |
| `key` | That key only. An encrypted key is unlocked with `passphrase`. |
| `password` | Password authentication. |
| Neither | The default identity files (`id_rsa`, `id_ecdsa`, `id_ed25519`, `id_dsa` in `~/.ssh`), then every key in ssh-agent. |

### Credentials from Secrets

A key, password, or passphrase can come from Dagu's [secret registry](/web-ui/secrets) instead of the DAG file or the Dagu host's disk. Write `{ secret: <ref> }` in place of the value. This works wherever the fields appear: the DAG-level block, `ssh.run`, the SFTP actions, and `bastion`.

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }
  passphrase: { secret: ssh/deploy-passphrase }
  bastion:
    user: jump
    host: bastion.example.com
    password: { secret: ssh/bastion-password }
```

- The ref is looked up in the DAG's workspace, then in **Global**, as [`secrets[].ref`](/writing-workflows/secrets#registry-refs) is. It is taken literally; `${...}` inside it is not expanded.
- Refs resolve when the run starts. A ref that does not resolve fails the run before any step starts.
- Resolved values are [masked](/writing-workflows/secrets#masking) in logs and are not exported as environment variables.
- On a [distributed worker](/server-admin/distributed/workers/shared-nothing), the coordinator resolves the refs.

### Storing a Private Key

In the UI, create the secret with **Multi-line or file**, then paste the key or choose the key file, so the key keeps its line breaks. See [Create A Secret](/web-ui/secrets#create-a-secret).

A key that lost its line breaks fails with `the value is not a private key`. The error names the ref and never shows the value.

### Keys in ssh-agent

Keys held by ssh-agent work, including hardware keys such as a YubiKey and password manager agents such as 1Password and Secretive. There are three ways to use them:

- **Set neither `key` nor `password`.** The step tries the default identity files, then every key in the agent.
- **Set `key` to the public key file.** Only that key is offered, and the agent signs with it. Use this when the agent holds many keys, since an OpenSSH server disconnects after 6 failed attempts by default.
- **Set `key` to an encrypted private key, without `passphrase`.** If the agent holds the key, the agent signs and the file is never decrypted. This needs the OpenSSH key format, which `ssh-keygen` writes by default. For an older PEM key, use its `.pub` file.

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: ~/.ssh/deploy.pub   # the agent holds the private key
```

The agent is the one that `SSH_AUTH_SOCK` names in Dagu's environment:

- Started from a shell where `ssh-add -l` lists your keys, Dagu uses that agent.
- Started by systemd or another service manager, Dagu has no agent unless the service sets `SSH_AUTH_SOCK`. Storing the key as a secret avoids this.
- `IdentityAgent` in `~/.ssh/config` is not read. For 1Password or Secretive, set `SSH_AUTH_SOCK` to the agent's socket.
- On Windows without `SSH_AUTH_SOCK`, Dagu uses the OpenSSH Authentication Agent service.
- A run on a [distributed worker](/server-admin/distributed/workers/shared-nothing) uses that worker's agent.

The agent is never forwarded to the remote host.

## Host Keys

Host key checking is on by default and protects your credentials from a man-in-the-middle. Add hosts as shown in [Before the First Run](#before-the-first-run). `strict_host_key: false` turns the check off; use it only for test hosts. Hosts from a [node inventory](/writing-workflows/node-inventory#host-keys) are checked against the inventory instead.

## Configuration

Fields under `with` for `ssh.run`. The DAG-level `ssh` block takes the same fields except `command`, `ip`, and `shell_args`.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `command` | Yes | | A command, a multi-line script, or a list of commands. |
| `host` | Yes | | Host name or IP address. `ip` is an alias. |
| `user` | Yes | | Remote user. |
| `port` | No | `22` | SSH port. |
| `key` | No | Default identity files, then ssh-agent | Private or public key file path, `{ file: <path> }`, or `{ secret: <ref> }`. |
| `password` | No | | A string or `{ secret: <ref> }`. Used only when `key` is not set. |
| `passphrase` | No | | Passphrase of an encrypted key. A string or `{ secret: <ref> }`. |
| `strict_host_key` | No | `true` | Check the host key against the known hosts file. |
| `known_host_file` | No | `~/.ssh/known_hosts` | Known hosts file. |
| `shell` | No | `/bin/sh` | Remote shell and flags, such as `"/bin/bash -e"`. The DAG-level block also takes a list. |
| `shell_args` | No | | Extra arguments after those in `shell`. |
| `timeout` | No | `30s` | Time allowed to open the TCP connection. Authentication and the command fall under the step's `timeout_sec`. |
| `bastion` | No | | Jump host. |

`bastion` takes the same connection and credential fields as the target. `user` and `host` are required; `port` and the credentials are optional.

## Errors

`dagu validate` does not connect to the host or read the key file, so these errors appear only when the step runs. The step error contains one of these messages.

### Host Key Errors

#### `knownhosts: key is unknown`

The host or its bastion is not in the known hosts file. Add it as shown in [Before the First Run](#before-the-first-run).

#### `knownhosts: key mismatch`

The host presents a different key than the one on file. It was rebuilt, its key was rotated, or another machine is answering for it. Confirm the new key with the host's owner, remove the old entry with `ssh-keygen -R <host>`, and scan the host again.

#### `host key verification: open <file>: no such file or directory`

The known hosts file does not exist. Create it with `ssh-keyscan`, or set `known_host_file`.

### Authentication Errors

#### `no SSH key to offer`

No key or password is set, no default identity file is usable, and the agent holds no key. The rest of the message gives each reason, such as `SSH_AUTH_SOCK is not set`. Set `key` or `password`, or add a key with `ssh-add`.

#### `the key is encrypted and no passphrase is set`

The key is encrypted, with no passphrase set and no agent holding it. The message names the file or the secret. Set `passphrase`, or add the key with `ssh-add`. For a PEM key, also set `key` to its `.pub` file.

#### `ssh-agent at <socket> does not hold the key SHA256:…`

The agent is running but does not hold the key. Add it with `ssh-add`. `ssh-add -l` lists the keys the agent holds.

#### `ssh-agent at <socket> did not answer`

The agent waited for a person, such as a 1Password approval or a YubiKey touch, until the step's `timeout_sec` or a stop. Approve the request. For unattended runs, use a key that needs no approval.

#### `Too many authentication failures`

The server disconnected after rejecting the keys offered before the right one. This happens when `key` is not set and the agent holds many keys. Set `key` to the `.pub` file of the right key.

#### `a public key needs ssh-agent`

`key` is a public key file, but `SSH_AUTH_SOCK` is not set. Start Dagu with `SSH_AUTH_SOCK` naming a running agent.
