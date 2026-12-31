---
description: インターネットに接続できないネットワークで Dagu をインストールして動かし、オフラインでライセンスを適用する手順と、外部への接続が必要な機能の一覧です。
---

# 閉域網 {#closed-networks}

Dagu は、インターネットに接続せずにワークフローをスケジュールし、実行できます。外部のデータベース、ブローカー、ライセンスサーバーは必要ありません。外部のサービスに接続する機能は、[接続が必要な機能](#what-needs-a-connection)にまとめています。

## インストール {#install}

インターネットに接続できるマシンで、プラットフォームに合ったアーカイブと `checksums.txt` を https://github.com/dagucloud/dagu/releases からダウンロードし、[検証](/ja/server-admin/verify-releases)します。アーカイブを閉域網に持ち込み、バイナリをインストールします。

```bash
tar -xzf dagu_2.32.0_linux_amd64.tar.gz dagu
sudo install -m 0755 dagu /usr/local/bin/dagu
dagu version
```

コンテナの場合は、イメージを社内のレジストリにコピーするか、直接読み込みます。

```bash
docker pull ghcr.io/dagucloud/dagu:2.32.0
docker save -o dagu-2.32.0.tar ghcr.io/dagucloud/dagu:2.32.0

# 閉域網の中で実行
docker load -i dagu-2.32.0.tar
```

Kubernetes の場合は、`helm pull dagu/dagu` でチャートをダウンロードし、イメージを社内のレジストリにプッシュして、`image.repository` を設定します。[Images and Private Registries](/server-admin/deployment/kubernetes#images-and-private-registries) (英語) を参照してください。

## 設定 {#configure}

更新の確認を無効にします。有効なままだと、GitHub への接続を試みます。

```yaml
check_updates: false
```

環境変数 `DAGU_CHECK_UPDATES=false` でも同じです。

## ライセンス {#license}

Dagu Console に接続できないサーバーでは、オフラインライセンスを使います。

1. インターネットに接続できるマシンで、Dagu Console の **サーバー** (**Servers**) ページにある **オフラインサーバーを追加** (**Add offline server**) からオフラインライセンスを作成します。
2. `DAGU_LICENSE` または `DAGU_LICENSE_FILE` で指定するか、`data/license/license.jwt` として保存します。

オフラインサーバーは、ライセンスを取り消すまでサーバー枠を 1 つ使います。プランの契約中に作成したライセンスでは、有効期限が切れた後も、有料機能が 14 日間動作します。それまでに新しいライセンスに置き換えてください。

データディレクトリを共有するアクティブ/スタンバイのペアに必要なライセンスは 1 つです。

## 社内に置く Control Plane {#private-control-plane}

閉域網の中で集中監視とアラートが必要な組織向けに、Control Plane を自社ネットワーク内に構築できます。Enterprise 契約のもとでご依頼に応じて提供し、範囲と時期は案件ごとに取り決めます。`company@descarty.com` にお問い合わせください。

各サーバーは Dagu Cloud の代わりに社内の Control Plane へ報告します。Control Plane はサーバーとは別に動くため、サーバーからの報告が途絶えたときにもアラートを出せます。

## 接続が必要な機能 {#what-needs-a-connection}

| 機能 | 接続先 | 接続できない場合 |
| --- | --- | --- |
| [Dagu Console での監視](/overview/console-monitoring) (ワークフローの失敗、期限超過、報告が途絶えたサーバーのアラートを含む) | `console.dagu.sh` | [社内に置く Control Plane](#private-control-plane) を使うか、[下の節](#alerts-without-dagu-console)を参照してください。 |
| [公開 Webhook URL](/server-admin/authentication/public-webhook-urls) | `console.dagu.sh`、`relay.dagu.sh` | ネットワーク内からローカルの Webhook エンドポイントを使います。 |
| [Remote MCP](/overview/cloud-remote-access) | `console.dagu.sh`、`relay.dagu.sh` | MCP クライアントをサーバーに直接接続します。 |
| `dagu upgrade` | GitHub | [バイナリを手動で置き換えます](/ja/server-admin/upgrades)。 |
| DAG の [`tools`](/writing-workflows/tools) | GitHub (aqua レジストリとダウンロード) | コマンドをホストまたはイメージにインストールし、DAG から `tools` を削除します。 |
| [Dagu Actions](/dagu-actions/) | GitHub | 組み込みのステップタイプと独自のコマンドを使います。 |
| AI ステップ | モデルプロバイダ | ネットワーク内のモデルエンドポイントを指定します。 |
| [`wait_for: internet`](/writing-workflows/wait-for#the-internet) | `cp.cloudflare.com` または `www.gstatic.com` | [`internet_check_urls`](/server-admin/reference#execution) にネットワーク内のアドレスを設定するか、サービスそのものを待ちます。 |

## Dagu Console を使わないアラート {#alerts-without-dagu-console}

期限超過、開始遅延、サーバー停止のアラートは、Dagu Console の機能です。[社内に置く Control Plane](#private-control-plane) を使わない場合は、サーバー側の機能を組み合わせて、必要なアラートを用意します。

- **ワークフローの失敗:** [`handler_on.failure`](/writing-workflows/lifecycle-handlers) ステップ、または社内メールサーバー経由の[メール](/writing-workflows/email-notifications)。
- **スケジューラーの状態:** `dagu_scheduler_instances` などの [Prometheus メトリクス](/server-admin/prometheus-metrics)と、スケジューラーの `GET /health`。
- **開始されなかったジョブ:** `dagu history` または [API](/web-ui/api) で DAG の最後の実行と予定時刻を比べる処理を、別に用意します。
