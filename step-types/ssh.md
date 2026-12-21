---
description: Run commands on a remote host over SSH with ssh.run or a DAG-level ssh block, signing in with key files, secrets, or ssh-agent, through bastion hosts, with host key checks.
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

Dagu connects, checks the host key against `~/.ssh/known_hosts`, and sends the command to the remote `/bin/sh` as one script on standard input. The script runs with `set -e`, so the first command that fails stops it. The remote stdout and stderr stream into the step log, and a non-zero remote exit status fails the step. Commands start in the remote user's home directory; set an absolute `working_dir` on the step to start elsewhere.

### Before the First Run

- **Add the host key.** Dagu refuses a host that is not in the known hosts file of the user that runs Dagu. Add the host, and its bastion if it has one:

  ```bash
  ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts
  ```

  For a port other than 22, add `-p <port>`. A host behind a bastion is usually unreachable from the Dagu host, so scan it from the bastion:

  ```bash
  ssh jump@bastion.example.com ssh-keyscan -H db-1.internal >> ~/.ssh/known_hosts
  ```

- **Store the private key.** The example reads the key from the secret `ssh/deploy-key`, which must keep the key's line breaks. See [Storing a Private Key](#storing-a-private-key). A path to a key file on the Dagu host also works.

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
- The first failing command stops the rest and fails the step.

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

- Dagu does not expand variables of its own environment, so `$HOME` above is the remote user's home. To send a value from the Dagu host, import it in `env:` first, such as `- LOCAL_HOME: ${HOME}`, and read `${env.LOCAL_HOME}`. The same applies to `with` fields such as `key`.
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

Both host keys are checked against the same known hosts file. The bastion signs in the same way as the target, with its own fields. See [Sign In](#sign-in).

## Sign In

Each hop, the target and its bastion, signs in with the first of these that is set:

| Set on the hop | What Dagu offers the server |
| --- | --- |
| `key` | That key only, unlocked with `passphrase` if it is encrypted |
| `password` | The password |
| Neither | The default key files `~/.ssh/id_rsa`, `id_ecdsa`, `id_ed25519`, and `id_dsa`, unlocked with `passphrase` if encrypted, then every key in ssh-agent |

`key` is a key file path or a secret. To keep the key off the Dagu host, store it as a secret. See [Credentials from Secrets](#credentials-from-secrets).

### Credentials from Secrets

`key`, `password`, and `passphrase` can read their values from Dagu's [secret registry](/web-ui/secrets) with `{ secret: <ref> }`, so the private key lives neither on the Dagu host nor in the DAG file. This works in DAG-level `ssh`, under `with` for `ssh.run`, `sftp.upload`, and `sftp.download`, and in each `bastion`:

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

`<ref>` names a Dagu-managed secret, such as `ssh/deploy-key`. It resolves in the DAG's workspace first and then in **Global**, as [`secrets[].ref`](/writing-workflows/secrets#registry-refs) does. The ref is literal: Dagu does not resolve `${...}` inside it. See [Secret Resolution](#secret-resolution) for when refs resolve and how values are masked.

### Storing a Private Key

A private key must keep its line breaks. In the UI, select **Multi-line or file** when you create or rotate the secret, then paste the key or choose the key file. See [Create A Secret](/web-ui/secrets#create-a-secret).

When a key read from a secret does not parse, the error names the ref and never includes the value. A key that lost its line breaks is reported as not a private key.

### Keys in ssh-agent

Dagu can sign in with a key that ssh-agent holds: a key added with `ssh-add`, a hardware key such as a YubiKey, or a key in a password manager's agent, such as 1Password or Secretive. There are three ways:

- **Leave out `key` and `password`.** Dagu offers the default key files first, then every key the agent holds.
- **Point `key` at a public key file.** Dagu offers only that key, and the agent signs with it. Use this when the agent holds many keys: an SSH server ends the sign-in after a few rejected keys (OpenSSH allows 6 attempts by default).
- **Point `key` at an encrypted private key, and leave out `passphrase`.** If the agent holds that key, the agent signs, and Dagu never decrypts the file. This needs a key in OpenSSH format, which `ssh-keygen` writes by default. For an older PEM key, point `key` at its `.pub` file instead.

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: ~/.ssh/deploy.pub   # ssh-agent holds the private key
```

Dagu uses the agent that `SSH_AUTH_SOCK` names in its own environment:

- When you start Dagu from a terminal where `ssh-add -l` lists your keys, Dagu uses that agent.
- A service manager such as systemd starts Dagu without `SSH_AUTH_SOCK`. Set the variable in the service's environment, or store the key as a secret instead.
- A run on a [distributed worker](/server-admin/distributed/workers/shared-nothing) uses the agent of that worker.
- On Windows, Dagu uses the OpenSSH Authentication Agent service when `SSH_AUTH_SOCK` is not set.
- Dagu does not read `IdentityAgent` from `~/.ssh/config`. If your agent is set up there, as the 1Password and Secretive guides do, set `SSH_AUTH_SOCK` to the agent's socket when you start Dagu.

Dagu asks the agent for its keys each time it connects, so a key added with `ssh-add` while a run is in progress is used from the next connection. Dagu never forwards the agent to the remote host. Commands in a `run:` step also receive `SSH_AUTH_SOCK`, so `ssh` and `git` there use the same agent.

## Host Keys

`strict_host_key` is `true` by default: Dagu refuses a host whose key is not in `known_host_file` (`~/.ssh/known_hosts`), which stops a man-in-the-middle from receiving your credentials. Add a host's key with `ssh-keyscan` before the first run, as shown in [Before the First Run](#before-the-first-run).

`strict_host_key: false` accepts any host key. Use it only against a test host. Hosts in a [node inventory](/writing-workflows/node-inventory#host-keys) check their keys against the inventory instead.

## Configuration

`ssh.run` takes these `with` fields. DAG-level `ssh` takes the same fields except `command`, `ip`, and `shell_args`, and its `shell` also accepts a list.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `command` | Yes | | Command, multi-line script, or list of commands to run in one session. |
| `host` | Yes | | Host name or IP address. |
| `ip` | No | | Alias for `host`. |
| `user` | Yes | | SSH user. |
| `port` | No | `22` | SSH port. |
| `key` | No | Default keys, then ssh-agent | Key: a path, `{ file: <path> }`, or `{ secret: <ref> }`. A file holds a private key, or the public key of a key in [ssh-agent](#keys-in-ssh-agent). See [Sign In](#sign-in). |
| `password` | No | | Password: a string or `{ secret: <ref> }`. Used only when no `key` is set. |
| `passphrase` | No | | Passphrase of an encrypted key: a string or `{ secret: <ref> }`. |
| `strict_host_key` | No | `true` | Check the host key against `known_host_file`. |
| `known_host_file` | No | `~/.ssh/known_hosts` | Known hosts file. |
| `shell` | No | `/bin/sh` | Remote shell with flags, as a string such as `"/bin/bash -e"`. |
| `shell_args` | No | | Extra shell arguments, after those in `shell`. |
| `timeout` | No | `30s` | Time to open the TCP connection, such as `1m`. Signing in is not included. |
| `bastion` | No | | Jump host. See below. |

`bastion` takes `host` and `user`, both required, and `port`, `key`, `password`, and `passphrase`, with the same forms and defaults as the target's fields.

## Errors and Limits

- Missing `command` fails validation. `dagu validate` does not contact the host or need the key file to exist.
- `timeout` bounds only opening the TCP connection. The step's `timeout_sec` covers the rest, including signing in and the remote command. On a timeout or a stop, Dagu closes the SSH connection so the step ends promptly.

### Host Key Errors

When a host key check fails, the step error contains one of these messages:

| Error contains | Cause | Fix |
| --- | --- | --- |
| `knownhosts: key is unknown` | The host, or its bastion, is not in the known hosts file. | Add it with `ssh-keyscan`. See [Before the First Run](#before-the-first-run). |
| `knownhosts: key mismatch` | The host presents a key other than the one in the known hosts file. The host was rebuilt or its key rotated, or another machine is answering in its place. | Confirm the new key with the host's owner, remove the old one with `ssh-keygen -R <host>`, then add the new one with `ssh-keyscan`. |
| `host key verification: open <file>: no such file or directory` | The known hosts file does not exist. | Create it with `ssh-keyscan`, or set `known_host_file`. |

### Sign-In Errors

When a hop cannot sign in, the step error contains one of these messages:

| Error contains | Cause | Fix |
| --- | --- | --- |
| `no SSH key to offer` | The hop sets no `key` or `password`, no default key file can be used, and ssh-agent has no key. The rest of the message names each cause, such as `SSH_AUTH_SOCK is not set`. | Set `key` or `password`, or add a key to the agent with `ssh-add`. |
| `the key is encrypted and no passphrase is set` | `key`, or a default key file, is encrypted, and Dagu has neither a passphrase nor an agent that holds the key. The message names the file or the secret. | Set `passphrase`, or add the key with `ssh-add`. For a PEM key, also point `key` at its `.pub` file. |
| `ssh-agent at <socket> does not hold the key SHA256:…` | The agent is reachable but does not hold the key that `key` names, or an encrypted default key file that the server accepts. | Add the key with `ssh-add`. `ssh-add -l` lists the keys the agent holds. |
| `ssh-agent at <socket> did not answer` | The agent did not answer before the step's `timeout_sec`, a stop, or the end of a node test. The SSH `timeout` does not apply. An agent that asks a person to approve each use, such as 1Password or Secretive, or a hardware key that waits for a touch, waits until someone answers. | Approve the request. For unattended runs, use a key that needs no approval. |
| `Too many authentication failures` | The server rejected the keys offered before the one it accepts and ended the sign-in. This happens when the hop sets no `key` and the agent holds many keys. | Point `key` at the `.pub` file of the key the server accepts. |
| `a public key needs ssh-agent` | `key` is a public key file, and `SSH_AUTH_SOCK` is not set. | Start Dagu where `SSH_AUTH_SOCK` names a running agent. |

## Secret Resolution

- Each ref that a sign-in method uses resolves once when the run starts, together with `secrets:`. A ref no method uses, such as a password next to a key, is not resolved.
- A ref that fails to resolve fails the run before any step starts. The error names the field and the ref.
- Resolved values are [masked](/writing-workflows/secrets#masking) like `secrets:` values. They are not exported as environment variables, so step processes cannot read them.
- On a [distributed worker](/server-admin/distributed/workers/shared-nothing), the coordinator resolves the refs. It answers only refs that the DAG declares in `secrets:` or uses for SSH.
- `dagu validate` rejects a credential object with an unknown field, with both `secret` and `file`, or with an invalid `secret`. The error names the field, such as `steps.deploy.with.key.secret`.
- A credential set in a DAG's `ssh` or a workspace `base.yaml` replaces the one inherited from a base config. See [SSH Configuration](/server-admin/base-config#ssh-configuration).
