---
description: 本番の Dagu サーバー、アクティブ/スタンバイのペア、Kubernetes、ワーカーをアップグレードし、再起動をまたいで実行を継続させ、ロールバックする手順です。
---

# アップグレード {#upgrades}

本番サーバーをアップグレードする手順です。`dagu upgrade` コマンド自体は[セルフアップグレード](/server-admin/self-upgrade)で説明しています。修正は最新の安定版リリース系列でのみ提供されます。[サポートポリシー](/ja/server-admin/support-policy)を参照してください。

## アップグレードの前に {#before-you-upgrade}

1. 飛ばすすべてのバージョンについて、下の[バージョンごとの注意](#version-notes)を読みます。対応が必要な変更をまとめています。すべての変更はリリースノートにあります。https://github.com/dagucloud/dagu/releases
2. 設定、DAG、データディレクトリを[バックアップ](/ja/server-admin/backup-restore)します。
3. 重要なワークフローがある場合は、先にステージングサーバーへ目的のバージョンをインストールします。[Multi-Environment Deployments](/server-admin/deployment/multi-environment) (英語) を参照してください。

## 単一サーバー {#single-server}

```bash
dagu upgrade      # 最新の安定版。--version v2.x.y で指定も可能
dagu version
```

`dagu upgrade` は、インストーラーが登録したサービスの再起動を提案します。`--yes` を付けると、代わりに `sudo systemctl restart dagu` などの再起動コマンドを表示します。

新しいバージョンを入れる方法はほかにもあります。

- **Web UI:** `allow_web_upgrade: true` を設定すると、管理者が更新通知の **Update now** で更新できます。[Upgrade From the Web UI](/server-admin/self-upgrade#upgrade-from-the-web-ui) (英語) を参照してください。
- **MCP:** 同じ設定で、管理者の MCP クライアントが `dagu_execute` を `action: "upgrade"` で呼び出して更新できます。[Upgrade Through MCP](/server-admin/self-upgrade#upgrade-through-mcp) (英語) を参照してください。
- **パッケージマネージャーまたはコンテナ:** `brew upgrade dagu`、`snap refresh dagu`、または新しいイメージの取得で更新します。
- **インターネットに接続できない環境:** [閉域網](/ja/server-admin/deployment/closed-network#install)のとおり、バイナリを手動で置き換えます。

サービスが実行を残す設定になっていない場合、再起動すると進行中の実行は終了します。次の節を参照してください。

## 再起動しても実行を続ける {#keep-runs-across-restarts}

各実行は独立したプロセスです。そのため、実行を開始した Dagu のプロセスが終了しても動き続け、自身の結果を記録できます。実際に残るかどうかは、サービスマネージャーによって決まります。

| サービスマネージャー | 再起動しても実行が残るか |
| --- | --- |
| `KillMode=process` を設定した systemd (インストーラーのユニット) | 残る |
| デフォルトの `KillMode=control-group` の systemd | 残らない。サービスのすべてのプロセスが終了する |
| インストーラーが登録した macOS の launchd エージェント | 残る |
| インストーラーが登録した Windows サービス | 残る |
| コンテナ | 残らない。`signal_handling.drain_timeout` を設定すると、停止前に実行を終えられる |

古いインストーラーで登録したユニットは、インストーラーを再実行するまで systemd のデフォルトのままです。`dagu upgrade` はこれを検出し、サービスを再起動する前にオーバーライドの追加を提案します。手動で追加するには、次のコマンドでオーバーライドを開きます。

```bash
sudo systemctl edit dagu          # ユーザーサービスの場合: systemctl --user edit dagu
```

```ini
[Service]
KillMode=process
```

`systemctl edit` は systemd を再読み込みするため、次の再起動から実行が残ります。

コンテナでは `signal_handling.drain_timeout` を設定します。停止する Dagu は新しい実行を開始せず、実行中のものが終わるまで最大でその時間だけ待ちます。[Graceful Shutdown](/server-admin/operations#graceful-shutdown) (英語) と、Helm の場合は [Kubernetes](/server-admin/deployment/kubernetes#upgrade) (英語) を参照してください。コンテナの外の[ワーカー](/server-admin/distributed/)で動く実行は、Dagu の再起動中も続きます。

## アクティブ/スタンバイのペア {#active-and-standby-pair}

スタンバイを先にアップグレードします。こうすると、アップグレード済みのインスタンスが 1 回だけ引き継ぎ、古いバージョンが新しいバージョンから引き継ぐことはありません。

```mermaid
sequenceDiagram
    participant A as host-a (アクティブ)
    participant L as スケジューラのロック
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

3. アクティブなホストでも同じ手順を実行します。スケジューラは停止時にロックを解放するため、アップグレード済みのスタンバイは `scheduler.lock_retry_interval` (デフォルト `5s`) に起動処理の時間を加えた時間以内にアクティブになります。
4. すべてのホストが新しいバージョンを報告し、アクティブのロールに `200` を返すホストがちょうど 1 台であることを確認します。

   ```bash
   dagu version
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-a:8090/health?role=active'
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-b:8090/health?role=active'
   ```

## Kubernetes {#kubernetes}

[Kubernetes](/server-admin/deployment/kubernetes#upgrade) (英語) の手順に従います。新しいチャートのバージョンではデフォルトのイメージが変わることがあるため、先に `appVersion` を確認します。

```bash
helm repo update
helm show chart dagu/dagu | grep -E '^(version|appVersion):'
```

## ワーカー {#workers}

各ワーカーホストのバイナリまたはイメージも更新します。Web UI の **System Status** にある **Workers** の一覧には、各ワーカーのバージョンが表示され、サーバーより古いワーカーや新しいワーカーには印が付きます。[Workers on System Status](/server-admin/distributed/workers/#web-ui-workers-page) (英語) を参照してください。

## 確認 {#verify}

- 各ホストで `dagu version` が新しいバージョンを表示する。
- 既知の DAG を手動で実行して成功し、スケジュールされた DAG が次の時刻に実行される。
- ペアの場合、アクティブなホストがちょうど 1 台である。

## バージョンごとの注意 {#version-notes}

### 2.28.1 以前からのアップグレード {#upgrading-from-2-28-1-or-earlier}

ワーカーは、実行を割り当てたコーディネーターに到達できない間も、その実行を 90 秒ではなく 5 分間続けます。コーディネーターも、報告のない実行を 5 分で失敗にします。[Coordinator Outages](/server-admin/distributed/workers/#coordinator-outages) (英語) を参照してください。

コーディネーターを先にアップグレードし、ワーカーはその後にします。古いコーディネーターの下で動く新しいワーカーは、コーディネーターがすでに失敗にした実行を続けることがあり、その実行のリトライが同時に始まる場合があります。

### 2.27.0 以前からのアップグレード {#upgrading-from-2-27-0-or-earlier}

ファイル名が `.test.yaml` または `.test.yml` で終わる DAG ファイルは、[ワークフローテスト](/writing-workflows/workflow-tests)のファイルとして扱われます。DAG 一覧に表示されなくなり、スケジューラも実行せず、`dagu start` も受け付けません。

アップグレードの前に、このようなファイルの名前を変更してください (例: `smoke.test.yaml` を `smoke-test.yaml` に変更)。古い名前やパスでその DAG を開始しているもの (`dag.run` ステップの `dag` や、`dagu start` を実行するスクリプトなど) もすべて更新します。

対象のファイルを探すには、サーバーと同じ設定と環境で `dagu config` を実行し、`DAGs directory` の行を確認します。そのディレクトリを検索します。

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

アップグレード後、`dagu scheduler`、`dagu server`、`dagu start-all` は起動時に、最初のドキュメントにトップレベルの `steps` があり `cases` がないファイルごとに警告をログに出力します。

```text
/path/to/dags/smoke.test.yaml reads as a DAG, with steps and no cases, but Dagu treats it as a test file and does not run it as a DAG; rename it, for example to smoke-test.yaml
```

### 2.26.0 以前からのアップグレード {#upgrading-from-2-26-0-or-earlier}

それより後のリリースでは、スケジューラの動作が 4 点変わります。

- **cron スロットの実行 ID の形式が変わります。** 新しいバージョンは、古いバージョンが開始した実行を認識できません。そのため、引き継ぎと同じ分に実行されたスロットが再度実行される場合があります。スケジュールの実行予定がない分を選んで引き継いでください。
- **データディレクトリは、すべてのホストで同じパスにする必要があります。** データディレクトリのパスが各スロットの実行 ID の一部になるためです。
- **ロックを失ったスケジューラは、0 ではなくステータス 1 で終了します。** 再起動する仕組み (スーパーバイザー) が必要です。
- **スケジューラを停止しても、そのスケジューラがキューから開始した実行は停止しません。** `scheduler.failover_recovery_window` はデフォルトで有効 (2 分) です。

Windows では、サービスが新しいバージョンで動き始めると、再起動しても実行は続きます。ただし、新しいバージョンを入れるための再起動では、2.26.0 が開始した実行が終了します。重要な実行が進行していないときにアップグレードしてください。

## ロールバック {#roll-back}

新しいバージョンが書き込んだ状態を古いバージョンが読み取れない場合があります。そのため、アップグレード前に取得したバックアップをリストアしてロールバックします。

1. すべてのホストで Dagu を停止します。
2. アップグレード前に取得したバックアップを[リストア](/ja/server-admin/backup-restore#restore)します。
3. 以前のバイナリをインストールし (例: `dagu upgrade --version v2.x.y --force`)、Dagu を起動します。

バックアップ以降の実行は、履歴から失われます。
