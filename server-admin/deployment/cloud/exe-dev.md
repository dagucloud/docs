---
description: Run Dagu on an exe.dev VM, which serves it over HTTPS at a private exe.xyz URL with no domain or certificate setup.
---

# exe.dev

Run Dagu on an exe.dev VM with one command. exe.dev serves the image's exposed port, `8080`, over HTTPS at `https://<vm-name>.exe.xyz`, so no domain, certificate, or proxy setup is needed.

## Prerequisites

- An exe.dev account with your SSH key registered.

## Deploy

1. Create the VM from the Dagu image:

   ```bash
   ssh exe.dev new \
     --image=ghcr.io/dagucloud/dagu:latest \
     --env DAGU_AUTH_MODE=builtin
   ```

   The command creates the VM and prints its name and URL. It opens no interactive session.
2. Open the printed `https://<vm-name>.exe.xyz` URL. exe.dev asks you to sign in, because the URL is private to users with access to the VM.
3. Create the first Dagu administrator.

The VM disk keeps Dagu's data in `/var/lib/dagu` across restarts.

## Make It Public

Create the administrator first, then open the URL to everyone:

```bash
ssh exe.dev share set-public <vm-name>
```

`ssh exe.dev share set-private <vm-name>` makes it private again.

## Next Steps

- Pin a [versioned image](../docker-images#tags) for production.
- Back up `/var/lib/dagu` as described in [Backup and Restore](/server-admin/backup-restore).

See exe.dev's [HTTPS proxy](https://exe.dev/docs/proxy) and [persistent disk](https://exe.dev/docs/serverful) documentation.
