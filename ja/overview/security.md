---
description: セルフホストの Dagu サーバーが Dagu Cloud に送信する内容、Dagu Cloud が保持する内容と期間、リモート呼び出しの検証方法、Dagu Cloud の稼働環境を説明します。
---

# セキュリティとデータの流れ {#dagu-cloud-security-and-data-flow}

ワークフローは、お使いのサーバーとそのワーカーでのみ実行されます。Dagu にテレメトリは含まれていません。サーバーが Dagu Cloud と通信するのは、[Dagu Console](https://console.dagu.sh) に接続した後だけです。このページでは、接続したサーバーが送信する内容、Dagu Cloud が保持する内容、Dagu Cloud に委ねる信頼の範囲を説明します。

接続したサーバーは、Dagu Cloud でライセンスを確認します。それ以外の機能は、サーバーの管理者が有効にするまで無効です。ただし、[ワークロード ID](#workload-identity) は、最初に使用した時点で始まります。Dagu Cloud が機能を有効にしたり、サーバーが許可する範囲を広げたりすることはできません。Dagu Cloud に接続してはならないサーバーでは、[オフラインライセンス](/ja/overview/console-connect#air-gapped-servers)を使用します。

```mermaid
flowchart LR
    D["dagu server または start-all"] -->|"チェックイン · 報告 · 監査 · 公開鍵"| C["console.dagu.sh"]
    D -->|"Remote MCP"| R["relay.dagu.sh"]
    S["アクティブな<br/>スケジューラー"] -->|"公開 Webhook"| R
    M["MCP クライアント"] --> C
    C -->|"署名付きの呼び出し"| R
    H["Webhook の送信元"] --> K["hooks.dagu.sh"] --> R
```

お使いのサーバーと Dagu Cloud の間の接続は、すべてサーバーがアウトバウンドの HTTPS で開始します。呼び出しと Webhook のリクエストは、サーバーが開いた接続を通って届きます。そのため、インバウンドのポート、パブリックアドレス、トンネルは必要ありません。

Dagu Cloud が完全なログや出力を保存することはありません。次の内容を保存するのは、管理者が送信を選んだ場合だけです。

- 失敗したステップの**エラーメッセージ**: [監視](#monitoring)のレベルが `errors` の場合。
- **実行のパラメータ**: [監査エントリ](#audit-logs)に含まれます。

どちらも、Dagu が把握しているシークレットの値は、送信前にマスクされます。マスクされない可能性がある内容は、[エラーメッセージ](/overview/console-monitoring#error-messages) (英語) と[監査エントリ](/overview/console-audit-logs#masking) (英語) の説明を参照してください。

## 接続 {#connections}

以下の各節では、接続が始まる条件、サーバーが送信する内容、Dagu Cloud が保持する内容を説明します。許可するホストは[ファイアウォール](#firewall)にまとめています。

### ライセンスのチェックイン {#license-check-in}

Dagu Console に接続したサーバーが対象です。`dagu server` または `dagu start-all` が `console.dagu.sh` にチェックインします。

- **送信内容**: ライセンス ID とサーバー ID、サーバーの名前、Dagu のバージョン、ハートビートシークレット。
- **保持内容**: サーバーのレコード。シークレットはハッシュとしてのみ保持します。切断されたサーバーは非アクティブとして記録します。

### 監視 {#monitoring}

レベルを選択するまで無効です。ライセンスを保持するプロセスが `console.dagu.sh` に報告します。詳細は [Monitoring](/overview/console-monitoring) (英語) を参照してください。

- **送信内容**: 稼働状態、および選択したレベルに応じて、実行ステータスと失敗したステップのエラーメッセージ。詳細は [What Is Sent](/overview/console-monitoring#what-is-sent) (英語) を参照してください。
- **保持内容**: 実行は 30 日間、日次の集計は 13 か月間、解決済みのアラートは 90 日間です。30 日間報告がないサーバーは、報告済みの内容とともに削除します。
- アラートのメールとチャットメッセージには、ワークフロー、サーバー、実行 ID、失敗したステップが含まれます。エラーメッセージのレベルでは、最初のエラーの末尾も含まれます。メールの送信元は `no-reply@dagu.sh` です。

### 監査ログ {#audit-logs}

`cloud.audit` を設定するまで無効です。`dagu server` または `dagu start-all` が `console.dagu.sh` に送信します。詳細は [Audit Logs](/overview/console-audit-logs) (英語) を参照してください。

- **送信内容**: サーバーの監査エントリ。誰が、いつ、どの IP アドレスから、UI、API、MCP のいずれを通じて何をしたかを、実行のパラメータなどの詳細とともに送信します。ターミナルについては、接続の開始と終了を記録し、入力した内容は記録しません。Dagu 2.31.1 以前では、入力した行も記録していました。Dagu のストアにあるシークレットの値と一般的なトークン形式は、送信前にマスクされます。
- **保持内容**: 受信から 90 日間、カスタムプランではそれより長く、米国で保持します。閲覧できるのはワークスペースのオーナーだけです。

### 公開 Webhook URL {#public-webhook-urls}

Webhook に公開 URL を設定するまで無効です。スケジューラーが、`relay.dagu.sh` への WebSocket を維持します。[スタンバイのスケジューラー](/ja/server-admin/deployment/high-availability)がある場合、接続するのはアクティブなスケジューラーだけです。詳細は [Public Webhook URLs](/server-admin/authentication/public-webhook-urls) (英語) を参照してください。

- **送信内容**: サーバーの名前とバージョン、サーバーが提供する URL、各配信の結果。
- **保持内容**: 各リクエストの本文とヘッダ (認証情報を除く) を、サーバーが受け取るまで、最長 7 日間保持します。各 URL のトークンは SHA-256 としてのみ保持します。

### Remote MCP {#remote-access}

管理者が有効にするまで無効です。`dagu server` または `dagu start-all` の各プロセスが、`relay.dagu.sh` への WebSocket を維持します。管理者が Remote MCP を無効にすると、直ちに接続を閉じます。詳細は [Turn On Remote MCP](/overview/cloud-remote-access) (英語) を参照してください。

- **送信内容**: MCP クライアントが行う呼び出しへの応答 (サーバーのレベルの範囲内)。Dagu Cloud は、応答を保存せずに転送します。
- **保持内容**: なし。Dagu Cloud は呼び出しのログを保持しません。各サーバーは、受信した呼び出しを自身の[監査ログ](/overview/cloud-remote-access#audit-log)に記録します。その監査ログが Dagu Cloud に届くのは、サーバーが[監査ログ](#audit-logs)を送信する場合だけです。

### ワークロード ID {#workload-identity}

[ワークロード ID](/features/identity/) を使うと、DAG は、保存した鍵を使わずにクラウドにサインインできます。Dagu Console に接続したサーバーで、DAG、セットアップ、テストのいずれかが最初に ID を使用した時点で始まります。DAG を作成できるユーザーなら、誰でも使い始めることができます。それ以降、Dagu は次の内容を `console.dagu.sh` に送信します。詳細は、ワークロード ID の [Security Model](/features/identity/security) (英語) を参照してください。

- **送信内容**: サーバーの署名用の公開鍵、ライセンス ID、サーバー ID。秘密鍵、トークン、クラウドの認証情報、DAG の名前は送信しません。
- **保持内容**: 公開鍵。サーバーの発行者 URL で誰でも読み取ることができ、クラウドはこの鍵でサーバーのトークンを検証します。サーバーを切断すると、Dagu Cloud は公開を停止しますが、コピーは保持します。削除の期日は定めていません。

### その他のアウトバウンド接続 {#upgrade-check-and-tracing}

- **更新の確認。** `dagu server` と `dagu start-all` は、起動時と 1 日 1 回、GitHub API に最新のリリースを問い合わせ、UI に更新の通知を表示します。取得するのはリリースの一覧だけで、サーバーに関する情報は送信しません。`check_updates: false` で無効にできます。`dagu upgrade` が GitHub を確認するのは、実行したときだけです。
- **トレース。** トレースの送信先は、自身で設定した [OpenTelemetry コレクタ](/server-admin/opentelemetry)だけです。設定しなければ送信しません。

## ファイアウォール {#firewall}

使用する機能について、アウトバウンドの HTTPS (ポート 443) を許可してください。ワーカーには、これらの機能のための許可は必要ありません。ID を使用するステップには、[クラウドのエンドポイント](/features/identity/architecture#connections-to-allow) (英語) への接続も必要です。

| 機能 | 接続元 | ホスト |
| --- | --- | --- |
| ライセンスのチェックイン、監視、監査ログ | `dagu server` または `dagu start-all` | `console.dagu.sh` |
| 公開 Webhook URL | アクティブなスケジューラー | `console.dagu.sh`、`relay.dagu.sh` |
| Remote MCP | UI を提供する各プロセス | `console.dagu.sh`、`relay.dagu.sh` |
| ワークロード ID | Dagu サーバー、コーディネーター、サーバーのホスト上の実行 | `console.dagu.sh` |
| 更新の通知 (`check_updates`) | `dagu server` または `dagu start-all` | `api.github.com` |

`hooks.dagu.sh` は、Webhook の送信元が POST する宛先です。お使いのサーバーがこのホストに接続することはありません。

## リモート呼び出しの検証方法 {#how-a-remote-call-is-checked}

<picture>
  <source media="(max-width: 640px)" srcset="/mcp/mcp-call-portrait.svg" width="480" height="690">
  <img src="/mcp/mcp-call.svg" width="720" height="520" alt="1: MCP クライアントがトークンとともにツール呼び出しを送信します。2: Dagu Console が 4 つの上限を確認します。3: 1 つのリクエストと 1 つのサーバーに限定して呼び出しに署名します。署名の有効期間は最長 1 分です。4: リレーがサーバーの WebSocket を通じて呼び出しを転送します。5 から 7: サーバーが署名を検証し、自身のレベルを適用してツールを実行し、監査ログに書き込みます。8: 応答が返ります。Dagu Cloud は応答を保存しません。" style="width: 100%; height: auto; margin: 16px 0 24px;">
</picture>

- **Dagu Cloud が各呼び出しに署名します**。まず接続に許可された操作 (後述) を確認し、次に Ed25519 鍵で呼び出しに署名します。署名には、ユーザー、そのロール、MCP クライアントが含まれます。署名は 1 分間だけ有効で、1 回しか受け入れられません。また、そのリクエストの内容に対してのみ有効です。
- **リレーは呼び出しを転送します**。リレーは署名鍵を保持していません。そのため、サーバーが受け入れる呼び出しを作成することはできません。途中で変更された呼び出しは、サーバーの検証で失敗します。
- **判断するのはお使いのサーバーです**。サーバーは Dagu Cloud の公開鍵で署名を検証します。期限切れの呼び出し、再利用された呼び出し、別のサーバーまたはリクエスト向けの呼び出しは拒否します。呼び出しは、`cloud:` とユーザー ID を実行者として、署名されたロールとサーバー自身のレベルのうち低い方で実行します。`manager` や `admin` として実行することはありません。
- **呼び出しが到達できるのは MCP ツールのみです**。ターミナル、ユーザー、API キー、ライセンス、Remote MCP の設定には到達できません。

## MCP クライアントに許可される操作 {#what-an-mcp-client-may-do}

Dagu Cloud に接続した MCP クライアントは、サーバーが報告した内容を読み取ります。Remote MCP が有効なサーバーについては、サーバー自体を呼び出します。呼び出しには、次の 4 つの上限のうち最も低いものが適用されます。

- **接続**: クライアントの接続時に選択したワークスペース、サーバー、アクセス権 (読み取り、操作、編集)。
- **ワークスペースの MCP ポリシー**: ワークスペースのオーナーが Dagu Console で設定します。
- **ワークスペースのサーバーに対するメンバーのロール**: ワークスペースのオーナーが設定します。
- **サーバーの Remote MCP の[ロール](/overview/cloud-remote-access#levels)**: サーバーの管理者が設定します。サーバー自体への呼び出しに適用されます。

人の判断を待っているステップに判断を下すには、さらに、接続、MCP ポリシー、サーバーのそれぞれで承認が許可されている必要があります。オーナーは、ワークスペースへのすべての接続を確認し、どの接続でも終了できます。メンバーは自分の接続を終了できます。メンバーがワークスペースから退出すると、そのワークスペースにはアクセスできなくなります。詳細は [Revoke Access](/mcp/dagu-cloud-access#revoke-access) (英語) を参照してください。

## Dagu Cloud に委ねる信頼の範囲 {#what-you-trust-dagu-cloud-with}

以下の各項目は、その機能を使用するサーバーにのみ当てはまります。

- **リモート呼び出しへの応答**。リレーは Cloudflare 上で動作し、TLS を終端します。そのため、各応答は、暗号化されていない状態でリレーのメモリを通過します。応答にはログが含まれることがあります。
- **リモート呼び出し**。Dagu Cloud を掌握した者は、Remote MCP のレベルの範囲でサーバーを呼び出すことができます。サーバーが承認を許可している場合は、待機中のステップを承認することもできます。必要な範囲で最も低いレベルを選択してください。
- **Webhook のリクエスト**。Dagu Cloud は、公開 URL を通じて DAG を起動するリクエストを届けます。各 URL が起動するのは、その URL の DAG だけです。[送信元を選択](/server-admin/authentication/public-webhook-urls#choose-the-sender)すると、サーバーは、その送信元の有効な署名を持つリクエストだけを受け入れます。
- **ID の鍵**。AWS、Azure、OIDC サービスは、Dagu Cloud がお使いのサーバーのために公開する鍵を信頼します。Dagu Cloud を掌握した者は、自身の鍵を公開し、これらのサービスが信頼する任意の DAG としてサインインできます。Google Cloud と Vault は、お使いの環境から直接渡された鍵だけを使用します。

## AI プロバイダ {#ai-providers}

MCP クライアントが Dagu Cloud を通じて実行またはそのログを読み取ると、応答はクライアントと、Anthropic や OpenAI などのそのプロバイダに、プロバイダの規約に基づいて渡ります。`viewer` を含むすべてのレベルで、ログを読み取ることができます。この点を踏まえて、各サーバーのレベルとワークスペースの MCP ポリシーを選択してください。プロバイダがデータを保持する期間は、プロバイダとの契約と使用するクライアントによって決まります。ゼロデータリテンションは、提供されている場合でも、Dagu ではなくプロバイダとの間で取り決めるものです。この契約が制限するのはデータの保存で、処理は制限しません。対象にならないクライアントもあるため、お使いのクライアントが対象かどうかを確認してください。

## Dagu Cloud の稼働環境 {#where-dagu-cloud-runs}

- **Dagu Console とそのデータベース**: Google Cloud、`us-central1` (米国)。保存時に暗号化されます。各ワークスペースのデータは、データベースの行レベルセキュリティによって分離されます。
- **リレーと待機中の Webhook リクエスト**: Cloudflare Workers および Durable Objects。
- **サインイン**: Auth0。**メール**: Resend。**決済**: Stripe。

個人データの取り扱いについては、[プライバシーポリシー](https://dagu.sh/ja/privacy)を参照してください。

## 脆弱性の報告 {#reporting-a-vulnerability}

`Security report: Dagu` などの件名で `company@descarty.com` にメールを送信するか、`dagucloud/dagu` の GitHub のプライベート脆弱性報告を使用してください。公開の Issue は作成しないでください。詳細は[セキュリティポリシー](https://github.com/dagucloud/dagu/security/policy)を参照してください。

## 関連ページ {#related-pages}

- [Monitoring](/overview/console-monitoring) (英語)
- [Public Webhook URLs](/server-admin/authentication/public-webhook-urls) (英語)
- [Remote MCP](/mcp/dagu-cloud) (英語)
- [Architecture](/overview/architecture) (英語)
- [プランとライセンス](/ja/overview/self-host-license)
