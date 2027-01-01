---
description: Run Dagu as a systemd service on Linux that starts at boot, restarts after a failure, and keeps runs going across restarts.
---

# Linux Systemd Service

Run `dagu start-all` as a systemd unit that starts at boot and restarts after a failure. The [script installer](/getting-started/installation/linux#choose-the-service-scope) can create this unit for you with `--service yes --service-scope system`, and the [apt and dnf packages](/getting-started/installation/linux#apt-and-dnf) ship one. This page writes it by hand, for when you manage the unit yourself.

## Prerequisites

- A Linux host with systemd and `sudo`.

## Install

1. Install the binary to `/usr/local/bin` without the installer's own service:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
     bash -s -- --install-dir /usr/local/bin --service no --no-prompt
   ```

2. Create a system user whose home is the data directory:

   ```bash
   sudo useradd --system --home-dir /var/lib/dagu --create-home --shell /usr/sbin/nologin dagu
   ```

3. Create `/etc/systemd/system/dagu.service`:

   ```ini
   [Unit]
   Description=Dagu Workflow Engine
   After=network-online.target
   Wants=network-online.target

   [Service]
   Type=simple
   User=dagu
   Group=dagu
   WorkingDirectory=/var/lib/dagu
   ExecStart=/usr/local/bin/dagu start-all
   Restart=always
   RestartSec=10
   # Stop only Dagu, so runs in progress keep going across restarts
   KillMode=process

   Environment="DAGU_HOME=/var/lib/dagu"
   Environment="DAGU_HOST=0.0.0.0"
   Environment="DAGU_PORT=8080"
   Environment="PATH=/usr/local/bin:/usr/bin:/bin"

   [Install]
   WantedBy=multi-user.target
   ```

4. Start it and enable it at boot:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now dagu
   ```

5. Open `http://<server>:8080` and create the first admin account. Until you do, anyone who reaches the port can create it.

## Verify

```bash
systemctl status dagu
curl -fsS http://127.0.0.1:8080/api/v1/health
```

`systemctl status` shows `active (running)`, and the health check answers `{"status":"healthy",...}`.

## What the Unit Settings Do

- **`KillMode=process`** stops only the Dagu process. Without it, stopping or restarting the unit also ends every run in progress.
- **`PATH`** is the search path that workflow steps see. systemd does not load your shell profile, so add the directories of the tools your steps call, or call them by absolute path.
- **`DAGU_HOST=0.0.0.0`** listens on every interface. Use `127.0.0.1` behind a reverse proxy that terminates TLS; see [TLS/HTTPS](/server-admin/authentication/tls).

### Add KillMode to an Existing Unit {#change-an-existing-unit}

If your unit has no `KillMode=process`, add it without editing the unit file:

1. Open an override. For a user service, use `systemctl --user edit dagu`:

   ```bash
   sudo systemctl edit dagu
   ```

2. Add these lines and save:

   ```ini
   [Service]
   KillMode=process
   ```

The next restart already keeps runs going.

## Manage the Service

```bash
sudo systemctl restart dagu     # Apply configuration changes
sudo journalctl -u dagu -f      # Follow logs
sudo systemctl disable --now dagu
```

Only the unit sets `DAGU_HOME`, so a `dagu` command in your shell reads a different data directory. Run CLI commands as `dagu` with the unit's `DAGU_HOME`:

```bash
sudo -u dagu env DAGU_HOME=/var/lib/dagu dagu worker invite --address <server-address>:50055
```

To upgrade, replace `/usr/local/bin/dagu` and restart the unit; see [Upgrades](/server-admin/upgrades). For a standby scheduler on a second host, see [High Availability](./high-availability#set-up-with-systemd).
