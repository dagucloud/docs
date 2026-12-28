---
description: DAGU_HOME のどこをコピーするか、整合性のあるバックアップの取り方、同じホストまたは新しいホストへのリストア手順です。
---

# バックアップとリストア {#backup-and-restore}

Dagu は、すべての状態を `DAGU_HOME` の下のファイルに保存します。バックアップするには、Dagu を停止してこのディレクトリをコピーします。ただし、動作中のプロセスの情報を持つディレクトリは除きます。データベースのダンプは必要ありません。

## バックアップの対象 {#what-to-back-up}

```text
$DAGU_HOME/
├── config.yaml           サーバーの設定
├── base.yaml             デフォルト名前空間の DAG の共通の既定値
├── calendars/            ビジネスカレンダー
├── dags/                 デフォルト名前空間の DAG ファイル。Wiki は dags/wiki/
├── namespaces/           その他の名前空間の DAG ファイル、ベース設定、Wiki
├── data/
│   ├── auth/             暗号鍵、サインイントークンのシークレット
│   ├── license/          サーバー ID とライセンス
│   ├── users/  apikeys/  namespaces.json
│   ├── scheduler/
│   │   └── locks/        除外
│   ├── namespaces/<name>/  各名前空間の実行履歴、ログ、成果物、シークレット、設定
│   │   ├── state/proc/          除外
│   │   └── library/state/proc/  除外
│   ├── service-registry/ 除外
│   ├── cache/            除外
│   └── ...               キュー、通知など
└── logs/                 管理ログ。監査ログは logs/admin/audit/
```

`除外` と記したディレクトリ以外を、すべてバックアップします。除外するディレクトリにあるのは、リストアした後には存在しないプロセスの情報です。`dags/` や、`namespaces/` の中の名前空間のディレクトリを省いてよいのは、[Git Sync](/server-admin/git-sync) がその中のすべてのファイルを保持している場合だけです。

::: danger 暗号鍵を保管してください
シークレットなど、Dagu が暗号化した値を読めるのは、`data/auth/encryption_key` の鍵だけです。`DAGU_ENCRYPTION_KEY` を設定している場合は、その鍵だけです。起動時に鍵がないと、Dagu は新しい鍵を生成し、それまでの値は読めなくなります。バックアップは、中のシークレットと同じ厳しさで保管してください。
:::

`data/license/` にはサーバーの ID があります。これがないと、リストアしたサーバーは新しいサーバーとして登録され、サーバー枠をもう 1 つ使います。[サーバーの識別情報の維持](/ja/overview/console-servers-manage#keep-the-server-s-identity)を参照してください。

### `DAGU_HOME` の場所を調べる {#find-dagu-home}

サービスと同じ設定と環境で `dagu config` を実行します。使われている主なパスが表示されます。`paths.dags_dir`、`paths.namespaces_dir`、`paths.alt_dags_dir`、`paths.log_dir` などの設定で `DAGU_HOME` の外に移したパスがあれば、それもバックアップします。

| インストール方法 | 既定の `DAGU_HOME` |
| --- | --- |
| スクリプトインストーラ、Linux のシステムサービス | `/var/lib/dagu` |
| スクリプトインストーラ、ユーザーサービスまたは macOS | `~/.dagu` |
| Windows インストーラ、サービス | `%ProgramData%\Dagu` |
| Docker イメージ | `/var/lib/dagu` |
| Helm チャート | `/data` |

`DAGU_HOME` を設定していない場合、`~/.dagu` があれば、それが `DAGU_HOME` になります。なければ、ファイルは 2 つのディレクトリに分かれます。設定、`dags/`、`namespaces/`、`calendars/` は `~/.config/dagu` に、`data/` と `logs/` は OS のデータディレクトリにあります。両方をバックアップしてください。OS ごとのパスは [File Locations](/server-admin/configuration#file-locations) (英語) を参照してください。

## バックアップの手順 {#back-up}

1. コピー中にファイルが変わらないよう、Dagu を停止します。アクティブ/スタンバイのペアでは、両方のホストで停止します。
2. `除外` のディレクトリを除いて `DAGU_HOME` をコピーします。
3. Dagu を起動します。

次は、スクリプトインストーラのシステムサービス (`DAGU_HOME=/var/lib/dagu`) の例です。

```bash
sudo systemctl stop dagu

sudo tar -C /var/lib -czf /backup/dagu-$(date +%F).tar.gz \
  --exclude='dagu/data/namespaces/*/state/proc' \
  --exclude='dagu/data/namespaces/*/library/state/proc' \
  --exclude='dagu/data/service-registry' \
  --exclude='dagu/data/scheduler/locks' \
  --exclude='dagu/data/cache' \
  dagu

sudo systemctl start dagu
```

[高可用性](/ja/server-admin/deployment/high-availability)のペアでは、代わりに両方のホストで `dagu-scheduler dagu-server` を停止し、起動します。

停止せずにバックアップするには、LVM、ZFS、または NFS ストレージの機能で、ある一時点のボリューム全体のスナップショットを取得します。動作中にファイルを 1 つずつコピーすると、あるファイルは変更前、関連する別のファイルは変更後の内容になることがあります。

## リストアの手順 {#restore}

1. すべてのホストで Dagu を停止します。
2. ファイルを同じ絶対パスにリストアします。スケジュールによる実行の ID には、データディレクトリのパスが含まれます。そのため、別のパスにリストアすると、実行済みの予定時刻の分が、手順 3 で説明する動作でもう一度実行されることがあります。

   ```bash
   sudo tar -C /var/lib -xzf /backup/dagu-2026-11-09.tar.gz
   sudo chown -R dagu:dagu /var/lib/dagu
   ```

3. さかのぼって実行してよい DAG を決めます。`catchup_window` を設定した DAG は、スケジューラーの起動時に、バックアップの後に過ぎた予定時刻の分を、`catchup_window` の範囲でさかのぼって実行します。これを防ぐには、先に `dagu server` だけを起動し、対象の DAG を[一時停止 (suspend)](/web-ui/api#suspend-resume-dag-scheduling) します。どの DAG もさかのぼって実行しない場合は、[スケジューラーを一時停止](/writing-workflows/scheduling#pausing-the-scheduler)します。
4. スケジューラー、またはサービス全体を起動します。
5. 結果を確認します。

   ```bash
   dagu history --limit 5
   # スケジューラーの状態。`dagu scheduler` だけが提供する (start-all は提供しない)
   curl -s http://localhost:8090/health
   ```

   シークレットを使う DAG を 1 つ実行します。成功すれば、暗号鍵もリストアできています。

バックアップの取得時に進行中だった実行は、実行中と表示されます。DAG の一覧や `dagu status` などでその実行が次に読み取られると、Dagu はプロセスがないことに気付き、失敗としてマークします。[Runs Whose Process Died](/writing-workflows/scheduling#zombie-detection) (英語) を参照してください。

## バックアップのテスト {#test-your-backups}

定期的に別のホストへリストアし、シークレットを使うワークフローを 1 つ実行してください。一度もリストアしていないバックアップは、使えるかどうかわかりません。

## 関連ページ {#related}

- [アップグレード](/ja/server-admin/upgrades): 事前にバックアップを取得します。ロールバックするときは、そのバックアップをリストアします
- [スケジューラーの高可用性](/ja/server-admin/deployment/high-availability)
- [トラブルシューティング](/ja/server-admin/troubleshooting#sign-in-and-secrets)
