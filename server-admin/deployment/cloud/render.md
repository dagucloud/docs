---
description: Run Dagu on Render as a Web Service from the Docker image, with a Persistent Disk for its data.
---

# Render

Run Dagu on Render as a Web Service built from the Docker image, with a Persistent Disk for its data. Render serves it over HTTPS at an `onrender.com` URL.

## Prerequisites

- A Render account with a paid instance type available. Persistent Disks need a paid service.

## Deploy

1. Select **+ New > Web Service**.
2. Under **Source Code**, select **Existing Image**.
3. Enter `ghcr.io/dagucloud/dagu:latest` and select **Connect**.
4. Select a paid instance type.
5. Under **Advanced**, add a `1 GB` Persistent Disk mounted at `/var/lib/dagu`.
6. Add these environment variables:

   ```dotenv
   PORT=8080
   DAGU_AUTH_MODE=builtin
   DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME=admin
   DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD=<strong-password>
   PUID=0
   PGID=0
   ```

7. Create the service.

## Sign In

1. Open the service's `onrender.com` URL and sign in as `admin`.
2. Remove the two `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_*` variables and deploy the change.

## Platform Limits

- **Root user:** `PUID=0` and `PGID=0` run Dagu and its workflows as root so the mounted disk is writable. To run as UID `1000`, build a custom image that fixes the disk's ownership.
- **One instance:** a disk limits the service to one instance and turns off zero-downtime deploys.
- **Image updates:** Render does not redeploy an image-backed service when a mutable tag such as `latest` changes. Use **Manual Deploy > Deploy latest reference**, or pin a [versioned image](../docker-images#tags) for production.
- **Snapshots:** Render snapshots the disk daily. Keep your own backups as well; see [Backup and Restore](/server-admin/backup-restore).

See Render's [prebuilt image](https://render.com/docs/deploying-an-image) and [Persistent Disk](https://render.com/docs/disks) documentation.
