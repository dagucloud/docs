---
description: Install Dagu Desktop on macOS, Windows, or Linux to run Dagu in the background on your own computer, with a tray icon and a window that opens the Web UI signed in.
---

# Dagu Desktop

Dagu Desktop is the app for the computer you work on. It runs Dagu as a background service under your own account, shows its state in the menu bar or tray, and opens the Web UI in its own window, already signed in. It needs no terminal, no service setup, and no admin account form.

Use it on a workstation. For a server, a machine that several people use, or Dagu that runs while nobody is logged in, use the [script installer](/getting-started/installation/linux), the [Windows service installer](/getting-started/installation/windows), [Docker](/getting-started/installation/docker), or [Helm](/getting-started/installation/kubernetes).

## Requirements

| OS | Versions | Architectures |
| --- | --- | --- |
| macOS | 13 or later | Apple silicon and Intel, in one universal app |
| Windows | 10 version 1803 or later, 11 | x64, arm64 |
| Linux | Ubuntu 22.04 or later, Debian 12 or later, Fedora 40 or later, with WebKitGTK 4.1 | x86_64 |

The Windows installer needs no admin rights, and adds Microsoft Edge WebView2 when it is missing. On Linux, the background service needs a systemd user manager. RHEL 9 is not supported.

## Install

### macOS

1. Download `dagu-desktop_<version>_darwin_universal.dmg` from the [latest release](https://github.com/dagucloud/dagu/releases/latest).
2. Open it and drag **Dagu Desktop** to **Applications**. Without admin rights, drag it to the `Applications` folder in your home folder.
3. Open Dagu Desktop.

### Windows

Download the installer for your PC from the [latest release](https://github.com/dagucloud/dagu/releases/latest) and run it:

| PC | Installer |
| --- | --- |
| x64 | `dagu-desktop_<version>_windows_amd64-setup.exe` |
| arm64 | `dagu-desktop_<version>_windows_arm64-setup.exe` |

The installer's **Command Line Tool** page adds `dagu` to your `PATH`. Clear **Add dagu to PATH** to keep it off `PATH`.

### Linux

Install the `dagu-desktop` package from the Dagu package repository, or run the AppImage:

::: code-group

```bash [apt]
sudo install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://pkg.dagu.sh/gpg.key | sudo tee /etc/apt/keyrings/dagu.asc >/dev/null
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt stable main" | \
  sudo tee /etc/apt/sources.list.d/dagu.list >/dev/null
sudo apt update
sudo apt install dagu-desktop
```

```bash [dnf]
sudo curl -fsSL -o /etc/yum.repos.d/dagu.repo https://pkg.dagu.sh/rpm/dagu.repo
sudo dnf install dagu-desktop
```

```bash [AppImage]
# Download dagu-desktop_<version>_linux_amd64.AppImage from
# https://github.com/dagucloud/dagu/releases/latest
chmod +x dagu-desktop_<version>_linux_amd64.AppImage
./dagu-desktop_<version>_linux_amd64.AppImage
```

:::

The repository metadata and the `.rpm` packages are signed with the key at <https://pkg.dagu.sh/gpg.key>. dnf asks you to accept it on the first install. Start Dagu Desktop from the application menu, or run `dagu-desktop`.

The `preview` channel holds prereleases. To get them, add a second line to `/etc/apt/sources.list.d/dagu.list` with `preview` in place of `stable`, or set `enabled=1` in the `[dagu-preview]` section of `/etc/yum.repos.d/dagu.repo`. The package manager then installs whichever version is newer.

## First Start

Dagu Desktop runs the Dagu profile that the `dagu` command gets in your login environment, from your login shell or, on Windows, your user environment variables: the same config file, workflows, and data. Before it starts Dagu, it checks that profile:

- When the profile already holds workflows, it asks whether to run them in the background (**Run Them in the Background**) or to start with a separate, empty profile (**Use a Separate Profile**).
- When another Dagu may serve the profile, it asks first. See [Existing Installs](#existing-installs).
- When the profile cannot run in Dagu Desktop, it says why and offers a separate, empty profile. See [Eligible Profiles](#eligible-profiles).

**Cancel** quits Dagu Desktop without a choice, so the next start asks again.

Dagu Desktop then registers its background service, starts Dagu, and shows the Web UI signed in:

- On a profile without users, it creates an administrator named after your OS account, or `admin` when the account has no usable name, with a random browser password that it keeps in the OS keychain.
- On a profile with users, it asks in a native dialog for the username and password of an enabled administrator, until one signs in, and opens the Web UI as that user. On Linux, the dialog needs `zenity` or `kdialog`.

A welcome panel shows the data folder and the web address, and, on macOS and Linux, offers to install the [command line tool](#command-line-tool). When your shell sets credentials in `DAGU_*` variables, it lists them and offers to keep them in the keychain, so that the background service gets them too. It also lists the `DAGU_*` settings of your shell that it does not pass to Dagu.

## Background Service

Dagu runs as a service of your OS account, outside the app. Closing the window keeps Dagu running, with its icon in the menu bar or tray. **Quit Dagu Desktop** stops Dagu until the app opens again; see [The Tray](#the-tray).

| OS | Service | Runs |
| --- | --- | --- |
| macOS | A launchd agent of `Dagu Desktop Service.app`, listed in System Settings under **Login Items** | From login to logout |
| Windows | A Task Scheduler task named `Dagu Desktop-` and your account's SID | While you are signed in |
| Linux, package | The systemd user unit `dagu-desktop.service` | From boot, also after logout |
| Linux, AppImage | The systemd user unit `dagu-desktop-appimage.service` | From boot, also after logout |

- The service restarts Dagu when it exits unexpectedly.
- On macOS and Windows, logging out ends runs in progress, as it ends every other process of the session. For Dagu that keeps running while nobody is signed in to Windows, use the [Windows service installer](/getting-started/installation/windows).
- On Linux, registering the service turns on lingering through logind, which polkit allows for your own account without a password. The systemd user manager then starts at boot and keeps running after logout. Lingering that is already on stays as it is. When logind refuses, Dagu runs from login to logout, and the tray shows `Without lingering, Dagu runs only while you are logged in`.
- At boot on Linux, the keychain is locked. Dagu starts without the credentials kept there, and restarts with them once a login unlocks it.
- On Linux without a systemd user manager, Dagu runs only while the app is open.
- Dagu listens on `127.0.0.1` only. The first start takes port 8080, or a free port when 8080 is taken, and keeps that port.
- The service log is `logs/service.log` in the [Dagu Desktop folder](#files). **Show Logs** opens it.

The app itself also opens at login, in the tray, or in its window when the desktop has no tray, so that its icon shows while Dagu runs in your login session.

## The Tray

The menu bar icon on macOS, or the tray icon on Windows and Linux, shows the state of the Web UI and of the scheduler:

| Line | States |
| --- | --- |
| Web UI | `Dagu is ready`, `Dagu is starting`, `Dagu is stopping`, `Dagu is stopped`, `Dagu failed` |
| Scheduler | `Scheduler: active`, `Scheduler: starting`, `Scheduler: on standby`, `Scheduler: not running`, `Scheduler: unknown` while the window cannot reach Dagu |

Lines below them explain a failure or a wait; see [Failure Messages](#failure-messages). The menu holds:

| Item | What it does |
| --- | --- |
| **Open Dagu** | Opens the window |
| **Open in Browser** | Opens the Web UI in your browser, at the address that Dagu reports, such as `http://127.0.0.1:8080`. Browsers sign in with the browser password |
| **Stop Dagu…** or **Start Dagu** | Stops or starts the background service. See [Stop Dagu](#stop-dagu) |
| **Open Data Folder** | Opens the profile's data folder |
| **Show Logs** | Opens the service log |
| **Check for Updates…** | Checks for a new version. See [Updates](#updates) |
| **Settings…** | Opens Settings |
| **Quit Dagu Desktop** | Stops Dagu and closes the app. Schedules wait and runs in progress finish. Opening the app, by you or at login, starts Dagu again. A Dagu stopped with **Stop Dagu…** stays stopped until **Start Dagu** |

On macOS, Dagu Desktop lives in the menu bar, with no Dock icon and no entry in the Cmd+Tab switcher. Cmd+Q closes its windows and Cmd+W the current one; the app, its icon, and Dagu keep running.

On Linux without a tray, such as GNOME without an indicator extension, the window has a **Dagu** menu with the same items. Its quit item only ends the app: **Quit Dagu Desktop (Dagu keeps running)**, or **Quit Dagu Desktop (Dagu stops)** without a systemd user manager.

## Stop Dagu

**Stop Dagu…** asks first, then stops the background service:

- Schedules stop firing, and Dagu starts no new runs. Queued runs stay queued.
- Runs in progress keep running and record their results. A managed OpenCode step loses its OpenCode server, which stops with Dagu; see [Resume, Retry, and Restarts](/step-types/harness/opencode#resume-retry-and-restarts). A worker of the Dagu Desktop coordinator cancels its runs after 5 minutes without that coordinator; see [Coordinator Outages](/server-admin/distributed/workers/#coordinator-outages).
- Dagu stays stopped, also after you log in again, until **Start Dagu**. The stop of **Quit Dagu Desktop** lasts only until the app opens again.

Updates, **Settings** changes that restart Dagu, and crashes of the app or the service never end runs either.

## Settings

| Section | Settings |
| --- | --- |
| Web | The port of the Web UI. Saving restarts Dagu; runs in progress keep running |
| Coordinator | **Run a coordinator for workers on this computer**. It listens on `127.0.0.1` with built-in TLS and the peer token. Settings shows its address and CA certificate, and **Show Peer Token…** shows the token that workers on this computer need |
| Browser sign-in | **Show Password…** and **Set New Password…** for the browser password |
| Command line tool | **Install the Command Line Tool…** (macOS, Linux) |
| MCP clients | Sets up an MCP client (macOS, Linux). See [MCP Clients](#mcp-clients) |

Settings also holds **Remove Background Service…** on macOS and **Remove Dagu Desktop…** in the AppImage. See [Uninstall](#uninstall).

The window acts as the desktop user and has no **Sign out**. Password changes and remote nodes are available in the browser.

## Command Line Tool

**Install the Command Line Tool…**, in the welcome panel or Settings, links `~/.local/bin/dagu` to a copy of the app's `dagu` in the [Dagu Desktop folder](#files) and offers to add `~/.local/bin` to your `PATH`. On Windows, the installer adds `%LOCALAPPDATA%\Dagu Desktop\bin` to `PATH`. Dagu Desktop never replaces a `dagu` that another method installed.

This `dagu` uses the Dagu Desktop profile, so it sees the same workflows and runs as the app:

- `DAGU_HOME` and the `DAGU_*` path variables do not move it to another profile. It prints a warning and goes on:

  ```text
  DAGU_DATA_DIR is ignored: this dagu uses the Dagu Desktop profile. Pass --dagu-home or --config to use another profile.
  ```

- `--dagu-home` or `--config` selects another profile for one command.
- It updates with the app. `dagu upgrade` refuses it and points to Dagu Desktop.

## MCP Clients

Settings sets up Claude Code, Claude Desktop, Cursor, and VS Code. Choose the client and a role, then **Set Up**. Dagu Desktop creates an API key with that role, named after the client, such as `Cursor (Dagu Desktop)`, and adds Dagu to the client's configuration. Setting a client up again replaces its key. Restart the client if it is open.

The configuration runs [`dagu mcp`](/getting-started/cli#mcp), which relays MCP over the local socket of Dagu Desktop, not over the TCP port:

```json
{
  "mcpServers": {
    "dagu": {
      "command": "/Users/alice/Library/Application Support/Dagu Desktop/bin/dagu",
      "args": ["mcp"],
      "env": {"DAGU_MCP_API_KEY": "<the client's API key>"}
    }
  }
}
```

The client acts as the API key, with its role. While Dagu is stopped, each call returns `Dagu is not running`, and calls work again once it is back.

## Updates

The DMG, the Windows installer, and the AppImage update themselves:

1. Dagu Desktop checks for a new version when it starts, once a day, and on **Check for Updates…**. It downloads the new version in the background and checks its signature and SHA-256 hash.
2. The menu shows **Restart to Update to `<version>`**. After a quit without it, the next start downloads it again.
3. The new version takes over the background service when it starts. Scheduling pauses for a few seconds, and runs in progress keep running. Until then, the service keeps running the previous version, also across restarts.

When Dagu is not ready a minute after an update, the tray shows `The updated Dagu is not ready` and offers **Get Dagu `<version>`…**, the release page of the previous version. It offers none once the new version has migrated your data, which the previous version cannot read.

A new version that must migrate your data first starts no runs and waits until no run is running. The tray shows `Update waiting for <n> runs`, then `Dagu is updating its data`.

The apt and dnf packages update with the system, with `sudo apt upgrade` or `sudo dnf upgrade`, and the menu shows **Update with apt** or **Update with dnf**. An upgrade restarts the running service of each user on the new version; runs in progress keep running. A service that cannot restart runs the previous version until it restarts.

Dagu Desktop reads its updates from GitHub Releases: `https://github.com/dagucloud/dagu/releases/download/desktop-stable/latest.json` and its signature, `latest.json.sig`. A prerelease build reads `desktop-preview` in place of `desktop-stable`.

## Existing Installs

Dagu Desktop never starts, stops, or updates a Dagu that another method installed. On the first start, it looks for signs that another Dagu serves the profile:

- the LaunchAgent `local.dagu.server` of the script installer, or the Homebrew service (macOS)
- the systemd service `dagu.service` of the script installer, system or user (Linux)
- the Windows service `Dagu` of the Windows installer
- a running Dagu server or scheduler of the profile

When it finds one, it asks you to stop that Dagu first and choose **Use This Profile**, or to choose **Use a Separate Profile**, which starts with an empty profile in the Dagu Desktop folder. When a running server of the profile has the local socket on, the window opens that server instead. A server without it stays as it is, and the tray offers **Open in Browser** with `Another Dagu serves this profile. Open it in the browser.`

To let a `start-all` or `server` of the same profile that you run yourself open in the window, turn its local socket on and name the user that the window acts as:

```yaml
server:
  local_socket: true
  local_socket_user: alice
```

See [`server.local_socket`](/server-admin/reference#server).

On Linux, one installation, the package or the AppImage, runs the service. The other shows `Dagu runs from the Dagu Desktop package` or `Dagu runs from the Dagu Desktop AppImage`, and offers **Switch to This Installation**.

## Eligible Profiles

Dagu Desktop runs a profile that signs in with Dagu's builtin authentication and has an enabled administrator with a password, or no users yet. A profile with basic authentication runs too, but opens only in the browser. Dagu Desktop leaves any other profile with its existing service, and says why before it starts anything:

| Message | Cause |
| --- | --- |
| `Dagu Desktop needs a private folder on a local disk with a short path: <path>` | The Dagu Desktop folder is open to other accounts, is on a network file system, or makes the socket path longer than the OS allows |
| `This profile also reads the legacy <admin.yaml>: move its settings into <config file>` | A legacy `admin.yaml`, which Dagu Desktop does not read |
| `This profile runs without the web UI (headless: true)` | `headless: true` |
| `This profile runs workflows on workers (default_execution_mode: distributed)` | Distributed execution by default |
| `This profile is served at a fixed address (<key>)` | `public_url`, or `auth.oidc.client_url` |
| `This profile signs in with OIDC` | OIDC |
| `This profile trusts proxy addresses (ip_access.trusted_proxies)` | `ip_access.trusted_proxies` |
| `This profile has no sign-in (auth.mode: none)` | `auth.mode: none` |
| `This profile uses basic authentication, so it opens in the browser` | `auth.mode: basic`. Dagu Desktop runs it, in the browser only |
| `This profile signs in only through a trusted proxy` | Builtin authentication with proxy sign-in only |
| `No administrator of this profile signs in with a password` | No enabled administrator has a password |

Dagu Desktop also runs Dagu only on this computer, whatever the profile says: the Web UI listens on `127.0.0.1`, proxy sign-in is off, and `auth.builtin.initial_admin` is ignored.

## Failure Messages

The tray shows these lines below the states:

| Line | Meaning | What to do |
| --- | --- | --- |
| `Dagu keeps stopping` | Dagu failed to start or exited three times within a minute | **Show Logs** shows why, then **Start Dagu**. See the table below |
| `Port <port> is in use by <program>`, or `Browsers cannot reach Dagu: <error>` | Another program holds the port. The window, the MCP clients, and schedules keep working over the local socket | **Retry** once the port is free, or **Use Another Port** |
| `The window cannot reach Dagu: <error>` | The local socket does not listen. Browsers still reach Dagu | **Open in Browser**, and **Show Logs** for the reason |
| `The window cannot sign in: <reason>` | The service refuses the desktop user, as after the user was deleted or disabled | **Open in Browser** and sign in as another administrator |
| `The scheduler on <host> runs the schedules` | Another scheduler on the same data folder holds the scheduler lock. The Web UI works, and the other scheduler fires the schedules | Stop the other scheduler to fire them here |
| `Another Dagu serves this profile. Open it in the browser.` | A server that Dagu Desktop does not run serves the profile | **Open in Browser**. See [Existing Installs](#existing-installs) |
| `Dagu starts no runs: <reason>` | Dagu runs, but starts no run. On Windows, `Run isolation unavailable` means that Dagu runs inside a job object that would end its runs with it | **Show Logs** |
| `Update waiting for <n> runs` | A new version waits to migrate your data | Let the runs finish |
| `The updated Dagu is not ready` | An update did not start within a minute | **Show Logs**, or **Get Dagu `<version>`…** |
| `Without lingering, Dagu runs only while you are logged in` | logind did not turn on lingering, as when polkit denies it | An administrator can turn it on with `sudo loginctl enable-linger <user>` |
| `Without a systemd user manager, Dagu runs only while Dagu Desktop is open` | Linux without a systemd user manager. Dagu stops when the app quits | Keep the app open |

On macOS, **Allow Dagu Desktop in Login Items** in the menu means that macOS does not let the service start. It opens System Settings, where you turn Dagu Desktop on under **Login Items**.

When Dagu keeps stopping, `service.log` names the reason, such as:

| Log line | What to do |
| --- | --- |
| `This profile cannot run in Dagu Desktop: <message>` | The profile changed after the first start. See [Eligible Profiles](#eligible-profiles) |
| `Dagu Desktop serves only on this computer: <key> is <value>` | Set `coordinator.host` to a loopback address, or turn off `tunnel.enabled` |
| `Dagu Desktop runs the coordinator with built-in TLS only: remove peer.cert_file and peer.key_file` | Remove them, or turn the coordinator off |
| `Store key missing for <data folder>: set the key that encrypted it in DAGU_ENCRYPTION_KEY or <key file>` | The key that encrypts secrets and contexts is gone. Restore it |
| `Store key for <data folder> differs from the one Dagu Desktop recorded` | Another key than the one Dagu Desktop recorded. Restore the original key |
| `Another Dagu serves this profile (process <pid>)` | Stop the other Dagu, then **Start Dagu** |

On Windows, the window needs a WebView2 runtime recent enough for it. When it is older, or a Microsoft Edge WebView2 policy sets browser arguments for Dagu Desktop, the app says so and offers **Open in Browser**.

## Uninstall

Every method keeps your workflows and run history.

| Install | Remove |
| --- | --- |
| macOS | In **Settings**, choose **Remove Background Service…**, then delete Dagu Desktop from **Applications** |
| Windows | Uninstall Dagu Desktop from **Settings > Apps**. The uninstaller stops Dagu, removes the background service, and takes `dagu` off `PATH` |
| Linux, package | `sudo apt remove dagu-desktop` or `sudo dnf remove dagu-desktop` |
| Linux, AppImage | In **Settings**, choose **Remove Dagu Desktop…**, then delete the AppImage |

- Runs in progress keep running.
- On Linux, **Remove Dagu Desktop…** turns off lingering that Dagu Desktop turned on. Package removal leaves it on; `loginctl disable-linger` turns it off.
- On macOS, an app deleted without **Remove Background Service…** leaves the service running from its own copy. It stays in System Settings under **Login Items**. Install and open Dagu Desktop again, then remove the service in Settings.
- Package removal stops the service of every user and waits for it. When a service does not stop within two minutes, removal fails and names the user and the process: end the process, then remove the package again.

## Files

The Dagu Desktop folder holds the app's settings, the service log, and the copies of Dagu that the service runs:

| OS | Dagu Desktop folder |
| --- | --- |
| macOS | `~/Library/Application Support/Dagu Desktop` |
| Linux | `~/.local/share/dagu-desktop` |
| Windows | `%LOCALAPPDATA%\Dagu Desktop` |

Workflows and run history stay in the profile's own folders. **Open Data Folder** opens its data folder. A separate profile lives in `profile/` of the Dagu Desktop folder.
