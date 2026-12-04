---
description: Run one persistent Dagu Machine on Fly.io with a Fly Volume for its data and HTTPS at fly.dev.
---

# Fly.io

Run Dagu on one Fly Machine with a Fly Volume for its data. Fly serves it over HTTPS at `https://<app-name>.fly.dev`.

## Prerequisites

- `flyctl` installed and signed in to your Fly.io account.

## Deploy

1. Create the app without deploying it:

   ```bash
   mkdir dagu-fly
   cd dagu-fly
   fly launch --image ghcr.io/dagucloud/dagu:latest --ha=false --no-deploy
   ```

2. Replace the generated `fly.toml` with this file. Keep the app name and region that `fly launch` chose:

   ```toml
   app = "<app-name>"
   primary_region = "<region>"
   kill_signal = "SIGTERM"
   kill_timeout = 60

   [build]
     image = "ghcr.io/dagucloud/dagu:latest"

   [env]
     DAGU_AUTH_MODE = "builtin"
     DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME = "admin"
     PUID = "0"
     PGID = "0"

   [http_service]
     internal_port = 8080
     force_https = true
     auto_stop_machines = "off"

   [[mounts]]
     source = "dagu_data"
     destination = "/var/lib/dagu"
     initial_size = "1GB"
   ```

   `auto_stop_machines = "off"` keeps the scheduler running between requests. Fly creates the Volume from `[[mounts]]` on the first deploy.

3. Stage the admin password and deploy one Machine:

   ```bash
   fly secrets set DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD='<strong-password>' --stage
   fly deploy --ha=false
   ```

## Sign In

1. Open `https://<app-name>.fly.dev` and sign in as `admin`.
2. Remove `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME` from `[env]`, then remove the password and deploy both changes together:

   ```bash
   fly secrets unset DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD --stage
   fly deploy --ha=false
   ```

## Platform Limits

- **Root user:** `PUID=0` and `PGID=0` run Dagu and its workflows as root so the Fly Volume is writable. To run as UID `1000`, build a custom image that fixes the Volume's ownership.
- **One Machine:** a Fly Volume attaches to one Machine and is not replicated. Do not clone or scale the app, since a second Machine would not see Dagu's data.
- **Backups:** Fly Volume snapshots are not a primary backup. Configure and test your own backups of `/var/lib/dagu`; see [Backup and Restore](/server-admin/backup-restore).

For production, use the same [versioned image](../docker-images#tags) in `fly launch` and `[build]`. See Fly.io's [configuration](https://fly.io/docs/reference/configuration/), [secrets](https://fly.io/docs/apps/secrets/), and [Volume](https://fly.io/docs/volumes/overview/) documentation.
