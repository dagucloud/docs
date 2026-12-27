---
description: Dagu をインストールし、2 ステップの YAML ワークフローを書いてターミナルから実行し、UI で実行結果、グラフ、ログを確認します。
---

# クイックスタート {#quickstart}

Dagu をインストールし、2 ステップのワークフローを書いてターミナルから実行し、結果を UI で確認します。5 分ほどで終わります。データベース、アカウント、外部サービスは必要ありません。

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

- **macOS/Linux と Windows** のコマンドは、対話形式のセットアップを始めます。`dagu` を `PATH` に追加し、Dagu をバックグラウンドサービスとして登録し、最初の管理者アカウントを作成できます。提案された回答でよければ Enter を押し、管理者アカウントのパスワードを決めます。
- **Homebrew、npm、Docker** では、バイナリまたはイメージだけがインストールされます。Dagu は手順 4 で自分で起動します。
- **メニューバーやトレイのアイコンから使うアプリとして動かす場合**は、[Dagu Desktop](/getting-started/installation/desktop) (英語) をインストールします。このガイドの手順に沿って進めるには、[コマンドラインツール](/getting-started/installation/desktop#command-line-tool) (英語) も設定します。

バージョンやインストール先の指定、Windows のグラフィカルインストーラについては、[インストール](/ja/getting-started/installation/)を参照してください。

インストールを確認します。

```bash
dagu version
```

```text
2.32.0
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

- **`id`** はステップの名前です。ほかのステップ、ログ、UI はこの名前でステップを参照します。
- **`run`** はステップが実行するシェルコマンドです。
- **`depends`** を指定すると、`step_2` は `hello` が成功した後にだけ開始します。`depends` のないステップは、同時に開始します。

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

`dagu start` はワークフローをその場で実行し、終わると概要を表示します。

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

ステップごとに、状態、コマンド、出力を保存したファイルが表示されます。`dagu start` は、実行が成功すると終了コード 0 を、失敗すると 0 以外を返します。そのため、スクリプトや CI のジョブで結果を判定できます。

ほかに、次のコマンドも試せます。

```bash
dagu validate hello.yaml   # 実行せずにファイルを検証する
dagu dry hello.yaml        # 実行せずに、何が実行されるかを表示する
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

UI の表示言語は、サインイン画面またはサイドバー下部の言語メニューで日本語に切り替えられます。このドキュメントでは、既定の英語表示のラベルを記載しています。

### バックグラウンドサービスとして動いている場合 {#if-dagu-runs-as-a-background-service}

対話形式のセットアップと Windows のグラフィカルインストーラは、バックグラウンドサービスの登録を提案します。登録した場合、UI はすでに <http://localhost:8080> で動いています。2 つ目のサーバーは起動しないでください。ワークフローは UI で作成するか、サービスがワークフローを読み込むフォルダ (DAG ディレクトリ) に `hello.yaml` をコピーします。

| サービス | DAG ディレクトリ |
| --- | --- |
| macOS、Linux のユーザーサービス | `~/.dagu/dags` |
| Linux のシステムサービス (スクリプトインストーラ) | `/var/lib/dagu/dags` |
| Linux の apt または dnf パッケージ | `/var/lib/dagu/dags`。`sudo install -o dagu -g dagu -m 644 hello.yaml /var/lib/dagu/dags/` でコピーします |
| Windows | `C:\ProgramData\Dagu\dags`。管理者として実行した PowerShell からコピーします |

Linux のシステムサービスと Windows サービスは、シェルで使う `dagu` コマンドとは別のフォルダを使います。この場合、`dagu config` が表示するのは自分のアカウントのフォルダです。シェルから開始した実行はサービスの UI に表示されないため、ワークフローは UI から開始します。

[Dagu Desktop](/getting-started/installation/desktop) も Dagu をバックグラウンドで動かします。コマンドラインツールを設定していれば、`dagu config` で DAG ディレクトリを確認できます。そこに `hello.yaml` をコピーし、アプリのウィンドウを UI として使います。

### Dagu がまだ動いていない場合 {#if-dagu-is-not-running-yet}

`hello.yaml` のあるフォルダで、UI とスケジューラーを起動します。スケジューラーは、決まった時刻にワークフローを開始する機能です。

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

Docker の場合は、`DAGU_TZ` でタイムゾーンを指定します。指定しないと UTC になります。

`--dags .` を指定すると、現在のフォルダにあるすべての YAML ファイルがワークフローとして読み込まれます。`hello.yaml` を空のフォルダに置いたのはこのためです。サーバーは、`Ctrl+C` を押すまで動き続けます。

### 実行結果を見る {#look-at-the-run}

1. <http://localhost:8080> を開きます。
2. スクリプトインストーラで作成した管理者アカウントでサインインします。まだ管理者アカウントがない場合は、最初に開いたときに作成画面が表示されます。必要な項目を入力し、**Create account** をクリックします。
3. **Workflows** をクリックし、**hello** を開きます。

![UI の hello ワークフロー。両方のステップが成功し、hello ステップのログに "Hello from Dagu!" と表示されている](/quickstart-hello-log.png)

グラフには、各ステップが状態ごとの色で表示されます。**Activity** には、ターミナルから開始した実行も含めて、過去の実行がグラフで表示されます。下部の一覧でステップを選ぶと、そのログを読めます。右上の **Start** をクリックすると、ブラウザからもう一度実行できます。定義を編集するには、YAML のパネルを開きます。

::: details 一覧に表示されるサンプルワークフロー
DAG ディレクトリが空の場合、Dagu は `example-01-basic-sequential` から `example-06-retry-on-failure` までの 6 つのサンプルワークフローを追加します。`--dags` を指定せずに `dagu start-all` を実行すると、既定の DAG ディレクトリが使われます。サンプルを追加しないようにするには、`DAGU_SKIP_EXAMPLES=true` を設定するか、`config.yaml` に `skip_examples: true` を設定します。
:::

## 5. ステップが失敗したとき {#_5-when-a-step-fails}

次の内容を `greet.yaml` として `hello.yaml` の隣に保存します。`greeting.txt` がまだないため、このワークフローは失敗します。

```yaml
working_dir: .          # この YAML ファイルのあるフォルダ

steps:
  - id: prepare
    run: echo "Preparing"
  - id: print
    run: cat greeting.txt
    depends: prepare
```

1. **実行します。** UI で **greet** を開いて **Start** をクリックするか、`dagu start greet.yaml` を実行します。
2. **ログを読みます。** 失敗した `print` ステップを選ぶと、エラー出力が表示されます。ターミナルにも同じ内容が表示されます。

   ```text
   └─print (28ms) [failed]
     ├─cat greeting.txt
     │
     ├─stderr: .../print.20261222.194620.662.035J3otb.err
     │   cat: greeting.txt: No such file or directory
     │
     └─error: exit status 1
   ```

3. **原因を取り除きます。** 同じフォルダにファイルを作成します。

   ```bash
   echo "Hello again" > greeting.txt
   ```

4. **再実行します。** UI では、上部の **Retry** をクリックして確定します。ターミナルでは、履歴で実行 ID を確認して再実行します。

   ```bash
   dagu history greet
   dagu retry --run-id <run-id> greet
   ```

再実行では、`print` だけがもう一度実行され、`prepare` の結果はそのまま残ります。YAML は、最初に実行を開始したときの内容が使われます。`greet.yaml` を編集した場合は、再実行ではなく新しい実行を開始してください。ほかの方法は [Fix a Failed Run](/web-ui/fix-a-failed-run) (英語) を参照してください。

Docker の場合は、2 つのファイルを `~/.dagu/dags` に置きます。バックグラウンドサービスの場合は、そのサービスの [DAG ディレクトリ](#if-dagu-runs-as-a-background-service)に置きます。

## 6. ワークフローを広げる {#_5-grow-the-workflow}

次のワークフローは、ステップを並行して実行し、入力を受け取り、失敗したステップをリトライし、スケジュールで開始します。`page-check.yaml` として `hello.yaml` の隣に保存します。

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

`fetch` は、失敗すると 10 秒間隔で最大 3 回リトライします。`size` と `links` は `fetch` が成功した後に並行して動き、`report` はその両方が終わるのを待ちます。1 回の実行の中では、すべてのステップが同じ作業ディレクトリを使います。そのため、`fetch` が保存した `page.html` を後のステップで読めます。

- **1 回だけ別のページを調べる**には、パラメータを指定して実行します: `dagu start page-check.yaml -- URL=https://example.org`
- **スケジュール**で実行が始まるのは、バックグラウンドサービス、`dagu start-all`、`dagu scheduler` のいずれかが動いている間だけです。02:00 はサーバーの[タイムゾーン](/writing-workflows/scheduling#timezone-support) (英語) での時刻です。通常はホストのローカル時刻で、Docker では `DAGU_TZ` に従います。

| やりたいこと | 追加するもの | 詳細 (英語) |
| --- | --- | --- |
| スケジュールで実行する | cron 式を指定した `schedule:` | [Scheduling](/writing-workflows/scheduling) |
| 入力を受け取る | `params:`。値は `${params.NAME}` で読む | [Parameters](/writing-workflows/parameters) |
| 不安定なステップをリトライする | ステップの `retry_policy:` | [Execution Control](/writing-workflows/execution-control) |
| 失敗時の対応や後片付けをする | `failure` または `exit` を指定した `handler_on:` | [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| ステップをコンテナで実行する | `image` を指定した `container:` | [Container](/writing-workflows/container) |
| 作業ディレクトリを指定する | `working_dir:` | [作業ディレクトリ](#working-directory) |

::: warning Dagu を Docker で実行している場合のコンテナ
`container:` を使うステップには Docker デーモンが必要です。Dagu 自体を Docker で実行している場合は、先に[ホストの Docker ソケットをマウント](/ja/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker)してください。
:::

### 作業ディレクトリ {#working-directory}

実行ごとに専用のフォルダが作られ、`working_dir` を指定しない限り、ステップはそこで動きます。YAML ファイルの隣にあるスクリプトやファイルを使う場合は、`working_dir` を指定します。相対パスは、YAML ファイルのあるフォルダが起点になります。

```yaml
working_dir: .          # この YAML ファイルのあるフォルダ
dotenv: .env            # 環境変数のファイル。まず working_dir から探す
steps:
  - id: build
    run: ./build.sh
```

## 次のステップ {#next-steps}

- [Core Concepts](/getting-started/concepts) (英語): DAG、実行、ステップの状態、サーバーのプロセス
- [Writing Workflows](/writing-workflows/) (英語): ワークフローのファイルでできること
- [Examples](/writing-workflows/examples) (英語): コピーして応用できる例
- [AI Quickstart](/getting-started/quickstart-ai) (英語): AI コーディングエージェントにワークフローを書かせて実行する
- [Linux (systemd)](/ja/server-admin/deployment/systemd)、[Windows サービス](/ja/server-admin/deployment/windows): Dagu を常駐サービスとして運用する
