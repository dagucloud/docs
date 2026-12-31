---
description: Choose how to install Dagu on macOS, Linux, Windows, Docker, Kubernetes, GitHub Actions, npm, or from source, or as the Dagu Desktop app, and find where it keeps its files.
---

# Installation

Dagu is a single binary with the UI built in. Every method on this page installs the same `dagu`, so choose by where it will run:

- **On your own computer:** use Dagu Desktop for an app with a window. For the command line, use Homebrew (macOS), the script installer (Linux), or the graphical installer (Windows).
- **On a shared server:** use a script installer with a background service, an apt or dnf package, Docker, or Helm.
- **In a CI job:** use the setup-dagu action on GitHub Actions, or npm.

## Compare the Methods

A background service keeps the UI and the schedules running without a terminal. The first admin account is what you sign in to the UI with.

| Method | Platforms | Background service | First admin account | Guide |
| --- | --- | --- | --- | --- |
| Dagu Desktop | macOS, Windows, Linux | Per-user service, with a menu bar or tray icon | Created by the app | [Dagu Desktop](/getting-started/installation/desktop) |
| Script installer | macOS, Linux | A LaunchAgent on macOS, systemd on Linux | Created by the installer | [macOS](/getting-started/installation/macos), [Linux](/getting-started/installation/linux) |
| apt or dnf package | Linux | systemd: `systemctl enable --now dagu` | On first visit | [Linux](/getting-started/installation/linux#apt-and-dnf) |
| Homebrew | macOS, Linux | `brew services start dagu` | On first visit | [macOS](/getting-started/installation/macos#homebrew) |
| Graphical installer | Windows | Windows service | On first visit | [Windows](/getting-started/installation/windows) |
| PowerShell or CMD installer | Windows | Windows service | Created by the installer | [Windows](/getting-started/installation/windows#powershell) |
| npm | macOS, Linux, Windows | None | On first visit | [npm](/getting-started/installation/npm) |
| Scoop | Windows | None | On first visit | [Windows](/getting-started/installation/windows#install) |
| Release archive | macOS, Linux, Windows | None | On first visit | [macOS](/getting-started/installation/macos#install), [Linux](/getting-started/installation/linux#install), [Windows](/getting-started/installation/windows#install) |
| Docker | Any Docker host | The container | On first visit | [Docker](/getting-started/installation/docker) |
| Helm chart | Kubernetes | A Deployment | On first visit | [Kubernetes](/getting-started/installation/kubernetes) |
| setup-dagu action | GitHub Actions runners | None | Not needed | [GitHub Actions](/getting-started/installation/github-actions) |
| Source build | Any Go toolchain | None | On first visit | [Build from Source](/getting-started/installation/source) |

**On first visit** means that Dagu asks you to create the account when you first open the UI. To use `dagu` in a terminal with Dagu Desktop, set up its [Command Line Tool](/getting-started/installation/desktop#command-line-tool).

## What the Script Installers Do

`installer.sh` (macOS, Linux), `installer.ps1`, and `installer.cmd` (Windows) run a guided setup:

1. Download the release for your OS and architecture, verify its checksum, and install `dagu`.
2. Add the install directory to your `PATH`.
3. Register Dagu as a background service: systemd on Linux, a LaunchAgent on macOS, or a Windows service.
4. Create the first admin account, sign in once to confirm it works, then remove the password from the service files. When the data directory already has users, the wizard keeps them and asks for no account.
5. Install the [Dagu AI skill](/ai/skills) for the AI coding tools it detects.

### Installer Flags

Flags answer the setup questions ahead of time. With `--no-prompt`, or when no terminal is attached, the installer asks nothing and installs without a service unless `--service yes` is given. The [macOS](/getting-started/installation/macos#script-installer), [Linux](/getting-started/installation/linux#choose-the-service-scope), and [Windows](/getting-started/installation/windows#powershell) pages show a full command.

| `installer.sh` | `installer.ps1` / `installer.cmd` | Purpose |
| --- | --- | --- |
| `--version <tag>` | `-Version <tag>` | Install a release such as `v2.32.0` instead of the latest. |
| `--install-dir <path>` | `-InstallDir <path>` | Install directory. `--prefix` is an alias. |
| `--service yes\|no` | `-Service yes\|no` | Run Dagu as a background service. |
| `--host <host>` | `-HostAddress <host>` | UI address. Default `127.0.0.1`. |
| `--port <port>` | `-Port <port>` | UI port. Default `8080`. |
| `--admin-username <name>` | `-AdminUsername <name>` | First admin account name. |
| `--admin-password <pass>` | `-AdminPassword <pass>` | First admin password, at least 8 characters. |
| `--open-browser yes\|no` | `-OpenBrowser yes\|no` | Open the UI when setup finishes. |
| `--no-prompt` | `-NoPrompt` | Ask no questions. |
| `--dry-run` | `-DryRun` | Print the plan without changing anything. |
| `--verbose` | `-VerboseMode` | Show command output. |
| `--uninstall` | `-Uninstall` | Remove Dagu. See [Uninstall](/getting-started/installation/uninstall). |

The installer also replaces a Dagu that is already in the install directory. If that one has a newer major version than the latest release, such as a [pre-release](/server-admin/self-upgrade#pre-releases) of the next one, the installer stops, because the older version may not read its data. To install the older version anyway, name it with `--version`.

These flags exist on some systems only:

- **Linux:** `--service-scope user|system` makes the systemd service per-user or system-wide.
- **macOS and Linux:** `--working-dir <path>` sets the directory for temporary files, when `/tmp` is small or read-only.
- **Windows:** `-CoordinatorPort <port>` sets the port that workers connect to. The default is `50055`.

## Where Dagu Keeps Files

By default, Dagu keeps your workflows and settings in one folder of your user account, and run history in another:

| What | Linux | macOS | Windows |
| --- | --- | --- | --- |
| Workflows (`dags/`), server settings (`config.yaml`), defaults for all workflows (`base.yaml`) | `~/.config/dagu/` | `~/.config/dagu/` | `%USERPROFILE%\.config\dagu\` |
| Run history (`data/`) and logs (`logs/`) | `~/.local/share/dagu/` | `~/Library/Application Support/dagu/` | `%LOCALAPPDATA%\dagu\` |

A background service set up by an installer keeps everything in one directory instead, with workflows in `dags/`:

| Installed as | Directory |
| --- | --- |
| macOS LaunchAgent, Linux user service | `~/.dagu` |
| Linux system service, apt or dnf package | `/var/lib/dagu` |
| Windows service | `C:\ProgramData\Dagu` |
| Docker image | `/var/lib/dagu` inside the container |

Once `~/.dagu` exists, the `dagu` command uses it too. Run `dagu config` to print every path that Dagu uses on your machine. Dagu Desktop uses the same files as `dagu` in your terminal, or separate ones; see [Where Data Lives](/getting-started/installation/desktop#where-data-lives).

To keep everything in one folder of your choice, set the environment variable `DAGU_HOME`. To move one part, set `DAGU_DAGS_DIR`, `DAGU_LOG_DIR`, or `DAGU_DATA_DIR`. See [Configuration](/server-admin/configuration#dagu-home) for the full layout.

## Verify

```bash
dagu version
```

```text
2.32.0
```

Then follow the [Quickstart](/getting-started/quickstart) to run a first workflow. To remove Dagu later, see [Uninstall](/getting-started/installation/uninstall).
