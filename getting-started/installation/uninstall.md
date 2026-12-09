---
description: Remove Dagu installed by Dagu Desktop, a script installer, the Windows installer, Homebrew, npm, Scoop, Docker, or Helm, and decide whether to keep its data.
---

# Uninstall

Remove Dagu the same way you installed it. Every method below keeps your workflows and run history unless you delete them explicitly.

## Dagu Desktop

| Install | Remove |
| --- | --- |
| macOS | In **Settings**, choose **Remove Background Service…**, then delete Dagu Desktop from **Applications** |
| Windows | Uninstall Dagu Desktop from **Settings > Apps** |
| Linux, package | `sudo apt remove dagu-desktop` or `sudo dnf remove dagu-desktop` |
| Linux, AppImage | In **Settings**, choose **Remove Dagu Desktop…**, then delete the AppImage |

Each stops Dagu and removes its background service. Runs in progress keep running. Linux package removal leaves lingering on; `loginctl disable-linger` turns it off. See [Dagu Desktop: Uninstall](/getting-started/installation/desktop#uninstall).

## Script Installers

The script installers also uninstall. In interactive mode, the installer first asks whether to install or uninstall. To uninstall directly, pass `--uninstall`:

::: code-group

```bash [macOS/Linux]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
  bash -s -- --uninstall
```

```powershell [PowerShell]
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Uninstall
```

```cmd [CMD]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.cmd -o installer.cmd && .\installer.cmd -Uninstall && del installer.cmd
```

:::

| Removed | Kept unless you ask |
| --- | --- |
| The `dagu` binary | The service data directory: `~/.dagu`, `/var/lib/dagu`, `%LOCALAPPDATA%\Dagu`, or `C:\ProgramData\Dagu` |
| The background service (systemd unit, LaunchAgent, or Windows service) | The Dagu AI skill in your AI coding tools |
| The `PATH` changes the installer made | |

Add these flags to remove more:

| `installer.sh` | `installer.ps1` / `installer.cmd` | Effect |
| --- | --- | --- |
| `--purge-data` | `-PurgeData` | Also delete the service data directory, including workflows and run history |
| `--remove-skill` | `-RemoveSkill` | Also remove the Dagu AI skill |
| `--service-scope user\|system` | | Linux: remove only that service and its default install |
| `--install-dir <path>` | `-InstallDir <path>` | Choose which install to remove when more than one exists |
| `--dry-run` | `-DryRun` | Show what would be removed |

Without a terminal, the uninstaller asks nothing, keeps data, and stops if it finds more than one `dagu` binary until you pass `--install-dir`. On Windows it asks to elevate when it needs Administrator rights.

`--purge-data` removes only the service data directory. Dagu's default per-user directories, `~/.config/dagu` plus `~/.local/share/dagu` (Linux) or `~/Library/Application Support/dagu` (macOS), stay until you delete them.

## Windows Graphical Installer

Uninstall Dagu from **Settings > Apps**, or silently:

```powershell
& "C:\Program Files\Dagu\unins000.exe" /VERYSILENT
```

This removes the binary, the Windows service, and the `PATH` entry the installer added. It keeps `C:\ProgramData\Dagu`; delete that directory to remove the data too.

## Package Managers

::: code-group

```bash [Homebrew]
brew services stop dagu   # if you started the service
brew uninstall dagu
```

```bash [npm]
npm uninstall -g @dagucloud/dagu
```

```powershell [Scoop]
scoop uninstall dagu
```

:::

These remove the binary only. Workflows and history stay in Dagu's data directories; run `dagu config` before uninstalling to see where they are.

## Docker

Stop and remove the container. The data stays in its volume or host directory:

::: code-group

```bash [docker run]
docker rm -f dagu
```

```bash [Docker Compose]
docker compose down
```

:::

To delete the data too, remove the named volume (`docker volume ls` lists it; Compose prefixes it with the project name), run `docker compose down --volumes`, or delete the host directory of a bind mount such as `~/.dagu`.

## Helm

```bash
helm uninstall dagu --namespace dagu
```

The chart keeps its PersistentVolumeClaim, so workflows, run history, and accounts survive. To delete them too, find the claim and delete it:

```bash
kubectl --namespace dagu get pvc --selector app.kubernetes.io/instance=dagu
kubectl --namespace dagu delete pvc <pvc-name>
```

Use your release name and namespace if they differ from `dagu`. A claim set with `persistence.existingClaim` is managed outside the chart; the chart never deletes it.
