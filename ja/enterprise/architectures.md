---
title: 構成例
description: Dagu の代表的な構成である単一ノード、アクティブ/スタンバイ、分散ワーカー、社内に置く Control Plane の特徴と、必要なもの、選び方をまとめました。
---

# 構成例

要件を満たす最も単純な構成を選んでください。構成要素が増えるほど、用意と運用の手間が増えます。

| 要件 | 構成 |
| --- | --- |
| ホストの障害時は、手動の復旧で間に合う | [単一ノード](#single-node) |
| ホストの障害でスケジュールを止めたくない | [アクティブ/スタンバイ](#active-standby) |
| ジョブを別のホストやネットワークで動かしたい | [分散ワーカー](#distributed-workers) |
| 閉域網の中で集中監視とアラートが必要 | [社内に置く Control Plane](#private-control-plane) |

アクティブ/スタンバイと分散ワーカーは組み合わせられます。

## 単一ノード {#single-node}

```mermaid
flowchart LR
  subgraph H["ホスト"]
    S["dagu start-all<br/>UI + スケジューラー"] --> D[("ローカルディスク")]
  end
```

| 項目 | 内容 |
| --- | --- |
| 必要なもの | ホスト 1 台 |
| ライセンス | 有料機能を使う場合は 1 サーバー分 |
| ホスト障害時の影響 | 復旧するまでスケジュールは止まります。 |
| 復旧の方法 | ホストの再起動、または別ホストへの[バックアップからのリストア](/ja/server-admin/backup-restore#restore) |
| 手順 | [Linux (systemd)](/ja/server-admin/deployment/systemd)、[Windows サービス](/ja/server-admin/deployment/windows) |

## アクティブ/スタンバイ {#active-standby}

```mermaid
flowchart LR
  subgraph A["Host A"]
    SA["dagu scheduler: アクティブ"]
    WA["dagu server"]
  end
  subgraph B["Host B"]
    SB["dagu scheduler: スタンバイ"]
    WB["dagu server"]
  end
  SA -->|ロックを更新| N[("共有ストレージ (NFS)")]
  SB -.->|ロックを監視| N
  WA --> N
  WB --> N
```

| 項目 | 内容 |
| --- | --- |
| 必要なもの | ホスト 2 台、冗長化した共有ストレージ、時刻同期、スーパーバイザー (systemd など)。1 つのアドレスで UI を提供する場合はロードバランサー |
| ライセンス | データディレクトリを共有する 2 台で 1 サーバー分 |
| ホスト障害時の影響 | 既定の設定で 40 秒 + 起動時間以内にスタンバイが引き継ぎます。障害が起きたホストで実行中だったジョブは、失敗としてマークされます。DAG 単位の `retry_policy` を設定すると、自動でリトライします。 |
| 共有ストレージと拠点の障害への備え | 共有ストレージを冗長化します。拠点の障害には、拠点ごとのサーバーと別拠点へのバックアップで備え、[Dagu Console](/overview/console-monitoring) でまとめて監視します。 |
| 手順 | [スケジューラーの高可用性](/ja/server-admin/deployment/high-availability) |

## 分散ワーカー {#distributed-workers}

```mermaid
flowchart LR
  W1["dagu worker<br/>labels: A"] -->|"gRPC (TLS)"| C["Dagu サーバー<br/>scheduler + coordinator"]
  W2["dagu worker<br/>labels: B"] -->|"gRPC (TLS)"| C
```

接続は、ワーカーからコーディネーター (サーバー側の受付) に向けて開始します。コーディネーターからワーカーへは接続しないため、ワーカー側で受信ポートを開ける必要はありません。

| 項目 | 内容 |
| --- | --- |
| 必要なもの | サーバー 1 台以上とワーカー。ワーカーは招待 (invite) で参加し、自身の証明書で TLS 接続します。独自の証明書も使えます。 |
| ライセンス | Dagu サーバーの台数分。ワーカーは数えません。 |
| ワーカー障害時の影響 | そのワーカーで実行中のジョブが影響を受けます。[Dagu Console](/overview/console-monitoring-alerts#too-few-workers-alerts) は、稼働中のワーカーが不足するとアラートを出します。 |
| 手順 | [Distributed Execution](/server-admin/distributed/) (英語)。Kubernetes では [Helm チャートの分散モード](/server-admin/deployment/kubernetes#distributed-mode) (英語) |

## 社内に置く Control Plane {#private-control-plane}

```mermaid
flowchart LR
  S1["Dagu サーバー"] -->|"HTTPS (報告)"| CP["社内の Control Plane"]
  S2["Dagu サーバー"] -->|"HTTPS (報告)"| CP
```

Enterprise 契約のもとで、ご依頼に応じて提供します。範囲と時期は案件ごとに取り決めます。

| 項目 | 内容 |
| --- | --- |
| 必要なもの | Control Plane 用のホストと、社内のメールサーバーなどの通知先。詳細は案件ごとに取り決めます。 |
| ライセンス | Enterprise 契約 |
| Dagu サーバー障害時の影響 | Control Plane はサーバーとは別に動くため、報告が途絶えたことをアラートできます。 |
| Control Plane 障害時の影響 | ジョブは各サーバーで動き続けます。止まるのは集中監視とアラートです。 |
| 手順 | [閉域網](/ja/server-admin/deployment/closed-network#private-control-plane) |

## 環境の分離 {#environments}

本番、検証、開発は別のサーバーに分けることを推奨します。手順は [Multi-Environment Deployments](/server-admin/deployment/multi-environment) (英語) を参照してください。
