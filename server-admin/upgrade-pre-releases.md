---
description: Install a pre-release of Dagu with the installer, apt, dnf, npm, or Docker, and move to the stable release later.
---

# Try a Pre-Release

Get new features before the stable release. [Back up your data](/server-admin/backup-restore) first.

## Install a Pre-Release

::: code-group

```bash [Installer or archive]
dagu upgrade --pre-release
```

```bash [apt]
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt preview main" | \
  sudo tee -a /etc/apt/sources.list.d/dagu.list
sudo apt update
sudo apt install --only-upgrade dagu
```

```bash [dnf]
sudo dnf upgrade --enablerepo=dagu-preview dagu
```

```bash [npm]
npm install -g --ignore-scripts=false @dagucloud/dagu@beta
```

:::

For Docker, use the version as the image tag. Tags such as `latest` always point to a stable release.

## Move to the Stable Release

Keep upgrading as usual. Upgrades include newer pre-releases until the stable release is out, then install that. With npm, install `@dagucloud/dagu@latest`.
