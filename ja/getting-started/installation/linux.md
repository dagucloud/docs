---
description: Linux に、対話形式のスクリプトインストーラと systemd サービスで Dagu をインストールします。apt または dnf のリポジトリ、Homebrew、npm、リリースアーカイブ、Dagu Desktop (ベータ) も使えます。
---

# Linux へのインストール {#install-on-linux}

Linux では、通常はスクリプトインストーラを使います。`dagu` をインストールし、最初の管理者アカウントを作成します。systemd サービスの登録もできます。ソフトウェアを apt や dnf で管理しているホストでは、代わりに [`dagu` パッケージ](#apt-and-dnf)をインストールします。自分の PC では、[デスクトップアプリ](#desktop-app) (ベータ) も使えます。

## 要件 {#requirements}

- Linux (amd64、arm64、armv6、armv7、386、ppc64le、s390x)
- `bash`、および `curl` または `wget`
- システム全体のサービスとして登録する場合、または `/usr/local/bin` にインストールする場合は、`sudo` または root のシェル
- apt または dnf のパッケージの場合は、amd64 または arm64 と systemd
- デスクトップアプリの場合は、amd64 または arm64。バックグラウンドサービスには systemd のユーザーマネージャが必要

## インストール {#install}

::: code-group

```bash [スクリプトインストーラ]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

```bash [apt]
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSL https://pkg.dagu.sh/gpg.key -o /etc/apt/keyrings/dagu.asc
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt stable main" | \
  sudo tee /etc/apt/sources.list.d/dagu.list
sudo apt update && sudo apt install dagu
```

```bash [dnf]
sudo curl -fsSL https://pkg.dagu.sh/rpm/dagu.repo -o /etc/yum.repos.d/dagu.repo
sudo dnf install dagu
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

**デスクトップアプリ (ベータ):** [x86_64](https://dagu.sh/api/desktop-download/linux-x64) または [arm64](https://dagu.sh/api/desktop-download/linux-arm64) の AppImage をダウンロードするか、`dagu-desktop` パッケージをインストールします。詳細は[デスクトップアプリ (ベータ)](#desktop-app)を参照してください。

### システムサービスかユーザーサービスかを選ぶ {#choose-the-service-scope}

スクリプトインストーラは、Dagu をバックグラウンドサービスとして動かすかどうかと、その種類を質問します。サーバーでは、コンピューターの起動時に開始するシステムサービスを選びます。`sudo` を使えない場合は、ユーザーサービスを選びます。

| 構成 | バイナリ | データ (`DAGU_HOME`) | ユニットファイル |
| --- | --- | --- | --- |
| システムサービス (`sudo` がある場合の既定) | `/usr/local/bin/dagu` | `/var/lib/dagu` | `/etc/systemd/system/dagu.service` |
| ユーザーサービス | `~/.local/bin/dagu` | `~/.dagu` | `~/.config/systemd/user/dagu.service` |
| サービスなし | `~/.local/bin/dagu` | [既定のパス](/ja/getting-started/installation/#where-dagu-keeps-things) | なし |

どちらのサービスも `dagu start-all` を実行し、終了すると再起動します。サービスを停止または再起動しても、進行中の実行は止まりません。

ユーザーサービスは、ログアウトすると止まります。ログアウト後も動かし続けるには、アカウントの lingering という設定を有効にします。対話形式のインストーラが有効にするかどうかを質問するので、同意してください。インストーラはこの設定に `sudo` を使います。`sudo` を使えない場合は、自分で `loginctl enable-linger` を実行します。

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

サービスには、インストーラを実行したシェルの `PATH` が渡されます。そのため、ワークフローのステップからも同じツールを使えます。`PATH` は `/etc/dagu/dagu.env` (システムサービス) または `~/.config/dagu/dagu.env` (ユーザーサービス) に保存されます。後からツールを追加した場合は、インストーラを再実行するか、このファイルを編集してください。

すべてのフラグは[インストーラのフラグ](/ja/getting-started/installation/#installer-flags)に記載しています。

## apt と dnf {#apt-and-dnf}

`dagu` パッケージは、Debian と Ubuntu (apt)、および Fedora、RHEL とその互換ディストリビューション (dnf) で使えます。コマンドは[インストール](#install)にあります。パッケージは、署名付きのリポジトリ `https://pkg.dagu.sh` で配布しています。apt と dnf はリポジトリの署名を検証し、dnf は各パッケージの署名も検証します。

インストールしただけでは、サービスは始まりません。最初に UI を開いた人が管理者アカウントを作成できてしまうためです。サービスを開始したら、<http://localhost:8080> を開いてアカウントを作成します。

```bash
sudo systemctl enable --now dagu
```

### パッケージのファイルと設定 {#files-and-settings-of-the-package}

| パス | 内容 |
| --- | --- |
| `/usr/bin/dagu` | `/usr/lib/dagu/dagu` へのリンク |
| `/usr/lib/systemd/system/dagu.service` | `dagu start-all` を実行するユニット。パッケージが作成するシステムアカウント `dagu` で動く |
| `/etc/dagu/dagu.env` | `DAGU_PORT=8080` などのサービスの設定。読めるのは root だけで、アップグレードしても残る |
| `/var/lib/dagu` | `DAGU_HOME`。`dags/` のワークフロー、`config.yaml`、実行履歴、ログ |

設定は `/etc/dagu/dagu.env` または `sudo systemctl edit dagu` で変更し、`sudo systemctl restart dagu` を実行します。ユニットファイル自体は編集しないでください。アップグレードのたびに置き換えられます。

### パッケージのアップグレード {#upgrade-the-package}

`sudo apt upgrade` または `sudo dnf upgrade` でアップグレードします。動いているサービスは再起動し、停止しているサービスは停止したままです。進行中の実行は続きます。パッケージでインストールした環境では `dagu upgrade` は使えず、`Update with apt` または `Update with dnf` と表示されます。リポジトリには各チャンネルの新しい 5 つのリリースが残っているため、少し前のバージョンもインストールできます。

### プレリリースのインストール {#install-prereleases}

プレリリースは、リポジトリの 2 つ目のチャンネル `preview` で配布しています。`stable` に加えて `preview` を追加すると、apt は新しいほうのバージョンをインストールします。dnf では、`--enablerepo=dagu-preview` を付けたコマンドだけが同じように動きます。

::: code-group

```bash [apt]
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt preview main" | \
  sudo tee -a /etc/apt/sources.list.d/dagu.list
sudo apt update && sudo apt upgrade
```

```bash [dnf]
sudo dnf upgrade --enablerepo=dagu-preview dagu
```

:::

### スクリプトインストーラからの移行 {#move-from-the-script-installer}

スクリプトインストーラのシステムサービスがあると、パッケージはインストールできません。どちらも同じサービス名と `/var/lib/dagu` を使うためです。先にそのサービスを削除します。

1. サービスの設定をコピーして残します。アンインストールすると `/etc/dagu/dagu.env` が削除されるためです。

   ```bash
   sudo cp /etc/dagu/dagu.env /root/dagu.env.script
   ```

2. スクリプトで、サービスとバイナリを削除します。`/var/lib/dagu` は残ります。

   ```bash
   curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
     bash -s -- --uninstall --service-scope system
   ```

3. パッケージをインストールします。`/var/lib/dagu` の所有者が別のアカウントだという理由で止まった場合は、メッセージのとおりに `sudo chown -R dagu:dagu /var/lib/dagu` を実行して所有者を `dagu` に変え、もう一度インストールします。

4. `DAGU_PORT` や `PATH` など、変更していた設定を `/root/dagu.env.script` からパッケージの `/etc/dagu/dagu.env` に写し、`sudo systemctl restart dagu` を実行します。

`/usr/local/bin` に `dagu` が残っていると、シェルでは `/usr/bin/dagu` より先に使われます。サービスは常に `/usr/bin/dagu` を実行します。

## デスクトップアプリ (ベータ) {#desktop-app}

Dagu Desktop は、自分のユーザーアカウントで Dagu をバックグラウンドで動かすアプリです。専用のウィンドウとトレイアイコンがあります。[x86_64](https://dagu.sh/api/desktop-download/linux-x64) または [arm64](https://dagu.sh/api/desktop-download/linux-arm64) の AppImage をダウンロードするか、Ubuntu 22.04、Debian 12、Fedora 40 以降では `dagu-desktop` パッケージをインストールします。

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

AppImage は自動で更新され、パッケージは apt または dnf で更新します。ターミナルで `dagu` を使うには、**Settings > Developer tools** の **Install CLI…** を選びます。トレイの対応環境、初回起動、設定については、[Dagu Desktop](/getting-started/installation/desktop) (英語) を参照してください。

## 確認 {#verify}

```bash
dagu version
```

```text
2.32.0
```

スクリプトインストーラまたはパッケージでサービスを登録した場合は、その状態を確認します。

::: code-group

```bash [システムサービスまたはパッケージ]
sudo systemctl status dagu
```

```bash [ユーザーサービス]
systemctl --user status dagu
```

:::

UI は <http://localhost:8080> で開きます。

## 次のステップ {#next-step}

[クイックスタート](/ja/getting-started/quickstart)で最初のワークフローを実行します。ユニットファイルを自分で書く場合は、[Linux (systemd)](/ja/server-admin/deployment/systemd) を参照してください。
