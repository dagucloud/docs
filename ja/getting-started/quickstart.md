---
description: Dagu をインストールし、2 ステップの YAML ワークフローを書いてターミナルから実行し、UI で実行結果、グラフ、ログを確認します。
---

# クイックスタート {#quickstart}

Dagu をインストールし、2 ステップのワークフローを書き、ターミナルから実行して、UI で結果を確認します。所要時間は 5 分ほどです。データベース、アカウント、外部サービスは必要ありません。

## 1. インストール {#_1-install}

::: code-group

```bash [macOS/Linux]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

```bash [Homebrew]
brew install dagu
```

```powershell [Windows]
irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1 | iex
```

```bash [npm]
npm install -g --ignore-scripts=false @dagucloud/dagu
```

```bash [Docker]
docker pull ghcr.io/dagucloud/dagu:latest
```

:::

スクリプトインストーラは対話形式のセットアップを開始し、`dagu` を `PATH` に追加し、Dagu をバックグラウンドサービスとして登録し、最初の管理者アカウントを作成できます。Homebrew、npm、Docker では、バイナリまたはイメージだけがインストールされます。バージョンやインストール先の指定、Windows の[グラフィカルインストーラ](/ja/getting-started/installation/windows#installer-recommended)については、[インストール](/ja/getting-started/installation/)を参照してください。メニューバーやトレイのアイコンから使えるアプリとして動かす場合は、[Dagu Desktop](/getting-started/installation/desktop) (ベータ、英語) をインストールし、[コマンドラインツール](/getting-started/installation/desktop#command-line-tool) (英語) を設定すると、このガイドの手順に沿って進められます。

インストールを確認します。

```bash
dagu version
```

```text
2.28.1
```

Docker の場合は `docker run --rm ghcr.io/dagucloud/dagu:latest dagu version` を実行します。

## 2. 最初のワークフローを書く {#_2-write-your-first-workflow}

ワークフロー (DAG とも呼びます) は YAML ファイルです。空のフォルダに、次の内容を `hello.yaml` として保存します。

```yaml
steps:
  - id: hello
    run: echo "Hello from Dagu!"
  - id: step_2
    run: echo "Running step 2"
    depends: hello
```

- **`id`** はステップの名前です。他のステップ、ログ、UI はこの名前でステップを参照します。
- **`run`** はステップが実行するシェルコマンドです。
- **`depends`** を指定すると、`step_2` は `hello` が成功した後にだけ開始します。`depends` のないステップは並行して開始します。

## 3. 実行する {#_3-run-it}

::: code-group

```bash [インストールしたバイナリ]
dagu start hello.yaml
```

```bash [Docker]
mkdir -p ~/.dagu/dags && cp hello.yaml ~/.dagu/dags/
docker run --rm -v ~/.dagu:/var/lib/dagu \
  ghcr.io/dagucloud/dagu:latest dagu start hello
```

:::

`dagu start` はワークフローをフォアグラウンドで実行し、終了時に概要を表示します。

```text
Succeeded - 2026-12-04T15:15:04.416+09:00

dag: hello (151ms)
├─log: .../logs/hello/dag-run_20261204_061504Z_0358h3mw.../dag-run_20261204.151504.415.0358h3mw.log
│
├─hello (60ms) [succeeded]
│ ├─echo "Hello from Dagu!"
│ │
│ └─stdout: .../hello.20261204.151504.478.0358h3mw.out
│     Hello from Dagu!
│
└─step_2 (29ms) [succeeded]
  ├─echo "Running step 2"
  │
  └─stdout: .../step_2.20261204.151504.538.0358h3mw.out
      Running step 2

Result: Succeeded
```

各ステップの状態、コマンド、出力を保存したファイルが表示されます。実行が成功すると終了コード 0、失敗すると 0 以外を返すため、スクリプトや CI のジョブから結果を判定できます。

その他のコマンドです。

```bash
dagu validate hello.yaml   # 実行せずにファイルを検証する
dagu dry hello.yaml        # コマンドを実行せずに実行計画をたどる
dagu status hello          # 最新の実行を表示する
dagu history hello         # 最近の実行を一覧表示する
```

```text
$ dagu history hello
DAG NAME  RUN ID                  STATUS     STARTED (UTC)        DURATION  PARAMS
hello     0358h3mwbnYllsoYTjgbkm  Succeeded  2026-12-04 06:15:04  < 1s      -
```

Docker の場合は、各コマンドの前に `docker run --rm -v ~/.dagu:/var/lib/dagu ghcr.io/dagucloud/dagu:latest` を付け、ファイル名の代わりに `hello` という名前を指定します。すべてのコマンドとフラグは [CLI リファレンス](/getting-started/cli) (英語) に記載しています。

## 4. UI を開く {#_4-open-the-web-ui}

同じフォルダで、UI とスケジューラを起動します。

::: code-group

```bash [インストールしたバイナリ]
dagu start-all --dags .
```

```bash [Docker]
docker run --rm -p 8080:8080 -v ~/.dagu:/var/lib/dagu \
  -e DAGU_TZ=Asia/Tokyo \
  ghcr.io/dagucloud/dagu:latest
```

:::

Docker の場合は、`DAGU_TZ` でタイムゾーンを指定します。指定しないと、イメージは UTC を使います。

`--dags .` を指定すると、現在のフォルダにあるすべての YAML ファイルがワークフローとして読み込まれます。そのため、`hello.yaml` は空のフォルダに置いています。サーバーは `Ctrl+C` を押すまでフォアグラウンドで動き続けます。

1. <http://localhost:8080> を開きます。
2. 初回アクセス時は、管理者アカウントを入力して **Create account** をクリックします。
3. **Workflows** をクリックし、**hello** を開きます。

![UI の hello ワークフロー。両方のステップが成功し、hello ステップのログに "Hello from Dagu!" と表示されている](/quickstart-hello-log.png)

グラフには各ステップが状態ごとの色で表示され、**Activity** には、ターミナルから開始した実行を含む過去の実行がグラフで表示されます。下部の一覧でステップを選ぶと、そのログを読めます。右上の **Start** をクリックするとブラウザから再実行でき、YAML のパネルを開くと定義を編集できます。

UI の表示言語は、ログイン画面またはサイドバー下部の言語メニューで日本語に切り替えられます。このドキュメントでは、既定の英語表示のラベルを記載しています。

::: tip サービスとしてすでに動いている場合
インストーラでバックグラウンドサービスを登録した場合、Dagu はすでに <http://localhost:8080> で動いています。スクリプトインストーラが作成した管理者アカウントでサインインするか、初回アクセス時にアカウントを作成します。2 つ目のサーバーを起動せず、UI でワークフローを作成するか、サービスの DAG ディレクトリに `hello.yaml` をコピーしてください。

| サービス | DAG ディレクトリ |
| --- | --- |
| macOS、Linux のユーザーサービス | `~/.dagu/dags` |
| Linux のシステムサービス (スクリプトインストーラ) | `/var/lib/dagu/dags` |
| Linux の apt または dnf パッケージ | `/var/lib/dagu/dags`。`sudo install -o dagu -g dagu -m 644 hello.yaml /var/lib/dagu/dags/` でコピーします |
| Windows | `C:\ProgramData\Dagu\dags`。管理者として実行した PowerShell からコピーします |

Linux のシステムサービスと Windows サービスは、シェルの `dagu` コマンドとは別のディレクトリを使います。この場合、`dagu config` は自分のアカウントのディレクトリを表示し、シェルから開始した実行はサービスの UI に表示されません。
:::

`--dags` を指定せずに `dagu start-all` を実行すると、既定の DAG ディレクトリが読み込まれます。このディレクトリが空の場合、Dagu は `example-01-basic-sequential` から `example-06-retry-on-failure` までの 6 つのサンプルワークフローを作成します。作成しないようにするには、`DAGU_SKIP_EXAMPLES=true` を設定するか、`config.yaml` に `skip_examples: true` を設定します。

## 5. ワークフローを育てる {#_5-grow-the-workflow}

実際のワークフローでは、処理を分岐させ、入力を受け取り、リトライし、スケジュールで実行します。次の内容を `page-check.yaml` として `hello.yaml` の隣に保存します。

```yaml
schedule: "0 2 * * *"           # 毎日 02:00
params:
  - URL: https://example.com

steps:
  - id: fetch
    run: curl -fsSL ${params.URL} -o page.html
    retry_policy:
      limit: 3
      interval_sec: 10

  - id: size
    run: wc -c < page.html
    depends: fetch

  - id: links
    run: grep -c href page.html
    depends: fetch

  - id: report
    run: echo "page fetched and measured"
    depends: [size, links]
```

```mermaid
flowchart LR
  fetch --> size --> report
  fetch --> links --> report
```

`fetch` は 10 秒間隔で最大 3 回リトライします。`size` と `links` は `fetch` を待ってから並行して実行し、`report` は両方を待ちます。ステップは実行ごとの作業ディレクトリを共有するため、`fetch` が保存した `page.html` を後続のステップで読めます。1 回の実行だけパラメータを変えるには、`dagu start page-check.yaml -- URL=https://example.org` を実行します。スケジュールは、`dagu start-all` (または `dagu scheduler`) が動いている間だけ起動します。02:00 はサーバーの[タイムゾーン](/writing-workflows/scheduling#timezone-support) (英語) での時刻です。ホストのローカル時刻、Docker では `DAGU_TZ` に従います。

| やりたいこと | 追加するもの | 詳細 (英語) |
| --- | --- | --- |
| スケジュールで実行する | cron 式を指定した `schedule:` | [Scheduling](/writing-workflows/scheduling) |
| 入力を受け取る | `params:`。`${params.NAME}` で参照 | [Parameters](/writing-workflows/parameters) |
| 不安定なステップをリトライする | ステップの `retry_policy:` | [Execution Control](/writing-workflows/execution-control) |
| 失敗時の対応や後片付けをする | `failure` または `exit` を指定した `handler_on:` | [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| ステップをコンテナで実行する | `image` を指定した `container:` | [Container Field](/writing-workflows/container) |
| 作業ディレクトリを指定する | `working_dir:` | [作業ディレクトリ](#working-directory) |

### 作業ディレクトリ {#working-directory}

`working_dir` を指定しない場合、実行は実行ごとに作られる作業ディレクトリで動きます。YAML ファイルの隣にあるスクリプトやファイルを使うステップでは、`working_dir` を指定してください。相対パスは、DAG ファイルのあるディレクトリを基準に解決されます。

```yaml
working_dir: .          # この YAML ファイルのあるフォルダ
dotenv: .env            # まず working_dir から探す
steps:
  - id: build
    run: ./build.sh
```

::: warning Dagu を Docker で実行している場合のコンテナ
`container:` を使うステップには Docker デーモンが必要です。Dagu 自体を Docker で実行している場合は、先に[ホストの Docker ソケットをマウント](/ja/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker)してください。
:::

## 次のステップ {#next-steps}

- [Core Concepts](/getting-started/concepts) (英語): DAG、実行、ステップの状態、サーバーのプロセス
- [Writing Workflows](/writing-workflows/) (英語): YAML で指定できるすべての項目
- [Examples](/writing-workflows/examples) (英語): そのまま応用できるパターン
- [AI Quickstart](/getting-started/quickstart-ai) (英語): AI コーディングエージェントにワークフローを書かせて実行する
- [Linux (systemd)](/ja/server-admin/deployment/systemd)、[Windows サービス](/ja/server-admin/deployment/windows): Dagu を常駐サービスとして運用する
