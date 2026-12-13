---
description: Run one Dagu server on a Weeny Cloud VM with private HTTPS and persistent state.
---

# Weeny Cloud

Run Dagu on a Weeny Cloud VM. The template installs a versioned Dagu container, enables builtin authentication, and gives the server a private HTTPS URL.

## Deploy

[![Deploy on Weeny Cloud](https://weeny.cloud/deploy-on-weeny-cloud.svg)](https://weeny.cloud/deploy/dagu)

1. Sign in to Weeny Cloud and deploy Dagu on a VM.
2. Open the HTTPS URL shown when deployment completes. Sign in to Weeny Cloud if prompted, then create the first Dagu administrator.
3. Open **Workflows**, start **tally-orders**, and open the **tally** step log. The sample run prints `Ready orders: 2`.

## Storage and Access

The VM stores Dagu workflows, users, and run history in `/data/dagu/state`, mounted at `/var/lib/dagu` inside the container. Replacing the container keeps this data. Keep one Dagu instance attached to this directory.

Workflow steps run inside the Dagu container. The template leaves the host Docker socket unmounted.

- Follow [Backup and Restore](/server-admin/backup-restore) for the Dagu state directory.
- See the [Weeny Cloud Dagu recipe](https://weeny.cloud/recipes/dagu) for the pinned version and manual deployment instructions.
