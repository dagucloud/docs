---
description: Step by step, rotate the signing key, react to a leaked key, move the Dagu server to another host, and recover after its data directory is lost.
---

# Runbooks

The commands need a terminal that is [connected to the server](/features/identity/#cli) with the API key of an **admin**. An admin can also rotate and replace the keys in the web UI, under **Administration** > **Settings** > **Signing keys**.

## Rotate the Key {#rotate}

Dagu never rotates the key by itself. A planned rotation takes a little over an hour and interrupts no run.

::: tip In the web UI
The steps are the same under **Signing keys**:

1. Click **Add next key**.
2. If you use Google Cloud or Vault, copy the script under **Keys only** in the [setup of an identity](/features/identity/web-ui#trust), and run it. Do this once for each pool provider and each auth mount.
3. Click **Activate**. The button works from the time that stands beside it.
4. [Test](/features/identity/web-ui#test) one identity of each cloud.
:::

**1. Add the next key.** It does not sign yet:

```bash
dagu identity rotate add
```

**2. Send it to Google Cloud and Vault**, if you use them. Run this once for each pool provider and each auth mount, with any DAG that uses it, signed in as the provider's admin. For Vault, the script needs [jq](https://jqlang.org):

```bash
dagu identity setup <dag> --format keys > keys.sh
sh keys.sh   # read it first
```

If Terraform made the provider or the mount, use `--format terraform` instead, and apply the part per server again.

AWS, Azure, and OIDC services fetch the key from Dagu Cloud. You do nothing there.

**3. After one hour, let it sign:**

```bash
dagu identity rotate activate
```

Before that, a cloud may not know the key yet, and the command is refused:

```text
Error: the identity keys cannot be rotated: verifiers may not know the next key yet, since Dagu Cloud got it less than an hour ago; it can be activated from 2026-12-24T07:34:58Z
```

**4. Check:**

```bash
dagu identity show
dagu identity test <dag>
```

```text
KEY                                          STATE    AGE
x9_3MQqu9UNHIOezQzlCP5rVcW3MKwSY7BrZOamXvTM  retired  22m27s
V-o8QymUWjUpNz-7EDbv3uZmTuPhr0p5tGekndsbN4I  current  21m15s
```

The retired key stays published for 20 minutes, until every token that it signed has expired. Dagu then removes it. At your next rotation, step 2 also removes it from Google Cloud and Vault. To remove it now, repeat step 2 after the 20 minutes.

## A Key Leaked {#leaked-key}

Follow this if someone could have read the server's data directory or a backup of it, or could write DAGs without your consent. If they are using the key right now, first [refuse new tokens in the cloud](/features/identity/security#stop-a-stolen-identity).

**1. Take away their access** to the server and its DAGs. Otherwise they can take the new key too.

**2. Replace every key at once,** with **Replace all keys** in the web UI or with this command:

```bash
dagu identity rotate replace
```

```text
The key b1igCRnvBuG7_nOvJ3gg8wEc1H3Txg16soW--RlzK58 signs from now on.
A provider trusts the old keys, also a leaked one, until it has the new key alone:
...
```

**3. Check that Dagu Cloud has the new key.** `dagu identity show` must say `has the keys`, or the web UI **Dagu Cloud has had the keys since** and the time. Until then, AWS, Azure, and OIDC services go on trusting the old key.

**4. Send the new key to Google Cloud and Vault.** They trust the leaked key until you do. For Vault, the script needs [jq](https://jqlang.org). Run the script under **Keys only** in the [web UI](/features/identity/web-ui#trust), or this, once for each pool provider and each auth mount:

```bash
dagu identity setup <dag> --format keys > keys.sh
sh keys.sh   # read it first
```

```text
Replacing all keys of the auth mount jwt with those that this Dagu server publishes now.
Success! Data written to: auth/jwt/config
The auth mount jwt trusts only the keys that this Dagu server publishes now.
```

**5. AWS, Azure, and OIDC services** fetch the new key once their copy expires. AWS and Azure do not document when that is. To shut the old key out now, delete the trust and create it again later: [AWS](/features/identity/aws#remove), [Azure](/features/identity/azure#remove).

**6. End the credentials that were already given out.** A new key does not end them. See [Stop a Stolen Identity](/features/identity/security#stop-a-stolen-identity).

A running step can fail until it gets a token of the new key.

## Move the Server {#move}

The server ID and the keys are in the [data directory](/server-admin/backup-restore). Take it along, and no cloud needs a change:

1. Stop the old server.
2. Copy the data directory to the new host. If `DAGU_ENCRYPTION_KEY` was set, set the same value there.
3. Start the new server, and run `dagu identity show`. The server ID must be the old one.
4. Run `dagu identity test <dag>` for one DAG of each provider.

Never run both servers. They would share one ID, and each rotation on one would shut out the other.

## The Data Directory Is Lost {#lost}

**With a backup:** restore it. If the key was rotated after the backup, `dagu identity show` says:

```text
Dagu Cloud:  does not have the keys: this server does not have the keys that Dagu Cloud has for it, so clouds refuse its tokens. ...
```

An owner of the Dagu Cloud workspace must then allow the new key on the page that the message names. That holds for one hour, and the server sends its keys again by itself. Then [send the keys](#rotate) to Google Cloud and Vault.

**Without a backup,** the new server has a new ID, so every cloud refuses its tokens. For each DAG:

| Provider | What to do |
|---|---|
| AWS | Run the script of `dagu identity setup <dag>` again. The role exists, so the script needs [jq](https://jqlang.org) |
| Azure | Run the script of `dagu identity setup <dag>` again |
| Google Cloud | The old provider refuses another issuer. Name a new provider in the DAG, then run the setup |
| Vault | The old mount refuses another issuer. Name a new `mount` in the DAG, then run the setup and give the role its [policies](/features/identity/vault#policies) |
| OIDC services | Change the `iss` and `sub` that the service accepts |

Then remove the trust in the old server at [AWS](/features/identity/aws#remove), [Google Cloud](/features/identity/google-cloud#remove), [Azure](/features/identity/azure#remove), and [Vault](/features/identity/vault#remove). Its keys may still exist on the lost disk.
