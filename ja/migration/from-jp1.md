---
description: JP1/AJS3 のジョブネットを Dagu の DAG に移す手順です。ユニット、カレンダー、再実行の対応と、遅延監視を Dagu Console のアラートに置き換える方法を説明します。ジョブグループ単位で移行します。
---

# JP1/AJS3 からの移行 {#migrating-from-jp1-ajs3}

JP1/AJS3 のジョブネットは、Dagu では DAG になります。DAG は 1 つの YAML ファイルで、Git で管理できます。ジョブはステップに、関連線は `depends` に、遅延監視は Dagu Console のアラートに対応します。ジョブグループを 1 つずつ移し、結果が一致するまで JP1/AJS3 と並行して動かします。

JP1/AJS3 の定義を変換するツールが必要な場合は、[リクエストしてください](https://dagu.sh/ja/contact)。

## 概念の対応 {#how-the-concepts-map}

| JP1/AJS3 | Dagu |
| --- | --- |
| ジョブネット | [DAG](/writing-workflows/basics) (1 つの YAML ファイル) |
| ジョブ | [ステップ](/writing-workflows/basics#steps) (`run:` のコマンドなど) |
| ユニット間の関連線 | `depends` |
| ネストジョブネット | [`dag.run`](/writing-workflows/sub-dags) ステップ |
| リカバリーユニット | `handler_on.failure`。[Lifecycle Handlers](/writing-workflows/lifecycle-handlers) を参照 |
| 判定ジョブ | 次のステップの `preconditions`、または [router](/step-types/router) ステップ |
| スケジュールルール | [`schedule`](/writing-workflows/scheduling) |
| 運用日と休業日のカレンダー | [ビジネスカレンダー](/writing-workflows/business-calendars) |
| 起動条件としてのファイル監視ジョブ | [`watch`](/writing-workflows/watched-folders)。フォルダに届いたファイルごとに 1 回実行 |
| ジョブネット内のファイル監視ジョブ | [`wait.file`](/step-types/wait) ステップ |
| 異常終了したジョブからの再実行 | `dagu retry`。失敗したステップとその後続のステップを再実行し、成功したステップは結果を保持 |
| 1 つのジョブだけ、または 1 つのジョブからの再実行 | `dagu retry --step <id>`。後続のステップも含める場合は `--downstream` |
| エージェントホスト | SSH で接続するホストには [SSH](/step-types/ssh) または[ノードインベントリ](/writing-workflows/node-inventory)、または `worker_selector` で選ぶ[ワーカー](/server-admin/distributed/) |
| 同時実行数の制限 | 実行内では `max_active_steps`、実行をまたぐ場合は[キュー](/server-admin/queues) |
| 同じジョブネットの多重起動 | 前回の実行が実行中またはキュー待ちの間、スケジュールによる実行はスキップ |
| 開始遅延の監視 | Dagu Console の[スケジュール未開始のアラート](#delay-monitoring-and-alerts) |
| 終了遅延の監視 | Dagu Console の[期限超過と長時間実行のアラート](#delay-monitoring-and-alerts) |
| JP1/AJS3 - View | ブラウザで使う [UI](/overview/web-ui) と `dagu` CLI |
| 操作権限 | サーバー単位または[名前空間](/web-ui/namespaces#access) (英語) 単位の[ロール](/server-admin/authentication/user-management) |
| 複数のマネージャーホストのジョブ監視 | [Dagu Console](/overview/console-monitoring)。すべてのサーバーの実行、失敗、マシンを 1 か所で確認 |
| マネージャーホストのデータベース | データディレクトリ内のファイル |

リンク先は英語のページです。

## ジョブネットの変換 {#convert-a-jobnet}

ファイルの到着を待ち、3 つのジョブを順に実行し、失敗時にリカバリージョブを呼び出す夜間ジョブネットを、`sales-nightly.yaml` として保存する例です。

```mermaid
flowchart TB
  S(["平日 22:30"]) --> W["wait_for_sales_file"] --> L["load_sales"] --> A["aggregate"] --> E["export_report"]
  F(["いずれかのステップが失敗"]) -.-> R["recover_sales.sh"]
```

```yaml
schedule: "CRON_TZ=Asia/Tokyo 30 22 * * *"
calendar: weekdays

steps:
  - id: wait_for_sales_file
    action: wait.file
    with:
      path: /data/inbound/sales.csv
      poll_interval: 30s
    timeout_sec: 3600

  - id: load_sales
    run: /opt/batch/load_sales.sh
    depends: wait_for_sales_file

  - id: aggregate
    run: /opt/batch/aggregate.sh
    depends: load_sales

  - id: export_report
    run: /opt/batch/export_report.sh
    depends: aggregate

handler_on:
  failure:
    run: /opt/batch/recover_sales.sh
```

- `calendar: weekdays` を指定すると、月曜から金曜に実行します。日本の祝日を考慮するには、代わりに[カレンダーファイル](/writing-workflows/business-calendars)を指定し、`dagu calendar fires <dag>` で次回の起動時刻を確認します。
- `wait_for_sales_file` ステップは、1 時間たってもファイルが届かないと失敗します。これにより実行が失敗し、リカバリージョブが起動します。
- 失敗したジョブから再実行するには、`dagu retry --run-id <run-id> sales-nightly` を実行するか、UI で実行を開いて **Retry** を選びます。

## 遅延監視とアラート {#delay-monitoring-and-alerts}

各サーバーを [Dagu Console](/overview/console-monitoring) に接続します。Dagu Console は各サーバーから実行の報告を受け取り、JP1/AJS3 の遅延監視に代わるアラートを出します。

| JP1/AJS3 | Dagu Console のアラートルール |
| --- | --- |
| 異常終了 | **失敗した実行** (**Failed runs**) |
| 開始遅延 | **予定どおり開始されない実行** (**Scheduled runs that do not start**)。遅れの分数を指定 |
| 終了遅延 | 指定した曜日の時刻を期限とする **成功の期限** (**Must succeed by**)、および **実行時間が長すぎる実行** (**Runs running too long**) |

アラートは、メール、Slack、Microsoft Teams、Google Chat、Discord、PagerDuty、Webhook に送られます。未解決のアラートは、サーバーをまたいで **アラート** (**Alerts**) ページに一覧表示されます。

![Dagu Console の Alerts ページ。長時間実行、ミュート中のワークフローの失敗、報告が途絶えたサーバー、確認済みの失敗のアラートが並んでいる](/monitoring/alerts-light.png)

スケジュール未開始、期限超過、長時間実行のアラートには、Team または Pro プラン、もしくはトライアルが必要です。すべてのルールと設定は [Alerts and Email](/overview/console-monitoring-alerts) (英語) を参照してください。

閉域網では、Dagu Cloud の代わりに、同じ監視を自社のネットワークの中で動かせます。Enterprise 契約のもとで、ご依頼に応じて提供します。[社内に置く Control Plane](/ja/server-admin/deployment/closed-network#private-control-plane) を参照してください。

## 移行後の運用 {#operations-after-the-move}

- **リモートからの操作。** [Remote MCP](/overview/cloud-remote-access) を有効にすると、メンバーは Dagu Console から実行の再実行と停止ができます。[MCP](/mcp/dagu-cloud) で Dagu Cloud に接続した AI クライアントは、ログを読み、実行を操作できます。
- **可用性。** アクティブなスケジューラーが止まると、[共有ストレージを使うスタンバイのスケジューラー](/ja/server-admin/deployment/high-availability)が引き継ぎます。
- **運用担当者のアクセス。** `operator` ロールは、ジョブの実行と停止はできますが、定義の編集はできません。`viewer` は参照だけができます。SSO を使うと、自社の ID プロバイダでサインインできます。変更は監査ログに記録されます。これらには[ライセンス](/ja/overview/self-host-license)が必要です。
- **サポート。** Enterprise 契約には、初回応答の目標を定めたサポートが含まれます。詳細は[サポート方針](/ja/server-admin/support-policy)を参照するか、[お問い合わせ](https://dagu.sh/ja/contact)ください。

## 移行の手順 {#move-job-groups-step-by-step}

1. 1 つのジョブグループについて、ユニット定義をテキストでエクスポートします。
2. DAG ファイルに変換します。ジョブはステップに、関連線は `depends` に、リカバリーユニットは `handler_on.failure` に対応付けます。この変換は機械的なため、スクリプトで処理できます。[MCP で接続した AI クライアント](/ai/#write-workflows-with-an-ai-tool)に任せることもできます。AI クライアントは DAG を書き、保存する前にサーバーで検証します。
3. 生成したすべてのファイルに `dagu validate` を実行します。
4. カレンダーを作り直し、`dagu calendar fires` で次回の起動時刻を比較します。
5. ジョブグループを JP1/AJS3 と並行して動かし、結果を比べます。このとき、テストデータを使うか、外部に影響を与えないようにします。
6. JP1/AJS3 でジョブグループを停止し、Dagu のスケジュールに切り替えます。
7. 次のジョブグループに移る前に、[バックアップ](/ja/server-admin/backup-restore)と[アラート](/overview/console-monitoring-alerts) (英語) を設定します。
