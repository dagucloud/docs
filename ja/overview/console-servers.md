---
description: セルフホストのサーバーを Dagu Cloud に接続してできること、接続の仕組み、ワークスペースに接続できるサーバーの台数を説明します。
---

# サーバーの概要 {#servers}

サーバーとは、お客様が運用する 1 つの Dagu 環境です。[Dagu Console](https://console.dagu.sh) のワークスペースに接続すると、社内ネットワークの外から監視したり、[Team または Pro プラン](/ja/overview/self-host-license)の機能を有効にしたりできます。ワークフローは、接続後もお客様のサーバーとそのワーカーで実行されます。

| 目的 | ページ |
| --- | --- |
| UI、シェル、コンテナから接続する。または、インターネットに接続できないサーバーを設定する | [サーバーの接続](/ja/overview/console-connect) |
| サーバーの名前を変える、コンテナで識別情報を維持する、切断する | [サーバーの管理](/ja/overview/console-servers-manage) |
| 報告する内容を選び、アラートを受け取る | [Monitoring](/overview/console-monitoring) (英語) |
| Claude、ChatGPT、コーディングエージェントからサーバーを使う | [Remote MCP](/overview/cloud-remote-access) (英語) |

## 接続の仕組み {#how-it-connects}

```mermaid
sequenceDiagram
    participant D as Dagu サーバー
    participant C as Dagu Console
    actor O as ワークスペースのオーナー
    D->>C: コードを添えてライセンスを要求
    O->>C: コードを確認し、ワークスペースを選んで承認
    C-->>D: 署名付きライセンス
    loop 1 時間ごと
        D->>C: チェックイン
        C-->>D: 更新または変更されたライセンス
    end
```

接続は常にサーバーから開始します。[監視](/overview/console-monitoring)、[公開 Webhook URL](/server-admin/authentication/public-webhook-urls)、[Remote MCP](/overview/cloud-remote-access) を有効にしない限り、接続で共有されるのはライセンスのチェックインだけです。[セキュリティとデータの流れ](/ja/overview/security)を参照してください。

## サーバースロット {#slots}

接続したサーバーは、それぞれワークスペースの 1 スロットを使います。ワーカーはスロットを使いません。

| ワークスペース | スロット |
| --- | --- |
| プランなし、またはトライアル中 | 3 |
| Team | 3 |
| Pro | 15 |

撤去したサーバーも、[切断](/ja/overview/console-servers-manage#check-ins-and-disconnecting)するまでスロットを使い続けます。Dagu Console の **サーバー** (**Servers**) ページには、接続したすべてのサーバーが状態、Dagu のバージョン、最後の報告とともに表示されます。
