---
description: Run Dagu as a Windows service that starts with the computer and restarts after a failure, and know what a service can and cannot reach.
---

# Windows Service

Run Dagu as a Windows service that starts with the computer and restarts after a failure. The Windows installers register it for you: the service is a version-pinned [WinSW](https://github.com/winsw/winsw) wrapper around `dagu start-all`.

## Prerequisites

- A Windows account with Administrator rights.

## Install

Run the [graphical installer](/getting-started/installation/windows#installer-recommended) and choose **As a Windows service (recommended)**, or run this in PowerShell as Administrator:

```powershell
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Service yes -AdminUsername admin -AdminPassword "change-me-now"
```

- Without `-AdminUsername` and `-AdminPassword`, create the first admin account at `http://127.0.0.1:8080/setup`.
- `-Port <port>` serves on another port. See [Installer Flags](/getting-started/installation/#installer-flags) for the other parameters.

## Verify

```powershell
Get-Service Dagu
Invoke-RestMethod http://127.0.0.1:8080/api/v1/health
```

`Get-Service` shows `Running`, and the health check returns `status : healthy`. Open `http://127.0.0.1:8080` to sign in.

## Where Things Are

| Path | Contents |
| --- | --- |
| `C:\Program Files\Dagu\dagu.exe` | The Dagu binary |
| `C:\Program Files\Dagu\dagu-service.xml` | The service definition. It sets `DAGU_HOME`, `DAGU_HOST`, `DAGU_PORT`, and `DAGU_COORDINATOR_PORT`. |
| `C:\ProgramData\Dagu\` | `DAGU_HOME`: workflows in `dags\`, `config.yaml`, and run data |
| `C:\ProgramData\Dagu\logs\` | Run logs and the service wrapper's logs |
| `C:\ProgramData\Dagu\data\run-binaries\` | The copy of `dagu.exe` that runs use, so an upgrade can replace `dagu.exe` while runs continue |

The service runs these workflows as LocalSystem. When the installer creates `C:\ProgramData\Dagu`, only SYSTEM and Administrators can change it, and other users can read it. Edit workflows in the Web UI or in an editor run as Administrator.

Environment variables take precedence over `config.yaml`. To change the address or port, edit `dagu-service.xml` and restart the service.

## Manage the Service

Run these in PowerShell as Administrator:

```powershell
Restart-Service Dagu    # Apply changes to config.yaml or dagu-service.xml
Stop-Service Dagu
Start-Service Dagu
```

Runs in progress keep going when the service restarts, including the restart after an upgrade.

## What the Service Can Reach

The service runs as the LocalSystem account in session 0, not as the signed-in user:

- **Tools and sign-ins:** commands see the machine `PATH` and LocalSystem's profile. Tools installed only for your user, and the sign-ins they keep, such as a coding agent CLI's login, are not available. Install tools for all users or call them by absolute path, and pass credentials as [secrets](/writing-workflows/secrets).
- **Desktop:** session 0 has no desktop, so [computer steps](/step-types/computer#setting-up-a-desktop-host) fail. Run Dagu in the user's signed-in session for them instead, for example from Task Scheduler with **Run only when user is logged on**.

## Uninstall

```powershell
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Uninstall
```

This removes the binary, the service, and the `PATH` entry, and keeps `C:\ProgramData\Dagu`. Add `-PurgeData` to delete that too. If you used the graphical installer, uninstall Dagu from **Settings > Apps** instead. See [Uninstall](/getting-started/installation/uninstall).
