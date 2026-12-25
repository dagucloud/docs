---
description: Community、Team、Pro の違い、トライアルの始め方、プランやトライアルが終了したときの動作を説明します。
---

# プランとライセンス {#plans-and-licenses}

Dagu はオープンソースで、何台のサーバーでも無料で運用できます。これが Community プランです。Team または Pro のライセンスは、対象の各サーバーでシングルサインオン、ロールベースアクセス制御 (RBAC)、監査ログ、インシデントルーティングを有効にし、それらのサーバーを [Dagu Cloud](/overview/dagu-cloud) (英語) の有料の監視の対象にします。Team と Pro の違いは、対象にできるサーバーの台数だけです。

| プラン | 月額 | 年額 | 対象のサーバー |
| --- | --- | --- | --- |
| Community | 無料 | 無料 | 台数の制限なし (ライセンス機能なし) |
| Team | $50 | $500 | 3 台 |
| Pro | $150 | $1,500 | 15 台 |

- **ワーカー**はサーバーの台数に含まれず、ライセンスも不要です。
- **年額払い**は 10 か月分の料金です。プランの支払いはカードで行います。
- **より多くのサーバー、その他の条件、請求書と銀行振込での支払い**については、[Dagu チームにお問い合わせ](https://dagu.sh/ja/contact)ください。カスタムプランをご用意します。[料金ページ](https://dagu.sh/ja/pricing)にも同じ価格を掲載しています。

## プランごとの機能 {#what-each-plan-turns-on}

### 各サーバーの機能 {#on-each-server}

| 機能 | Community | Team または Pro |
| --- | --- | --- |
| ワークフロー、UI、ワーカー、通知ルーティング | ✓ | ✓ |
| [API キー](/server-admin/authentication/api-keys) | 無制限 | 無制限 |
| シングルサインオン ([OIDC](/server-admin/authentication/oidc) または[信頼済みプロキシ](/server-admin/authentication/proxy)) | - | ✓ |
| [ユーザー管理](/server-admin/authentication/user-management) | ユーザー数無制限 (全員が管理者) | ユーザー数無制限 |
| [ロールベースアクセス制御 (RBAC)](/server-admin/authentication/user-management#roles) | - | ✓ |
| [監査ログ](/server-admin/server#audit-logging) | - | ✓ |
| [インシデントルーティング](/web-ui/incidents) | - | ✓ |

サーバーの **Plan & features** ページの **Features** の一覧で、そのライセンスに含まれる機能を確認できます。

### Dagu Cloud の機能 {#in-dagu-cloud}

Community サーバーも、無料の監視で Dagu Cloud を利用できます。対象はワークスペースごとに 3 台までで、Dagu v2.19.2 以降が必要です。監視の上限は[無料と有料](/overview/console-monitoring#free-and-paid) (英語) にすべて記載しています。

| 機能 | 無料の監視 | Team または Pro |
| --- | --- | --- |
| サーバー | ワークスペースごとに 3 台まで | 3 台または 15 台 |
| [Workload Identity](/features/identity/)（ベータ、英語） | ✓ | ✓ |
| 報告 | 5 分ごと、1 日 100 実行まで | 1 分ごと、1 日 2,000 実行まで |
| 実行履歴 | 7 日間 | 30 日間 |
| アラート | オーナーへのメール | オーナーと追加したメンバーおよびアドレスへのメール、Slack、Teams、Google Chat、Discord、PagerDuty、Webhook |
| アラートルールと期限 | - | ✓ |
| マシンの CPU、メモリ、ディスク、週次サマリー | - | ✓ |
| [サーバーの監査ログ (90 日間保持)](/overview/console-audit-logs) | - | ✓ |
| [ワークスペースのメンバー](/overview/console-members) | オーナーのみ | 最大 10 人 |
| [公開 Webhook URL](/server-admin/authentication/public-webhook-urls) | サーバーごとに 1 個 | サーバーごとに最大 1,000 個 |
| [リモートアクセス](/overview/cloud-remote-access): MCP クライアントと Dagu Console からの操作 | - | ✓ |
| 月間の[ジョブ実行](/overview/console-job-runs) | 1,000 | Team は 10,000、Pro は 20,000 |

Run Monitoring プランは、サーバーを対象にせずにジョブ実行の枠を追加します。月 10,000 実行が月額 $19 または年額 $190、月 100,000 実行が月額 $99 または年額 $990 です。[Job Runs](/overview/console-job-runs) (英語) を参照してください。

## トライアル {#trial}

14 日間のトライアルでは、サーバー 3 台まで Team と Pro のすべての機能を利用できます。ただし、次の 2 点を除きます。

- ワークスペースにメンバーを招待できません。
- 公開 Webhook URL はサーバーごとに 1 個です。

クレジットカードは不要です。サーバーの接続時に、最初からチェックされている **Start free trial** をそのままにするか、無料の監視を利用しているサーバーの **Plan & features** で **Start free trial** を選ぶか、Dagu Console の **サーバー** (**Servers**) ページで **14 日間の無料トライアルを開始** (**Start 14-Day Free Trial**) を選んで開始します。ワークスペースのオーナーには、終了の 3 日前以内と終了時にメールが届きます。

## プランやトライアルが終了したとき {#when-a-plan-or-trial-ends}

プランが終了すると、そのライセンスは停止されます。各サーバーの次回のチェックイン時 (1 時間以内) に、次のようになります。

- Dagu v2.19.2 以降のサーバーが、チェックインした順に 3 台まで、無料のスロットに空きがある間、無料の監視に移ります。
- それ以外のサーバーはライセンスの使用を停止し、Community として動作します。

シングルサインオン、監査ログ、インシデントルーティングは無効になります。RBAC が無効になっても、ユーザーのロールはそのまま残ります。以降に割り当てられるロールは `admin` だけです。Dagu Console に到達できないサーバーでは、ライセンスの終了日から 14 日後まで有料機能が有効なままです。

トライアルが終了した場合も、そのサーバーは同じように無料の監視に移ります。14 日間の猶予はありません。

## サーバーの接続 {#connect-a-server}

プランやトライアルは、[ワークスペースに接続](/ja/overview/console-connect)したサーバーに適用されます。閉域網のサーバーでは[オフラインライセンス](/ja/overview/console-connect#air-gapped-servers)を使います。名前の設定や切断については、[サーバーの管理](/ja/overview/console-servers)を参照してください。

## 関連ページ {#related-pages}

- [Dagu Cloud](/overview/dagu-cloud) (英語)
- [Monitoring](/overview/console-monitoring) (英語)
- [Remote Access from Dagu Cloud](/overview/cloud-remote-access) (英語)
- [Members](/overview/console-members) (英語)
- [ライセンスに関する FAQ](/ja/overview/licensing-faq)
