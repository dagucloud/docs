---
description: Linux にガイド付きのスクリプトインストーラと systemd サービスで Dagu をインストールします。Homebrew、npm、リリースアーカイブ、Dagu Desktop (ベータ) も使えます。
---

# Linux へのインストール {#install-on-linux}

Linux では、スクリプトインストーラが標準の方法です。`dagu` をインストールし、systemd サービスを登録し、最初の管理者アカウントを作成できます。ワークステーションでは、[デスクトップアプリ](#desktop-app) (ベータ) も使えます。

## 要件 {#requirements}

- Linux (amd64、arm64、armv6、armv7、386、ppc64le、s390x)
- `bash`、および `curl` または `wget`
- システム全体のサービスとして登録する場合、または `/usr/local/bin` にインストールする場合は `sudo`
- デスクトップアプリの場合は amd64 または arm64。バックグラウンドサービスには systemd のユーザーマネージャが必要

## インストール {#install}

::: code-group

```bash [スクリプトインストーラ]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

```bash [Homebrew]
brew install dagu
```

```bash [npm]
npm install -g --ignore-scripts=false @dagucloud/dagu
```

```bash [リリースアーカイブ]
# https://github.com/dagucloud/dagu/releases からアーキテクチャに合うアーカイブを選びます
tar -xzf dagu_<version>_linux_amd64.tar.gz
sudo install dagu /usr/local/bin/
```

:::

**デスクトップアプリ (ベータ):** [x86_64](https://dagu.sh/api/desktop-download/linux-x64) または [arm64](https://dagu.sh/api/desktop-download/linux-arm64) の AppImage をダウンロードするか、`dagu-desktop` パッケージをインストールします。詳しくは[デスクトップアプリ (ベータ)](#desktop-app)で説明します。

### サービスの種類を選ぶ {#choose-the-service-scope}

スクリプトは、Dagu をバックグラウンドサービスとして実行するか、実行する場合はどの種類にするかを質問します。

| 構成 | バイナリ | データ (`DAGU_HOME`) | ユニットファイル |
| --- | --- | --- | --- |
| システムサービス (`sudo` がある場合の既定) | `/usr/local/bin/dagu` | `/var/lib/dagu` | `/etc/systemd/system/dagu.service` |
| ユーザーサービス | `~/.local/bin/dagu` | `~/.dagu` | `~/.config/systemd/user/dagu.service` |
| サービスなし | `~/.local/bin/dagu` | [既定のパス](/ja/getting-started/installation/#where-dagu-keeps-things) | なし |

どちらのサービスも `dagu start-all` を実行し、終了すると再起動します。サービスを停止または再起動しても、実行中の処理は止まりません。ユーザーサービスの場合、対話形式のインストーラは lingering (`loginctl enable-linger`) の有効化を提案します。有効にすると、ログアウトした後も Dagu が動き続けます。

質問なしでインストールするには、回答をフラグで渡します。

::: code-group

```bash [システムサービス]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
  bash -s -- --service yes --service-scope system \
    --admin-username admin --admin-password 'change-me-now' --no-prompt
```

```bash [ユーザーサービス]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
  bash -s -- --service yes --service-scope user \
    --admin-username admin --admin-password 'change-me-now' --no-prompt
```

:::

### サービスの PATH {#service-path-capture}

サービスには、インストーラを実行したシェルの `PATH` が渡されます。この値は `/etc/dagu/dagu.env` (システムサービス) または `~/.config/dagu/dagu.env` (ユーザーサービス) に保存されるため、ワークフローのステップからも同じツールを使えます。後からツールを追加した場合は、インストーラを再実行するか、このファイルを編集してください。

すべてのフラグは[インストーラのフラグ](/ja/getting-started/installation/#installer-flags)に記載しています。

## デスクトップアプリ (ベータ) {#desktop-app}

Dagu Desktop は、自分のユーザーアカウントで Dagu をバックグラウンドで動かし、専用のウィンドウとトレイアイコンを備えたアプリです。[x86_64](https://dagu.sh/api/desktop-download/linux-x64) または [arm64](https://dagu.sh/api/desktop-download/linux-arm64) の AppImage をダウンロードするか、Ubuntu 22.04、Debian 12、Fedora 40 以降では `dagu-desktop` パッケージをインストールします。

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

パッケージの場合は、インストール後にアプリケーションメニューから **Dagu Desktop** を開きます。アプリが Dagu を起動し、サインイン済みの UI を開きます。

AppImage はアプリ自身が更新し、パッケージは apt または dnf で更新します。初回起動、ターミナルで `dagu` を使うための設定、トレイの対応環境については、[Dagu Desktop](/getting-started/installation/desktop) (英語) を参照してください。

## 確認 {#verify}

```bash
dagu version
```

```text
2.28.1
```

スクリプトインストーラでサービスを登録した場合は、サービスの状態を確認します。

::: code-group

```bash [システムサービス]
sudo systemctl status dagu
```

```bash [ユーザーサービス]
systemctl --user status dagu
```

:::

UI は <http://localhost:8080> で開きます。

## 次のステップ {#next-step}

[クイックスタート](/ja/getting-started/quickstart)で最初のワークフローを実行します。ユニットファイルを自分で書く場合は、[Linux (systemd)](/ja/server-admin/deployment/systemd) を参照してください。
