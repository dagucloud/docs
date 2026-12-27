---
description: Prepare Tailscale once so a Dagu VM on Google Cloud, AWS, Azure, or DigitalOcean is reachable over private HTTPS with no open inbound port.
---

# Private HTTPS for VMs

[Tailscale](https://tailscale.com) joins your devices and servers in a private network, called a tailnet. The Google Cloud, AWS, Azure, and DigitalOcean guides keep Dagu on `localhost` of the VM, and use Tailscale Serve on the same VM to publish it to your tailnet over HTTPS. Only members of the tailnet whom its policy allows can open Dagu, and the VM needs no inbound port or SSH session.

Complete this page once, then follow the guide for your provider.

```mermaid
flowchart LR
  B["Your browser"] -->|HTTPS| S["tailscale serve :443"]
  S --> D["Dagu on 127.0.0.1:8080"]
```

## Prepare Tailscale

1. In the Tailscale admin console, enable [MagicDNS and HTTPS certificates](https://tailscale.com/docs/how-to/set-up-https-certificates).
2. Merge a tag and a grant into the [tailnet policy](https://tailscale.com/docs/features/access-control/grants). Replace the email address with yours:

   ```json
   {
     "tagOwners": {
       "tag:dagu": ["admin@example.com"]
     },
     "grants": [
       {
         "src": ["admin@example.com"],
         "dst": ["tag:dagu"],
         "ip": ["tcp:443"]
       }
     ]
   }
   ```

   Grants only add access. Remove any broader rule that already lets other users reach `tag:dagu`.
3. Generate an auth key that is **not reusable**, carries `tag:dagu`, and has the shortest useful expiry. If device approval is on, make it pre-approved.
4. Choose a unique hostname for the VM, such as `dagu-prod`.

Keep the key and the hostname at hand: the provider guide pastes both into its bootstrap script.

## What the Bootstrap Script Does

Each provider guide runs the same script once as root when the VM first boots:

1. Installs Ubuntu's `docker.io` package and `curl`.
2. Starts the container `dagu` from `ghcr.io/dagucloud/dagu:latest`, published on `127.0.0.1:8080` only, with its data in the Docker volume `dagu-data` and `--restart unless-stopped`.
3. Waits until `GET /api/v1/health` answers.
4. Installs Tailscale and joins the tailnet with the auth key and hostname.
5. Runs `tailscale serve --bg --yes 8080`, which serves HTTPS on port 443 inside the tailnet and proxies it to Dagu.

Running it again is safe: it starts the existing container and skips the join when Tailscale is already up. It never pulls a newer image, so pin and upgrade a [versioned image](../docker-images#tags) yourself for production.

## Open the UI {#open-the-web-ui}

1. Find the VM on the **Machines** page of the Tailscale admin console and open its HTTPS name, such as `https://dagu-prod.<tailnet>.ts.net`.
2. Create the first Dagu administrator. Only the identity in the grant can reach this setup page.

## Keep the Key and Names Safe

- The provider stores the script, and the key in it, in instance metadata. Use a non-reusable key only.
- If setup fails before the VM joins the tailnet, revoke the key and generate a new one before you retry.
- With HTTPS enabled, Tailscale publishes the machine and tailnet names in public Certificate Transparency logs. Keep sensitive words out of both.

See Tailscale's [server setup](https://tailscale.com/docs/how-to/set-up-servers) and [Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) documentation.
