---
description: Deploy Dagu on Railway from the official template or the Docker image, with a Volume for its data and a public HTTPS domain.
---

# Railway

Run Dagu on Railway as one service with a Volume and a public HTTPS domain. The official template does every step below for you.

## Deploy With the Template

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/dagu-official)

The [official template](https://railway.com/deploy/dagu-official) creates the service, the Volume, the public domain, and the variables listed under [Deploy Manually](#deploy-manually). It generates the initial admin password, which the service's **Variables** tab shows as `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD`. Continue at [Sign In](#sign-in).

## Deploy Manually

1. Select **New Project > Empty project**.
2. Select **Add a Service > Docker Image** and enter `ghcr.io/dagucloud/dagu:latest`.
3. Add a Volume mounted at `/var/lib/dagu`.
4. Add these variables:

   ```dotenv
   DAGU_AUTH_MODE=builtin
   DAGU_AUTH_BUILTIN_INITIAL_ADMIN_USERNAME=admin
   DAGU_AUTH_BUILTIN_INITIAL_ADMIN_PASSWORD=<strong-password>
   PUID=0
   PGID=0
   RAILWAY_RUN_UID=0
   ```

5. Keep **Serverless** disabled and replicas at `1`.
6. Under **Networking**, generate a public domain for port `8080`.
7. Add `DAGU_PUBLIC_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}` and deploy the staged changes.

## Sign In

1. Open the generated HTTPS URL and sign in as `admin`.
2. Remove the two `DAGU_AUTH_BUILTIN_INITIAL_ADMIN_*` variables and deploy the staged change.

## Platform Limits

- **Root user:** Railway mounts Volumes as root, so `PUID=0` and `PGID=0` run Dagu and its workflows as root. To run as UID `1000`, build a custom image with an [init script](../docker-images#entrypoint-and-process-reaping) that changes the ownership of `/var/lib/dagu`.
- **One instance:** a service has one Volume and cannot use replicas while it is attached. A redeploy has a short downtime.
- **Backups:** turn on [Volume backups](https://docs.railway.com/volumes/backups).

Use a [versioned image](../docker-images#tags) for production. See Railway's [Volume](https://docs.railway.com/volumes) and [public networking](https://docs.railway.com/networking/public-networking) documentation.
