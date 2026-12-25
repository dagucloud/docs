---
description: Community、Team、Pro の違い、セルフホストの Dagu サーバーを Dagu Console のワークスペースに接続する手順、プランやトライアルが終了したときの動作を説明します。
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

## サーバーの接続 {#connect-a-server}

Dagu Console のワークスペースには、プランが対象にする台数分のサーバースロットがあります。トライアル中や無料の監視では、スロットは 3 つです。ワークスペースのライセンスを使う Dagu サーバーは、それぞれ 1 スロットを使います。Dagu Console の **サーバー** ページには、接続したすべてのサーバーが状態、Dagu のバージョン、最後の報告とともに表示されます。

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

接続は常にサーバーから開始します。[監視](/overview/console-monitoring)、[公開 Webhook URL](/server-admin/authentication/public-webhook-urls)、[リモートアクセス](/overview/cloud-remote-access)を有効にしない限り、接続で共有されるのはライセンスのチェックインだけです。[セキュリティとデータの流れ](/ja/overview/security)を参照してください。

::: info 画面の表示言語
Dagu Console は、ブラウザの言語設定に合わせて日本語で表示されます。このページでは、Dagu Console のラベルを日本語表示で、Dagu の UI のラベルを既定の英語表示で記載します。UI を日本語表示にした場合、**Plan & features** は **プランと機能** と表示されます。
:::

### UI から接続する {#from-the-web-ui}

![Plan & features の Connect to Dagu Cloud カード。報告の 3 つのレベル、Remote MCP through Dagu Cloud と Start free trial のチェックボックス、Connect and start trial ボタンがある](/license-connect-card.png)

1. 管理者として **Plan & features** を開きます。
2. **Connect to Dagu Cloud** カードで、サーバーが報告する内容を選びます。[リモートアクセス](/overview/cloud-remote-access)も有効にするには **Remote MCP through Dagu Cloud** をチェックします。**Start free trial** は最初からチェックされています。トライアルを開始せずに接続する場合は、チェックを外します。
3. **Connect and start trial** を選びます。トライアルのチェックを外した場合は **Connect for free** です。
4. 新しいタブで Dagu Console が開きます。サインインまたはサインアップし、Dagu と同じコードが表示されていることを確認して、ワークスペースを選び、サーバーを承認します。Dagu は承認を最大 1 時間待ちます。

Dagu は数秒以内にライセンスを読み込みます。**Overview** カードにプラン、ワークスペース、サーバー名、最後のチェックインが表示され、**Manage in Dagu Console** から Dagu Console のサーバーのページを開けます。

### コマンドラインから接続する {#from-the-command-line}

ブラウザからサーバーの UI に到達できない場合は、キーを指定せずに `dagu license activate` を実行します。

```bash
dagu license activate --report runs
```

Dagu が URL を表示します。任意のブラウザで開き、ワークスペースのオーナーとしてサーバーを承認します。承認されるとライセンスが保存されます。動作中の Dagu サーバーに読み込ませるには、再起動してください。

- `--report` は、サーバーが報告する内容を `runs`、`errors`、`health`、`off` から指定します。省略すると質問されます。[Monitoring](/overview/console-monitoring#from-the-command-line) (英語) を参照してください。
- `--remote-access` は、Dagu Cloud 経由の呼び出しに許可する最も高いロールを `off`、`viewer`、`operator`、`developer` から指定します。
- `dagu license check` はライセンスの状態を表示します。

### サーバーキーで接続する {#with-a-server-key}

コンテナ、多数のサーバー、その他の自動化された環境では、Dagu Console の **サーバー** ページの **サーバーを追加** (**Add a server**) で **サーバーキーを作成** (**Create server key**) を選び、そのキーを各サーバーに渡します。

```bash
export DAGU_LICENSE_KEY=DAGU-XXXX-XXXX-XXXX-XXXX
```

キーは、設定ファイルの `license.key`、または **Plan & features** の **License key** でも指定できます。

- キーを指定して起動したサーバーは、ワークスペースのスロットを使い切るまで、それぞれ 1 スロットを使います。
- **サーバーキーを置き換え** (**Replace server key**) で新しいキーを発行します。接続済みのサーバーは接続されたままで、古いキーでは新しいサーバーを接続できなくなります。
- 新しいサーバーと、データディレクトリを失ったサーバーには、現在のキーが必要です。

### サーバーの識別情報の維持 {#keep-the-server-s-identity}

Dagu は、サーバーの ID とライセンスをデータディレクトリ (`paths.data_dir`) の `license` フォルダに保存します。コンテナでは、このディレクトリを永続化してください。永続化しないと、再起動のたびに新しいサーバーとして登録されて別のスロットを使い、やがてワークスペースのスロットが足りなくなります。

### サーバーの名前 {#name-servers}

Dagu Console には、各サーバーが報告する名前が表示されます。報告される名前は `license.server_name`、設定がなければホスト名です。Docker や Kubernetes ではホスト名がランダムなコンテナ ID になることが多いため、名前を設定してください。

```yaml
license:
  server_name: prod-eu-1
```

または `DAGU_LICENSE_SERVER_NAME=prod-eu-1` を設定します。サーバーはチェックインのたびにこの名前を送るため、変更は 1 時間以内に Dagu Console に反映されます。

手動で名前を変えるには、Dagu Console のサーバーの **設定** (**Settings**) タブにある **サーバー名** (**Server name**)、または Dagu の **Plan & features** で **Server** の横にある **Rename** を使います。どちらも同じ名前を設定し、Dagu Console と Dagu では報告された名前の代わりにその名前が表示されます。名前を消すと、報告された名前の表示に戻ります。

### チェックインと切断 {#check-ins-and-disconnecting}

接続したサーバーは、1 時間ごとに Dagu Console にチェックインします。**Plan & features** の **Check now** ですぐにチェックインできます。Dagu Console からこのページに戻ったときにもチェックインします。

| 切断する場所 | 操作 | 結果 |
| --- | --- | --- |
| サーバー | **Plan & features** の **Disconnect**、または `dagu license deactivate` | スロットがすぐに解放されます |
| Dagu Console | サーバーの **設定** タブの **サーバーの接続を解除** (**Disconnect server**)、または報告が止まったサーバーに対する **サーバー** ページの **接続を解除** (**Disconnect**) | サーバーは次回のチェックイン時にライセンスの使用を停止します |

- ライセンスを `DAGU_LICENSE` または `DAGU_LICENSE_KEY` で指定したサーバーは、自分では切断できません。変数を削除して Dagu を再起動してください。
- サーバーキーが残っているサーバーは、再起動すると再び接続します。これを防ぐには、キーを再発行します。
- スロットが自動で解放されることはありません。撤去したサーバーは、切断するまでスロットを使い続けます。

### 閉域網のサーバー {#air-gapped-servers}

Dagu Console に到達できないサーバーは、チェックインしないオフラインライセンスを使います。プランの契約中またはトライアル中に、次の手順で作成します。

1. Dagu Console の **サーバー** ページで **サーバーを追加** を開き、**オフラインサーバー** (**Offline server**) の **サーバー名** に名前を入力して **オフラインサーバーを追加** (**Add offline server**) を選びます。
2. ライセンストークンをコピーします。トークンは一度だけ表示されます。
3. サーバーに `DAGU_LICENSE=<token>` として渡すか、ファイルに保存して `DAGU_LICENSE_FILE` を設定します。データディレクトリの `license/license.jwt` も読み込まれます。

オフラインのサーバーは、ライセンスが取り消されるまでスロットを使います。トライアル中に作成したライセンスは、トライアルの終了まで有効です。閉域網の中での集中監視とアラートについては、[社内に置く Control Plane](/ja/server-admin/deployment/closed-network#private-control-plane) を参照してください。

## プランやトライアルが終了したとき {#when-a-plan-or-trial-ends}

プランが終了すると、そのライセンスは停止されます。各サーバーの次回のチェックイン時 (1 時間以内) に、次のようになります。

- Dagu v2.19.2 以降のサーバーが、チェックインした順に 3 台まで、無料のスロットに空きがある間、無料の監視に移ります。
- それ以外のサーバーはライセンスの使用を停止し、Community として動作します。

シングルサインオン、監査ログ、インシデントルーティングは無効になります。RBAC が無効になっても、ユーザーのロールはそのまま残ります。以降に割り当てられるロールは `admin` だけです。Dagu Console に到達できないサーバーでは、ライセンスの終了日から 14 日後まで有料機能が有効なままです。

トライアルが終了した場合も、そのサーバーは同じように無料の監視に移ります。14 日間の猶予はありません。

## 関連ページ {#related-pages}

- [Dagu Cloud](/overview/dagu-cloud) (英語)
- [Monitoring](/overview/console-monitoring) (英語)
- [Remote Access from Dagu Cloud](/overview/cloud-remote-access) (英語)
- [Members](/overview/console-members) (英語)
- [ライセンスに関する FAQ](/ja/overview/licensing-faq)
