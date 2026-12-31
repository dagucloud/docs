---
description: 管理者が Dagu サーバーを UI の Update now ボタンでアップグレードする方法、ボタンが表示されない原因、更新の通知を止める方法です。
---

# UI からアップグレードする {#upgrade-from-the-ui}

管理者が **Update now** ボタンでサーバーをアップグレードできます。新しいバージョンは、管理者が操作したときだけインストールされます。

スクリプトインストーラまたは Windows インストーラで、Dagu をサービスとして登録した場合、このボタンは既定で有効です。v2.32.1 以前では無効なので、`config.yaml` に `allow_web_upgrade: true` を追加し、サーバーを再起動します。

## アップグレードする {#upgrade-the-server}

1. UI の上部の通知で **Update now** を選びます。
2. 再起動で進行中の実行が終了するかどうかを確認し、承認します。

新しいバージョンが動き始めると、ページが再読み込みされます。失敗した場合は、以前のバージョンがそのまま残り、通知にエラーと **Try again** が表示されます。

[MCP クライアント](/mcp/tools#upgrading-dagu) (英語) からも実行できます。

## ボタンが表示されない原因を調べる {#find-out-why-the-button-is-missing}

| 原因 | 対応 |
| --- | --- |
| v2.32.1 以前、または `allow_web_upgrade: false` | `allow_web_upgrade: true` を設定し、サーバーを再起動する |
| パッケージマネージャーまたはコンテナでインストールした | [インストール方法に合ったコマンド](/ja/server-admin/upgrades#upgrade-a-server)を使う |
| インストーラのサービスを使わずに起動した | ホストで `dagu upgrade` を実行し、再起動する |
| サービスのユーザーがバイナリを置き換えられない | ホストで `sudo dagu upgrade` を実行する |

## ボタンを無効にする {#turn-off-the-button}

UI、API、MCP からのアップグレードを止めるには、`config.yaml` に次の設定を追加し、サーバーを再起動します。

```yaml
allow_web_upgrade: false
```

通知には、代わりにホストで実行するコマンドが表示されます。

## 更新の通知を止める {#update-notifications}

サーバーは 1 日 1 回、GitHub で新しいリリースを確認します。確認と通知を止めるには、`config.yaml` に次の設定を追加します。

```yaml
check_updates: false
```
