---
description: Run Dagu on an Amazon Lightsail instance with private Tailscale HTTPS, using a launch script and no SSH session.
---

# AWS

Run Dagu on an Amazon Lightsail instance that you reach only over your [private Tailscale network](./tailscale-vm). A launch script installs everything, so the instance needs no inbound Dagu port and you need no SSH session.

## Prerequisites

- An AWS account with access to Lightsail.
- The Tailscale auth key and hostname from [Private HTTPS for VMs](./tailscale-vm).

## Deploy

1. Open **Lightsail > Create instance**.
2. Select **Linux/Unix > OS Only > Ubuntu 24.04 LTS**.
3. Scroll down, select **Add launch script**, and paste this script after replacing both placeholders:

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
4. Select **Create instance**.
5. On the instance's **Networking** tab, remove the default IPv4 and IPv6 rules for SSH port `22` and HTTP port `80`. Tailscale needs outbound traffic only.

## Verify

1. Open the instance's HTTPS name from the **Machines** page in the Tailscale admin console.
2. Create the first Dagu administrator.

## Troubleshoot

If setup fails before the instance joins Tailscale, revoke the unused auth key and create the instance again with a corrected launch script.

## Data and Upgrades

- The `dagu-data` Docker volume lives on the instance disk. Take a manual snapshot before you delete the instance. After restoring a snapshot, remove the default firewall rules again.
- The script never pulls a newer image. For production, pin a [versioned image](../docker-images#tags) and upgrade it yourself; see [Upgrades](/server-admin/upgrades).
- Back up Dagu's data as described in [Backup and Restore](/server-admin/backup-restore).

See the Lightsail [launch script](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-how-to-configure-server-additional-data-shell-script.html) and [firewall](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-firewall-and-port-mappings-in-amazon-lightsail.html) documentation, and Tailscale's [Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) documentation.
