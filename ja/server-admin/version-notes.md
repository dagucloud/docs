---
description: Dagu をアップグレードするときに対応が必要な変更を、アップグレード元のバージョンごとにまとめています。
---

# バージョンごとの注意 {#version-notes}

アップグレードするときに対応が必要な変更です。見出しのバージョン、またはそれより古いバージョンを使っている場合に、その節が当てはまります。手順は[アップグレード](/ja/server-admin/upgrades)にあります。

## 2.31.1 以前からのアップグレード {#upgrading-from-2-31-1-or-earlier}

それより後のリリースでは、[チャットステップ](/writing-workflows/chat-steps)でコーディングエージェントを使えるようになります。ステップの新しいキーは、`ask_user`、`conversation`、および `agent.run` と `harness.run` の `chat` です。

### アップグレードの順序 {#upgrade-order}

1. コーディネーター、サーバー、スケジューラーを先にアップグレードします。古いスケジューラーは、ワーカーを待っている実行を再開しません。
2. 次に、ワーカーをアップグレードします。それまでの間は、次の制限があります。
   - 古いワーカーは、チャット、`ask_user`、`conversation` のステップを含む実行を引き受けません。キューに入っている実行は、`NoMatchingWorker` という理由で待ち続けます。キューに入っていない実行は、2 分後に失敗します。この時間は `coordinator.worker_wait_timeout` の既定値です。
   - 古いワーカーが親と一緒に実行しているサブ DAG は、承認などで人を待つ必要が生じると失敗します。
3. 新しいキーは、DAG を実行するすべてのホストをアップグレードしてから使います。古いリリースは、その DAG を受け付けないか、ステップの実行時に失敗します。

### ホストの準備 {#prepare-the-hosts}

- **チャットステップ用のワーカー:** 2.31.1 は、`chat.completion` のチャットステップを、どの実行モードでもサーバーのホストで実行していました。以降のリリースの分散モードでは、ワーカーで実行し、DAG に `worker_selector` を指定できます。アップグレード済みのワーカーを、常に使える状態にしておいてください。
- **データディレクトリ:** 新しいキーを使う `agent.run` または `harness.run` のステップを実行するホストには、書き込み可能なデータディレクトリが必要です。ワーカーも同じです。
- **コンテナ:** エージェントの CLI のフォルダ (`~/.claude` など) をボリュームに置いている場合は、コンテナに固定のホスト名を付けます。[Files of an Interrupted Turn](/writing-workflows/chat-steps#interrupted-turn) (英語) を参照してください。
- **ディスク容量:** 新しいキーを使う `agent.run` と `harness.run` のステップの会話も、保持期間が過ぎて実行が削除されるまで、実行履歴に残ります。1 つの会話は最大 256 MiB になることがあります。この上限は `conversations.max_size` の既定値です。

### 動作の変更 {#changed-behavior}

- 承認、人間タスクの完了、チャットのメッセージがあっても、別の分岐で失敗したステップはもう一度実行されなくなります。[手動で再実行](/web-ui/fix-a-failed-run#retry-step)してください。
- 子実行を呼び出すステップを[差し戻す](/writing-workflows/human-in-the-loop#push-back)と、パラメータが同じでも、新しい子実行が始まります。
- Claude Code のステップは、プロンプトを標準入力で受け取ります。`harness.run` のステップで `with.stdin` または `--input-format` を指定している場合は、[Input as JSON Messages](/step-types/harness/claude#input-format) (英語) の説明と合っているか確認してください。

### ダウングレードの前に {#before-a-downgrade}

- 待機中の `ask_user` ステップをすべて終わらせます。古いリリースでは回答できません。また、質問に回答していないのに、そのステップを承認できてしまいます。
- 待機中の `agent.run` と `harness.run` のチャットステップをすべて終わらせます。2.31.1 は、このようなチャットへのメッセージを受け付けますが、会話を続けません。
- 2.31.1 より古いリリースにダウングレードする場合は、待機中の `chat.completion` のチャットステップもすべて終わらせます。
- [保留中のステップ](/web-ui/hold-a-step)をすべて解除します。古いリリースでは解除できず、そのステップを実行しないまま実行が終わることがあります。
- 新しいキーを DAG から削除します。2.31.1 より前のリリースは、`chat.completion` の `chat` も受け付けません。

## 2.28.1 以前からのアップグレード {#upgrading-from-2-28-1-or-earlier}

コーディネーターを先に、ワーカーを後にアップグレードします。順序が逆になると、古いコーディネーターがすでに失敗とした実行を、新しいワーカーが続けることがあります。その実行をリトライすると、2 つの実行が同時に動く場合があります。

ワーカーは、実行を割り当てたコーディネーターに接続できない間も、その実行を 90 秒ではなく 5 分間続けるようになります。コーディネーターも、報告のない実行を失敗とするまで 5 分待ちます。[Coordinator Outages](/server-admin/distributed/workers/#coordinator-outages) (英語) を参照してください。

## 2.27.0 以前からのアップグレード {#upgrading-from-2-27-0-or-earlier}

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

## 2.26.0 以前からのアップグレード {#upgrading-from-2-26-0-or-earlier}

それより後のリリースでは、スケジューラーの動作が次のように変わります。

- **スケジュールによる実行の ID の形式が変わります。** 新しいバージョンは、古いバージョンが開始した実行を認識できません。そのため、新旧の切り替えと同じ分に開始した実行が、もう一度実行されることがあります。スケジュールの予定がない時刻 (分単位) に切り替えてください。
- **データディレクトリは、すべてのホストで同じパスにする必要があります。** スケジュールによる実行の ID に、このパスが含まれるためです。
- **ロックを失ったスケジューラーは、終了コード 0 ではなく 1 で終了します。** systemd など、スケジューラーを再起動する仕組み (スーパーバイザー) が必要です。
- **スケジューラーを停止しても、そのスケジューラーがキューから開始した実行は停止しません。** `scheduler.failover_recovery_window` は既定で有効になり、値は 2 分です。

Windows では、サービスが新しいバージョンで動き始めた後は、再起動しても実行が続きます。ただし、新しいバージョンを入れるときの再起動では、2.26.0 が開始した実行が終了します。重要な実行がないときにアップグレードしてください。
