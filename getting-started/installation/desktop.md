---
description: Install Dagu Desktop on macOS, Windows, or Linux. The app runs Dagu in the background for your user account, with a menu bar or tray icon, notifications, and updates.
---

# Dagu Desktop (Beta)

Dagu Desktop is an app that runs Dagu on your own computer. It starts Dagu as a background service for your user account, shows the UI in its own window, and adds an icon to the menu bar (macOS) or system tray (Windows, Linux). Schedules keep running after you close the window.

Use it on a workstation. On a server, use a [script installer, package, Docker, or Helm](/getting-started/installation/). Dagu Desktop ships with each Dagu release and carries the `dagu` of the same version.

## Downloads

Each download link below serves the installer of the newest release. The [latest release](https://github.com/dagucloud/dagu/releases/latest) lists every file, including the `.deb` and `.rpm` packages. Only the apt and dnf packages need administrator rights.

| OS | Architecture | Download | Release asset | Requirements |
| --- | --- | --- | --- | --- |
| macOS | Apple silicon and Intel | [DMG](https://dagu.sh/api/desktop-download/macos) | `dagu-desktop_<version>_darwin_universal.dmg` | macOS 13 or later |
| Windows | x64 | [Setup](https://dagu.sh/api/desktop-download/windows-x64) | `dagu-desktop_<version>_windows_amd64-setup.exe` | Microsoft Edge WebView2 Runtime. The installer downloads it when Windows lacks it. |
| Windows | arm64 | [Setup](https://dagu.sh/api/desktop-download/windows-arm64) | `dagu-desktop_<version>_windows_arm64-setup.exe` | Same as x64 |
| Linux | x86_64 | [AppImage](https://dagu.sh/api/desktop-download/linux-x64) | `dagu-desktop_<version>_linux_amd64.AppImage`, `.deb`, `.rpm` | A systemd user manager for the background service. The `.deb` and `.rpm` need WebKitGTK 4.1. |
| Linux | arm64 | [AppImage](https://dagu.sh/api/desktop-download/linux-arm64) | `dagu-desktop_<version>_linux_arm64.AppImage`, `.deb`, `.rpm` | Same as x86_64 |

The macOS app is signed and notarized, and the Windows installers are signed. See [Verify Releases](/server-admin/verify-releases#dagu-desktop).

## Install

### macOS

1. Open the DMG.
2. Drag **Dagu Desktop** to **Applications**, or to `~/Applications` without administrator rights.
3. Open Dagu Desktop.

If macOS has not allowed the app's background item, the menu shows **Allow Dagu Desktop in Login Items**, which opens System Settings.

### Windows

Run the setup for your architecture. It installs for your user only, into `%LOCALAPPDATA%\Dagu Desktop`. The **Command Line Tool** page has **Add dagu to PATH**, checked by default. The installer shows its pages in the language of Windows.

### Linux

Use the AppImage, or install the `dagu-desktop` package from the [Dagu package repository](/getting-started/installation/linux#apt-and-dnf):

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

Then open **Dagu Desktop** from the applications menu, or run `dagu-desktop`. The packages target Ubuntu 22.04, Debian 12, Fedora 40, and later releases. RHEL 9 is not supported.

The package installs the app in `/usr/lib/dagu-desktop` and does not add `/usr/bin/dagu`. To use `dagu` in a terminal, see [Command Line Tool](#command-line-tool). The `dagu` and `dagu-desktop` packages are separate: one is a system service, the other a per-user app.

The tray icon needs AppIndicator support. On GNOME without an indicator extension, Dagu Desktop stays a normal window, and its menu bar holds the controls of the tray.

## First Start

On a computer without Dagu, the app sets everything up by itself:

1. It registers the background service and starts Dagu.
2. It creates an administrator named after your OS account, with a password for browsers. The password is kept in the system keychain.
3. It opens the window, signed in as that administrator.

The **Welcome** panel opens on the first start. It sets the display language, turns on notifications, shows the data folder and web address, and offers [Install CLI](#command-line-tool). When your shell exports `DAGU_*` credentials, it lists them and **Keep in Keychain** stores the ones you choose for background runs.

### If You Already Use Dagu {#existing-dagu}

The app calls the configuration, workflows, and run history that Dagu works with a **profile**. It is not a [runtime profile](/web-ui/profiles), which holds variables for runs.

Dagu Desktop uses the profile of your login shell: the same `config.yaml`, workflows, and run history that `dagu` in your terminal uses, including a `DAGU_HOME` that your shell sets. Before it starts Dagu, it may ask one of these:

| Question | Choices |
| --- | --- |
| Your profile already holds workflows | **Run Them in the Background** runs them on their schedules. **Use a Separate Profile** starts with an empty profile and leaves them alone. |
| Another Dagu may use this profile, such as the script installer's service, a Homebrew service, or the Windows service | Stop the other Dagu first, then choose **Use This Profile**. Or choose **Use a Separate Profile**. |
| The profile cannot run in Dagu Desktop | **Use a Separate Profile**. The profile stays with its existing service. |

**Cancel** quits the app and records nothing, so the next start asks again. To change the choice later, use **Settings > Profile**.

- **Users:** when the profile already has users, the app asks once for the username and password of an administrator, and opens Dagu as that user. It never changes that account's password. On Linux the prompt needs `zenity` or `kdialog`. When the profile has no users, the app creates the administrator as above.
- **Another Dagu:** Dagu Desktop never starts, stops, or updates a Dagu that another method installed. When another Dagu already serves the profile, the tray shows its address instead.

::: details Profiles that Dagu Desktop cannot run
The message names the reason. Such profiles include:

- Those that set `headless: true`, `default_execution_mode: distributed`, `public_url`, OIDC, `ip_access.trusted_proxies`, or `auth.mode: none`
- Those without an administrator who signs in with a password

A profile with `auth.mode: basic` runs, but opens in the browser instead of the window.
:::

### Use a Browser Instead of the Window

Open the web address from **Settings > Local service**, and sign in. When Dagu Desktop created the user, **Show password…** there shows the browser password, and **Set new password…** replaces it. The window itself has no **Sign out**.

## Everyday Use

### Tray and Menu Bar

The menu starts with a status line. Its dot is green while Dagu runs, yellow while it starts, stops, or has paused schedules, gray while stopped, and red after a failure. The menu then has:

- **Open Dagu** and **Settings…**
- **Troubleshoot**: **Show Logs** and **Open Data Folder**
- **Waiting for Approval** and **Failed Runs**, with the latest failed run of each DAG in the last 24 hours. Click a run to open it.
- **Check for Updates…**, **Pause Schedules** or **Resume Schedules**, and **Quit Dagu Desktop**

**Pause Schedules** stops scheduled runs. Runs in progress continue, and you can still start runs manually.

Closing the window leaves the app in the tray. On macOS, the app also shows in the Dock and app switcher while a window is open, and Cmd+Q closes the windows but keeps the menu bar icon.

**Quit Dagu Desktop** in the tray stops Dagu and quits. Dagu stays stopped and starts no runs until the app opens again. Runs in progress keep running, with two exceptions: a step in a [managed OpenCode session](/step-types/harness/opencode#managed-sessions) ends, and so does a run on a worker that cannot reach Dagu for too long.

Logging out or shutting down does not count as a quit: Dagu starts again by itself afterwards. Shutting down, and on macOS and Windows also logging out, ends the runs in progress. On a Linux desktop without a tray, quitting the app does not stop Dagu.

### Background Service

| OS | Service | Dagu runs |
| --- | --- | --- |
| macOS | A login item of the app | From login to logout |
| Windows | A Task Scheduler task | From logon to logout |
| Linux | The systemd user unit `dagu-desktop.service` (package) or `dagu-desktop-appimage.service` (AppImage) | From boot, also after logout. For this, the app turns on the systemd setting called lingering for your user. If the system refuses, Dagu and its runs end at logout. |

Without a systemd user manager, Dagu runs only while Dagu Desktop is open. On macOS and Linux, workflow steps get the `PATH` of your login shell.

When both the package and the AppImage are installed, only one of them owns the service. The other offers **Switch to This Installation**.

### Start at Login

**Settings > Startup** has two switches, both on by default:

- **Launch at login** opens Dagu Desktop when you sign in.
- **Start minimized** keeps the window closed on that launch. It needs a tray.

Both apply to the app only. The background service starts on its own.

### Notifications

Dagu Desktop notifies you when a run fails, waits for approval, is rejected, is aborted, partially succeeds, or succeeds. Click a notification to open the run. When more than three runs of one status change at once, one notification covers them. The app also notifies you when an update is ready to install; see [Updates](#updates).

Turn notifications on in the Welcome panel or **Settings > Notifications**, where each status of a run, and **Updates**, has its own switch. The first time, the OS asks for permission. Afterwards the button opens the OS notification settings for the app.

### Other Settings

- **Local service:** the web port, browser sign-in, and the coordinator for workers on this computer. The first start takes port 8080 when it is free, else another port. Dagu listens on `127.0.0.1` only. Port and coordinator changes restart Dagu; runs in progress continue.
- **Keyboard:** **Customize…** changes the shortcuts of the window.
- **Language:** see [Language](#language).
- **Maintenance:** **Third-party notices** (macOS and Linux) and **Remove Dagu Desktop…** (macOS and AppImage).

## Command Line Tool

On macOS and Linux, **Install CLI…** in the Welcome panel or **Settings > Developer tools** links `~/.local/bin/dagu` to the app's `dagu`. It offers to add `~/.local/bin` to `PATH` in your shell's startup file. It never replaces a `dagu` that another method installed there.

On Windows, the installer puts `dagu.exe` in `%LOCALAPPDATA%\Dagu Desktop\bin` and adds that folder to your user `PATH` when **Add dagu to PATH** is checked.

This `dagu` uses the Dagu Desktop profile. It ignores `DAGU_HOME` and the other path variables, with a warning; pass `--dagu-home` or `--config` to use another profile. Dagu Desktop updates it, so `dagu upgrade` refuses and prints `Update from Dagu Desktop`.

### Connect an AI Client over MCP {#mcp-clients}

On macOS and Linux, **Settings > Developer tools > MCP client** connects an AI client to Dagu:

1. Choose the client. The app sets up Claude Code, Codex, Gemini CLI, GitHub Copilot (the CLI and VS Code), opencode, Qwen Code, Factory Droid, Amp, Kilo CLI, Cline, Kiro, pi, Cursor, Claude Desktop, and Devin Desktop. Only clients that have run in your account are listed.
2. Choose the role of its key, from **Viewer** to **Admin**. The default is **Developer**.
3. Click **Set up**, then restart the client if it is open.

Setup creates an [API key](/server-admin/authentication/api-keys) with that role and writes it to the client's configuration, which runs `dagu mcp`. Running setup again replaces the client's key.

## Language

The app's own text, the tray, dialogs, panels, and notifications, comes in English, Japanese, Simplified Chinese, German, and French. Until you pick one, it follows the language of the OS, else English.

Pick a language with **Display language** in the Welcome panel or **Settings > Language**, or in the UI of the window. A pick in one place changes the other, and the window's UI follows it. A browser keeps its own choice. Messages that come from Dagu or the OS stay in their own language.

## Updates

| Installed from | How it updates |
| --- | --- |
| DMG, Windows installer, AppImage | The app checks at start, daily, and on **Check for Updates…**, and downloads in the background. A finished download posts a notification, and the menu offers **Restart to Update to &lt;version&gt;**. The UI's update banner in the window has **Update now**. |
| apt or dnf package | With the system, such as `sudo apt upgrade` or `sudo dnf upgrade`. The menu shows **Update with apt** or **Update with dnf**. |

The notification's **Restart to Update** button restarts with the update at once. Clicking the notification asks first, as **Check for Updates…** does when it finds an update. To stop these notifications, turn off **Updates** in **Settings > Notifications**; the app still checks for and downloads updates. An update that you do not install is downloaded again, with a new notification, the next time the app starts.

A stable release of the app follows the stable channel. A prerelease build follows the preview channel, which also receives stable releases. The app installs only an update whose signature verifies.

After the restart, the background service runs the new version. Schedules pause for a few seconds, and runs in progress keep running. When the new version must migrate data while runs are active, the menu shows **Update waiting for N runs** until they finish. To update at once, open the window and choose **Stop N runs and update**.

When the new version is not ready a minute after it takes over, the menu says **The updated Dagu is not ready**. Unless the new version may have migrated the data, it also offers **Get Dagu &lt;version&gt;…**, which opens the release page of the previous version. To go back from v3.0 to v2 after the data was migrated, see [Go Back to v2](/server-admin/upgrade-to-v3#roll-back).

## Where Data Lives

Workflows, run history, and logs stay in the [profile](#existing-dagu) that the app uses: the one of your login shell, or with **Use a Separate Profile**, the `profile` folder inside the Desktop folder. **Troubleshoot > Open Data Folder** opens the profile's data folder.

The app keeps its own files in the Desktop folder:

| OS | Desktop folder |
| --- | --- |
| macOS | `~/Library/Application Support/Dagu Desktop` |
| Windows | `%LOCALAPPDATA%\Dagu Desktop` |
| Linux | `~/.local/share/dagu-desktop` |

It holds `settings.json`, the service log `logs/service.log` (**Show Logs**), the `dagu` that **Install CLI** links to, and downloaded updates.

## Uninstall

Each method stops Dagu and removes the background service. Runs in progress keep running. Workflows and run history stay; delete them yourself to remove the data.

- **macOS:** in **Settings > Maintenance**, click **Remove Dagu Desktop…**, then **Remove and Quit**. Then move the app to the Trash. Deleting the app alone leaves its service running, and reopening the app restores it.
- **Windows:** uninstall **Dagu Desktop** from **Settings > Apps**. The uninstaller also removes `dagu.exe` and its `PATH` entry.
- **AppImage:** in **Settings > Maintenance**, click **Remove Dagu Desktop…**, then **Remove and Quit**. Then delete the AppImage. Removal also turns off the lingering that Dagu Desktop turned on.
- **Package:** remove it with the package manager:

  ::: code-group

  ```bash [apt]
  sudo apt remove dagu-desktop
  ```

  ```bash [dnf]
  sudo dnf remove dagu-desktop
  ```

  :::

  Removal stops the service of every user. It fails, and names the user, while a service keeps running. It leaves lingering on; turn it off with `loginctl disable-linger`.

The `~/.local/bin/dagu` link that **Install CLI** made stays; delete it yourself.
