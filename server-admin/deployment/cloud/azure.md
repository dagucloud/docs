---
description: Run Dagu on an Azure VM with private Tailscale HTTPS, using custom data and no SSH session.
---

# Azure

Run Dagu on an Azure VM that you reach only over your [private Tailscale network](./tailscale-vm). A custom data script installs everything, so the VM needs no inbound port and you need no SSH session.

## Prerequisites

- An Azure subscription where you can create virtual machines.
- The Tailscale auth key and hostname from [Private HTTPS for VMs](./tailscale-vm).

## Deploy

1. Open **Virtual machines > Create > Azure virtual machine**.
2. Select an Ubuntu LTS image and set **Public inbound ports** to `None`.
3. Choose one outbound path: attach a Standard public IP to the VM, or select **Public IP: None** after associating a NAT Gateway with its subnet.
4. Under **Disks**, clear **Delete with VM** for the OS disk. Dagu's data lives on this disk.
5. Under **Advanced > Custom data and cloud-init**, paste this script after replacing both placeholders:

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
6. Select **Review + create**, then **Create**.

## Verify

1. Open the VM's HTTPS name from the **Machines** page in the Tailscale admin console.
2. Create the first Dagu administrator.

## Troubleshoot

If setup fails, inspect the cloud-init output with **Operations > Run command** or **Help > Boot diagnostics**. Revoke the unused auth key before you retry.

## Data and Upgrades

- The `dagu-data` Docker volume lives on the OS disk. Snapshot the disk before you delete it.
- The script never pulls a newer image. For production, pin a [versioned image](../docker-images#tags) and upgrade it yourself; see [Upgrades](/server-admin/upgrades).
- Back up Dagu's data as described in [Backup and Restore](/server-admin/backup-restore).

See Azure's [custom data](https://learn.microsoft.com/azure/virtual-machines/custom-data) and [explicit outbound access](https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access) documentation, and Tailscale's [Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) documentation.
