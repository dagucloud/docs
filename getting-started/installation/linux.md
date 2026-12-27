---
description: Install Dagu on Linux with the guided script installer and a systemd service, from the apt or dnf repository, with Homebrew, npm, or a release archive, or as the Dagu Desktop app (beta).
---

# Install on Linux

The script installer is the usual path on Linux. It installs `dagu`, can register a systemd service, and creates the first admin account. On hosts that take software from apt or dnf, install the [`dagu` package](#apt-and-dnf) instead. On a workstation, you can install the [desktop app](#desktop-app) (beta).

## Requirements

- Linux on amd64, arm64, armv6, armv7, 386, ppc64le, or s390x
- `bash` and `curl` or `wget`
- `sudo`, or a root shell, for a system-wide service or an install under `/usr/local/bin`
- For the apt and dnf packages: amd64 or arm64, with systemd
- For the desktop app: amd64 or arm64, with a systemd user manager for the background service

## Install

::: code-group

```bash [Script installer]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

```bash [apt]
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSL https://pkg.dagu.sh/gpg.key -o /etc/apt/keyrings/dagu.asc
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt stable main" | \
  sudo tee /etc/apt/sources.list.d/dagu.list
sudo apt update && sudo apt install dagu
```

```bash [dnf]
sudo curl -fsSL https://pkg.dagu.sh/rpm/dagu.repo -o /etc/yum.repos.d/dagu.repo
sudo dnf install dagu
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

**Desktop app (beta):** download the AppImage for [x86_64](https://dagu.sh/api/desktop-download/linux-x64) or [arm64](https://dagu.sh/api/desktop-download/linux-arm64), or install the `dagu-desktop` package. See [Desktop App (Beta)](#desktop-app).

### Choose a System or User Service {#choose-the-service-scope}

The script installer asks whether to run Dagu as a background service and, if so, which kind. Take the system service on a server: it starts with the computer. Take the user service when you cannot use `sudo`.

| Setup | Binary | Data (`DAGU_HOME`) | Unit file |
| --- | --- | --- | --- |
| System service (default when `sudo` exists) | `/usr/local/bin/dagu` | `/var/lib/dagu` | `/etc/systemd/system/dagu.service` |
| User service | `~/.local/bin/dagu` | `~/.dagu` | `~/.config/systemd/user/dagu.service` |
| No service | `~/.local/bin/dagu` | default paths | none |

Both services run `dagu start-all` and restart it if it exits. Stopping or restarting the service leaves runs in progress running. A user service stops when you log out. To keep it running, accept the interactive installer's offer to turn on lingering for your account. If your account may not do this, the installer uses `sudo`. If that fails too, it shows the command to run as root.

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

## apt and dnf

The `dagu` package is for Debian and Ubuntu (apt), and for Fedora, RHEL, and its rebuilds (dnf). [Install](#install) has the commands. The package comes from the signed repository at `https://pkg.dagu.sh`. apt and dnf verify the repository's signature, and dnf also verifies each package's.

A new install does not start the service, because whoever opens the UI first creates the admin account. Start the service, then open <http://localhost:8080> and create the account:

```bash
sudo systemctl enable --now dagu
```

### Files and Settings of the Package

| Path | Contents |
| --- | --- |
| `/usr/bin/dagu` | Link to `/usr/lib/dagu/dagu` |
| `/usr/lib/systemd/system/dagu.service` | Runs `dagu start-all` as the `dagu` system account, which the package creates |
| `/etc/dagu/dagu.env` | Settings of the service, such as `DAGU_PORT=8080`. Only root can read it, and upgrades keep it. |
| `/var/lib/dagu` | `DAGU_HOME`: workflows in `dags/`, `config.yaml`, run history, and logs |

Change settings in `/etc/dagu/dagu.env` or with `sudo systemctl edit dagu`, then run `sudo systemctl restart dagu`. Do not edit the unit file itself: upgrades replace it.

### Upgrade the Package

Upgrade with `sudo apt upgrade` or `sudo dnf upgrade`. An upgrade restarts a running service and leaves a stopped one stopped; runs in progress keep running. `dagu upgrade` refuses on a package install and prints `Update with apt` or `Update with dnf`. The repository keeps the five newest releases of each channel, so you can also install a recent older version.

### Install Prereleases

Prereleases are in a second channel of the repository, `preview`. Add it next to `stable`, and apt installs whichever version is newer. dnf does the same for a command that has `--enablerepo=dagu-preview`:

::: code-group

```bash [apt]
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt preview main" | \
  sudo tee -a /etc/apt/sources.list.d/dagu.list
sudo apt update && sudo apt upgrade
```

```bash [dnf]
sudo dnf upgrade --enablerepo=dagu-preview dagu
```

:::

### Move from the Script Installer

The package refuses to install over the script installer's system service, because both use the same service name and `/var/lib/dagu`. Remove that service first:

1. Copy the service settings aside, since the uninstall deletes `/etc/dagu/dagu.env`:

   ```bash
   sudo cp /etc/dagu/dagu.env /root/dagu.env.script
   ```

2. Remove that service and its binary with the script. This keeps `/var/lib/dagu`:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
     bash -s -- --uninstall --service-scope system
   ```

3. Install the package. If it stops because `/var/lib/dagu` belongs to another account, give the directory to the `dagu` account with `sudo chown -R dagu:dagu /var/lib/dagu`, as its message says, then install again.

4. Carry the settings you changed, such as `DAGU_PORT` or `PATH`, from `/root/dagu.env.script` into the package's `/etc/dagu/dagu.env`, then run `sudo systemctl restart dagu`.

A `dagu` left in `/usr/local/bin` comes before `/usr/bin/dagu` in shells. The service always runs `/usr/bin/dagu`.

## Desktop App (Beta) {#desktop-app}

Dagu Desktop runs Dagu in the background for your user account, with its own window and a tray icon. Download the AppImage for [x86_64](https://dagu.sh/api/desktop-download/linux-x64) or [arm64](https://dagu.sh/api/desktop-download/linux-arm64), or install the `dagu-desktop` package on Ubuntu 22.04, Debian 12, Fedora 40, or later:

::: code-group

```bash [AppImage]
chmod +x dagu-desktop_<version>_linux_amd64.AppImage
./dagu-desktop_<version>_linux_amd64.AppImage
```

```bash [apt]
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSL https://pkg.dagu.sh/gpg.key -o /etc/apt/keyrings/dagu.asc
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt stable main" | \
  sudo tee /etc/apt/sources.list.d/dagu.list
sudo apt update && sudo apt install dagu-desktop
```

```bash [dnf]
sudo curl -fsSL https://pkg.dagu.sh/rpm/dagu.repo -o /etc/yum.repos.d/dagu.repo
sudo dnf install dagu-desktop
```

:::

After a package install, open **Dagu Desktop** from the applications menu. The app starts Dagu and opens the UI signed in.

The AppImage updates itself, and the package updates with apt or dnf. To use `dagu` in a terminal, choose **Install CLI…** in **Settings > Developer tools**. See [Dagu Desktop](/getting-started/installation/desktop) for tray support, the first start, and settings.

## Verify

```bash
dagu version
```

```text
2.32.0
```

If the script installer or a package set up a service, check it:

::: code-group

```bash [System service or package]
sudo systemctl status dagu
```

```bash [User service]
systemctl --user status dagu
```

:::

The UI is at <http://localhost:8080>.

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). For a hand-written unit file, see [Linux Systemd](/server-admin/deployment/systemd).
