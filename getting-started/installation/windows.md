---
description: Install Dagu on Windows with the graphical installer, the PowerShell or CMD script installer, Scoop, a release archive, or the Dagu Desktop app (beta), and run it as a Windows service.
---

# Install on Windows

Use the graphical installer for a point-and-click setup, or the PowerShell installer when you want to script it. Both can run Dagu as a Windows service that starts with Windows. To run Dagu for your user only, without administrator rights, install the [desktop app](#desktop-app) (beta).

## Requirements

- Windows on x64. The desktop app also covers arm64, and the release archives cover arm64 and 386.
- Administrator rights for a Windows service. The installers ask to elevate when they need it.

## Install

**Graphical installer (recommended):** download [dagu-windows-amd64-setup.exe](https://github.com/dagucloud/dagu/releases/latest/download/dagu-windows-amd64-setup.exe) and run it. [Graphical Installer](#installer-recommended) explains its questions.

**Script or package manager:**

::: code-group

```powershell [PowerShell]
irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1 | iex
```

```cmd [CMD]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.cmd -o installer.cmd && .\installer.cmd && del installer.cmd
```

```powershell [Scoop]
scoop bucket add dagu https://github.com/dagucloud/scoop-bucket
scoop install dagu
```

:::

Scoop and the release archives on [GitHub Releases](https://github.com/dagucloud/dagu/releases) install `dagu.exe` only. Upgrade Scoop installs with `scoop update dagu`.

**Desktop app (beta):** download the setup for [x64](https://dagu.sh/api/desktop-download/windows-x64) or [arm64](https://dagu.sh/api/desktop-download/windows-arm64) and run it. See [Desktop App (Beta)](#desktop-app).

## Graphical Installer {#installer-recommended}

The graphical installer asks two things:

1. **How should Dagu run?** *As a Windows service* (recommended) starts Dagu with Windows and keeps the UI available in your browser. *Command-line tool only* installs `dagu.exe` and leaves starting it to you. A checkbox on the same page adds Dagu to the system `PATH`.
2. **Network ports** (service only). The UI port defaults to 8080 and the coordinator port to 50055. The installer rejects a port that another program already uses.

The last page can open the UI, where you create the admin account on the first visit. The service keeps its workflows, history, and logs in `C:\ProgramData\Dagu`, and the Start menu gets an **Open Dagu** shortcut.

For an unattended install, run the installer silently:

```powershell
.\dagu-windows-amd64-setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /TASKS=service,path /PORT=8080 /COORDINATORPORT=50055
```

Use `/TASKS=manual,path` for the command-line tool only, and leave out `path` to keep `PATH` unchanged.

## PowerShell and CMD Installer {#powershell}

The PowerShell installer runs the same guided setup as the macOS and Linux script, including the admin account:

| Setup | Binary | Workflows and config | Run history and logs |
| --- | --- | --- | --- |
| Windows service | `C:\Program Files\Dagu` | `C:\ProgramData\Dagu` | `C:\ProgramData\Dagu` |
| No service | `%LOCALAPPDATA%\Programs\dagu` | `%USERPROFILE%\.config\dagu` | `%LOCALAPPDATA%\dagu` |

To pass flags, create the installer as a script block first:

```powershell
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Service yes -AdminUsername admin -AdminPassword "change-me-now" -NoPrompt
```

The CMD launcher downloads the same script and accepts the same parameters, for example `.\installer.cmd -Version v2.32.0`. All parameters are listed in [Installer Flags](/getting-started/installation/#installer-flags).

## Desktop App (Beta) {#desktop-app}

Dagu Desktop runs Dagu in the background from logon to logout, with its own window and a tray icon. It installs for your user only and needs no administrator rights.

1. Download the setup for [x64](https://dagu.sh/api/desktop-download/windows-x64) or [arm64](https://dagu.sh/api/desktop-download/windows-arm64) and run it.
2. Keep **Add dagu to PATH** checked to use `dagu` in a terminal.
3. Open Dagu Desktop. It starts Dagu and opens the UI signed in.

The app updates itself. See [Dagu Desktop](/getting-started/installation/desktop) for the first start, settings, and updates.

## Verify

```powershell
dagu version
```

```text
2.32.0
```

If you installed the service, check it with `Get-Service Dagu` and open <http://127.0.0.1:8080>.

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). Service management and upgrades are covered in [Windows Service](/server-admin/deployment/windows).
