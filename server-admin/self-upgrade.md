---
description: Upgrade a binary install with dagu upgrade, from the UI, or through MCP. What it checks, how it restarts the service, update notices, and which installs use a package manager instead.
---

# Self-Upgrade

`dagu upgrade` replaces the `dagu` binary with a newer release from GitHub. It verifies the download's SHA256 checksum, checks that the new binary runs, and then offers to restart the service so the new version takes effect.

```mermaid
flowchart LR
    A[Download<br/>release] --> B[Verify<br/>SHA256] --> C[Replace<br/>binary] --> D{New binary<br/>runs?}
    D -- no --> E[Restore old<br/>binary]
    D -- yes --> F[Restart<br/>service]
```

For the whole upgrade procedure, including backups and multi-host setups, see [Upgrades](/server-admin/upgrades). It also has [a prompt](/server-admin/upgrades#upgrade-with-an-ai-agent) that lets an AI agent do the upgrade.

## Upgrade From the Command Line

```bash
dagu upgrade --check     # is a newer release out?
dagu upgrade --dry-run   # what would be downloaded and replaced
dagu upgrade             # upgrade to the latest release
```

```text
$ dagu upgrade --check
Current version: v2.31.1
Latest version: v2.32.0

An update is available. Run 'dagu upgrade' to update.
```

`dagu upgrade` shows the archive it will download and the binary it will replace, and asks before it continues. If the binary's directory is not writable, run it with `sudo`, or as Administrator on Windows.

| Flag | Effect |
| --- | --- |
| `--check` | Report the latest release and change nothing |
| `--dry-run` | Show the archive, its size, and the binary path, and change nothing |
| `-v`, `--version v2.x.y` | Install this release instead of the latest |
| `--pre-release` | Include [pre-releases](#pre-releases) when looking for the latest |
| `-f`, `--force` | Allow installing an older release, or the same one again. An older major version also needs `--version` |
| `--backup` | Keep the old binary next to the new one, with `.bak` added to its name |
| `-y`, `--yes` | Ask nothing, and print the restart command instead of restarting. A newer major version also needs `--version` |

## Pre-Releases {#pre-releases}

A pre-release, such as `v3.0.0-beta.1`, comes out before its stable version. A stable Dagu never offers one by itself. To try one, ask for it:

```bash
dagu upgrade --pre-release             # the highest version
dagu upgrade --version v3.0.0-beta.1   # this one
```

::: warning Back up first
A new major version can convert your data, and the version before it cannot read the result. [Back up](/server-admin/backup-restore) before you install a pre-release of one.
:::

A pre-release then finds the next one without a flag. `dagu upgrade`, the [update notice](#update-notifications), **Update now** in the UI, and the MCP `upgrade` action all include newer pre-releases. Once the stable version is out, they offer that, and from then on only stable versions.

Other installs get pre-releases in their own way:

| Install | How to get pre-releases |
| --- | --- |
| Script installer | Pass `--version v3.0.0-beta.1`, or `-Version` on Windows. `dagu upgrade` finds the next ones |
| apt or dnf package | Add the [`preview` channel](/getting-started/installation/linux#install-prereleases) |
| Dagu Desktop | Install a pre-release of the app. It [follows the preview channel](/getting-started/installation/desktop#updates) |
| Container | Use the version as the tag, such as `ghcr.io/dagucloud/dagu:3.0.0-beta.1`. `latest` is always a stable version |
| npm | Install `@dagucloud/dagu@beta`. Go back to `@dagucloud/dagu` once the stable version is out |
| Homebrew, Scoop, WinGet | Stable versions only |

To go back to the older major version, follow [Roll Back](/server-admin/upgrades#roll-back). It may not read the data of the newer one, so `dagu upgrade --force` and the script installers install it only when `--version` names it.

## Install Methods

`dagu upgrade` works only on a binary install, such as one from the script installer, the Windows installer, or a release archive. It detects the other install methods and stops with the command to use instead:

| Install | Upgrade with | How Dagu recognizes it |
| --- | --- | --- |
| Binary | `dagu upgrade` | None of the below applies |
| apt or dnf package | `sudo apt upgrade` or `sudo dnf upgrade` | An `install-owner` file is beside the binary |
| [Dagu Desktop](/getting-started/installation/desktop) | Dagu Desktop updates itself; the `dagu-desktop` package updates with `apt` or `dnf` | An `install-owner` file is beside the binary |
| Homebrew | `brew upgrade dagu` | The binary path contains `/Cellar/` or `/homebrew/` |
| Snap | `snap refresh dagu` | The binary path starts with `/snap/`, or `SNAP` is set |
| Container | Pull the new image | `/.dockerenv` or `/run/.containerenv` exists, or `KUBERNETES_SERVICE_HOST` is set |
| `go install` | `go install github.com/dagucloud/dagu/v2/cmd@latest` | The binary is in `$GOBIN` or `$GOPATH/bin` |

Release archives exist for macOS (amd64, arm64), Linux (386, amd64, arm64, armv6, armv7, ppc64le, s390x), and Windows (386, amd64, arm64).

## Restarting After an Upgrade {#restarting-after-an-upgrade}

A running server keeps using the old binary until it restarts. When Dagu runs as the service the installer set up, `dagu upgrade` offers to restart it:

```text
Restart Dagu now to use the new version? [Y/n]:
Restarted Dagu.
```

On Linux, a systemd service with the default `KillMode` ends runs in progress when it restarts. In that case `dagu upgrade` first shows the command that keeps them running and offers to run it. If you decline, the restart prompt defaults to no. See [Keep Runs Across Restarts](/server-admin/upgrades#keep-runs-across-restarts).

With `--yes`, or without a terminal, it prints the restart command instead:

| Service | Restart command | Recognized by this file |
| --- | --- | --- |
| macOS launchd agent | `launchctl kickstart -k gui/$(id -u)/local.dagu.server` | `~/Library/LaunchAgents/local.dagu.server.plist` |
| systemd system service | `sudo systemctl restart dagu` | `/etc/systemd/system/dagu.service` |
| systemd user service | `systemctl --user restart dagu` | `~/.config/systemd/user/dagu.service` |
| Windows service | `Restart-Service Dagu` | `dagu-service.xml` next to the binary |

Without one of these services, it prints `Restart any running Dagu processes to use the new version.`

## Upgrade From the UI {#upgrade-from-the-web-ui}

Administrators can upgrade from the update notice in the UI. It is off by default:

```yaml
# config.yaml
allow_web_upgrade: true   # DAGU_ALLOW_WEB_UPGRADE
```

The notice then shows **Update now** when all of these hold:

- Dagu is a binary install. See [Install Methods](#install-methods).
- Dagu runs under the installer's service, and the service starts it again after it exits: a systemd unit with `Restart=always` or `Restart=on-success`, a launchd agent with `KeepAlive` set to true, or the Windows service.
- The user Dagu runs as can write its binary.

**Update now** asks for confirmation, and says whether the restart keeps runs in progress. Dagu then installs the latest release the same way as `dagu upgrade`, and exits so that the service starts the new version. The notice shows the download progress, then **Restarting Dagu…**, and reloads the page when the new version answers. After two minutes without an answer, it says to check the service on the server.

If the upgrade fails, the previous binary stays in place, and the notice shows the error with **Try again**. Only a failed restore of the previous binary leaves it for repair on the host, and the error then says so. Each start is recorded in the audit log as `self_upgrade`. To install a specific release, or to move from a stable version to a [pre-release](#pre-releases), use `dagu upgrade`. The [REST API](/web-ui/api#upgrade-from-the-web-ui) and [MCP](#upgrade-through-mcp) offer the same action.

When a server cannot upgrade itself, the [REST API](/web-ui/api#upgrade-from-the-web-ui) and [MCP](#upgrade-through-mcp) say why and what to do instead:

| Cause | Reason in the answer |
| --- | --- |
| apt, dnf, Homebrew, Snap, `go install`, container, or Dagu Desktop | The [install method](#install-methods) and its update command, such as `Installed with apt. Update with apt.` |
| Development build | `Dagu dev is not a release build, so it cannot upgrade itself.` |
| Not run by the installer's service, or the service does not start Dagu again | `Dagu does not run under the installer's service, which restarts it after an upgrade. Run 'dagu upgrade' on the host, then restart Dagu.` |
| `allow_web_upgrade` off | `Upgrading from the UI and MCP is off. Set allow_web_upgrade: true (DAGU_ALLOW_WEB_UPGRADE=true) and restart Dagu.` |
| Binary not writable | `Dagu cannot replace its binary: <error>. Run 'dagu upgrade' on the host, then restart Dagu.` |

## Upgrade Through MCP {#upgrade-through-mcp}

An admin's MCP client can start the same upgrade, under the same conditions, with the [`upgrade` action](/mcp/tools#upgrading-dagu):

1. `dagu_read` with `target: "upgrade"` returns the running and latest versions, the reason when the server cannot upgrade itself, and `restartStopsRuns`, which is `true` when the restart also ends runs in progress.
2. `dagu_execute` with `action: "upgrade"` starts the upgrade. Dagu exits once the new binary is installed, which ends the MCP session.
3. Once Dagu answers again, `dagu_read` with `target: "upgrade"` shows the new version as `currentVersion`.

Calls that come through [Dagu Cloud](/overview/cloud-remote-access) are refused. Each call is recorded in the audit log, and a started upgrade also as `self_upgrade`.

## Update Notifications {#update-notifications}

The server checks GitHub for a new release when it starts and every 24 hours after. When one is out, it logs:

```text
level=INFO msg="Update available" version=2.31.1 latest-version=v2.32.0 command="dagu upgrade"
```

Administrators also see a notice in the UI with the upgrade command for the install method, such as `dagu upgrade` or `brew upgrade dagu`. A container install is told to update its image. A dismissed notice stays hidden in that browser until the next minor release.

When the binary of a running server is replaced, by `dagu upgrade` or a package manager, the notice changes to a restart notice with the [restart command](#restarting-after-an-upgrade).

To turn off the checks:

```yaml
# config.yaml
check_updates: false   # DAGU_CHECK_UPDATES
```

This removes the update notice and the log line. Restart notices, `dagu upgrade`, and `dagu upgrade --check` still work.

## Related

- [Upgrades](/server-admin/upgrades): the full upgrade procedure and version notes
- [Verify Releases](/server-admin/verify-releases): check signatures and provenance of a release yourself
