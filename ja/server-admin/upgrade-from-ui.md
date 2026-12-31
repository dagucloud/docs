---
description: 管理者が Dagu サーバーを UI の Update now ボタンでアップグレードする設定、ボタンが表示されない原因、更新の通知を止める方法です。
---

# UI からアップグレードする {#upgrade-from-the-ui}

管理者が **Update now** ボタンでサーバーをアップグレードできます。新しいバージョンは、管理者が操作したときだけインストールされます。

## ボタンを有効にする {#turn-on-the-button}

このボタンは、既定では無効です。スクリプトインストーラまたは Windows インストーラで、Dagu をサービスとして登録した場合に使えます。有効にするには、`config.yaml` に次の設定を追加し、サーバーを再起動します。

```yaml
allow_web_upgrade: true
```

## アップグレードする {#upgrade-the-server}

1. UI の上部の通知で **Update now** を選びます。
2. 再起動で進行中の実行が終了するかどうかを確認し、承認します。

新しいバージョンが動き始めると、ページが再読み込みされます。失敗した場合は、以前のバージョンがそのまま残り、通知にエラーと **Try again** が表示されます。

[MCP クライアント](/mcp/tools#upgrading-dagu) (英語) からも実行できます。

## ボタンが表示されない原因を調べる {#find-out-why-the-button-is-missing}

| 原因 | 対応 |
| --- | --- |
| `allow_web_upgrade` が無効 | 有効にして、サーバーを再起動する |
| パッケージマネージャーまたはコンテナでインストールした | [インストール方法に合ったコマンド](/ja/server-admin/upgrades#upgrade-a-server)を使う |
| インストーラのサービスを使わずに起動した | ホストで `dagu upgrade` を実行し、再起動する |
| サービスのユーザーがバイナリを置き換えられない | ホストで `sudo dagu upgrade` を実行する |

## 更新の通知を止める {#update-notifications}

サーバーは 1 日 1 回、GitHub で新しいリリースを確認します。確認と通知を止めるには、`config.yaml` に次の設定を追加します。

```yaml
check_updates: false
```
