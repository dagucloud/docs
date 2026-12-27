---
description: Pick a cloud platform guide for one persistent Dagu server with builtin authentication and HTTPS.
---

# Cloud Deployment

Each guide creates one persistent Dagu server with builtin authentication and HTTPS, in a few steps and without a server login. Pick the platform you already use.

| Platform | Runs Dagu on | HTTPS access | Guide |
| --- | --- | --- | --- |
| exe.dev | A managed VM | Private platform URL; public on request | [exe.dev](./exe-dev) |
| Google Cloud | A Compute Engine VM | Private, through Tailscale | [Google Cloud](./google-cloud) |
| AWS | A Lightsail instance | Private, through Tailscale | [AWS](./aws) |
| Azure | An Azure VM | Private, through Tailscale | [Azure](./azure) |
| DigitalOcean | A Droplet | Private, through Tailscale | [DigitalOcean](./digitalocean) |
| Railway | A container with a Volume | Public platform URL | [Railway](./railway) |
| Render | A Web Service with a Persistent Disk | Public platform URL | [Render](./render) |
| Fly.io | A Machine with a Fly Volume | Public platform URL | [Fly.io](./fly-io) |

- **Private access:** the four VM guides keep Dagu on `localhost` and publish it only to your tailnet, the private network between your devices that Tailscale sets up. Do the shared [Private HTTPS setup](./tailscale-vm) once before any of them.
- **Public access:** exe.dev, Railway, Render, and Fly.io terminate HTTPS on the platform's own domain.

## What Every Guide Sets Up

- The `ghcr.io/dagucloud/dagu:latest` image. Pin a [versioned tag](../docker-images#tags) for production.
- Exactly one running instance. Dagu keeps its state in files, so a second replica would write the same files.
- Persistent storage at `/var/lib/dagu`, the image's `DAGU_HOME`.
- Builtin authentication. Create the first admin account before anyone else can reach the URL.

## Next Steps

- [Backup and Restore](/server-admin/backup-restore): the platform disk is not a backup.
- [Upgrades](/server-admin/upgrades): move to a new image tag.
- [Authentication](/server-admin/authentication/): add users, API keys, or OIDC.
