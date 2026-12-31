---
description: 2 台目のホストでスタンバイのスケジューラーを動かし、アクティブなスケジューラーの障害時にスケジュールとキューを自動で引き継ぐ構成です。
---

# スケジューラーの高可用性 {#scheduler-high-availability}

2 台目のホストで、待機用 (スタンバイ) のスケジューラーを動かします。動作中 (アクティブ) のスケジューラーに障害が起きると、スタンバイがスケジュールとキューを自動で引き継ぎます。

アップグレードの手順は、[ペアのアップグレード](#upgrade)にあります。

## 仕組み {#how-it-works}

```mermaid
flowchart LR
  subgraph A["Host A"]
    SA["dagu scheduler: アクティブ"]
    WA["dagu server"]
  end
  subgraph B["Host B"]
    SB["dagu scheduler: スタンバイ"]
    WB["dagu server"]
  end
  SA -->|ロックを更新| N[("共有の DAGU_HOME")]
  SB -.->|ロックを監視| N
  WA --> N
  WB --> N
```

データディレクトリを共有するスケジューラーは、1 つのロックを取り合います。ロックを取得したスケジューラーが**アクティブ**です。スケジュールに従って実行を開始し、キューを処理するのは、アクティブだけです。ほかのスケジューラーはすべて**スタンバイ**で、アクティブがロックを更新し続けているかを監視します。

- `dagu server` は、両方のホストで同時に動きます。同じファイルを読むため、どちらのホストでも UI と API を使えます。1 つのアドレスで提供するには、前段にロードバランサーを置きます。
- 実行は、それを開始したスケジューラーのホストで動きます。スタンバイは、アクティブになるまで、スケジュールされた実行を開始しません。

## 障害時の動作 {#what-happens-on-failure}

| 起きたこと | 既定の設定での結果 |
| --- | --- |
| アクティブなスケジューラーが正常に停止する | ロックを解放します。スタンバイが 5 秒 + 起動時間以内にアクティブになります。 |
| アクティブなスケジューラーまたはそのホストがダウンする | スタンバイが 40 秒 + 起動時間以内にアクティブになります。 |
| アクティブなスケジューラーの処理が止まる、またはストレージを使えなくなる | ロックを更新できないまま 23 秒経つと、新しい実行の開始をやめ、異常終了します。スタンバイは上の行と同じように引き継ぎます。異常終了したスケジューラーは、[スーパーバイザー](#requirements)が再起動し、スタンバイになります。 |
| スタンバイが停止する | スケジュールされた実行に影響はありません。次の障害に備えるには、スタンバイを再起動します。 |
| クラッシュしたホストが再起動し、自分が残したロックを見つける | 30 秒後にアクティブになります。先に、ロックが更新されていないことを確かめるためです。 |

これらの時間は、[設定](#settings)で変更できます。

## 保証する内容 {#what-is-guaranteed}

[要件](#requirements)を満たしている場合、次のことを保証します。

- **引き継ぎ:** スタンバイは、上の表の時間以内にアクティブになります。
- **重複しない実行:** 定期スケジュールの 1 つの予定時刻 (スロット) に対する実行は、引き継ぎの前後も含めて、最大 1 件です。
- **過ぎたスロット:** 障害が起きたスケジューラーを引き継いだスタンバイは、その間に実行されなかった定期スケジュールのスロットを、`scheduler.failover_recovery_window` の範囲でさかのぼって実行します。それより古いスロットは、DAG の `catchup_window` の範囲に入る場合だけ実行します。これらの実行は DAG の `overlap_policy` に従います。前の実行がまだ実行中と見なされている場合の動作も、このポリシーで決まります。
- **進行中の実行:** 実行を開始したスケジューラーが停止しても、障害が起きても、プロセスマネージャーが終了させない限り、実行は続きます。[`KillMode`](#set-up-with-systemd) を参照してください。ただし、`signal_handling.enable_propagation` を有効にしている場合は、停止するスケジューラーが、自分が開始した実行も停止します。

## 制限 {#limits}

- **障害が起きたホストの実行は、[失敗としてマーク](/writing-workflows/scheduling#zombie-detection)されます。** スケジュールされた DAG を自動でもう一度実行するには、DAG レベルの [`retry_policy`](/writing-workflows/durable-execution) を設定します。リトライでは、中断された各ステップを最初から実行します。そのため、ステップは繰り返しても問題のない処理にしてください。
- **スケジュールの実行には、共有ストレージが必要です。** ストレージを使えない間は、どのスケジューラーもアクティブになりません。ストレージが復旧すると、スケジュールの実行も再開します。
- **引き継ぎは、1 つのストレージシステムの中で行われます。** 拠点が複数ある場合は、拠点ごとにサーバーを動かし、[Dagu Console](/overview/console-monitoring) でまとめて監視してください。

## 要件 {#requirements}

| 要件 | 詳細 |
| --- | --- |
| 共有ストレージ | NFSv3 または NFSv4.x。すべてのホストで `hard,actimeo=0` を指定してマウントします。Kubernetes では `ReadWriteMany` ボリュームを使用します。 |
| 同一のパス | `DAGU_HOME`、またはデータディレクトリと DAG ディレクトリを、すべてのホストで同じ絶対パスに配置します。データディレクトリは各スロットの実行 ID の一部です。 |
| 同一のバージョン | [アップグレード](#upgrade)中の短い期間を除き、すべてのホストで同じバージョンの Dagu を実行します。 |
| 同一のユーザー | すべてのホストで、Dagu のユーザーの UID と GID を同じにします。 |
| スーパーバイザー | 終了したスケジューラーを再起動する仕組みです。たとえば、`Restart=always` を設定した systemd を使います。ロックを失ったスケジューラーは終了し、自分では復帰しません。 |
| 時刻同期 | NTP または chrony を使用し、ホスト間の差を 1 秒以内にします。引き継ぎにかかる時間は時刻のずれに影響されませんが、スケジュールの時刻と、実行がまだ動いているかの判定は影響を受けます。 |
| キューの有効化 | 過ぎたスロットをさかのぼって実行するには、`queues.enabled` を既定値の `true` のままにします。 |

## systemd での構成 {#set-up-with-systemd}

各ホストに共有ストレージをマウントします。ここでは `/srv/dagu` にマウントします。

```text
# /etc/fstab
nfs.example.internal:/export/dagu  /srv/dagu  nfs  hard,actimeo=0,_netdev  0  0
```

各ホストに `/etc/systemd/system/dagu-scheduler.service` を作成します。

```ini
[Unit]
Description=Dagu scheduler
After=network-online.target remote-fs.target
Wants=network-online.target
RequiresMountsFor=/srv/dagu

[Service]
Type=simple
User=dagu
Group=dagu
WorkingDirectory=/srv/dagu
ExecStart=/usr/local/bin/dagu scheduler
Restart=always
RestartSec=10
KillMode=process
Environment="DAGU_HOME=/srv/dagu"

[Install]
WantedBy=multi-user.target
```

`KillMode=process` を設定すると、スケジューラーを再起動しても実行が続きます。systemd の既定の設定や `KillMode=mixed` では、ユニットを停止すると、そのユニットが開始した実行もすべて終了します。コンテナも同様です。Docker コンテナや Kubernetes の Pod が停止すると、その中の実行も停止します。

`/etc/systemd/system/dagu-server.service` も同じ手順で作成し、次の行を変更します。

```ini
Description=Dagu web server
ExecStart=/usr/local/bin/dagu server
Environment="DAGU_HOME=/srv/dagu"
Environment="DAGU_HOST=0.0.0.0"
```

各ホストで両方を起動します。

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now dagu-scheduler dagu-server
```

`dagu start-all` は使わず、別々のユニットにしてください。`dagu start-all` は、状態を確認するためのヘルスエンドポイントを提供しません。また、スケジューラーがロックを失うと、Web サーバーも一緒に停止します。

## ペアの確認 {#check-the-pair}

各スケジューラーは、`scheduler.port` (既定値は 8090) で自分の役割を返します。

```bash
curl -s http://host-a:8090/health
# {"status":"healthy","role":"active"}

curl -s http://host-b:8090/health
# {"status":"healthy","role":"standby"}

curl -s -o /dev/null -w '%{http_code}\n' 'http://host-b:8090/health?role=active'
# 503
```

本番で頼る前に、実際に使うストレージで引き継ぎを試してください。アクティブなホストで、スケジューラーのプロセスだけを強制終了します。

```bash
sudo kill -9 "$(systemctl show -p MainPID --value dagu-scheduler)"
```

40 秒 + 起動時間以内に、もう一方のホストの `/health?role=active` が `200` を返し、そのログに `Took over the scheduler lock from a failed instance` が出力されます。強制終了したスケジューラーは systemd が再起動し、スタンバイとして復帰します。

## ペアのアップグレード {#upgrade}

スタンバイを先にアップグレードしてください。こうすると、引き継ぎは 1 回で済み、古いバージョンが新しいバージョンから引き継ぐことはありません。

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

## 監視 {#monitor}

`GET /health?role=active` は、アクティブなスケジューラーだけが `200` を返します。監視ツールやロードバランサーは、これでアクティブなスケジューラーを見つけられます。

Web サーバーの[メトリクス](/server-admin/prometheus-metrics)には、`active` または `standby` のスケジューラーの数を示す `dagu_scheduler_instances{status}` が含まれます。

```yaml
groups:
  - name: dagu-scheduler
    rules:
      - alert: DaguNoActiveScheduler
        expr: dagu_scheduler_instances{status="active"} != 1
        for: 2m
      - alert: DaguNoStandbyScheduler
        expr: dagu_scheduler_instances{status="standby"} < 1
        for: 10m
```

スケジューラーのログメッセージとそれぞれの対処方法は、[トラブルシューティング](/ja/server-admin/troubleshooting#scheduler-lock-messages)に記載しています。

## 設定 {#settings}

| キー | 環境変数 | 既定値 | 意味 |
| --- | --- | --- | --- |
| `scheduler.lock_stale_threshold` | `DAGU_SCHEDULER_LOCK_STALE_THRESHOLD` | `30s` | ロックがこの時間更新されないと、スタンバイがロックを取得する |
| `scheduler.lock_retry_interval` | `DAGU_SCHEDULER_LOCK_RETRY_INTERVAL` | `5s` | スタンバイがロックの取得を試みる間隔 |
| `scheduler.failover_recovery_window` | `DAGU_SCHEDULER_FAILOVER_RECOVERY_WINDOW` | `2m` | 引き継ぎのときに、過ぎたスロットをどこまでさかのぼって実行するか。`0s` を指定すると無効 |
| `scheduler.port` | `DAGU_SCHEDULER_PORT` | `8090` | ヘルスエンドポイントのポート。`0` を指定すると無効 |

障害が起きてからスタンバイが引き継ぐまでの時間は、最大で `scheduler.lock_stale_threshold` + 2 × `scheduler.lock_retry_interval` + 起動時間です。既定の設定では 40 秒 + 起動時間です。`scheduler.lock_stale_threshold` を小さくすると、この時間は短くなります。ただし、ストレージの短い遅れだけで、アクティブなスケジューラーが終了しやすくなります。

## Kubernetes {#kubernetes}

Helm チャートは、分散モードでスタンバイを実行します。[Standby Schedulers](/server-admin/deployment/kubernetes#standby-schedulers) (英語) を参照してください。

## ライセンス {#licensing}

データディレクトリを共有するホストは、1 つのサーバー ID を共有します。そのため、アクティブ/スタンバイのペアが使うサーバー枠は 1 つです。

## 分散ワーカー {#distributed-workers}

このページの対象はスケジューラーです。ほかのマシンでステップを実行する方法は、[Distributed Execution](/server-admin/distributed/) (英語) を参照してください。
