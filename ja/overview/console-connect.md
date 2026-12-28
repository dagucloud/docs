---
description: セルフホストの Dagu サーバーを、UI、コマンドライン、サーバーキーで Dagu Console のワークスペースに接続する手順と、閉域網のサーバーにオフラインライセンスを設定する手順を説明します。
---

# サーバーの接続 {#connect-a-server}

Dagu サーバーを [Dagu Console](https://console.dagu.sh) のワークスペースに接続すると、[監視](/overview/console-monitoring) (英語) や、[Team または Pro プラン](/ja/overview/self-host-license)の機能を利用できます。プランのないワークスペースにも、3 台まで無料で接続できます。

| サーバーの環境 | 接続方法 |
| --- | --- |
| UI をブラウザで開ける | [UI](#from-the-web-ui) |
| シェルでしか操作できない | [コマンドライン](#from-the-command-line) |
| コンテナ、または台数が多い | [サーバーキー](#with-a-server-key) |
| インターネットに接続できない | [オフラインライセンス](#air-gapped-servers) |

::: info 画面の表示言語
Dagu Console は、ブラウザの言語設定に合わせて日本語で表示されます。このページでは、Dagu Console のラベルを日本語表示で、Dagu の UI のラベルを既定の英語表示で記載します。UI を日本語表示にした場合、**Administration** › **Plan & features** は **管理** › **プランと機能** と表示されます。
:::

## UI から接続する {#from-the-web-ui}

![Plan & features の Connect to Dagu Cloud カード。報告の 3 つのレベル、Remote MCP through Dagu Cloud と Start free trial のチェックボックス、Connect and start trial ボタンがある](/license-connect-card.png)

1. 管理者として **Administration** › **Plan & features** を開きます。開いたページのタイトルは **Settings** です。
2. **Connect to Dagu Cloud** カードで、サーバーが報告する内容を選びます。[MCP クライアント](/overview/cloud-remote-access)からも使うには **Remote MCP through Dagu Cloud** をチェックします。**Start free trial** は最初からチェックされています。トライアルを始めずに接続する場合は、チェックを外します。
3. **Connect and start trial** を選びます。トライアルのチェックを外した場合は **Connect for free** です。
4. 新しいタブで Dagu Console が開きます。サインインまたはサインアップし、Dagu と同じコードが表示されていることを確認して、ワークスペースを選び、サーバーを承認します。Dagu は承認を最大 1 時間待ちます。

Dagu は数秒以内にライセンスを読み込みます。**Overview** カードにプラン、ワークスペース、サーバー名、最後のチェックインが表示され、**Manage in Dagu Console** から Dagu Console のサーバーのページを開けます。

## コマンドラインから接続する {#from-the-command-line}

ブラウザでサーバーの UI を開けない場合は、キーを指定せずに `dagu license activate` を実行します。

```bash
dagu license activate --report runs
```

Dagu が URL を表示します。その URL を任意のブラウザで開き、ワークスペースのオーナーとしてサーバーを承認します。承認すると、ライセンスが保存されます。Dagu サーバーがすでに動いている場合は、再起動するとライセンスが読み込まれます。

- `--report` は、サーバーが報告する内容を `runs`、`errors`、`health`、`off` から指定します。省略すると質問されます。[From the Command Line](/overview/console-monitoring#from-the-command-line) (英語) を参照してください。
- `--remote-access` は、Dagu Cloud 経由の呼び出しに許可する最も高いロールを `off`、`viewer`、`operator`、`developer` から指定します。
- `dagu license check` はライセンスの状態を表示します。

## サーバーキーで接続する {#with-a-server-key}

コンテナや多数のサーバーなど、接続を自動化したい環境では、Dagu Console の **サーバー** ページの **サーバーを追加** (**Add a server**) で **サーバーキーを作成** (**Create server key**) を選び、そのキーを各サーバーに渡します。

```bash
export DAGU_LICENSE_KEY=DAGU-XXXX-XXXX-XXXX-XXXX
```

キーは、設定ファイルの `license.key`、または **Plan & features** の **License key** でも指定できます。

- キーを指定して起動したサーバーは、ワークスペースのサーバー枠がなくなるまで、それぞれ枠を 1 つ使います。
- **サーバーキーを置き換え** (**Replace server key**) で新しいキーを発行します。接続済みのサーバーの接続は続きます。古いキーでは、新しいサーバーを接続できなくなります。
- 新しいサーバーと、データディレクトリを失ったサーバーには、現在のキーが必要です。
- コンテナでは、データディレクトリを永続化してください。永続化しないと、再起動のたびに別のサーバー枠を使います。[サーバーの識別情報の維持](/ja/overview/console-servers-manage#keep-the-server-s-identity)を参照してください。

## 閉域網のサーバー {#air-gapped-servers}

Dagu Console に接続できないサーバーでは、オフラインライセンスを使います。オフラインライセンスは、Dagu Console にチェックインしません。プランの契約中またはトライアル中に、次の手順で作成します。

1. Dagu Console の **サーバー** ページで **サーバーを追加** を開き、**オフラインサーバー** (**Offline server**) の **サーバー名** に名前を入力して **オフラインサーバーを追加** (**Add offline server**) を選びます。
2. ライセンストークンをコピーします。トークンは一度だけ表示されます。
3. サーバーに `DAGU_LICENSE=<token>` として渡すか、ファイルに保存して `DAGU_LICENSE_FILE` を設定します。データディレクトリの `license/license.jwt` も読み込まれます。

オフラインサーバーは、ライセンスが取り消されるまでサーバー枠を 1 つ使います。トライアル中に作成したライセンスは、トライアルの終了まで有効です。閉域網の中での集中監視とアラートについては、[社内に置く Control Plane](/ja/server-admin/deployment/closed-network#private-control-plane) を参照してください。

## 関連ページ {#related-pages}

- [サーバーの概要](/ja/overview/console-servers): 接続の仕組みとサーバー枠
- [サーバーの管理](/ja/overview/console-servers-manage): 名前の設定、切断、サーバー枠の解放
- [プランとライセンス](/ja/overview/self-host-license): プランごとの機能
- [`dagu license`](/getting-started/cli#license) (英語): コマンドのリファレンス
