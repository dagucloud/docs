---
description: Rundeck のジョブ、ノード、ノードフィルタ、Key Storage を、Dagu の DAG、ノードインベントリ、ラベルセレクタ、シークレットに移す手順です。ジョブを少しずつ移行します。
---

# Rundeck からの移行 {#migrating-from-rundeck}

Rundeck のジョブは、Dagu では DAG になります。DAG は 1 つの YAML ファイルで、Git で管理できます。リソースモデルはノードインベントリに、Key Storage のエントリはシークレットに対応します。ノードフィルタは、ノードで動かすステップに書くラベルセレクタに対応します。ジョブを数個ずつ移し、結果が一致するまで Rundeck のジョブと並行して動かします。

```mermaid
flowchart LR
  J["ジョブ定義"] --> Y["DAG ファイル<br/>(Git で管理)"]
  N["リソースモデル"] -->|"dagu nodes import"| I["ノードインベントリ"]
  K["Key Storage"] --> S["シークレット"]
  I -->|"nodes: web,env=prod"| Y
  S --> Y
```

Rundeck のジョブ定義を変換するツールや、お使いの Rundeck の機能に相当するものが必要な場合は、[リクエストしてください](https://github.com/dagucloud/dagu/issues)。

## 概念の対応 {#how-the-concepts-map}

| Rundeck | Dagu |
| --- | --- |
| ジョブ | [DAG](/writing-workflows/basics) (1 つの YAML ファイル) |
| ジョブのステップ | [ステップ](/writing-workflows/basics#steps) |
| 順次実行の戦略 (sequential) | `depends` でつないだステップ、または `type: chain` |
| 並列実行の戦略 (parallel) | 互いに `depends` のないステップは同時に開始 |
| ジョブオプション | `params` の[パラメータ](/writing-workflows/parameters) |
| オプションの値の一覧、`enforced`、`regex`、`required` | パラメータの `enum`、`pattern`、`required` |
| エラーハンドラ | `handler_on.failure`、またはステップの `retry_policy` と `continue_on` |
| ジョブのリトライとタイムアウト | DAG レベルの `retry_policy` と `timeout_sec` |
| スケジュール | [`schedule`](/writing-workflows/scheduling)。タイムゾーンは `CRON_TZ=` で指定 |
| ジョブの通知 | [メール](/writing-workflows/email-notifications)、UI の [Notifications](/web-ui/notifications)、または [Dagu Console のアラート](#monitoring-and-alerts) |
| アクティビティと実行ログ | [UI](/overview/web-ui) の実行履歴とステップごとのログ |
| ノードとリソースモデル | `dagu nodes import` で取り込む[ノードインベントリ](/writing-workflows/node-inventory) |
| ノードフィルタ | ステップの [`nodes`](/writing-workflows/node-targeting) に書くラベルセレクタ |
| SSH によるノードへのディスパッチ | `nodes` を指定したステップ。一致したノードごとに 1 回実行 |
| 固定の 1 台のホスト | [`ssh`](/step-types/ssh)。DAG 単位またはステップ単位 |
| ノード上のエージェント | `worker.id` を設定した[ワーカー](/server-admin/distributed/)。[ワーカーノード](/writing-workflows/node-inventory#workers-as-nodes)として一覧に表示 |
| ジョブ参照 | [`dag.run`](/writing-workflows/sub-dags) ステップ |
| Key Storage | [シークレット](/writing-workflows/secrets)。インベントリのノードからは `{"secret": "<ref>"}` で参照 |
| Webhook | [Webhook](/server-admin/authentication/webhooks) |
| プロジェクト | [ワークスペース](/web-ui/workspaces) |
| データベース内のジョブ定義 | Git で管理するファイル。`dagu validate` で検証 |

リンク先は英語のページです。

Rundeck の `crontab` の文字列には、秒と年のフィールドがあります。`schedule` は 5 フィールドなので、この 2 つを削除します。Quartz は曜日を日曜始まりの 1 から 7 で数えるため、曜日は名前 (`MON-FRI`) で書きます。たとえば `0 0 2 ? * MON-FRI *` は `0 2 ? * MON-FRI` になります。

## ジョブの変換 {#convert-a-job}

オプション、リトライ、エラーハンドラを持つ夜間デプロイジョブの例です。

```yaml
schedule: "CRON_TZ=Asia/Tokyo 0 2 * * *"
calendar: weekdays

params:
  - name: environment
    default: staging
    enum: [staging, production]

ssh:
  user: deploy
  host: app01.example.internal
  key: /etc/dagu/keys/deploy

steps:
  - id: stop_app
    run: sudo systemctl stop myapp

  - id: migrate
    run: /opt/myapp/bin/migrate --env "${params.environment}"
    depends: stop_app
    retry_policy:
      limit: 3
      interval_sec: 30

  - id: start_app
    run: sudo systemctl start myapp
    depends: migrate

handler_on:
  failure:
    run: /opt/ops/page-oncall.sh
```

すべてのステップが、SSH 経由で `app01` で動きます。`calendar: weekdays` を指定すると、スケジュールが月曜から金曜だけになります。Dagu は、`${params.*}` の値をエスケープせず、そのままシェルのコマンドとして `run:` に埋め込みます。自由に入力できるパラメータは、`enum` または `pattern` で値を制限してください。

## 多数のノードでの実行 {#run-a-job-on-many-nodes}

ノードを[ノードインベントリ](/writing-workflows/node-inventory)に登録します。ノードインベントリとは、ラベルを付けたホストの一覧です。ステップの [`nodes`](/writing-workflows/node-targeting) にラベルを書いて、動かすノードを選びます。

Dagu は、インベントリのノードに SSH で接続します。ラベルが一致したノードのうち、無効にしていないノードごとに、子実行を 1 つ開始します。子実行はそのノードに割り当てられ、コマンドはそのノードで動きます。ステップからノードの名前とラベルを参照することもできます。

### ノードを取り込む {#nodes}

リソースモデルを、インベントリの JSON 配列に書き換えます。この JSON を `dagu nodes import` で読み込みます。

| Rundeck のノード | インベントリのノード |
| --- | --- |
| `nodename` | `name`。先頭は英字または数字で、以降は英数字、`-`、`_`、`.`。全インベントリで一意 |
| `hostname`、`host:port` | `host`、`port` (既定値は `22`) |
| `username` | `user` |
| `description` | `description` |
| `tags` | タグごとに 1 つのラベル (例: `web`) |
| その他の属性 (例: `env: prod`) | ラベル `env=prod` |
| `ssh-key-storage-path` | `key`。`{"secret": "<ref>"}`、または鍵ファイルのパス |
| `ssh-password-storage-path`、`ssh-key-passphrase-storage-path` | `password`、`passphrase`。`{"secret": "<ref>"}` のみ |
| 全ノード共通の設定 | `defaults`。`defaults.labels` は各ノードのラベルに追加 |

```json
[
  {
    "name": "production",
    "defaults": {
      "user": "deploy",
      "key": { "secret": "ssh/deploy-key" },
      "labels": ["env=prod"]
    },
    "nodes": [
      { "name": "web01", "host": "10.0.1.11", "labels": ["web"] },
      { "name": "web02", "host": "10.0.1.12", "labels": ["web", "canary"] },
      { "name": "db01", "host": "db01.internal", "port": 2222, "labels": ["db"] }
    ]
  }
]
```

```bash
dagu nodes import inventories.json --dry-run   # 検証のみで、何も保存しない
dagu nodes import inventories.json
dagu nodes test --labels web                   # ホスト鍵を信頼する前に確認を求める
dagu nodes list --labels 'web,!canary'
```

- ラベルのキーと値は小文字に変換されます。空白など、ラベルに使えない文字を含む属性値は書き換えてください (例: `osName: Mac OS X` は `osname=mac-os-x`)。
- インベントリが持つのはシークレットの参照だけで、値は持ちません。`password` や `passphrase` を文字列で指定するとエラーになります。
- 元のデータからインベントリを更新するには、JSON を書き直して `dagu nodes import --replace` を実行します。名前が変わらないノードは、信頼済みのホスト鍵を保持します。

### ノードフィルタをセレクタに書き換える {#node-filters}

| Rundeck のノードフィルタ | Dagu のセレクタ |
| --- | --- |
| タグ (`tags: a+b`) | `nodes: a,b` |
| 属性 (`env: prod`) | `env=prod` |
| 除外するタグや属性 (`!tags: dev`、`!env: dev`) | `'!dev'`、`'!env=dev'` |
| 名前、正規表現、OR (`tags: a,b`)、全ノード | フィルタが一致していたノードに追加したラベル |

- Dagu のセレクタではカンマは AND を意味します。Rundeck のタグフィルタでは OR です。
- キーと値には、`region=us-*` のように `*` と `?` のグロブを使えます。
- セレクタが見るのはラベルだけです。1 回の実行だけ、名前で指定したノードで動かすには、`dagu start --node` で対象を絞り込みます。

### ノードとステップの順序を選ぶ {#dispatch}

Rundeck のノード優先 (node-first) とステップ優先 (step-first) は、どちらも `nodes` で実現できます。

```mermaid
flowchart LR
  NF(["ノード優先"]) --> A1["web01<br/>install, restart"] --> A2["web02<br/>install, restart"]
  SF(["ステップ優先"]) --> B1["stop<br/>web01 と web02"] --> B2["start<br/>web01 と web02"]
```

| Rundeck のジョブ | Dagu |
| --- | --- |
| `nodefilters.dispatch.threadcount` | `nodes.max_concurrent`。1 から 1000、既定値は `1` |
| `nodefilters.dispatch.keepgoing` | `nodes.keep_going`。既定値は `false` で、いずれかのノードが失敗すると以降のノードは開始しない |
| `sequence.strategy: node-first` | `nodes` を指定した `dag.run` から起動する、`node: required` の DAG |
| `sequence.strategy: step-first` | 各コマンドステップに指定した `nodes` |
| `rankAttribute`、`rankOrder` | 対応する設定なし。ノードは名前順に開始 |
| `successOnEmptyNodeFilter` | 対応する設定なし。セレクタに一致するノードがないステップは `selector matched no nodes` で失敗 |

ノード優先では、1 つのノードですべてのステップを実行してから、次のノードを開始します。

```yaml
params:
  - name: version
    required: true
    pattern: "^[0-9][0-9.]*$"
steps:
  - id: deploy
    action: dag.run
    with:
      dag: deploy-one
      params:
        version: ${params.version}
    nodes:
      labels: web,env=prod
      max_concurrent: 1             # threadcount
      keep_going: false             # keepgoing
---
name: deploy-one
node: required
params:
  - name: version
    required: true
steps:
  - id: install
    run: sudo apt-get install -y "app=${params.version}"
  - id: restart
    depends: [install]
    run: sudo systemctl restart app
```

ステップ優先では、1 つのステップをすべてのノードで実行してから、次のステップを開始します。

```yaml
steps:
  - id: stop
    run: sudo systemctl stop app
    nodes:
      labels: web,env=prod
      max_concurrent: 5
  - id: start
    depends: [stop]
    run: sudo systemctl start app
    nodes:
      labels: web,env=prod
      max_concurrent: 5
```

ノードで何が動くかは、ノードの種類によって変わります。

- **SSH ノード:** `run:` など `action` のないステップと、`ssh.run`、`sftp.*` のステップが、ノードで動きます。`http.request` などのほかのアクションは、DAG を実行しているマシンで動きます。
- **[ワーカーノード](/writing-workflows/node-inventory#workers-as-nodes):** すべてのステップが、そのワーカーで動きます。`worker.id` を設定したワーカーがワーカーノードになり、ワーカーのラベルを持ちます。ノードごとに実行を分けずに、指定したラベルを持ついずれかのワーカーで DAG 全体を動かすには、代わりに `worker_selector` を使います。

### ノードの名前とラベルを参照する {#node-references}

ノードに割り当てられた実行では、次の参照を使えます。

| Rundeck | Dagu |
| --- | --- |
| `${node.name}` | `${node.name}` |
| `${node.hostname}` | `${node.host}`。ポートは `${node.port}` |
| `${node.username}` | `${node.user}` |
| `${node.description}` | `${node.description}` |
| `${node.<attr>}` | `${node.labels.<attr>}` |
| `${node.tags}` | `${node.labels}`。すべてのラベルを並べ替え、カンマで区切った値 |
| スクリプト内の `@node.<attr>@`、`$RD_NODE_*` 変数 | 同じ `${node.*}` の参照を、`run:` のコマンドやスクリプトで使う |

### ノードを選んで実行、再実行する {#running-and-retrying}

| Rundeck | Dagu |
| --- | --- |
| ジョブ実行時の対象ノードの変更 | `dagu start --node web01 --node web03 deploy`、または API の `targetNodes` |
| 実行のノードごとの出力 | [実行の **Log** タブ](/writing-workflows/node-targeting#node-output) |
| 失敗したノードの再実行 (Retry failed nodes) | `dagu retry`、または UI の **Retry failed nodes**。成功したノードは結果を保持 |
| ローカルでの実行 (Execute locally) | `nodes` のないステップ。DAG を実行しているマシンで動く |

## アクセス制御と可用性 {#access-and-availability}

- **グループへのジョブの委任。** 対象のジョブを専用の[ワークスペース](/web-ui/workspaces)に置き、そのワークスペースでグループに `operator` ロールを付与します。`operator` は、ジョブの実行と停止はできますが、定義の編集はできません。ID プロバイダのグループは、[OIDC Workspace Access](/server-admin/authentication/oidc-workspace-access) (英語) でワークスペースのロールに対応付けます。`nodes` または `node: required` を使う DAG に `workspace` ラベルを付けると、検証でエラーになります。これらの DAG は、ワークスペースの外に置いてください。
- **プラグイン。** 組み込みの[ステップタイプ](/step-types/shell)、公式アクションや[カスタムアクション](/dagu-actions/custom)を使うか、コマンドから同じツールを呼び出します。
- **高可用性。** アクティブなスケジューラーが止まると、[共有ストレージを使うスタンバイのスケジューラー](/ja/server-admin/deployment/high-availability)が引き継ぎます。

SSO、ロールによるアクセス制御、監査ログには[ライセンス](/ja/overview/self-host-license)が必要です。

## 監視とアラート {#monitoring-and-alerts}

[Dagu Console](/overview/console-monitoring) で、すべてのサーバーの実行と失敗を 1 か所で確認できます。実行の失敗、スケジュールどおりに開始しない実行、期限に間に合わないワークフロー、通常より大幅に長い実行を、メール、Slack、Microsoft Teams、Google Chat、Discord、PagerDuty、Webhook に通知します。スケジュール未開始、期限超過、長時間実行のアラートには、Team または Pro プラン、もしくはトライアルが必要です。[Alerts and Email](/overview/console-monitoring-alerts) (英語) を参照してください。

[Remote MCP](/overview/cloud-remote-access) を有効にすると、メンバーは Dagu Console から実行の再実行と停止ができます。[MCP](/mcp/dagu-cloud) で Dagu Cloud に接続した AI クライアントは、ログを読み、実行を操作できます。

## 移行の手順 {#move-jobs-step-by-step}

1. ジョブの一覧を作り、実行頻度と、そのジョブに依存している人やチームを書き出します。リスクの低いジョブから始めます。
2. Rundeck の Web コンソールまたは API から、ジョブ定義を YAML としてエクスポートします。
3. エクスポートした定義を、スクリプトで DAG ファイルに変換します。[MCP で接続した AI クライアント](/ai/#write-workflows-with-an-ai-tool)に任せることもできます。AI クライアントは DAG を書き、保存する前にサーバーで検証します。
4. CI で、すべてのファイルに `dagu validate` を実行します。
5. シークレットを Key Storage から移します。
6. リソースモデルをインベントリとして書き、`dagu nodes import` と `dagu nodes test` を実行します。
7. 新しい DAG を Rundeck のジョブと並行して動かし、結果を比べます。このとき、テスト用の環境を対象にするか、Rundeck のジョブが外部に影響を与えないようにします。
8. Rundeck のスケジュールを無効にし、Dagu のスケジュールに切り替えます。
9. Rundeck を廃止する前に、[バックアップ](/ja/server-admin/backup-restore)と[アラート](/overview/console-monitoring-alerts) (英語) を設定します。
