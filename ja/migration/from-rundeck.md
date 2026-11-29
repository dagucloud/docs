# Rundeck からの移行 {#migrating-from-rundeck}

Rundeck のジョブは、Dagu の DAG に対応します。DAG は 1 つの YAML ファイルで、Git で管理できます。このページでは、Rundeck の概念と Dagu の対応、変換したジョブの例、数個のジョブずつ移行する手順を説明します。

Rundeck のジョブ定義を移行するツールや、お使いの Rundeck の機能が必要な場合は、[リクエストしてください](https://github.com/dagucloud/dagu/issues)。

## 概念の対応 {#how-the-concepts-map}

| Rundeck | Dagu |
| --- | --- |
| ジョブ | [DAG](/writing-workflows/basics)(1 つの YAML ファイル) |
| ジョブのステップ | [ステップ](/writing-workflows/basics#steps) |
| 順次実行のワークフロー | `depends` でつないだステップ |
| ジョブオプション | [`params`](/writing-workflows/data-variables) |
| エラーハンドラ | `handler_on.failure`、またはステップの `retry_policy` と `continue_on` |
| スケジュール | [`schedule`](/writing-workflows/scheduling)(タイムゾーンは `CRON_TZ=` で指定) |
| ノードとリソースモデル | `dagu nodes import` で取り込む[ノードインベントリ](/writing-workflows/node-inventory) |
| ノードフィルタ | ステップの [`nodes`](/writing-workflows/node-targeting) に書くラベルセレクタ |
| SSH によるノードへのディスパッチ | `nodes` を指定したステップ(一致したノードごとに 1 回実行) |
| 固定の 1 台のホスト | [`ssh`](/step-types/ssh)(DAG 単位またはステップ単位) |
| ノード上のエージェント | `worker.id` を設定した[ワーカー](/server-admin/distributed/)。[ワーカーノード](/writing-workflows/node-inventory#workers-as-nodes)として一覧に表示されます |
| ジョブ参照 | [`dag.run`](/writing-workflows/sub-dags) ステップ |
| Key Storage | [シークレット](/writing-workflows/secrets)。インベントリのノードからは `{"secret": "<ref>"}` で参照します |
| Webhook | [Webhook](/server-admin/authentication/webhooks) |
| プロジェクト | [ワークスペース](/web-ui/workspaces) |
| データベース内のジョブ定義 | Git で管理するファイル(`dagu validate` で検証) |

## 例 {#example}

オプション、リトライ、エラーハンドラを備えた夜間デプロイジョブの例です。

```yaml
type: graph
schedule: "CRON_TZ=Asia/Tokyo 0 2 * * *"
calendar: weekdays

params:
  - name: environment
    default: staging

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

## 多数のノードでのジョブ実行 {#running-jobs-across-many-nodes}

ノードは[ノードインベントリ](/writing-workflows/node-inventory)に定義し、[`nodes`](/writing-workflows/node-targeting) でラベルを指定して選択します。Dagu はインベントリのノードに SSH で接続します。

### ノード {#nodes}

リソースモデルのノードは、インベントリの JSON 配列として記述し、`dagu nodes import` で読み込みます。

| Rundeck のノード | インベントリのノード |
| --- | --- |
| `nodename` | `name`。先頭は英字または数字で、以降は英数字、`-`、`_`、`.` を使用できます。全インベントリで一意です |
| `hostname`、`host:port` | `host`、`port`(既定値は `22`) |
| `username` | `user` |
| `description` | `description` |
| `tags` | タグごとに 1 つのラベル(例: `web`) |
| その他の属性(例: `env: prod`) | ラベル `env=prod` |
| `ssh-key-storage-path` | `key`。`{"secret": "<ref>"}`、または鍵ファイルのパス |
| `ssh-password-storage-path`、`ssh-key-passphrase-storage-path` | `password`、`passphrase`。`{"secret": "<ref>"}` のみ指定できます |
| 全ノード共通の設定 | `defaults`。`defaults.labels` は各ノードのラベルに追加されます |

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

- ラベルのキーと値は小文字に変換されます。空白など、ラベルに使えない文字を含む属性値は書き換えてください。例: `osName: Mac OS X` は `osname=mac-os-x`。
- インベントリはシークレットの値を保持しません。`password` や `passphrase` を文字列で指定するとエラーになります。
- 元のデータからインベントリを更新するには、JSON を書き直して `dagu nodes import --replace` を実行します。名前が変わらないノードは、信頼済みのホスト鍵を保持します。

### ノードフィルタ {#node-filters}

| Rundeck のノードフィルタ | Dagu のセレクタ |
| --- | --- |
| タグ(`tags: a+b`) | `nodes: a,b` |
| 属性(`env: prod`) | `env=prod` |
| 除外するタグや属性(`!tags: dev`、`!env: dev`) | `'!dev'`、`'!env=dev'` |
| 名前、正規表現、OR(`tags: a,b`)、全ノード | 対応するセレクタの項はありません。フィルタが一致していたノードに、インベントリでラベルを追加してください |

- Dagu のセレクタではカンマは AND を意味します。Rundeck のタグフィルタでは OR です。
- キーと値には正規表現ではなく、`*` と `?` のグロブを使用できます(例: `region=us-*`)。
- セレクタはラベルに一致し、ノード名には一致しません。特定の名前のノードで 1 回だけ実行するには、`--node` で実行対象を絞り込みます。

### ディスパッチ {#dispatch}

| Rundeck のジョブ | Dagu |
| --- | --- |
| `nodefilters.dispatch.threadcount` | `nodes.max_concurrent`(1〜1000、既定値は `1`) |
| `nodefilters.dispatch.keepgoing` | `nodes.keep_going`。既定値は `false` で、いずれかのノードが失敗すると以降のノードは開始されません |
| `sequence.strategy: node-first` | `nodes` を指定した `dag.run` から起動する `node: required` の DAG |
| `sequence.strategy: step-first` | 各コマンドステップに指定した `nodes` |
| `rankAttribute`、`rankOrder` | 対応していません。ノードは名前順に開始されます |
| `successOnEmptyNodeFilter` | 対応していません。セレクタに一致するノードがないステップは `selector matched no nodes` で失敗します |

ノード優先(node-first)では、1 つのノードですべてのステップを実行してから、次のノードを開始します。

```yaml
params:
  - version: ""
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
  - version: ""
steps:
  - id: install
    run: sudo apt-get install -y "app=${params.version}"
  - id: restart
    depends: [install]
    run: sudo systemctl restart app
```

ステップ優先(step-first)では、1 つのステップをすべてのノードで実行してから、次のステップを開始します。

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

SSH ノードにバインドされた実行では、アクションのないステップ、`ssh.run`、`sftp.*` がノード上で実行されます。`http.request` など、その他のアクションは実行が動いているホストで処理されます。ワーカーノードにバインドされた実行では、すべてのステップがそのワーカー上で実行されます。

Dagu は `${params.*}` をエスケープせず、シェルのテキストとして `run:` に埋め込みます。信頼できる値だけを渡すか、`pattern` でパラメータの値を制限してください。

### ノードの参照 {#node-references}

| Rundeck | Dagu(ノードにバインドされた実行) |
| --- | --- |
| `${node.name}` | `${node.name}` |
| `${node.hostname}` | `${node.host}`。ポートは `${node.port}` |
| `${node.username}` | `${node.user}` |
| `${node.description}` | `${node.description}` |
| `${node.<attr>}` | `${node.labels.<attr>}` |
| `${node.tags}` | `${node.labels}`。すべてのラベルを並べ替え、カンマで区切った値です |
| スクリプト内の `@node.<attr>@`、`$RD_NODE_*` 変数 | 同じ `${node.*}` の参照を、`run:` のコマンドやスクリプトで使用します |

### 実行と再試行 {#running-and-retrying}

| Rundeck | Dagu |
| --- | --- |
| ジョブ実行時の対象ノードの変更 | `dagu start --node web01 --node web03 deploy`、または API の `targetNodes` |
| 実行のノードごとの出力 | 実行画面の **Nodes** タブ |
| 失敗したノードの再試行 | `dagu retry`、または Web UI の **Retry failed nodes**。成功したノードは結果を保持します |
| ローカルでの実行 | `nodes` のないステップ。実行が動いているホストで処理されます |

`worker.id` を設定したワーカーもノードとして扱われ、ワーカーのラベルを持ちます。`nodes` を指定したステップがこのワーカーに一致すると、子実行はそのワーカー上で実行されます。ノードごとに実行を分けずに、指定したラベルを持つ任意のワーカーへ DAG 全体を送るには、`worker_selector` を使用します。

## その他の機能 {#other-features}

- **グループへのジョブの委任。** 対象のジョブを専用の[ワークスペース](/web-ui/workspaces)に置き、そのワークスペースでグループに `operator` ロールを付与します。operator はジョブの実行と停止ができ、定義は編集できません。ID プロバイダーのグループは、[OIDC ワークスペースアクセス](/server-admin/authentication/oidc-workspace-access)でワークスペースのロールに対応付けられます。`workspace` ラベルを持つ DAG では、`nodes` と `node: required` は使用できません。
- **プラグイン。** 組み込みの[ステップタイプ](/step-types/shell)、公式アクションや[カスタムアクション](/dagu-actions/custom)を使用するか、コマンドから同じツールを呼び出します。
- **高可用性。** [共有ストレージ上のスタンバイスケジューラ](/ja/server-admin/deployment/high-availability)が、アクティブなスケジューラの停止時に自動で引き継ぎます。
- **監視とアラート。** [Dagu Console](/overview/dagu-cloud) で、すべてのサーバーの実行と失敗を確認でき、メール、Slack、Microsoft Teams、PagerDuty、Webhook にアラートを通知します。

SSO、ロール、監査ログは[セルフホストライセンス](/ja/overview/self-host-license)で利用できます。

## 手順 {#steps}

1. 実行頻度と、そのジョブに依存している関係者の観点で、ジョブを一覧にします。リスクの低いジョブから始めてください。
2. Rundeck の Web コンソールまたは API から、ジョブ定義を YAML としてエクスポートします。
3. スクリプトでエクスポートを DAG ファイルに変換します。[MCP で接続した AI クライアント](/ai/#write-workflows-with-an-ai-tool)に任せると、DAG を書き、保存前にサーバーで検証します。
4. CI で、すべてのファイルに対して `dagu validate` を実行します。
5. シークレットを Key Storage から移行します。
6. リソースモデルのノードをインベントリとして記述し、`dagu nodes import` と `dagu nodes test` を実行します。
7. テスト対象に対して、または Rundeck ジョブの副作用を無効にした状態で、新しい DAG を Rundeck ジョブと並行して実行し、結果を比較します。
8. Rundeck のスケジュールを無効にし、Dagu のスケジュールを有効にします。
9. Rundeck を廃止する前に、[バックアップ](/ja/server-admin/backup-restore)と[アラート](/overview/console-monitoring-alerts)を設定します。
