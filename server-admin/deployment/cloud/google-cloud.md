---
description: Run Dagu on a Google Compute Engine VM with private Tailscale HTTPS, using a startup script and no SSH session.
---

# Google Cloud

Run Dagu on a Compute Engine VM that you reach only over your [private Tailscale network](./tailscale-vm). A startup script installs everything, so the VM needs no inbound port and you need no SSH session.

## Prerequisites

- A Google Cloud project with Compute Engine enabled.
- The Tailscale auth key and hostname from [Private HTTPS for VMs](./tailscale-vm).

## Deploy

1. Open **Compute Engine > VM instances > Create instance**.
2. Under **OS and storage**, select an Ubuntu LTS boot disk and set its **Deletion rule** to **Keep disk**. Dagu's data lives on this disk.
3. Use a VPC with no SSH ingress rule. In the default VPC, delete or restrict `default-allow-ssh`. Keep **Allow HTTP traffic** and **Allow HTTPS traffic** cleared.
4. Give the VM outbound internet access through an external IPv4 address or Cloud NAT.
5. Under **Advanced > Automation**, paste this startup script and replace both placeholders:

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
6. Select **Create**.

## Verify

1. Open the VM's HTTPS name from the **Machines** page in the Tailscale admin console.
2. Create the first Dagu administrator.
3. Edit the VM, clear the startup script under **Advanced > Automation**, and save. Compute Engine runs the startup script at every boot, and the spent auth key does not need to stay in metadata.

## Troubleshoot

If the VM does not appear in Tailscale, open the VM's **Serial port 1** output in the console and look for `google_metadata_script_runner` lines. Revoke the unused auth key before you retry.

## Data and Upgrades

- The `dagu-data` Docker volume lives on the boot disk. Snapshot the disk before you delete it.
- The script never pulls a newer image. For production, pin a [versioned image](../docker-images#tags) and upgrade it yourself; see [Upgrades](/server-admin/upgrades).
- Back up Dagu's data as described in [Backup and Restore](/server-admin/backup-restore).

See Google Cloud's [startup script](https://cloud.google.com/compute/docs/instances/startup-scripts/linux) and Tailscale's [Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) documentation.
