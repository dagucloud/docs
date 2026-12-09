---
description: Install Dagu on Linux with Dagu Desktop from apt, dnf, or an AppImage on your own computer, or with the guided script installer and a systemd service, Homebrew, npm, or a release archive.
---

# Install on Linux

On a Linux desktop you work on, install [Dagu Desktop](/getting-started/installation/desktop#linux), the `dagu-desktop` package from the Dagu apt or dnf repository, or its AppImage. It runs Dagu in the background from boot, also after you log out, and opens the Web UI signed in.

On a server, the script installer is the usual path. It installs `dagu`, can register a systemd service, and creates the first admin account.

## Requirements

- Linux on amd64, arm64, armv6, armv7, 386, ppc64le, or s390x
- `bash` and `curl` or `wget`
- `sudo` for a system-wide service or an install under `/usr/local/bin`

## Install

::: code-group

```bash [Script installer]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

```bash [Homebrew]
brew install dagu
```

```bash [npm]
npm install -g --ignore-scripts=false @dagucloud/dagu
```

```bash [Release archive]
# Pick the archive for your architecture from https://github.com/dagucloud/dagu/releases
tar -xzf dagu_<version>_linux_amd64.tar.gz
sudo install dagu /usr/local/bin/
```

:::

### Choose the Service Scope

The script asks whether to run Dagu as a background service and, if so, which kind:

| Setup | Binary | Data (`DAGU_HOME`) | Unit file |
| --- | --- | --- | --- |
| System service (default when `sudo` exists) | `/usr/local/bin/dagu` | `/var/lib/dagu` | `/etc/systemd/system/dagu.service` |
| User service | `~/.local/bin/dagu` | `~/.dagu` | `~/.config/systemd/user/dagu.service` |
| No service | `~/.local/bin/dagu` | default paths | none |

Both services run `dagu start-all` and restart it if it exits. Stopping or restarting the service leaves runs in progress running. For a user service, the interactive installer offers to enable lingering (`loginctl enable-linger`) so Dagu keeps running after you log out.

To install without questions, pass the answers as flags:

::: code-group

```bash [System service]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
  bash -s -- --service yes --service-scope system \
    --admin-username admin --admin-password 'change-me-now' --no-prompt
```

```bash [User service]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
  bash -s -- --service yes --service-scope user \
    --admin-username admin --admin-password 'change-me-now' --no-prompt
```

:::

The service gets the `PATH` of the shell you ran the installer in, saved in `/etc/dagu/dagu.env` (system) or `~/.config/dagu/dagu.env` (user), so workflow steps find the same tools. If you install new tools later, rerun the installer or edit that file. All flags are listed in [Installer Flags](/getting-started/installation/#installer-flags).

## Verify

```bash
dagu version
```

```text
2.28.1
```

If the script installer set up a service, check it:

::: code-group

```bash [System service]
sudo systemctl status dagu
```

```bash [User service]
systemctl --user status dagu
```

:::

The Web UI is at <http://localhost:8080>.

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). For a hand-written unit file, see [Linux Systemd](/server-admin/deployment/systemd).
