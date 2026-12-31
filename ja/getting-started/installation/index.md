---
description: macOS、Linux、Windows、Docker、Kubernetes、GitHub Actions、npm、ソースビルド、Dagu Desktop から Dagu のインストール方法を選び、ファイルの保存場所を確認します。
---

# インストール {#installation}

Dagu は、UI を内蔵した 1 つのバイナリです。このページのどの方法でも、同じ `dagu` がインストールされます。動かす場所に合わせて選んでください。

- **自分の PC:** ウィンドウのあるアプリとして使うなら Dagu Desktop を選びます。コマンドラインで使うなら、Homebrew (macOS)、スクリプトインストーラ (Linux)、グラフィカルインストーラ (Windows) を選びます。
- **共有サーバー:** スクリプトインストーラでバックグラウンドサービスを登録するか、apt または dnf のパッケージ、Docker、Helm を使います。
- **CI のジョブ:** GitHub Actions では setup-dagu アクション、そのほかでは npm を使います。

## インストール方法の比較 {#compare-the-methods}

バックグラウンドサービスにすると、ターミナルを閉じても UI とスケジュールが動き続けます。最初の管理者アカウントは、UI へのサインインに使います。

| 方法 | 対応環境 | バックグラウンドサービス | 最初の管理者アカウント | ガイド |
| --- | --- | --- | --- | --- |
| Dagu Desktop | macOS、Windows、Linux | ユーザーごとのサービス。メニューバーまたはトレイにアイコン | アプリが作成 | [Dagu Desktop](/getting-started/installation/desktop) (英語) |
| スクリプトインストーラ | macOS、Linux | macOS は LaunchAgent、Linux は systemd | インストーラで作成 | [macOS](/getting-started/installation/macos) (英語)、[Linux](/ja/getting-started/installation/linux) |
| apt または dnf パッケージ | Linux | systemd。`systemctl enable --now dagu` で開始 | 初回アクセス時 | [Linux](/ja/getting-started/installation/linux#apt-and-dnf) |
| Homebrew | macOS、Linux | `brew services start dagu` で開始 | 初回アクセス時 | [macOS](/getting-started/installation/macos#homebrew) (英語) |
| グラフィカルインストーラ | Windows | Windows サービス | 初回アクセス時 | [Windows](/ja/getting-started/installation/windows) |
| PowerShell / CMD インストーラ | Windows | Windows サービス | インストーラで作成 | [Windows](/ja/getting-started/installation/windows#powershell) |
| npm | macOS、Linux、Windows | なし | 初回アクセス時 | [npm](/getting-started/installation/npm) (英語) |
| Scoop | Windows | なし | 初回アクセス時 | [Windows](/ja/getting-started/installation/windows#install) |
| リリースアーカイブ | macOS、Linux、Windows | なし | 初回アクセス時 | [macOS](/getting-started/installation/macos#install) (英語)、[Linux](/ja/getting-started/installation/linux#install)、[Windows](/ja/getting-started/installation/windows#install) |
| Docker | Docker が動くホスト | コンテナ | 初回アクセス時 | [Docker](/ja/getting-started/installation/docker) |
| Helm チャート | Kubernetes | Deployment | 初回アクセス時 | [Kubernetes](/getting-started/installation/kubernetes) (英語) |
| setup-dagu アクション | GitHub Actions のランナー | なし | 不要 | [GitHub Actions](/getting-started/installation/github-actions) (英語) |
| ソースからビルド | Go が使える環境 | なし | 初回アクセス時 | [Build from Source](/getting-started/installation/source) (英語) |

**初回アクセス時**とは、UI を初めて開いたときに、アカウントの作成画面が表示されることを意味します。Dagu Desktop を使い、ターミナルでも `dagu` を使う場合は、[コマンドラインツール](/getting-started/installation/desktop#command-line-tool) (英語) を設定します。

## スクリプトインストーラの動作 {#what-the-script-installers-do}

`installer.sh` (macOS、Linux)、`installer.ps1`、`installer.cmd` (Windows) は、対話形式でセットアップを進めます。

1. OS とアーキテクチャに合ったリリースをダウンロードし、チェックサムを検証して `dagu` をインストールします。
2. インストール先を `PATH` に追加します。
3. Dagu をバックグラウンドサービスとして登録します。Linux では systemd、macOS では LaunchAgent、Windows では Windows サービスです。
4. 最初の管理者アカウントを作成します。一度サインインして動作を確かめた後、サービスのファイルからパスワードを削除します。データディレクトリにすでにユーザーがいる場合は、そのユーザーを残し、アカウントの作成は求めません。
5. 検出した AI コーディングツールに [Dagu AI スキル](/ai/skills)をインストールします。

### インストーラのフラグ {#installer-flags}

フラグを指定すると、セットアップの質問に前もって答えられます。`--no-prompt` を指定した場合、または端末が接続されていない場合、インストーラは何も質問しません。この場合、`--service yes` を指定しない限り、サービスは登録されません。コマンドの例は、[macOS](/getting-started/installation/macos#script-installer) (英語)、[Linux](/ja/getting-started/installation/linux#choose-the-service-scope)、[Windows](/ja/getting-started/installation/windows#powershell) の各ページにあります。

| `installer.sh` | `installer.ps1` / `installer.cmd` | 用途 |
| --- | --- | --- |
| `--version <tag>` | `-Version <tag>` | 最新版ではなく、`v2.32.0` などのリリースをインストールする |
| `--install-dir <path>` | `-InstallDir <path>` | インストール先。`--prefix` も同じ意味 |
| `--service yes\|no` | `-Service yes\|no` | バックグラウンドサービスとして実行する |
| `--host <host>` | `-HostAddress <host>` | UI のアドレス。既定値は `127.0.0.1` |
| `--port <port>` | `-Port <port>` | UI のポート。既定値は `8080` |
| `--admin-username <name>` | `-AdminUsername <name>` | 最初の管理者アカウントの名前 |
| `--admin-password <pass>` | `-AdminPassword <pass>` | 最初の管理者のパスワード。8 文字以上 |
| `--open-browser yes\|no` | `-OpenBrowser yes\|no` | セットアップの完了時に UI を開く |
| `--no-prompt` | `-NoPrompt` | 何も質問しない |
| `--dry-run` | `-DryRun` | 何も変更せず、実行内容を表示する |
| `--verbose` | `-VerboseMode` | コマンドの出力を表示する |
| `--uninstall` | `-Uninstall` | Dagu を削除する。[アンインストール](/getting-started/installation/uninstall) (英語) を参照 |

インストール先にすでに Dagu がある場合、インストーラはそれを置き換えます。ただし、次のメジャーバージョンの[プレリリース](/server-admin/self-upgrade#pre-releases) (英語) など、最新版よりメジャーバージョンが新しい Dagu がある場合は、置き換えずに終了します。古いバージョンでは、そのデータを読めないことがあるためです。それでも古いバージョンを入れる場合は、`--version` でバージョンを指定します。

次のフラグは、一部の OS だけで使えます。

- **Linux:** `--service-scope user|system` で、systemd サービスをユーザー単位にするか、システム全体にするかを選びます。
- **macOS と Linux:** `--working-dir <path>` で、一時ファイルの置き場所を指定します。`/tmp` が小さい場合や読み取り専用の場合に使います。
- **Windows:** `-CoordinatorPort <port>` で、ワーカーが接続するポートを指定します。既定値は `50055` です。

## ファイルの保存場所 {#where-dagu-keeps-things}

何も設定しない場合、ワークフローと設定はユーザーディレクトリの下の 1 つのフォルダに、実行履歴は別のフォルダに保存されます。

| 内容 | Linux | macOS | Windows |
| --- | --- | --- | --- |
| ワークフロー (`dags/`)、サーバーの設定 (`config.yaml`)、すべてのワークフローの既定値 (`base.yaml`) | `~/.config/dagu/` | `~/.config/dagu/` | `%USERPROFILE%\.config\dagu\` |
| 実行履歴 (`data/`) とログ (`logs/`) | `~/.local/share/dagu/` | `~/Library/Application Support/dagu/` | `%LOCALAPPDATA%\dagu\` |

インストーラで登録したバックグラウンドサービスは、すべてを 1 つのディレクトリに保存します。ワークフローはその中の `dags/` に置きます。

| インストール形態 | ディレクトリ |
| --- | --- |
| macOS の LaunchAgent、Linux のユーザーサービス | `~/.dagu` |
| Linux のシステムサービス、apt または dnf パッケージ | `/var/lib/dagu` |
| Windows サービス | `C:\ProgramData\Dagu` |
| Docker イメージ | コンテナ内の `/var/lib/dagu` |

`~/.dagu` があると、`dagu` コマンドもこのディレクトリを使います。実際に使われているパスは `dagu config` で確認できます。Dagu Desktop は、ターミナルの `dagu` と同じファイルを使う場合と、別のファイルを使う場合があります。[Where Data Lives](/getting-started/installation/desktop#where-data-lives) (英語) を参照してください。

すべてを好きな場所の 1 つのフォルダにまとめるには、環境変数 `DAGU_HOME` を設定します。一部だけを移すには、`DAGU_DAGS_DIR`、`DAGU_LOG_DIR`、`DAGU_DATA_DIR` を設定します。保存場所の決まり方は [File Locations](/server-admin/configuration#file-locations) (英語) を参照してください。

## インストールの確認 {#verifying-the-install}

```bash
dagu version
```

```text
2.32.0
```

続いて[クイックスタート](/ja/getting-started/quickstart)で最初のワークフローを実行します。Dagu を削除する手順は[アンインストール](/getting-started/installation/uninstall) (英語) を参照してください。
