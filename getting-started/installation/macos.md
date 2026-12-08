---
description: Install Dagu on macOS with Dagu Desktop on your own Mac, or with Homebrew, the guided script installer, npm, or a release archive, and run it as a background service.
---

# Install on macOS

On a Mac you work on, install [Dagu Desktop](/getting-started/installation/desktop#macos): download `dagu-desktop_<version>_darwin_universal.dmg` from the [latest release](https://github.com/dagucloud/dagu/releases/latest), drag **Dagu Desktop** to **Applications**, and open it. It runs Dagu in the background from login to logout, and opens the Web UI signed in.

On a Mac that serves others, or to run Dagu from the terminal only, install it with Homebrew, or with the script installer if you also want it to run in the background and create the first admin account for you.

## Requirements

- macOS on Apple silicon (arm64) or Intel (amd64)
- For the script installer: `bash` and `curl` or `wget`

## Install

::: code-group

```bash [Homebrew]
brew install dagu
```

```bash [Script installer]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

```bash [npm]
npm install -g --ignore-scripts=false @dagucloud/dagu
```

```bash [Release archive]
# Pick the archive for your Mac from https://github.com/dagucloud/dagu/releases
tar -xzf dagu_<version>_darwin_arm64.tar.gz
sudo install dagu /usr/local/bin/
```

:::

### Homebrew

Homebrew installs the binary. To keep Dagu running in the background and start it at login, use Homebrew's service:

```bash
brew services start dagu
```

Upgrade with `brew upgrade dagu`. Open <http://localhost:8080> and create the admin account on the first visit.

### Script Installer

The script asks a few questions, then installs `dagu` to `~/.local/bin`, adds it to your `PATH`, and can register a LaunchAgent (`local.dagu.server`) that starts Dagu at login. The service keeps its workflows, history, and logs in `~/.dagu`.

To install without questions, pass the answers as flags:

```bash
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
  bash -s -- --service yes --admin-username admin --admin-password 'change-me-now' --no-prompt
```

The service starts with the `PATH` of the shell you ran the installer in, so workflow steps find the same tools (`node`, `docker`, `python3`). If you install new tools later, rerun the installer or use absolute paths in steps. All flags are listed in [Installer Flags](/getting-started/installation/#installer-flags).

## Verify

```bash
dagu version
```

```text
2.28.1
```

If the script installer set up the service, check it with `launchctl print gui/$(id -u)/local.dagu.server`. The Web UI is at <http://localhost:8080>.

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). To keep a server running under your own LaunchAgent, see [macOS Service](/server-admin/deployment/macos).
