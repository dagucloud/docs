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

## そのほかの構成をアップグレードする {#other-setups}

| 構成 | 方法 |
| --- | --- |
| アクティブ/スタンバイのペア | [スタンバイを先にアップグレードする](/ja/server-admin/deployment/high-availability#upgrade) |
| Kubernetes | [Helm リリースをアップグレードする](/server-admin/deployment/kubernetes#upgrade) (英語) |
| ワーカー | サーバーを先に、各ワーカーを後にアップグレードする |
| デスクトップアプリ | [アプリが知らせる更新をインストールする](/getting-started/installation/desktop#updates) (英語) |
| インターネットに接続できない環境 | [バイナリを置き換える](/ja/server-admin/deployment/closed-network#install) |

## 再起動中も実行を続ける {#keep-runs-across-restarts}

再起動しても進行中の実行が続くかどうかは、Dagu の動かし方によって異なります。

| Dagu の動かし方 | 進行中の実行 |
| --- | --- |
| インストーラまたはパッケージが登録したサービス | 続く |
| 自分で作成した macOS の LaunchAgent | 続く |
| 自分で作成した systemd ユニット | [`KillMode=process`](/ja/server-admin/deployment/systemd#change-an-existing-unit) を設定した場合だけ続く |
| コンテナ | 終了する。先に実行が終わるのを待つ設定は、[Docker](/server-admin/deployment/docker#configure)、[Docker Compose](/server-admin/deployment/docker-compose#let-runs-finish-on-stop)、[Kubernetes](/server-admin/deployment/kubernetes#upgrade) (いずれも英語) を参照 |
| 別のマシンのワーカー | サーバーの再起動中も続く |

古いインストーラの systemd サービスに `KillMode=process` がない場合は、`dagu upgrade` が追加の方法を表示します。

## 次のステップ {#next-steps}

- [UI からアップグレードする](/ja/server-admin/upgrade-from-ui): 管理者が **Update now** ボタンで更新できるようにします。
- [プレリリースを試す](/ja/server-admin/upgrade-pre-releases): 安定版より先に新機能を使います。
- [ロールバックする](/ja/server-admin/upgrade-roll-back): 以前のバージョンに戻します。
