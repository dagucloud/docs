---
description: DAGU_HOME のどこをコピーするか、整合性のあるバックアップの取り方、同じホストまたは新しいホストへのリストア手順です。
---

# バックアップとリストア {#backup-and-restore}

Dagu はすべての状態を `DAGU_HOME` の下のファイルに保存します。バックアップは、実行中のプロセスを表すディレクトリを除いた、このディレクトリのコピーです。データベースのダンプは必要ありません。

## 保存場所 {#what-to-back-up}

```text
$DAGU_HOME/
├── config.yaml           サーバーの設定
├── base.yaml             デフォルト名前空間の DAG の共通デフォルト
├── calendars/            ビジネスカレンダー
├── dags/                 デフォルト名前空間の DAG ファイル。Wiki は dags/wiki/
├── namespaces/           その他の名前空間の DAG ファイル、ベース設定、Wiki
├── data/
│   ├── auth/             暗号鍵、サインイントークンのシークレット
│   ├── license/          サーバー ID とライセンス
│   ├── users/  apikeys/  namespaces.json
│   ├── scheduler/
│   │   └── locks/        除外
│   ├── namespaces/<name>/  各名前空間の実行履歴、ログ、アーティファクト、シークレット、設定
│   │   ├── state/proc/          除外
│   │   └── library/state/proc/  除外
│   ├── service-registry/ 除外
│   ├── cache/            除外
│   └── ...               キュー、通知など
└── logs/                 管理ログ。監査ログは logs/admin/audit/
```

`除外` と記したディレクトリ以外をすべてバックアップします。これらはリストア後には存在しないプロセスの情報です。`dags/` を省いてよいのは、[Git Sync](/server-admin/git-sync) がその中のすべてのファイルを保持している場合だけです。

`DAGU_HOME` の場所は、サービスと同じ設定と環境で `dagu config` を実行すると確認できます。使用中の主なパスが表示されます。`paths.dags_dir`、`paths.namespaces_dir`、`paths.alt_dags_dir`、`paths.log_dir` などで `DAGU_HOME` の外に移したパスがあれば、それもバックアップします。

| インストール方法 | デフォルトの `DAGU_HOME` |
| --- | --- |
| スクリプトインストーラー、Linux のシステムサービス | `/var/lib/dagu` |
| スクリプトインストーラー、ユーザーサービスまたは macOS | `~/.dagu` |
| Windows インストーラー、サービス | `%ProgramData%\Dagu` |
| Docker イメージ | `/var/lib/dagu` |
| Helm チャート | `/data` |
| `DAGU_HOME` が未設定 | `~/.dagu` があればそこ。なければ下のように分かれます |

`DAGU_HOME` も `~/.dagu` もない場合、設定、`dags/`、`calendars/` はどの OS でも `~/.config/dagu` にあり、`data/` と `logs/` は OS のデータディレクトリにあります。

| OS | `data/` と `logs/` |
| --- | --- |
| Linux | `~/.local/share/dagu` |
| macOS | `~/Library/Application Support/dagu` |
| Windows | `%LOCALAPPDATA%\dagu` |

`XDG_DATA_HOME` を設定している場合は、どの OS でも `data/` と `logs/` は `$XDG_DATA_HOME/dagu` にあります。

::: danger 暗号鍵を保管してください
シークレットなど Dagu が暗号化する値は、`data/auth/encryption_key` の鍵、または `DAGU_ENCRYPTION_KEY` を設定している場合はその鍵でのみ読み取れます。起動時に鍵がないと Dagu は新しい鍵を生成し、古い値は読み取れなくなります。バックアップは、保護対象のシークレットと同じ水準で保管してください。
:::

`data/license/` にはサーバーの ID があります。これがないと、リストアしたサーバーは新しいサーバーとして登録され、ライセンス枠をもう 1 つ使います。[サーバーの識別情報の維持](/ja/overview/self-host-license#keep-the-server-s-identity)を参照してください。

## バックアップの手順 {#back-up}

1. コピー中にファイルが変わらないよう、Dagu を停止します。アクティブ/スタンバイのペアでは、両方のホストで停止します。
2. それらのディレクトリを除いて `DAGU_HOME` をコピーします。
3. Dagu を起動します。

スクリプトインストーラーのシステムサービス (`DAGU_HOME=/var/lib/dagu`) の例です。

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

[高可用性](/ja/server-admin/deployment/high-availability)のペアでは、代わりに両方のホストで `dagu-scheduler dagu-server` を停止、起動します。

停止せずにバックアップするには、LVM、ZFS、または NFS ファイラーでボリュームのアトミックなスナップショットを取得します。稼働中のシステムをファイル単位でコピーすると、あるファイルは変更前、関連するファイルは変更後の状態で取得されることがあります。

## リストアの手順 {#restore}

1. すべてのホストで Dagu を停止します。
2. ファイルを同じ絶対パスにリストアします。データディレクトリのパスは各スケジュールスロットの実行 ID の一部です。そのため、別のパスにリストアすると、キャッチアップで実行済みのスロットが再度実行される場合があります。

   ```bash
   sudo tar -C /var/lib -xzf /backup/dagu-2026-11-09.tar.gz
   sudo chown -R dagu:dagu /var/lib/dagu
   ```

3. リプレイしてよいものを決めます。`catchup_window` を設定した DAG は、スケジューラの起動時に、バックアップ以降に実行されなかったスロットをウィンドウの範囲でリプレイします。これを防ぐには、先に `dagu server` だけを起動して対象の DAG を[一時停止 (suspend)](/web-ui/api#suspend-resume-dag-scheduling) します。何もリプレイしない場合は[スケジューラを一時停止](/writing-workflows/scheduling#pausing-the-scheduler)します。
4. スケジューラ、またはサービス全体を起動します。
5. 結果を確認します。

   ```bash
   dagu history --limit 5
   # Scheduler health, served by `dagu scheduler` (not start-all)
   curl -s http://localhost:8090/health
   ```

   シークレットを使う DAG を 1 つ実行します。成功すれば、暗号鍵はリストアされています。

バックアップの取得時に進行中だった実行は、実行中と表示されます。Dagu はそのプロセスがないことを検出し、次にその実行が読み取られたとき (DAG 一覧や `dagu status` など) に失敗としてマークします。[Zombie Detection](/writing-workflows/scheduling#zombie-detection) (英語) を参照してください。

## バックアップのテスト {#test-your-backups}

定期的に別のホストへリストアし、シークレットを使うワークフローを 1 つ実行してください。リストアしたことのないバックアップは、検証されていません。

## 関連ページ {#related}

- [アップグレード](/ja/server-admin/upgrades): アップグレードの前にバックアップを取得し、そこからロールバックします
- [スケジューラの高可用性](/ja/server-admin/deployment/high-availability)
- [トラブルシューティング](/ja/server-admin/troubleshooting#sign-in-and-secrets)
