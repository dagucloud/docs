---
description: 本番の Dagu サーバー、アクティブ/スタンバイのペア、Kubernetes、ワーカーをアップグレードし、再起動をまたいで実行を継続させ、ロールバックする手順です。
---

# アップグレード {#upgrades}

本番サーバーをアップグレードする手順です。`dagu upgrade` コマンド自体の説明は [Self-Upgrade](/server-admin/self-upgrade) (英語) にあります。修正は、最新の安定版リリース系列でのみ提供されます。[サポート方針](/ja/server-admin/support-policy)を参照してください。

## AI エージェントでアップグレードする {#upgrade-with-an-ai-agent}

Claude Code や Codex など、サーバーのシェルを使えるコーディングエージェントに、アップグレードを任せられます。次のプロンプトをコピーして貼り付けてください。エージェントは先に状況を調べ、計画を承認するまで何も変更しません。

```text
このホストの Dagu を最新の安定版にアップグレードしてください。

先に次のページを読み、その手順に従ってください。
- https://docs.dagu.sh/ja/server-admin/upgrades
- https://docs.dagu.sh/server-admin/self-upgrade
- https://docs.dagu.sh/ja/server-admin/backup-restore

1. まず調べるだけにして、何も変更しないでください。
   - 今のバージョンと新しいバージョン
     (dagu version、dagu upgrade --check)
   - Dagu のインストール方法。dagu upgrade が使えない場合は、
     表示された方法で更新します。
   - Dagu の動かし方 (サービス、コンテナ、ターミナル)
   - データの場所。サービスと同じ設定と環境変数で
     dagu config を実行します。
   - 進行中の実行 (dagu ps)
   - データを共有するホストや、ワーカーのホストの有無
2. 今のバージョンから新しいバージョンまでの、すべての
   バージョンの注意とリリースノートを読んでください。
3. 計画を見せて、私の承認を待ってください。計画には、両方の
   バージョン、この環境に影響する変更、バックアップの保存先、
   進行中の実行が終了するかどうか、実行するすべてのコマンドを
   含めてください。
4. バックアップを取り、承認したバージョンをインストールして、
   Dagu を再起動してください。
   dagu upgrade --yes --version <バージョン> は何も質問せず、
   再起動のコマンドを表示します。
5. 動いているサーバーが新しいバージョンで、正常であることを
   確認し、再起動した後のログにあるエラーを見せてください。

途中で失敗したら、そこで止めて知らせてください。確認せずに、
ロールバック、データの削除、DAG の編集をしないでください。
設定にあるパスワード、キー、トークンは表示しないでください。
```

特定のバージョンや[プレリリース](/server-admin/self-upgrade#pre-releases) (英語) を入れる場合は、最初の行を `このホストの Dagu を v3.0.0-beta.1 にアップグレードしてください。` のように変えます。MCP で Dagu に接続しているエージェントなら、シェルは不要です。[Upgrade Through MCP](/server-admin/self-upgrade#upgrade-through-mcp) (英語) を参照してください。

以下は、同じ手順を手作業で行う場合の説明です。

## アップグレードの前に {#before-you-upgrade}

1. 今のバージョンから新しいバージョンまでの間にあるすべてのバージョンについて、下の[バージョンごとの注意](#version-notes)を読みます。対応が必要な変更をまとめています。すべての変更は、リリースノート https://github.com/dagucloud/dagu/releases にあります。
2. 設定、DAG、データディレクトリを[バックアップ](/ja/server-admin/backup-restore)します。
3. 重要なワークフローがある場合は、先にステージングサーバーへ目的のバージョンをインストールします。[Multi-Environment Deployments](/server-admin/deployment/multi-environment) (英語) を参照してください。

## 単一サーバー {#single-server}

```bash
dagu upgrade      # 最新の安定版。--version v2.x.y で指定も可能
dagu version
```

`dagu upgrade` は、インストーラが登録したサービスの再起動を提案します。`--yes` を付けると、代わりに `sudo systemctl restart dagu` などの再起動コマンドを表示します。

新しいバージョンを入れる方法はほかにもあります。

- **UI:** `allow_web_upgrade: true` を設定すると、管理者が更新通知の **Update now** で更新できます。[Upgrade From the UI](/server-admin/self-upgrade#upgrade-from-the-web-ui) (英語) を参照してください。
- **MCP:** 同じ設定で、管理者の MCP クライアントが `dagu_execute` を `action: "upgrade"` で呼び出して更新できます。[Upgrade Through MCP](/server-admin/self-upgrade#upgrade-through-mcp) (英語) を参照してください。
- **パッケージマネージャーまたはコンテナ:** `brew upgrade dagu`、`snap refresh dagu`、または新しいイメージの取得で更新します。
- **インターネットに接続できない環境:** [閉域網](/ja/server-admin/deployment/closed-network#install)のとおり、バイナリを手動で置き換えます。

再起動すると、進行中の実行は終了します。ただし、次の節で説明する設定のサービスでは、実行が続きます。

## 再起動しても実行を続ける {#keep-runs-across-restarts}

各実行は独立したプロセスです。そのため、実行を開始した Dagu のプロセスが終了しても動き続け、結果を自分で記録できます。実際に続くかどうかは、systemd など、サービスを管理する仕組みによって決まります。

| サービスを管理する仕組み | 再起動しても実行が続くか |
| --- | --- |
| `KillMode=process` を設定した systemd (インストーラが作るユニット) | 続く |
| 既定の `KillMode=control-group` の systemd | 続かない。サービスのすべてのプロセスが終了する |
| インストーラが登録した macOS の launchd エージェント | 続く |
| インストーラが登録した Windows サービス | 続く |
| コンテナ | 続かない。`signal_handling.drain_timeout` を設定すると、停止する前に実行の終了を待つ |

古いインストーラで登録したユニットは、インストーラをもう一度実行するまで、systemd の既定の設定のままです。`dagu upgrade` はこれを検出し、サービスを再起動する前に、`KillMode=process` を追加するかどうかを質問します。手動で追加するには、次のコマンドを実行し、下の内容を書き込みます。

```bash
sudo systemctl edit dagu          # ユーザーサービスの場合: systemctl --user edit dagu
```

```ini
[Service]
KillMode=process
```

`systemctl edit` は systemd に設定を読み込み直させるため、次の再起動から実行が続きます。

コンテナでは、`signal_handling.drain_timeout` を設定します。Dagu は停止するとき、新しい実行を開始せず、進行中の実行が終わるのを最大でその時間だけ待ちます。[Graceful Shutdown](/server-admin/operations#graceful-shutdown) (英語) と、Helm の場合は Kubernetes の [Upgrade](/server-admin/deployment/kubernetes#upgrade) (英語) を参照してください。コンテナの外の[ワーカー](/server-admin/distributed/)で動く実行は、Dagu の再起動中も続きます。

## アクティブ/スタンバイのペア {#active-and-standby-pair}

[高可用性](/ja/server-admin/deployment/high-availability)の構成では、2 台のホストがデータディレクトリを共有します。一方のホストのスケジューラーがアクティブで、もう一方はスタンバイとして待機します。スタンバイを先にアップグレードしてください。こうすると、引き継ぎは 1 回で済み、古いバージョンが新しいバージョンから引き継ぐことはありません。

```mermaid
sequenceDiagram
    participant A as host-a (アクティブ)
    participant L as スケジューラーのロック
    participant B as host-b (スタンバイ)
    Note over B: 手順 1〜2
    B->>B: 停止、新しいバイナリを配置、起動
    B->>L: ロックを待つ (スタンバイ)
    Note over A: 手順 3
    A->>L: 停止してロックを解放
    L-->>B: host-b がロックを取得し、アクティブに
    A->>A: 新しいバイナリを配置、起動
    A->>L: ロックを待つ (スタンバイ)
```

1. スタンバイを特定します。スタンバイは `{"status":"healthy","role":"standby"}` を返します。

   ```bash
   curl -s http://host-a:8090/health
   curl -s http://host-b:8090/health
   ```

2. スタンバイのホストで Dagu を停止し、バイナリを置き換えて起動します。スタンバイとして復帰します。

   ```bash
   sudo systemctl stop dagu-scheduler dagu-server
   # install the new binary at /usr/local/bin/dagu
   sudo systemctl start dagu-scheduler dagu-server
   ```

3. アクティブなホストでも同じ手順を実行します。スケジューラーは停止時にロックを解放するため、アップグレード済みのスタンバイは、`scheduler.lock_retry_interval` (既定値は `5s`) + 起動時間以内にアクティブになります。
4. すべてのホストが新しいバージョンを表示し、下の `role=active` の確認に `200` を返すホストが 1 台だけであることを確認します。

   ```bash
   dagu version
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-a:8090/health?role=active'
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-b:8090/health?role=active'
   ```

## Kubernetes {#kubernetes}

Kubernetes の [Upgrade](/server-admin/deployment/kubernetes#upgrade) (英語) の手順に従います。新しいチャートのバージョンでは既定のイメージが変わることがあるため、先に `appVersion` を確認します。

```bash
helm repo update
helm show chart dagu/dagu | grep -E '^(version|appVersion):'
```

## ワーカー {#workers}

各ワーカーのホストでも、バイナリまたはイメージを更新します。UI の **System Status** にある **Workers** では、サーバーより古いワーカーと新しいワーカーに印が付きます。[Workers on System Status](/server-admin/distributed/workers/#web-ui-workers-page) (英語) を参照してください。

サーバーのデータディレクトリをマウントしているワーカーは、マウントをやめて、コーディネーターに接続する必要があります。[Migrating Shared-Filesystem Workers](/server-admin/distributed/workers/shared-filesystem) (英語) を参照してください。

## 確認 {#verify}

- 各ホストで `dagu version` が新しいバージョンを表示する。
- 既知の DAG を手動で実行して成功し、スケジュールされた DAG が次の時刻に実行される。
- ペアの場合、アクティブなホストが 1 台だけである。

## バージョンごとの注意 {#version-notes}

### 2.31.1 以前からのアップグレード {#upgrading-from-2-31-1-or-earlier}

それより後のリリースでは、[チャットステップ](/writing-workflows/chat-steps)でコーディングエージェントを使えるようになります。ステップの新しいキーは、`ask_user`、`conversation`、および `agent.run` と `harness.run` の `chat` です。

#### アップグレードの順序 {#upgrade-order}

1. コーディネーター、サーバー、スケジューラーを先にアップグレードします。古いスケジューラーは、ワーカーを待っている実行を再開しません。
2. 次に、ワーカーをアップグレードします。それまでの間は、次の制限があります。
   - 古いワーカーは、チャット、`ask_user`、`conversation` のステップを含む実行を引き受けません。キューに入っている実行は、`NoMatchingWorker` という理由で待ち続けます。キューに入っていない実行は、2 分後に失敗します。この時間は `coordinator.worker_wait_timeout` の既定値です。
   - 古いワーカーが親と一緒に実行しているサブ DAG は、承認などで人を待つ必要が生じると失敗します。
3. 新しいキーは、DAG を実行するすべてのホストをアップグレードしてから使います。古いリリースは、その DAG を受け付けないか、ステップの実行時に失敗します。

#### ホストの準備 {#prepare-the-hosts}

- **チャットステップ用のワーカー:** 2.31.1 は、`chat.completion` のチャットステップを、どの実行モードでもサーバーのホストで実行していました。以降のリリースの分散モードでは、ワーカーで実行し、DAG に `worker_selector` を指定できます。アップグレード済みのワーカーを、常に使える状態にしておいてください。
- **データディレクトリ:** 新しいキーを使う `agent.run` または `harness.run` のステップを実行するホストには、書き込み可能なデータディレクトリが必要です。ワーカーも同じです。
- **コンテナ:** エージェントの CLI のフォルダ (`~/.claude` など) をボリュームに置いている場合は、コンテナに固定のホスト名を付けます。[Files of an Interrupted Turn](/writing-workflows/chat-steps#interrupted-turn) (英語) を参照してください。
- **ディスク容量:** 新しいキーを使う `agent.run` と `harness.run` のステップの会話も、保持期間が過ぎて実行が削除されるまで、実行履歴に残ります。1 つの会話は最大 256 MiB になることがあります。この上限は `conversations.max_size` の既定値です。

#### 動作の変更 {#changed-behavior}

- 承認、人間タスクの完了、チャットのメッセージがあっても、別の分岐で失敗したステップはもう一度実行されなくなります。[手動で再実行](/web-ui/fix-a-failed-run#retry-step)してください。
- 子実行を呼び出すステップを[差し戻す](/writing-workflows/human-in-the-loop#push-back)と、パラメータが同じでも、新しい子実行が始まります。
- Claude Code のステップは、プロンプトを標準入力で受け取ります。`harness.run` のステップで `with.stdin` または `--input-format` を指定している場合は、[Input as JSON Messages](/step-types/harness/claude#input-format) (英語) の説明と合っているか確認してください。

#### ダウングレードの前に {#before-a-downgrade}

- 待機中の `ask_user` ステップをすべて終わらせます。古いリリースでは回答できません。また、質問に回答していないのに、そのステップを承認できてしまいます。
- 待機中の `agent.run` と `harness.run` のチャットステップをすべて終わらせます。2.31.1 は、このようなチャットへのメッセージを受け付けますが、会話を続けません。
- 2.31.1 より古いリリースにダウングレードする場合は、待機中の `chat.completion` のチャットステップもすべて終わらせます。
- [保留中のステップ](/web-ui/hold-a-step)をすべて解除します。古いリリースでは解除できず、そのステップを実行しないまま実行が終わることがあります。
- 新しいキーを DAG から削除します。2.31.1 より前のリリースは、`chat.completion` の `chat` も受け付けません。

### 2.28.1 以前からのアップグレード {#upgrading-from-2-28-1-or-earlier}

コーディネーターを先に、ワーカーを後にアップグレードします。順序が逆になると、古いコーディネーターがすでに失敗とした実行を、新しいワーカーが続けることがあります。その実行をリトライすると、2 つの実行が同時に動く場合があります。

ワーカーは、実行を割り当てたコーディネーターに接続できない間も、その実行を 90 秒ではなく 5 分間続けるようになります。コーディネーターも、報告のない実行を失敗とするまで 5 分待ちます。[Coordinator Outages](/server-admin/distributed/workers/#coordinator-outages) (英語) を参照してください。

### 2.27.0 以前からのアップグレード {#upgrading-from-2-27-0-or-earlier}

ファイル名が `.test.yaml` または `.test.yml` で終わる DAG ファイルは、[ワークフローテスト](/writing-workflows/workflow-tests)のファイルとして扱われます。DAG の一覧に表示されなくなり、スケジューラーも `dagu start` も実行しなくなります。

アップグレードの前に、このようなファイルの名前を変更してください (例: `smoke.test.yaml` を `smoke-test.yaml` に変更)。古い名前やパスでその DAG を開始しているもの (`dag.run` ステップの `dag` や、`dagu start` を実行するスクリプトなど) もすべて更新します。

対象のファイルを探すには、まず、サーバーと同じ設定と環境で `dagu config` を実行し、`DAGs directory` の行を確認します。次に、そのディレクトリを検索します。

::: code-group

```bash [Linux / macOS]
dagu config | grep 'DAGs directory'
find -H /path/to/dags -name '*.test.yaml' -o -name '*.test.yml'
```

```powershell [Windows]
dagu config | Select-String 'DAGs directory'
Get-ChildItem -LiteralPath 'C:\path\to\dags' -Recurse -File -Force |
  Where-Object { $_.Name -like '*.test.yaml' -or $_.Name -like '*.test.yml' }
```

:::

`paths.alt_dags_dir` を設定している場合は、そのディレクトリ (`dagu config --values` に表示されます) も検索します。スクリプトなどからパスで開始する DAG ファイルを置いたディレクトリがほかにあれば、それぞれ検索してください。どちらのコマンドも、検索中に見つかったディレクトリへのシンボリックリンクはたどりません。

アップグレードした後も名前を変えていないファイルがあると、`dagu scheduler`、`dagu server`、`dagu start-all` は起動時に警告をログに出力します。対象は、ファイルの最初の YAML ドキュメントのトップレベルに `steps` があり、`cases` がないものです。

```text
/path/to/dags/smoke.test.yaml reads as a DAG, with steps and no cases, but Dagu treats it as a test file and does not run it as a DAG; rename it, for example to smoke-test.yaml
```

### 2.26.0 以前からのアップグレード {#upgrading-from-2-26-0-or-earlier}

それより後のリリースでは、スケジューラーの動作が次のように変わります。

- **スケジュールによる実行の ID の形式が変わります。** 新しいバージョンは、古いバージョンが開始した実行を認識できません。そのため、新旧の切り替えと同じ分に開始した実行が、もう一度実行されることがあります。スケジュールの予定がない時刻 (分単位) に切り替えてください。
- **データディレクトリは、すべてのホストで同じパスにする必要があります。** スケジュールによる実行の ID に、このパスが含まれるためです。
- **ロックを失ったスケジューラーは、終了コード 0 ではなく 1 で終了します。** systemd など、スケジューラーを再起動する仕組み (スーパーバイザー) が必要です。
- **スケジューラーを停止しても、そのスケジューラーがキューから開始した実行は停止しません。** `scheduler.failover_recovery_window` は既定で有効になり、値は 2 分です。

Windows では、サービスが新しいバージョンで動き始めた後は、再起動しても実行が続きます。ただし、新しいバージョンを入れるときの再起動では、2.26.0 が開始した実行が終了します。重要な実行がないときにアップグレードしてください。

## ロールバック {#roll-back}

新しいバージョンが保存したデータを、古いバージョンが読めないことがあります。そのため、ロールバックするには、アップグレードの前に取得したバックアップをリストアします。

1. すべてのホストで Dagu を停止します。
2. アップグレード前に取得したバックアップを[リストア](/ja/server-admin/backup-restore#restore)します。
3. 以前のバイナリをインストールし (例: `dagu upgrade --version v2.x.y --force`)、Dagu を起動します。

バックアップの後の実行は、履歴から失われます。
