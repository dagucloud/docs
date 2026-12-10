---
description: スケジュール、実行、スケジューラのロック、ストレージ、サインイン、シークレットに関するよくある問題の症状、原因、対処の一覧です。
---

# トラブルシューティング {#troubleshooting}

下の表から症状を探してください。各行に、よくある原因と対処を示します。ログメッセージは Dagu が出力するとおりに記載しているため、そのままログを検索できます。

## 最初に確認すること {#first-checks}

```bash
dagu version
dagu config                          # paths in use
dagu ps                              # runs in progress on this host
dagu history --limit 20              # recent runs
dagu status --run-id <run-id> <dag>  # one run in detail
journalctl -u dagu -n 200            # service logs (systemd)
curl -s http://localhost:8090/health # dagu scheduler only, not start-all
```

| ログ | 場所 |
| --- | --- |
| サーバーとスケジューラ | サービスマネージャー: `journalctl -u dagu`、`docker logs`、または Dagu を起動したコンソール |
| 実行とそのステップ | `DAGU_HOME` の下の `logs/<dag name>/`、または Web UI の実行のページ |
| 監査ログ | `logs/admin/audit/` |

調査の間は `debug: true` (または `DAGU_DEBUG=true`) を設定すると、`DEBUG` メッセージが出力されます。[Logging](/server-admin/operations#logging) (英語) を参照してください。

## サーバーと Web UI {#server-and-web-ui}

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| 起動時に `bind: address already in use` で失敗する | 別のプロセスがポートを使用しています。 | そのプロセスを停止するか、`port` (`DAGU_PORT`) を変更します。 |
| ホスト上では Web UI が開くが、他のマシンからは開けない | `host` のデフォルトは `127.0.0.1` です。 | `host: 0.0.0.0` (`DAGU_HOST`) を設定するか、前段にリバースプロキシを置きます。[Server Configuration](/server-admin/server) (英語) を参照してください。 |
| Web UI が管理者アカウントの作成を求める | `auth.mode` が未設定のため、ビルトイン認証が有効で、ユーザーがまだいません。 | セットアップ画面を完了します。[Authentication](/server-admin/authentication/) (英語) を参照してください。 |
| 再起動や移行の後、全員がサインアウトされる | `data/auth/token_secret` が変わったか、永続化されていません。 | `data` ディレクトリを永続ストレージに置きます。 |
| DAG が一覧に表示されない | ファイルが検証に失敗している、DAG ディレクトリの外にある、または `*.test.yaml` という名前です。 | `dagu validate <file>` を実行し、パスを `dagu config` の `DAGs directory` の行と比べます。`*.test.yaml` は名前を変更します。[2.27.0 以前からのアップグレード](/ja/server-admin/upgrades#upgrading-from-2-27-0-or-earlier)を参照してください。 |

## スケジュール {#schedules}

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| スケジュールがまったく実行されない | アクティブなスケジューラがありません。 | `dagu scheduler` では `curl -s 'http://localhost:8090/health?role=active'` が `200` を返す必要があります。`dagu start-all` ではサービスが動いていることを確認します。 |
| 特定の DAG だけ実行されず、`dagu ls -n` の次回実行が `-` になっている | DAG が一時停止 (suspend) されているか、スケジューラが[一時停止](/writing-workflows/scheduling#pausing-the-scheduler)されています。 | DAG を再開するか、**System Status** で **Resume** を選択します。 |
| 実行の開始時刻がずれる | スケジュールはサーバーのタイムゾーン (`tz`、`DAGU_TZ`) で解釈されます。 | スケジュールごとに `CRON_TZ=` でタイムゾーンを指定します。 |
| 一部の日だけ実行されない | [ビジネスカレンダー](/writing-workflows/business-calendars)がその日を除外しています。 | `dagu calendar fires <dag>` で予定を確認します。 |
| 停止中に過ぎたスロットが実行されない | DAG に `catchup_window` がありません。 | [`catchup_window`](/writing-workflows/scheduling#catchup-missed-run-replay) を設定します。スタンバイ構成では [`failover_recovery_window`](/ja/server-admin/deployment/high-availability#settings) も参照してください。 |
| 1 つのスロットが 2 回実行された | 2.26.0 以前のスケジューラのホストがあるか、データディレクトリのパスがホストごとに異なります。 | すべてのホストをアップグレードし、データディレクトリを同じパスにマウントします。[高可用性](/ja/server-admin/deployment/high-availability)を参照してください。 |
| 両方のスケジューラが `active` を報告する | データディレクトリを共有していません。 | 各ホストの `dagu config` を比べ、両方に共有ボリュームがマウントされていることを確認します。 |

## 実行 {#runs}

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| 実行中と表示されるが、プロセスが存在しない | プロセスが強制終了されたか、ホストがクラッシュしました。 | スケジューラが約 4 分以内に[失敗としてマーク](/writing-workflows/scheduling#zombie-detection)し、`Confirmed zombie DAG run, updated to failed status` をログに出力します。Web UI で実行を開くか `dagu status` を実行すると、より早く修復されます。 |
| ホストのクラッシュ後、実行が失敗としてマークされた | 障害が発生したホスト上の実行は再開されません。 | 再度開始するには、DAG レベルの [`retry_policy`](/writing-workflows/durable-execution#root-retry-policy) を設定します。 |
| サービスの再起動で実行が止まる | サービスマネージャーがサービスのすべてのプロセスを終了しています。 | `KillMode=process` を設定します。[再起動しても実行を続ける](/ja/server-admin/upgrades#keep-runs-across-restarts)を参照してください。 |
| 実行がキューで待ち続ける | キューが満杯、アクティブなスケジューラがない、または条件に合うワーカーがありません。 | 実行を開くと、**Run details** に待っている理由が表示されます。[Queued Runtime Conditions](/server-admin/queues#queued-runtime-conditions) (英語) を参照してください。 |

## スケジューラのロックに関するメッセージ {#scheduler-lock-messages}

スケジューラがデータディレクトリを共有している場合に、`dagu scheduler` と `dagu start-all` が出力するメッセージです。

| ログメッセージ | 意味 | 対処 |
| --- | --- | --- |
| `Waiting to acquire scheduler lock` | このインスタンスはスタンバイです。別のスケジューラがロックを保持しています。 | スタンバイでは想定どおりです。単一サーバーでは、同じデータディレクトリを使う停止し忘れたスケジューラがないか確認します。 |
| `Acquired scheduler lock` | このインスタンスがアクティブになりました。 | 対処は不要です。 |
| `Took over the scheduler lock from a failed instance` | 以前のアクティブなスケジューラがロックの更新を止めました。 | そのインスタンスが停止した原因を、そのホストのログで調べます。 |
| `Failed to renew scheduler lock, will retry` | ロックの更新に失敗しました。通常はストレージの遅延または停止が原因です。 | ストレージを確認します。`scheduler.lock_stale_threshold` を超えて続くと、このインスタンスは停止します。 |
| `Failed to check scheduler lock, will retry` | スタンバイがロックを読み取れませんでした。 | ストレージを確認します。スタンバイは待機を続けます。 |
| `Skipping scheduler tick: scheduler lock lease expired` | 長時間ロックを更新できず、何もディスパッチしていません。 | まもなく停止します。ストレージとホストの停滞を確認します。 |
| `Scheduler lock lost, self-fencing` | ロックを保持できなくなり、ステータス 1 で終了します。 | スーパーバイザーが再起動したことを確認し、ストレージとホストのログで原因を調べます。 |

## ストレージ {#storage}

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| NFS で `stale file handle` などの I/O エラーが出る | `soft` でマウントしているか、ストレージサーバーが停止しました。 | `hard` でマウントし、ストレージサーバーを確認します。 |
| `no space left on device` | ディスクまたは inode が不足しています。 | `df -h` と `df -i` で確認します。`hist_retention_days` を減らすか、実行されなくなった DAG の履歴も削除されるように [`dag_runs.retention_days`](/server-admin/operations#server-wide-retention) (英語) を設定するか、`dagu rm --history` で古い履歴を削除します。[Log Cleanup](/server-admin/operations#log-cleanup) (英語) を参照してください。 |

## サインインとシークレット {#sign-in-and-secrets}

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| リストアや移行の後に `secret store: decrypt ...` のエラーが出る | `data/auth/encryption_key` が元の鍵ではないか、`DAGU_ENCRYPTION_KEY` が変わりました。 | [バックアップ](/ja/server-admin/backup-restore)から元の鍵をリストアします。 |
| Dagu Console にすべてのサーバー枠が使用中と表示される | サーバーが `data/license/` を失い、新しいサーバーとして登録されました。 | `data/license/` をリストアします。[サーバーの識別情報の維持](/ja/overview/self-host-license#keep-the-server-s-identity)を参照してください。 |

## サポートを受ける {#getting-help}

[サポートポリシー](/ja/server-admin/support-policy)を参照してください。Dagu のバージョン、インストール方法、OS、ストレージの種類、シークレットを除いた関連するログ行があると、報告への対応が早くなります。
