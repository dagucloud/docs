---
description: Run Dagu on a DigitalOcean Droplet with private Tailscale HTTPS, using user data and no SSH session.
---

# DigitalOcean

Run Dagu on a Droplet that you reach only over your [private Tailscale network](./tailscale-vm). A user data script installs everything, so the Droplet needs no inbound port and you need no SSH session.

## Prerequisites

- A DigitalOcean account.
- The Tailscale auth key and hostname from [Private HTTPS for VMs](./tailscale-vm).

## Deploy

1. Select **Create > Droplets** and choose Ubuntu LTS.
2. Above **Finalize Details**, expand **Additional Options**, enable **Startup scripts**, and paste this script after replacing both placeholders:

   ```bash
   #!/bin/bash
   set -eu
   apt-get update
   apt-get install -y curl docker.io
   systemctl enable --now docker
   if ! docker container inspect dagu >/dev/null 2>&1; then
     docker run -d \
       --name dagu \
       --restart unless-stopped \
       -p 127.0.0.1:8080:8080 \
       -e DAGU_AUTH_MODE=builtin \
       -v dagu-data:/var/lib/dagu \
       ghcr.io/dagucloud/dagu:latest
   else
     docker start dagu
   fi
   curl --retry 30 --retry-delay 2 --retry-connrefused -fsS \
     http://127.0.0.1:8080/api/v1/health >/dev/null
   command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
   tailscale status >/dev/null 2>&1 || \
     tailscale up --auth-key='<one-off-auth-key>' --hostname='<dagu-hostname>'
   tailscale serve --bg --yes 8080
   ```

   [What the script does](./tailscale-vm#what-the-bootstrap-script-does).
3. Attach a Cloud Firewall with no inbound rules, and with outbound TCP and UDP allowed.
4. Create the Droplet.

## Verify

1. Open the Droplet's HTTPS name from the **Machines** page in the Tailscale admin console.
2. Create the first Dagu administrator.

## Troubleshoot

User data runs on the first boot only and cannot be edited after creation. If setup fails, open the Recovery Console and read `/var/log/cloud-init-output.log`. Revoke the unused auth key before you rebuild the Droplet.

## Data and Upgrades

- The `dagu-data` Docker volume lives on the Droplet disk. Power off and snapshot the Droplet before you delete it. Attaching a DigitalOcean Volume later does not move Docker's data.
- The script never pulls a newer image. For production, pin a [versioned image](../docker-images#tags) and upgrade it yourself; see [Upgrades](/server-admin/upgrades).
- Back up Dagu's data as described in [Backup and Restore](/server-admin/backup-restore).

See DigitalOcean's [Droplet user data](https://docs.digitalocean.com/products/droplets/how-to/provide-user-data/) and Tailscale's [Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) documentation.
