---
description: Run commands and scripts on remote hosts over SSH with ssh.run or a DAG-level ssh block, with keys from the secret registry, ssh-agent, bastion hosts, host key verification, output capture, and troubleshooting.
---

# Remote commands over SSH (`ssh.run`)

`action: ssh.run` runs a command or script on another machine over SSH. Dagu connects as the user you name, verifies the host's key, sends the script to the remote shell, and streams its output into the step's log. A DAG-level `ssh` block does the same for every `run:` step of the DAG.

Use it for work on servers that Dagu does not run on: deploy a release, restart a service, back up a database, or check disk space across a fleet.

```mermaid
flowchart LR
  R[("Secret registry")] -->|"private key"| S["ssh.run step"]
  S -->|"script over SSH,<br/>host key verified"| H["Remote host<br/>/bin/sh"]
  H -->|"stdout, stderr,<br/>exit status"| L["Step log<br/>and output:"]
```

The script runs as the remote user, with that user's permissions and environment. Nothing is installed on the remote host.

## Quick Start

1. **Store the private key.** Open **Profiles & Secrets**, select **Secret refs**, and create `ssh/deploy-key` with **Multi-line or file**, so the key keeps its line breaks.
2. **Trust the host.** On the Dagu host, as the account that runs Dagu, add the host's key:

   ```bash
   ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts
   ```

   A Linux package runs Dagu as the `dagu` account; see [Host Keys](#host-keys).
3. **Add the step.** On a workflow page, select the **+** under a step, search for `ssh`, and pick **SSH run**. In its **YAML** tab, set the connection and the command.
4. **Run it.** Save with `Ctrl`/`Cmd`+`S` and select **Start**. When the run ends, double-click the step: **Log** shows the remote output.

The same step in YAML, with the key in each of its three places:

::: code-group

```yaml [Secret registry]
steps:
  - id: disk_usage
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command: df -h /var/lib/postgresql
```

```yaml [Key file]
steps:
  - id: disk_usage
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: /etc/dagu/ssh/deploy_ed25519
      command: df -h /var/lib/postgresql
```

```yaml [ssh-agent]
steps:
  - id: disk_usage
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: ~/.ssh/deploy_ed25519.pub   # the agent holds the private key
      command: df -h /var/lib/postgresql
```

:::

When the step runs, Dagu:

1. connects and verifies the host key against the known hosts file,
2. authenticates with the key,
3. sends the command to the remote `/bin/sh` as one script with `set -e`, so the first failing command stops it,
4. streams the remote stdout and stderr into the step's logs.

The step fails when the remote exit status is not zero. Commands start in the remote user's home directory; to start elsewhere, set an absolute `working_dir` on the step.

## Run Every Step on One Host

A DAG-level `ssh` block defines the connection once, and every `run:` step runs on that host. This DAG deploys a release and checks that the service came back:

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }

params:
  - name: RELEASE
    type: string
    pattern: "^v[0-9]+\\.[0-9]+\\.[0-9]+$"
    default: v1.4.2

steps:
  - id: checkout
    run: |
      cd /srv/myapp
      git fetch --tags
      git checkout "$RELEASE"

  - id: restart
    depends: checkout
    run: sudo -n systemctl restart myapp

  - id: health_check
    depends: restart
    run: |
      curl -fsS --retry 5 --retry-connrefused \
        http://localhost:8080/health
```

- `$RELEASE` is written into the script before it is sent, and `pattern` keeps the value to a version tag. See [Use Workflow Values](#variables).
- Each step is a separate SSH session, so the `cd` in `checkout` does not carry over to `restart`.
- `sudo -n` fails at once instead of waiting for a password that no one can type. Give the `deploy` user a passwordless sudo rule for this one command; see [Security](#security).

Which steps run remotely:

| Step | Runs on |
| --- | --- |
| A `run:` step | The remote host |
| An `ssh.run` step that sets only `command` | The remote host, with the DAG-level connection |
| An `ssh.run` step that sets any other field under `with` | Its own connection; it inherits nothing from the block, not even `known_host_file` |
| A step with another action, such as `http.request` | The Dagu host |
| A `handler_on` step written with `run:` | The remote host |

A DAG-level `container` block takes precedence over `ssh`.

## Run Several Commands

A list in `command` runs as one script in one session:

```yaml
steps:
  - id: prune_logs
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command:
        - cd /var/log/myapp
        - find . -name '*.log' -mtime +14 -delete
        - df -h .
```

The `cd` carries over to the commands after it, and the first command that fails stops the rest. A multi-line string under `command: |` behaves the same way.

## Use Workflow Values {#variables}

Before the script is sent, Dagu writes in the values of names the DAG defines: `env:` variables and parameters, as `$NAME`, `${NAME}`, `${env.NAME}`, or `${params.NAME}`, as well as secrets and step outputs. Every other `$VARIABLE`, such as `$HOME` or `$PATH`, is left for the remote shell, which expands it in the remote user's environment.

```yaml
env:
  - APP_DIR: /srv/myapp

steps:
  - id: archive_logs
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command: |
        cd "$APP_DIR/logs"
        for FILE in *.log; do gzip "$FILE"; done
        echo "archived on $(hostname) as $USER"
```

::: warning Values become code
Values are written into the script as text, without shell quoting, and the remote shell runs them as code. A parameter set when a run starts can run commands on the host. Restrict such parameters with `pattern` or `enum`; see [Parameters](/writing-workflows/parameters).
:::

- **Nothing is exported.** The remote shell receives no environment variables from the DAG. To give one to a remote program, export it in the script: `export APP_DIR="$APP_DIR"`.
- **Defined names are replaced everywhere**, including in variables the script sets. If the DAG defined `FILE`, the loop above would break. Do not reuse a DAG name for a remote shell variable.
- **Dagu's own environment is not used.** To send a variable from the Dagu host, import it in `env:`, as in `LOCAL_USER: ${USER}`, and write `$LOCAL_USER`.

::: details Quoting and escaping

| Written in the script | Without `shell` | With `shell` set |
| --- | --- | --- |
| `$NAME`, where the DAG defines `NAME` | The DAG's value | The DAG's value |
| `$NAME`, where the DAG does not define `NAME` | The remote variable | The remote variable |
| `\$NAME` | The remote variable | The literal text `$NAME` |
| `'$NAME'` | The literal text `$NAME` | The literal text `$NAME` |

:::

## Choose a Shell

The script runs in the remote `/bin/sh`. To use Bash, for example for `pipefail`, set `shell`:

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

The script is wrapped in a shell function before it is sent, so the shell must accept POSIX shell syntax, as `sh`, `bash`, `dash`, `ksh`, and `zsh` do. `shell` in the connection, under a step's `with` or in the DAG-level block, wins over the step's own `shell` field. The DAG's top-level `shell` does not apply to remote steps.

## Run on Several Hosts

`foreach` runs the same command on each host in a list:

```yaml
steps:
  - id: disk_usage
    foreach:
      items:
        - web-1.example.com
        - web-2.example.com
        - web-3.example.com
      as: host
      max_concurrent: 3
      steps:
        - id: df
          action: ssh.run
          with:
            user: deploy
            host: ${foreach.host}
            key: { secret: ssh/deploy-key }
            command: df -h /
```

Each host gets its own connection. To keep hosts in one place and select them by label, use a [node inventory](/writing-workflows/node-inventory) with [`nodes`](/writing-workflows/node-targeting) instead.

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
    T-->>D: stdout, stderr, exit status
```

```yaml
steps:
  - id: db_size
    action: ssh.run
    with:
      user: deploy
      host: db.internal
      key: { secret: ssh/deploy-key }
      bastion:
        user: jump
        host: bastion.example.com
        key: { secret: ssh/bastion-key }
      command: du -sh /var/lib/postgresql
```

- The bastion has its own user and credentials, set the same way as the target's.
- The bastion must allow TCP forwarding to the target.
- Both host keys are verified against the same known hosts file. Since the Dagu host usually cannot reach the target directly, scan the target from the bastion; see [Host Keys](#host-keys).
- One bastion is supported; chains of jump hosts are not.

## Capture Output {#output}

The remote stdout and stderr go to the step's stdout and stderr logs, as for a local command. To pass a value to later steps, print it and capture stdout with `output:`:

```yaml
steps:
  - id: current_release
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command: cat /srv/myapp/RELEASE
    output: CURRENT_RELEASE

  - id: report
    depends: current_release
    run: echo "app.example.com runs $CURRENT_RELEASE"
```

`output:` holds the whole stdout with surrounding whitespace trimmed, so print only the value. [Named outputs](/writing-workflows/outputs) are not available: `DAGU_OUTPUT_FILE` names a file on the Dagu host, which the remote command cannot write.

## Authentication

| Method | Set | Use it when |
| --- | --- | --- |
| Key in the secret registry | `key: { secret: <ref> }` | Dagu runs as a service. The recommended default. |
| Key file | `key: <path>` | The key is already provisioned on the Dagu host. |
| ssh-agent | `key: <path>.pub`, or no `key` | Dagu runs on a workstation, or the key is on a hardware token. |
| Password | `password: { secret: <ref> }` | The server does not accept keys. |

The target and the bastion each use the first of `key` and `password` that is set. With neither, the step tries the default identity files (`id_rsa`, `id_ecdsa`, `id_ed25519`, `id_dsa` in `~/.ssh`), then every key in ssh-agent. An encrypted key is unlocked with `passphrase`. `password` uses the SSH password method only; keyboard-interactive, which many PAM and MFA setups require, is not offered.

### Credentials from Secrets

Write `{ secret: <ref> }` in place of a key, password, or passphrase to read it from Dagu's [secret registry](/web-ui/secrets). The DAG file then holds only the ref, and the registry stores the value encrypted. This works in `ssh.run`, the DAG-level block, the SFTP actions, and `bastion`:

```yaml
key: { secret: ssh/deploy-key }
passphrase: { secret: ssh/deploy-key-passphrase }
```

- The ref is looked up in the DAG's workspace, then in **Global**, as [`secrets[].ref`](/writing-workflows/secrets#registry-refs) is. It is taken literally; `${...}` inside it is not expanded.
- Refs resolve when the run starts. A ref that does not resolve fails the run before any step starts.
- Resolved values are [masked](/writing-workflows/secrets#masking) in logs and are not exported as environment variables.
- On a [distributed worker](/server-admin/distributed/workers/shared-nothing), the coordinator resolves the refs.

### Storing a Private Key

In **Profiles & Secrets**, create the secret with **Multi-line or file**, then paste the key or choose the key file, so the key keeps its line breaks. See [Create A Secret](/web-ui/secrets#create-a-secret). A key that lost its line breaks fails with `the value is not a private key`. The error names the ref and never shows the value.

### Keys in ssh-agent

ssh-agent suits Dagu on a workstation or Dagu Desktop, including keys on a hardware token such as a YubiKey and keys in 1Password or Secretive. A service has no agent unless its environment sets `SSH_AUTH_SOCK`.

| Set | Effect |
| --- | --- |
| Neither `key` nor `password` | The default identity files, then every key in the agent. |
| `key` to a public key file | Only that key is offered, and the agent signs. Use this when the agent holds many keys: an OpenSSH server disconnects after 6 failed attempts by default. |
| `key` to an encrypted private key, without `passphrase` | If the agent holds the key, the agent signs and the file is never decrypted. Needs the OpenSSH key format, the `ssh-keygen` default; for an older PEM key, use its `.pub` file. |

The agent is never forwarded to the remote host.

::: details Which agent is used
The agent is the one that `SSH_AUTH_SOCK` names in Dagu's environment.

- Started from a shell where `ssh-add -l` lists your keys, Dagu uses that agent.
- Started by systemd or another service manager, Dagu has no agent unless the service sets `SSH_AUTH_SOCK`.
- `IdentityAgent` in `~/.ssh/config` is not read. For 1Password or Secretive, set `SSH_AUTH_SOCK` to the agent's socket.
- On Windows without `SSH_AUTH_SOCK`, Dagu uses the OpenSSH Authentication Agent service.
- A run on a [distributed worker](/server-admin/distributed/workers/shared-nothing) uses that worker's agent.
:::

## Host Keys

Host key verification is on by default. It stops a server that impersonates the host from receiving the step's credentials and commands. Before the first run, add each host to the known hosts file of the account that runs Dagu:

| Dagu runs | Add the host with |
| --- | --- |
| From your shell, or as Dagu Desktop | `ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts` |
| From the Linux package, as `dagu` | `sudo -u dagu -H sh -c 'mkdir -p ~/.ssh && ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts'` |
| In the Docker image | The image's home directory is not on the data volume. Write the file under `/var/lib/dagu` and set `known_host_file` to it. |
| On distributed workers | Each worker reads its own file. Add the host on every worker. |

- For a port other than 22, add `-p <port>` to `ssh-keyscan`.
- For a host behind a bastion, add the bastion, then scan the target from the bastion:

  ```bash
  ssh-keyscan -H bastion.example.com >> ~/.ssh/known_hosts
  ssh jump@bastion.example.com \
    ssh-keyscan -H db.internal >> ~/.ssh/known_hosts
  ```

- Use `ssh-keyscan` rather than connecting once with `ssh`. `ssh` records only one key type, which can cause `knownhosts: key mismatch`; `ssh-keyscan` records them all.
- `ssh-keyscan` records whatever key the server presents. On a network you do not trust, confirm the fingerprint with the host's owner.

Hosts from a [node inventory](/writing-workflows/node-inventory#host-keys) are verified against the inventory instead of the known hosts file.

::: warning
`strict_host_key: false` accepts any host key, so a machine that intercepts the connection can capture a password and everything the step sends. Use it only for disposable test hosts.
:::

## Security

- Run commands as a dedicated, non-root remote account for each environment.
- Keep keys and passwords in the secret registry, not as literal strings in the DAG.
- Restrict parameters that reach the script with `pattern` or `enum`; see [Use Workflow Values](#variables).
- Allow `sudo` for exact commands only:

  ```text
  deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart myapp
  ```

- Limit what the key can do in `authorized_keys`. `ssh.run` needs no terminal and no forwarding on the target, so `restrict` does not affect it. On a bastion, allow only the tunnel to the target:

  ```text
  # target: ~deploy/.ssh/authorized_keys
  from="203.0.113.10",restrict ssh-ed25519 AAAA... dagu

  # bastion: ~jump/.ssh/authorized_keys
  restrict,port-forwarding,permitopen="db.internal:22" ssh-ed25519 AAAA... dagu
  ```

## Troubleshooting

### The Step Fails Before the Command Runs

The step error contains one of these messages.

#### `knownhosts: key is unknown`

The host or its bastion is not in the known hosts file of the account that runs Dagu. Add it as shown in [Host Keys](#host-keys).

#### `knownhosts: key mismatch`

The file has an entry for the host, but not for the key it presented:

- The file holds only another key type for the host, such as the single line `ssh` writes. Add every type with `ssh-keyscan -H <host>`.
- The host's key changed: it was rebuilt, its key was rotated, or another machine is answering for it. Confirm the fingerprint with the host's owner, remove the old entry with `ssh-keygen -R <host>`, and scan again.

#### `host key verification: open <file>: no such file or directory`

The known hosts file does not exist. Create it with `ssh-keyscan`, or set `known_host_file`.

#### `unable to authenticate`

The server rejected every method offered. The `user` is wrong, the key is not in that user's `authorized_keys`, or `password` is set where the server accepts only keys.

#### `no SSH key to offer`

No key or password is set, no default identity file is usable, and the agent holds no key. The rest of the message gives each reason, such as `SSH_AUTH_SOCK is not set`. Set `key` or `password`, or add a key with `ssh-add`.

#### `the key is encrypted and no passphrase is set`

The key is encrypted, with no passphrase set and no agent holding it. The message names the file or the secret. Set `passphrase`, or add the key with `ssh-add`. For a PEM key, also set `key` to its `.pub` file.

#### `ssh-agent at <socket> does not hold the key SHA256:…`

The agent is running but does not hold the key. Add it with `ssh-add`; `ssh-add -l` lists the keys the agent holds.

#### `Too many authentication failures`

The server disconnected after rejecting the keys offered before the right one. This happens when `key` is not set and the agent holds many keys. Set `key` to the `.pub` file of the right key.

#### `a public key needs ssh-agent`

`key` is a public key file, but `SSH_AUTH_SOCK` is not set. Start Dagu with `SSH_AUTH_SOCK` naming a running agent.

#### `connection refused` or `i/o timeout`

Nothing listens on the port, or a firewall drops the connection. Check `host`, `port`, and that `sshd` runs. A message that starts with `failed to connect to bastion host` points at the bastion instead.

#### `administratively prohibited`

The bastion refused to open the tunnel: `AllowTcpForwarding` is off, or a `permitopen` rule excludes the target.

#### `handshake failed: EOF`

The server closed the connection before authentication, often because of its `MaxStartups` limit or an intrusion-prevention ban such as fail2ban. Lower `max_concurrent` for steps that share a host or a bastion.

### The Command Fails

The step error ends with `Process exited with status <N>`, and the command's own message is in the step's stderr log.

- **A command that works in your terminal fails.** The remote shell is non-interactive, so `PATH` and other variables can differ from a login. Use absolute paths for programs outside the system directories.
- **`sudo: a password is required`.** No terminal is allocated and standard input is empty, so nothing can answer a prompt. Use `sudo -n` with a passwordless rule.
- **The script stops early.** It runs with `set -e`: the first command that fails stops it. Add `|| true` to a command whose failure is expected.

### The Step Hangs

- **An agent waits for approval.** The error, once the step ends, contains `ssh-agent at <socket> did not answer`. An agent that asks a person to approve each use, such as 1Password, or a hardware key that waits for a touch, waits until someone answers. For unattended runs, use a key that needs no approval.
- **The server accepted the connection but stalled.** The `timeout` field bounds only opening the TCP connection. Set `timeout_sec` on every SSH step, so a stalled handshake or command ends.
- **A quiet command was cut off by the network.** No keepalives are sent, so a firewall or NAT can drop a connection that carries no output for a long time. Print progress, or set `ClientAliveInterval` on the server.

### The Remote Process Keeps Running After a Stop

A stop or `timeout_sec` closes the connection but sends no signal to the remote process. A command that keeps printing ends at its next write; a quiet one, such as a database dump to a file, keeps running on the host. With `retry_policy`, a retry can then start while the earlier attempt still runs. Bound the command and guard it with a lock on the host:

```bash
flock -n /var/lock/app-dump.lock timeout 30m pg_dump -f /backup/app.sql app
```

## Reference

### Fields {#configuration}

Fields under `with` for `ssh.run`. The DAG-level `ssh` block takes the same fields except `command`, `ip`, and `shell_args`.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `command` | Yes | | A command, a multi-line script, or a list of commands run as one script. |
| `host` | Yes | | Host name or IP address. `ip` is an alias. |
| `user` | Yes | | Remote user. |
| `port` | No | `22` | SSH port. |
| `key` | No | Default identity files, then ssh-agent | Path to a private key, or to the public key of a key in ssh-agent. Also `{ file: <path> }` or `{ secret: <ref> }`. In `ssh.run`, a relative path resolves against the step's `working_dir`. |
| `password` | No | | String or `{ secret: <ref> }`. Used only when `key` is not set. |
| `passphrase` | No | | Passphrase of an encrypted key. String or `{ secret: <ref> }`. |
| `strict_host_key` | No | `true` | Verify the host key. See [Host Keys](#host-keys). |
| `known_host_file` | No | `~/.ssh/known_hosts` | Known hosts file. In `ssh.run`, a relative path resolves against the step's `working_dir`. |
| `shell` | No | `/bin/sh` | Remote shell with flags, as a string such as `"/bin/bash -o pipefail"`. The DAG-level block also takes a list. |
| `shell_args` | No | | List of arguments added after `shell`. |
| `timeout` | No | `30s` | Time allowed to open the TCP connection to the host, or to the bastion when `bastion` is set, as a duration such as `1m`. The handshake, authentication, the tunnel, and the command are bounded only by the step's `timeout_sec`. |
| `bastion` | No | | Jump host. Takes `user` and `host`, which are required, and `port`, `key`, `password`, and `passphrase`, with the same defaults. |

### Limits

- `dagu validate` does not connect to the host or read the key file.
- Each step opens its own connection and authenticates. Nothing is shared across steps.
- No terminal is allocated, standard input is empty, and no keepalives are sent.
- `~/.ssh/config` is not read: host aliases, `ProxyJump`, `IdentityFile`, and `IdentityAgent` there have no effect.
- The remote host needs a POSIX shell. A Windows host whose OpenSSH server uses cmd or PowerShell cannot run the script.
- One bastion per connection.

## Related

- [SFTP](/step-types/sftp): copy files over the same connection settings.
- [Node Targeting](/writing-workflows/node-targeting) and [Node Inventory](/writing-workflows/node-inventory): run a step on every host with a label.
- [Secrets](/writing-workflows/secrets): the registry that holds keys and passwords.
- [Parameters](/writing-workflows/parameters): `pattern` and `enum` for values that reach a script.
