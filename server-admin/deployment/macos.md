---
description: Run Dagu on macOS as a launchd LaunchAgent that starts when you log in and restarts if it exits.
---

# macOS Service

Run `dagu start-all` as a launchd LaunchAgent. It starts when you log in, restarts if it exits, and runs while you stay logged in. The [script installer](/getting-started/installation/macos#script-installer) can create the same LaunchAgent with `--service yes`; this page writes it by hand.

## Prerequisites

- Dagu installed, for example with Homebrew:

  ```bash
  brew install dagu
  ```

## Install

1. Write the LaunchAgent. The command fills in the path to `dagu`, your home directory, and your current `PATH`:

   ```bash
   mkdir -p ~/Library/LaunchAgents ~/Library/Logs/Dagu
   cat > ~/Library/LaunchAgents/local.dagu.server.plist <<EOF
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0">
   <dict>
     <key>Label</key>
     <string>local.dagu.server</string>
     <key>ProgramArguments</key>
     <array>
       <string>$(command -v dagu)</string>
       <string>start-all</string>
     </array>
     <key>RunAtLoad</key>
     <true/>
     <key>KeepAlive</key>
     <true/>
     <key>EnvironmentVariables</key>
     <dict>
       <key>PATH</key>
       <string>$PATH</string>
     </dict>
     <key>StandardOutPath</key>
     <string>$HOME/Library/Logs/Dagu/dagu.out.log</string>
     <key>StandardErrorPath</key>
     <string>$HOME/Library/Logs/Dagu/dagu.err.log</string>
   </dict>
   </plist>
   EOF
   ```

2. Load and start it:

   ```bash
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.dagu.server.plist
   ```

3. Open `http://localhost:8080` and create the first admin account.

Dagu listens on `127.0.0.1:8080` and reads `~/.config/dagu/config.yaml` when it exists. See [Configuration](/server-admin/configuration) to change the address or port.

## Verify

```bash
launchctl list | grep local.dagu.server
curl -fsS http://127.0.0.1:8080/api/v1/health
```

`launchctl list` shows a process ID in the first column while Dagu runs.

## Tools in Workflow Steps

launchd does not load your shell profile. Steps see only the `PATH` written into the LaunchAgent, which the command above copied from your shell. If a command works in Terminal but not in a workflow, add its directory to that `PATH` and reload the LaunchAgent, or call the command by its absolute path.

## Manage the Service

```bash
# Restart, for example after an upgrade or a config change
launchctl kickstart -k gui/$(id -u)/local.dagu.server

# Stop and unload
launchctl bootout gui/$(id -u)/local.dagu.server

# Follow logs
tail -f ~/Library/Logs/Dagu/dagu.err.log
```

To upgrade, run `brew upgrade dagu` and restart. To remove the service, unload it and delete `~/Library/LaunchAgents/local.dagu.server.plist`.
