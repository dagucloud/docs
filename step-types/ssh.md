---
description: Run commands on remote hosts over SSH with ssh.run or a DAG-level ssh block, using keys from the secret registry, ssh-agent, or a bastion host.
---

# SSH (`ssh.run`)

`ssh.run` runs a command on a remote host over SSH and streams its output into the step's log. Nothing is installed on the host.

```mermaid
flowchart LR
  S["ssh.run step"] -->|"key from secrets,<br/>host key verified"| H["Remote host"]
  H -->|"output,<br/>exit status"| L["Step log"]
```

## Quick Start

1. **Store the private key.** In **Profiles & Secrets**, select **Secret refs**, create `ssh/deploy-key`, and choose **Multi-line or file** so the key keeps its line breaks.
2. **Trust the host.** As the account that runs Dagu:

   ```bash
   ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts
   ```

3. **Add the step.** Select the **+** under a step, search for `ssh`, pick **SSH run**, and set the connection in its **YAML** tab.

   ![The Add a step panel with ssh typed in the search box and SSH run selected. A new SSH run step appears under the disk_usage step, and the panel shows the step it adds: action ssh.run, with command echo "TODO".](/ssh-add-step.png)
4. **Run it.** Select **Start**, then double-click the step. **Log** shows the remote output.

```yaml
steps:
  - id: disk_usage
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command: df -h /
```

The command runs in the remote user's home directory, in `/bin/sh` with `set -e`. A non-zero exit status fails the step.

## Run Several Steps on One Host

Put the connection in a DAG-level `ssh` block, and every `run:` step runs on that host:

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }

steps:
  - id: deploy
    run: |
      cd /srv/myapp
      git pull
      sudo -n systemctl restart myapp

  - id: health_check
    depends: deploy
    run: curl -fsS http://localhost:8080/health
```

Each step is a new session, so a `cd` does not carry over. Steps with another action, such as `http.request`, still run on the Dagu host. `sudo -n` fails instead of waiting for a password that no one can type, so give the user a passwordless rule for the command.

## Connect Through a Bastion

```yaml
steps:
  - id: db_disk
    action: ssh.run
    with:
      user: deploy
      host: db.internal
      key: { secret: ssh/deploy-key }
      bastion:
        user: jump
        host: bastion.example.com
        key: { secret: ssh/bastion-key }
      command: df -h /var/lib/postgresql
```

The bastion must allow TCP forwarding. Both host keys must be known; the Dagu host usually cannot reach the target, so scan it from the bastion:

```bash
ssh-keyscan -H bastion.example.com >> ~/.ssh/known_hosts
ssh jump@bastion.example.com \
  ssh-keyscan -H db.internal >> ~/.ssh/known_hosts
```

## Run on Several Hosts

`foreach` runs the step once for each host:

```yaml
steps:
  - id: disk_usage
    foreach:
      items: [web-1.example.com, web-2.example.com]
      as: host
      steps:
        - id: df
          action: ssh.run
          with:
            user: deploy
            host: ${foreach.host}
            key: { secret: ssh/deploy-key }
            command: df -h /
```

For a fleet, define the hosts once in a [node inventory](/writing-workflows/node-inventory) and select them by label with [`nodes`](/writing-workflows/node-targeting).

## Pass Values In and Out

Names the DAG defines, such as `env:` variables, parameters, secrets, and step outputs, are filled in before the script is sent. Other variables, such as `$HOME`, are expanded on the remote host.

::: warning
A value is written into the script as code. Restrict a parameter that users set at run time with `pattern` or `enum`; see [Parameters](/writing-workflows/parameters).
:::

### Return Values {#return-values}

Write the values that a later step needs to `$DAGU_OUTPUT_FILE`, and declare them under `outputs`:

```yaml
params:
  - APP_DIR: /srv/myapp

steps:
  - id: current_release
    action: ssh.run
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      command: |
        {
          printf 'release='
          cat "$APP_DIR/RELEASE"
        } >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: release

  - id: report
    run: echo "app.example.com runs ${steps.current_release.outputs.release}"
```

The variable names a file in `/tmp` on the remote host that only the remote user can read. Dagu copies it back in a second session on the same connection and removes it.

- Without `outputs`, `$DAGU_OUTPUT_FILE` is not set on the remote host.
- A key or server that forces a command (`command=` in `authorized_keys`, or `ForceCommand`) runs that command in each session, so outputs do not work there. Capture stdout with `output: NAME` instead; see [Capturing Stdout](/writing-workflows/outputs#capturing-stdout).

## Authentication

Use a key from the secret registry. The other choices for `key`:

| `key` | Uses |
| --- | --- |
| `{ secret: ssh/deploy-key }` | A key in the secret registry. Recommended. |
| `/etc/dagu/ssh/deploy_ed25519` | A key file on the Dagu host. |
| `~/.ssh/deploy_ed25519.pub` | The matching key in ssh-agent. |
| Not set | `~/.ssh/id_*`, then every key in ssh-agent. |

For an encrypted key, also set `passphrase`. To sign in with a password instead, set `password: { secret: <ref> }`.

### Credentials from Secrets

`key`, `password`, and `passphrase` accept `{ secret: <ref> }`, in `ssh.run`, the DAG-level block, the SFTP actions, and `bastion`. The DAG holds only the ref, the name of the secret. When the run starts, Dagu looks for it in the DAG's workspace, then in **Global**. The value is masked in logs.

### Storing a Private Key

Create the secret with **Multi-line or file** and paste the key or choose the file. See [Create A Secret](/web-ui/secrets#create-a-secret). A key pasted on one line fails with `the value is not a private key`.

### Keys in ssh-agent

Dagu uses the agent that `SSH_AUTH_SOCK` names in its own environment, so this suits Dagu on a workstation or Dagu Desktop. Point `key` at the public key so only that key is offered. The agent is never forwarded to the remote host.

::: details Agent setup notes
- A service started by systemd has no `SSH_AUTH_SOCK` unless the service sets it.
- `IdentityAgent` in `~/.ssh/config` is not read. For 1Password or Secretive, set `SSH_AUTH_SOCK` to the agent's socket.
- An encrypted private key also works without `passphrase` when the agent holds it. It must be in OpenSSH format, the `ssh-keygen` default.
- On Windows, Dagu uses the OpenSSH Authentication Agent service when `SSH_AUTH_SOCK` is not set.
:::

## Host Keys

Dagu refuses a host whose key is not in the known hosts file of the account that runs Dagu. The Linux package runs Dagu as `dagu`:

```bash
sudo -u dagu -H sh -c 'mkdir -p ~/.ssh &&
  ssh-keyscan -H app.example.com >> ~/.ssh/known_hosts'
```

In Docker, keep the file on the data volume and set `known_host_file` to it. Each distributed worker reads its own file.

::: warning
`strict_host_key: false` accepts any host, so an attacker on the network can receive your password and commands. Use it only for disposable test hosts.
:::

## Connect to a VM over vsock

A virtual machine without a network interface can be reached over vsock, the socket between a Linux host and its guests. Write the host as `vsock/<CID>`, where the CID is the number the hypervisor gives the guest, such as `guest-cid=3` in QEMU:

```yaml
steps:
  - id: guest_disk
    action: ssh.run
    with:
      user: deploy
      host: vsock/3
      key: { secret: ssh/deploy-key }
      command: df -h /
```

- **SSH server**: the guest's SSH server must listen on vsock, at `port` (default `22`).
- **Linux only**: the Dagu host, or the worker that runs the step, must be a Linux host that can reach the guest over vsock. Docker's default seccomp profile blocks vsock, so Dagu in a container needs a profile that allows it.
- **No bastion**: a vsock host cannot be reached through a `bastion`, but it can be the bastion for a TCP host.
- **Host key**: read the public key inside the guest, usually from `/etc/ssh/ssh_host_ed25519_key.pub`, and add it to the known hosts file as `vsock/3`, or `[vsock/3]:2222` for a port other than 22:

  ```text
  vsock/3 ssh-ed25519 AAAA…
  ```

## Troubleshooting

| Error contains | Fix |
| --- | --- |
| `knownhosts: key is unknown` | Add the host. See [Host Keys](#host-keys). |
| `knownhosts: key mismatch` | The host's key changed, or the file holds only another key type. Confirm the key with the host's owner, run `ssh-keygen -R <host>`, and scan again. |
| `unable to authenticate` | Check `user`, and that the key is in that user's `authorized_keys`. |
| `the value is not a private key` | Recreate the secret with **Multi-line or file**. |
| `the key is encrypted and no passphrase is set` | Set `passphrase`. |
| `Too many authentication failures` | Point `key` at the right key. The agent offered too many. |
| `a vsock host connects directly` | Remove the `bastion`, including one inherited from the base config. |
| `vsock hosts are supported on Linux only` | Run the step on a Linux Dagu host or worker. |
| `sudo: a password is required` | No terminal is attached. Use `sudo -n` with a passwordless rule. |

## Reference

### Fields {#configuration}

`ssh.run` takes these fields under `with`. The DAG-level `ssh` block takes the same fields except `command`.

| Field | Default | Description |
| --- | --- | --- |
| `user` | | Remote user. Required. |
| `host` | | Host name, IP address, or [`vsock/<CID>`](#connect-to-a-vm-over-vsock). Required. `ip` is an alias. |
| `command` | | Command, multi-line script, or list of commands. Required. |
| `port` | `22` | SSH port. |
| `key` | `~/.ssh/id_*`, then ssh-agent | See [Authentication](#authentication). |
| `password` | | Used only when `key` is not set. |
| `passphrase` | | Passphrase of an encrypted key. |
| `bastion` | | Jump host, with its own `user`, `host`, `port`, `key`, `password`, and `passphrase`. |
| `known_host_file` | `~/.ssh/known_hosts` | Known hosts file. |
| `strict_host_key` | `true` | Verify the host key. |
| `shell` | `/bin/sh` | Remote shell, such as `"/bin/bash -o pipefail"`. Must accept POSIX syntax. Extra arguments go in `shell_args`. |
| `timeout` | `30s` | Time to open the connection. Set the step's `timeout_sec` to bound the rest. |

### Limits of a Remote Session {#behavior}

- No terminal is attached, and standard input is empty.
- Stopping the step closes the connection but does not signal the remote process. A command that prints nothing keeps running; bound long jobs with `timeout` on the host.
- `~/.ssh/config` is not read.
- One bastion per connection.

## Related

- [SFTP](/step-types/sftp): copy files with the same connection settings.
- [Node Targeting](/writing-workflows/node-targeting): run a step on every host with a label.
- [Secrets](/writing-workflows/secrets): where keys and passwords are stored.
