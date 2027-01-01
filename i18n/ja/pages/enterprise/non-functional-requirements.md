---
title: 非機能要求グレード対応表
description: IPA 非機能要求グレードの 6 分類に沿って、Dagu が対応する範囲と利用者が用意・決定する範囲を整理した表です。要件定義の下書きとして使えます。
---

# 非機能要求グレード対応表

IPA「非機能要求グレード」の 6 つの大項目に沿って、Dagu が対応する範囲と、利用者が用意・決定する範囲を整理しました。要件定義の下書きとして使えます。IPA が内容を確認した資料ではありません。

## 可用性

| 項目 | Dagu の対応 | 利用者が用意・決定すること |
| --- | --- | --- |
| スケジューラーの継続性 | アクティブ/スタンバイ構成に対応します。アクティブが停止すると、既定の設定で 40 秒 + 起動時間以内にスタンバイが引き継ぎます。 | スタンバイ用のホスト、スーパーバイザー (systemd の `Restart=always` など) |
| スケジュールの重複 | 定期スケジュールの 1 つの予定時刻に対する実行は、引き継ぎの前後を含めて最大 1 回です。 | [要件](/ja/server-admin/deployment/high-availability#requirements)を満たす環境 |
| 引き継ぎ中のスケジュール | 引き継ぎの間に過ぎた予定時刻の分を、既定で 2 分前までさかのぼって実行します (キューが有効な場合)。 | `scheduler.failover_recovery_window` の値、各 DAG の `overlap_policy` |
| 実行中のジョブ | 稼働中のホストの実行は続きます。障害が起きたホストの実行は失敗としてマークされます。DAG 単位の `retry_policy` を設定すると、自動でリトライします。リトライでは、中断されたステップを最初から実行します。 | DAG 単位の `retry_policy`、ジョブを繰り返しても問題ない設計 (冪等性)、手動で再実行するときの判断基準 |
| 共有ストレージ | NFSv3、NFSv4.x、または Kubernetes の `ReadWriteMany` ボリュームで動作します。 | NFS または `ReadWriteMany` ボリュームの冗長化 |
| UI・API | `dagu server` は複数のホストで同時に動かせます。 | ロードバランサー |
| ワーカー | 複数のワーカーを起動し、ラベルで実行先を選べます。 | ワーカーの台数と配置 |
| 災害対策 | フェイルオーバーの対象は、1 つのストレージシステムを共有するホストです。拠点ごとにサーバーを実行し、[Dagu Console](/ja/overview/console-monitoring) でまとめて監視できます。状態はすべてファイルに保存するため、別拠点に転送したバックアップから復旧できます。 | 別拠点へのバックアップ転送、復旧手順、許容する RPO・RTO |
| バックアップ・復旧 | Dagu を停止してファイルをコピーするか、ボリュームのスナップショットを取得してバックアップします。手順は[バックアップとリストア](/ja/server-admin/backup-restore)にあります。 | 取得頻度、保管先、暗号鍵の管理 |

## 性能・拡張性

| 項目 | Dagu の対応 | 利用者が用意・決定すること |
| --- | --- | --- |
| 処理量の見積もり | 実行 1 件につき 1 プロセスです。メモリとディスクの[実測値](/ja/server-admin/system-requirements#sizing)を公開しています。 | 自社の負荷での測定 |
| 同時実行数の制御 | キューの `max_concurrency` と、実行内の `max_active_steps` で制御します。 | 業務ごとの上限値 |
| スケジュールの粒度 | cron 形式で、最小単位は 1 分です。 | 業務の開始時刻の設計 |
| 性能目標値 | 業務の要件に合わせて設定します。 | オンライン応答、バッチ時間の目標と測定 |
| 拡張方式 | ワーカーの追加で実行能力を増やせます。ワーカーはライセンス数に影響しません。 | ワーカーのリソース |
| データ量 | 実行 1 件あたりのファイル数と容量を[公開](/ja/server-admin/system-requirements#sizing)しています。 | `hist_retention_days` と `dag_runs.retention_days` の値、ディスクと inode の容量 |

## 運用・保守性

| 項目 | Dagu の対応 | 利用者が用意・決定すること |
| --- | --- | --- |
| 監視 | スケジューラーの `/health`、[Prometheus メトリクス](/ja/server-admin/prometheus-metrics)、[OpenTelemetry](/ja/server-admin/opentelemetry) を提供します。[Dagu Console](/ja/overview/console-monitoring) では、すべてのサーバーの稼働状態、実行、失敗、傾向を 1 か所で確認できます。Team、Pro、トライアルでは、マシンの CPU、メモリ、ディスクとワーカーも確認できます。 | 監視基盤、しきい値、通報先 |
| 実行状況の確認 | UI、CLI、API、Dagu Console で確認できます。 | 運用担当者の権限 |
| ジョブの再実行・停止 | `dagu retry`、`dagu restart`、`dagu stop`、UI で行います。`dagu retry --step` でステップ単位の再実行もできます。[Remote MCP](/ja/overview/cloud-remote-access) を有効にすると、Dagu Console からも再実行、停止、承認ができます。 | 再実行の手順と判断基準 |
| 業務カレンダー | [ビジネスカレンダー](/ja/writing-workflows/business-calendars)で休日と営業日を扱います。 | 休日ファイルの管理 |
| 承認フロー | 人の承認を待つステップを定義できます。 | 承認者と手順 |
| ログ | 実行ごとのログをファイルに保存します。 | 保持期間、転送先 |
| 障害通知 | `handler_on.failure`、メールなどで通知します。[Dagu Console](/ja/overview/console-monitoring-alerts) は、ワークフローの失敗、期限超過、スケジュールの遅れ、通常より大幅に長い実行、サーバーからの報告の途絶、スケジューラーの停止、ディスクやメモリの逼迫、ワーカーの不足などを、メール、Slack、Microsoft Teams、Google Chat、Discord、PagerDuty、Webhook に通知します。プランごとの範囲は[プランとライセンス](/ja/overview/self-host-license#in-dagu-cloud)を参照してください。閉域網では、Enterprise 契約でご依頼に応じて [Control Plane を社内に構築](/ja/server-admin/deployment/closed-network#private-control-plane)します。 | 通知先 |
| アップグレード | [手順](/ja/server-admin/upgrades)を公開しています。アクティブ/スタンバイ構成では、スタンバイから順に更新できます。 | 実施時期、検証環境 |
| 保守期間 | 修正は最新の安定版リリース系列で提供します。LTS が必要な場合は[リクエストしてください](https://github.com/dagucloud/dagu/issues)。 | 定期的なアップグレードの計画 |
| サポート体制 | Community、Team、Pro では、GitHub Issues と Discord でメンテナーとコミュニティが回答します。Enterprise 契約では、平日 9:00〜18:00 (日本時間、日本の祝日を除く) を営業時間とする初回応答目標があり、深刻度 1 と 2 は 1 営業日以内、深刻度 3 は 2 営業日以内です。詳細は [SLA](https://dagu.sh/sla) を参照してください。 | 一次受けの体制 |

## 移行性

| 項目 | Dagu の対応 | 利用者が用意・決定すること |
| --- | --- | --- |
| 定義の移行 | 定義は YAML のため、スクリプトで生成し、`dagu validate` で検証できます。変換ツールが必要な場合は[リクエストしてください](https://github.com/dagucloud/dagu/issues)。 | 変換スクリプト、移行順序 |
| 対応表 | [JP1/AJS3](/ja/migration/from-jp1) と [Rundeck](/ja/migration/from-rundeck) の対応表と手順を公開しています。 | 個別の機能差の調査 |
| 並行稼働 | 既存製品と同時に動かせます。 | 比較の方法、切り替え基準 |
| 実行履歴の移行 | 実行履歴は Dagu で実行した分から記録します。既存製品の履歴の取り込みが必要な場合は[リクエストしてください](https://github.com/dagucloud/dagu/issues)。 | 旧履歴の保管方法 |

## セキュリティ

| 項目 | Dagu の対応 | 利用者が用意・決定すること |
| --- | --- | --- |
| 認証 | ビルトイン認証、OIDC、プロキシ認証、Basic 認証に対応します。SSO (OIDC、プロキシ認証) にはライセンスが必要です。 | ID 基盤、多要素認証 (ID 基盤側で実施) |
| 権限管理 | `admin`、`manager`、`developer`、`operator`、`viewer` の 5 ロールを、サーバー全体またはワークスペース単位で割り当てます。ワークスペースで制限できるのは、ジョブを閲覧、実行、編集できる人です。ジョブ同士は隔離されません。ジョブを作成できる人は、[ワークロード ID](/ja/features/identity/security) を含め、同じサーバーのほかのジョブがアクセスできるものにアクセスできます。アクセスを共有してはならないチームには、別々の Dagu サーバーを用意します。ユーザー管理はライセンスなしで使えますが、`admin` 以外のロール (RBAC) にはライセンスが必要です。 | ロールの設計 |
| 監査ログ | サインイン、ユーザー管理、API キー、Webhook、DAG、シークレット、ワークスペース、ターミナル操作などを記録します。ライセンスが必要です。既定の保持期間は 7 日です。 | `audit.retention_days` の値、SIEM への転送 |
| 通信の暗号化 | UI・API の HTTPS と、ワーカーとの gRPC 通信の TLS に対応します。ワーカーは、招待で発行される自身の証明書、または独自の証明書で接続します。 | 証明書の発行と更新 |
| 保存データの暗号化 | シークレットは AES-256-GCM で暗号化して保存します。実行ログと成果物は平文のファイルです。 | ディスク暗号化、バックアップの暗号化 |
| アクセス制限 | `ip_access.allowed_ips` で接続元 IP を制限できます。 | 許可する範囲、ファイアウォール |
| コマンドの実行権限 | ジョブのコマンドは Dagu の OS ユーザーの権限で動きます。 | 専用 OS ユーザーの作成、DAG 編集権限の制限 |
| 外部通信 | スケジュールとジョブの実行に外部通信は不要です。機能ごとの接続先は[一覧](/ja/overview/security#firewall)にあります。 | 通信の許可範囲 |
| 脆弱性対応 | 報告窓口と手順を[セキュリティポリシー](https://github.com/dagucloud/dagu/blob/main/SECURITY.md)に定めています。修正は最新の安定版リリース系列で提供します。 | 適用の計画 |
| 供給網の検証 | [チェックサム、ビルド来歴、署名の検証手順](/ja/server-admin/verify-releases)を公開しています。コンテナイメージのビルド来歴も検証できます。リリースアーカイブとコンテナイメージ (`linux/amd64`) の SBOM を SPDX 形式で提供します。 | 検証の実施 |
| マルウェア対策 | ホストに導入した EDR などの対策のもとで動作します。 | EDR などの導入 |

## システム環境・エコロジー

| 項目 | Dagu の対応 | 利用者が用意・決定すること |
| --- | --- | --- |
| OS | Linux、Windows、macOS 向けのバイナリを提供します。main ブランチに変更がマージされるたびに、Linux と Windows の amd64 ですべてのテストを実行しています。 | 採用する OS |
| 前提ソフトウェア | データベース、メッセージブローカー、言語ランタイムは不要です。 | ジョブが必要とするソフトウェア |
| コンテナ | `linux/amd64`、`linux/arm64`、`linux/arm/v7` のイメージと、Kubernetes 1.19 以降向けの Helm チャートを提供します。 | コンテナ基盤 |
| 時刻同期 | 二重化の場合、ホスト間で 1 秒以内の同期が必要です。 | NTP または chrony |
| 適合規格 | ソースコード、[セキュリティポリシー](https://github.com/dagucloud/dagu/blob/main/SECURITY.md)、[リリースの検証手順](/ja/server-admin/verify-releases)を公開しています。特定の認証が必要な場合は [Dagu チームにお問い合わせ](https://dagu.sh/contact)ください。 | 自社の基準での評価 |
