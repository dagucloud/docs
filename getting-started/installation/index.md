---
description: Choose how to install Dagu on macOS, Linux, Windows, Docker, Kubernetes, GitHub Actions, npm, or from source, or as the Dagu Desktop app (beta), and find where it keeps its files.
---

# Installation

Dagu is a single binary with the Web UI built in. Pick the method that matches where it will run; every method installs the same `dagu` command. Dagu Desktop wraps it in an app and puts it on `PATH` only through its [Command Line Tool](/getting-started/installation/desktop#command-line-tool) setup.

| Method | Platforms | Background service | First admin account | Guide |
| --- | --- | --- | --- | --- |
| Dagu Desktop (beta) | macOS, Windows, Linux | Per-user service, with a menu bar or tray icon | Created by the app | [Dagu Desktop](/getting-started/installation/desktop) |
| Script installer | macOS, Linux | LaunchAgent or systemd | Created by the installer | [macOS](/getting-started/installation/macos), [Linux](/getting-started/installation/linux) |
| apt or dnf package | Linux | systemd: `systemctl enable --now dagu` | On first visit | [Linux](/getting-started/installation/linux#apt-and-dnf) |
| Homebrew | macOS, Linux | `brew services start dagu` | On first visit | [macOS](/getting-started/installation/macos#homebrew) |
| Graphical installer | Windows | Windows service | On first visit | [Windows](/getting-started/installation/windows) |
| PowerShell or CMD installer | Windows | Windows service | Created by the installer | [Windows](/getting-started/installation/windows#powershell) |
| npm | macOS, Linux, Windows | None | On first visit | [npm](/getting-started/installation/npm) |
| Docker | Any Docker host | The container | On first visit | [Docker](/getting-started/installation/docker) |
| Helm chart | Kubernetes | A Deployment | On first visit | [Kubernetes](/getting-started/installation/kubernetes) |
| setup-dagu action | GitHub Actions runners | None | Not needed | [GitHub Actions](/getting-started/installation/github-actions) |
| Source build | Any Go toolchain | None | On first visit | [Build from Source](/getting-started/installation/source) |

**Not sure?** On a laptop, use Dagu Desktop (beta), or Homebrew (macOS), the script installer (Linux), or the graphical installer (Windows). On a shared server, use a script installer with a background service, an apt or dnf package, Docker, or Helm.

## What the Script Installers Do

`installer.sh` (macOS, Linux), `installer.ps1`, and `installer.cmd` (Windows) run a guided setup:

1. Download the release for your OS and architecture, verify its checksum, and install `dagu`.
2. Add the install directory to your `PATH`.
3. Register Dagu as a background service: systemd on Linux, a LaunchAgent on macOS, or a Windows service.
4. Create the first admin account, sign in once to confirm it works, then remove the password from the service files. When the data directory already has users, the wizard keeps them and asks for no account.
5. Install the [Dagu AI skill](/ai/skills) for the AI coding tools it detects.

The Windows graphical installer installs the binary, adds it to `PATH`, and registers the service. The apt and dnf packages install the binary and a systemd service that you start. Homebrew, npm, Scoop, Docker, Helm, and manual downloads install the binary or image only. With all of these, Dagu asks for the admin account on the first visit to the Web UI.

### Installer Flags

Flags answer the setup questions ahead of time. With `--no-prompt`, or when no terminal is attached, the installer asks nothing and installs without a service unless `--service yes` is given.

| `installer.sh` | `installer.ps1` / `installer.cmd` | Purpose |
| --- | --- | --- |
| `--version <tag>` | `-Version <tag>` | Install a release such as `v2.28.1` instead of the latest. |
| `--install-dir <path>` | `-InstallDir <path>` | Install directory. `--prefix` is an alias. |
| `--service yes\|no` | `-Service yes\|no` | Run Dagu as a background service. |
| `--service-scope user\|system` | | Linux only: per-user or system-wide systemd unit. |
| `--host <host>` | `-HostAddress <host>` | Web UI address. Default `127.0.0.1`. |
| `--port <port>` | `-Port <port>` | Web UI port. Default `8080`. |
| | `-CoordinatorPort <port>` | Coordinator port. Default `50055`. |
| `--admin-username <name>` | `-AdminUsername <name>` | First admin account name. |
| `--admin-password <pass>` | `-AdminPassword <pass>` | First admin password, at least 8 characters. |
| `--open-browser yes\|no` | `-OpenBrowser yes\|no` | Open the Web UI when setup finishes. |
| `--working-dir <path>` | | Directory for temporary files, when `/tmp` is small or read-only. |
| `--no-prompt` | `-NoPrompt` | Ask no questions. |
| `--dry-run` | `-DryRun` | Print the plan without changing anything. |
| `--verbose` | `-VerboseMode` | Show command output. |
| `--uninstall` | `-Uninstall` | Remove Dagu. See [Uninstall](/getting-started/installation/uninstall). |

## Where Dagu Keeps Files

Without `DAGU_HOME`, Dagu splits configuration and data into standard per-user directories:

| What | Linux | macOS | Windows |
| --- | --- | --- | --- |
| Workflows (`dags/`), `config.yaml`, `base.yaml` | `~/.config/dagu/` | `~/.config/dagu/` | `%USERPROFILE%\.config\dagu\` |
| Run history (`data/`) and logs (`logs/`) | `~/.local/share/dagu/` | `~/Library/Application Support/dagu/` | `%LOCALAPPDATA%\dagu\` |

A background service set up by an installer keeps everything in one directory instead, with workflows in `dags/`:

| Installed as | Directory |
| --- | --- |
| macOS LaunchAgent, Linux user service | `~/.dagu` |
| Linux system service, apt or dnf package | `/var/lib/dagu` |
| Windows service | `C:\ProgramData\Dagu` |
| Docker image | `/var/lib/dagu` inside the container |

Once `~/.dagu` exists, the `dagu` command uses it too. Run `dagu config` to print every path Dagu resolved on your machine. Dagu Desktop uses the profile of your login shell or a separate one; see [Where Data Lives](/getting-started/installation/desktop#where-data-lives).

To move everything, set `DAGU_HOME`. To move one part, set `DAGU_DAGS_DIR`, `DAGU_LOG_DIR`, or `DAGU_DATA_DIR`. See [Configuration](/server-admin/configuration#dagu-home) for the full layout.

## Verify

```bash
dagu version
```

```text
2.28.1
```

Then follow the [Quickstart](/getting-started/quickstart) to run a first workflow. To remove Dagu later, see [Uninstall](/getting-started/installation/uninstall).
