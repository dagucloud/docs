---
description: Dagu サーバーを、コマンド、AI エージェント、または UI からアップグレードします。再起動中も実行を続ける設定と、元に戻す方法も説明します。
---

# アップグレード {#upgrades}

バックアップを取り、新しいバージョンをインストールして、再起動します。

## サーバーをアップグレードする {#upgrade-a-server}

1. [データをバックアップ](/ja/server-admin/backup-restore)し、[リリースノート](https://github.com/dagucloud/dagu/releases)で必要な対応を確認します。
2. 新しいバージョンをインストールします。

   ::: code-group

   ```bash [インストーラ / アーカイブ]
   dagu upgrade   # システム全体へのインストールでは sudo を付ける
   ```

   ```bash [apt]
   sudo apt update
   sudo apt install --only-upgrade dagu
   ```

   ```bash [dnf]
   sudo dnf upgrade dagu
   ```

   ```bash [Homebrew]
   brew upgrade dagu
   ```

   ```bash [Snap]
   sudo snap refresh dagu
   ```

   ```bash [Docker Compose]
   # イメージのタグを固定している場合は、先に変更する
   docker compose pull
   docker compose up -d
   ```

   :::

3. サーバーを再起動します。`dagu upgrade` では、再起動するかどうかを確認されます。apt、dnf、Docker Compose では自動で再起動します。
4. `dagu version` で、新しいバージョンになったことを確認します。

バージョンを指定するには、`dagu upgrade --version v2.x.y` を実行します。すべてのオプションは [CLI リファレンス](/getting-started/cli#upgrade) (英語) にあります。

## AI エージェントでアップグレードする {#upgrade-with-an-ai-agent}

サーバーのシェルを使える Claude Code や Codex などのエージェントに、次のプロンプトを貼り付けます。

```text
このマシンの Dagu を最新の安定版にアップグレードしてください。
手順: https://docs.dagu.sh/ja/server-admin/upgrades

変更する前に、今のバージョンと新しいバージョン、この環境に影響する
変更、実行するコマンドを見せて、私の OK を待ってください。

先にバックアップを取ってください。失敗したら、止めて知らせてください。
```

## UI からアップグレードする {#upgrade-from-the-web-ui}

インストーラで Dagu をサービスとして登録した場合は、管理者が UI からアップグレードできます。`config.yaml` に次の設定を追加し、再起動します。

```yaml
allow_web_upgrade: true
```

新しいリリースが出たら、管理者は UI の上部の通知で **Update now** を選びます。失敗した場合は、以前のバージョンがそのまま残り、通知にエラーが表示されます。[MCP クライアント](/mcp/tools#upgrading-dagu) (英語) からも実行できます。

## そのほかの構成をアップグレードする {#other-setups}

| 構成 | 方法 |
| --- | --- |
| アクティブ/スタンバイのペア | [スタンバイを先にアップグレードする](/ja/server-admin/deployment/high-availability#upgrade) |
| Kubernetes | [Helm リリースをアップグレードする](/server-admin/deployment/kubernetes#upgrade) (英語) |
| ワーカー | サーバーを先に、各ワーカーを後にアップグレードする |
| デスクトップアプリ | [アプリが知らせる更新をインストールする](/getting-started/installation/desktop#updates) (英語) |
| インターネットに接続できない環境 | [バイナリを置き換える](/ja/server-admin/deployment/closed-network#install) |

## 再起動中も実行を続ける {#keep-runs-across-restarts}

インストーラが登録したサービスでは、再起動しても進行中の実行が続きます。次の 2 つの場合は、先に設定を変更します。

- **自分で作成した systemd ユニット、または古いインストーラのユニット:** `sudo systemctl edit dagu` を実行し、次の内容を追加します。

  ```ini
  [Service]
  KillMode=process
  ```

- **コンテナ:** [`signal_handling.drain_timeout`](/server-admin/operations#graceful-shutdown) (英語) を設定し、コンテナが停止する前に実行が終わる時間を確保します。

## プレリリースを試す {#pre-releases}

`dagu upgrade --pre-release` を実行します。その後は、安定版が出るまで、新しいプレリリースにもアップグレードできます。apt と dnf では、[preview チャンネルを追加](/ja/getting-started/installation/linux#install-prereleases)します。

## 更新の通知を止める {#update-notifications}

サーバーは 1 日 1 回 GitHub で新しいリリースを確認し、UI で管理者に知らせます。止めるには、`config.yaml` に `check_updates: false` を設定します。

## ロールバックする {#roll-back}

::: warning 注意
バックアップも必ずリストアしてください。古いバージョンは、新しいバージョンが書き込んだデータを読めないことがあります。バックアップの後の実行は失われます。
:::

1. すべてのホストで Dagu を停止します。
2. アップグレード前の[バックアップをリストア](/ja/server-admin/backup-restore#restore)します。
3. 以前のバージョンをインストールし、Dagu を起動します。

   ```bash
   dagu upgrade --version v2.x.y --force
   ```
