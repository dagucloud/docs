---
description: macOS、Linux、Windows、Docker、Kubernetes、GitHub Actions、npm、ソースビルド、Dagu Desktop (ベータ) から Dagu のインストール方法を選び、ファイルの保存場所を確認します。
---

# インストール {#installation}

Dagu は Web UI を内蔵した単一のバイナリです。動かす環境に合わせて方法を選んでください。どの方法でも、同じ `dagu` コマンドがインストールされます。Dagu Desktop はこれをアプリにまとめたもので、`PATH` には[コマンドラインツール](/getting-started/installation/desktop#command-line-tool) (英語) の設定でのみ追加します。表の「常駐」は Dagu をバックグラウンドで動かす仕組み、「最初の管理者」は最初の管理者アカウントを作成するタイミングです。

| 方法 | 常駐 | 最初の管理者 | ガイド |
| --- | --- | --- | --- |
| Dagu Desktop (ベータ、macOS、Windows、Linux) | ユーザーごとのサービス。メニューバーまたはトレイにアイコン | アプリが作成 | [Dagu Desktop](/getting-started/installation/desktop) (英語) |
| スクリプトインストーラ (macOS、Linux) | LaunchAgent、systemd | インストーラで作成 | [macOS](/getting-started/installation/macos) (英語)、[Linux](/ja/getting-started/installation/linux) |
| Homebrew (macOS、Linux) | `brew services` | 初回アクセス時 | [macOS](/getting-started/installation/macos#homebrew) (英語) |
| グラフィカルインストーラ (Windows) | Windows サービス | 初回アクセス時 | [Windows](/ja/getting-started/installation/windows) |
| PowerShell / CMD インストーラ (Windows) | Windows サービス | インストーラで作成 | [Windows](/ja/getting-started/installation/windows#powershell) |
| npm (macOS、Linux、Windows) | なし | 初回アクセス時 | [npm](/getting-started/installation/npm) (英語) |
| Docker | コンテナ | 初回アクセス時 | [Docker](/ja/getting-started/installation/docker) |
| Helm チャート (Kubernetes) | Deployment | 初回アクセス時 | [Kubernetes](/getting-started/installation/kubernetes) (英語) |
| setup-dagu アクション (GitHub Actions) | なし | 不要 | [GitHub Actions](/getting-started/installation/github-actions) (英語) |
| ソースからビルド (Go) | なし | 初回アクセス時 | [Build from Source](/getting-started/installation/source) (英語) |

**迷った場合:** ノート PC では Dagu Desktop (ベータ)、または Homebrew (macOS)、スクリプトインストーラ (Linux)、グラフィカルインストーラ (Windows) を使います。共有サーバーでは、バックグラウンドサービスを登録するスクリプトインストーラ、Docker、Helm を使います。

## スクリプトインストーラの動作 {#what-the-script-installers-do}

`installer.sh` (macOS、Linux)、`installer.ps1`、`installer.cmd` (Windows) は、対話形式でセットアップを進めます。

1. OS とアーキテクチャに合ったリリースをダウンロードし、チェックサムを検証して `dagu` をインストールします。
2. インストール先を `PATH` に追加します。
3. Dagu をバックグラウンドサービスとして登録します。Linux では systemd、macOS では LaunchAgent、Windows では Windows サービスです。
4. 最初の管理者アカウントを作成し、一度サインインして確認した後、サービスのファイルからパスワードを削除します。
5. 検出した AI コーディングツールに [Dagu AI スキル](/ai/skills)をインストールします。

Windows のグラフィカルインストーラは、バイナリのインストール、`PATH` への追加、サービスの登録を行います。Homebrew、npm、Scoop、Docker、Helm、手動ダウンロードでは、バイナリまたはイメージだけがインストールされます。管理者アカウントは、Web UI への初回アクセス時に作成します。

### インストーラのフラグ {#installer-flags}

フラグを指定すると、セットアップの質問に前もって答えられます。`--no-prompt` を指定した場合、または端末が接続されていない場合、インストーラは何も質問しません。この場合、`--service yes` を指定しない限り、サービスは登録されません。

| `installer.sh` | `installer.ps1` / `installer.cmd` | 用途 |
| --- | --- | --- |
| `--version <tag>` | `-Version <tag>` | 最新版ではなく、`v2.28.1` などのリリースをインストールする |
| `--install-dir <path>` | `-InstallDir <path>` | インストール先。`--prefix` も同じ意味 |
| `--service yes\|no` | `-Service yes\|no` | バックグラウンドサービスとして実行する |
| `--service-scope user\|system` | | Linux のみ。ユーザー単位またはシステム全体の systemd ユニット |
| `--host <host>` | `-HostAddress <host>` | Web UI のアドレス。既定値は `127.0.0.1` |
| `--port <port>` | `-Port <port>` | Web UI のポート。既定値は `8080` |
| | `-CoordinatorPort <port>` | コーディネーターのポート。既定値は `50055` |
| `--admin-username <name>` | `-AdminUsername <name>` | 最初の管理者アカウントの名前 |
| `--admin-password <pass>` | `-AdminPassword <pass>` | 最初の管理者のパスワード。8 文字以上 |
| `--open-browser yes\|no` | `-OpenBrowser yes\|no` | セットアップの完了時に Web UI を開く |
| `--working-dir <path>` | | 一時ファイルの置き場所。`/tmp` が小さい、または読み取り専用の場合に指定する |
| `--no-prompt` | `-NoPrompt` | 何も質問しない |
| `--dry-run` | `-DryRun` | 何も変更せず、実行内容を表示する |
| `--verbose` | `-VerboseMode` | コマンドの出力を表示する |
| `--uninstall` | `-Uninstall` | Dagu を削除する。[アンインストール](/getting-started/installation/uninstall) (英語) を参照 |

## ファイルの保存場所 {#where-dagu-keeps-things}

`DAGU_HOME` を設定しない場合、Dagu は設定とデータを OS 標準のユーザーディレクトリに分けて保存します。

| 内容 | Linux | macOS | Windows |
| --- | --- | --- | --- |
| ワークフロー (`dags/`)、`config.yaml`、`base.yaml` | `~/.config/dagu/` | `~/.config/dagu/` | `%USERPROFILE%\.config\dagu\` |
| 実行履歴 (`data/`) とログ (`logs/`) | `~/.local/share/dagu/` | `~/Library/Application Support/dagu/` | `%LOCALAPPDATA%\dagu\` |

環境変数 `XDG_DATA_HOME` を設定している場合、実行履歴とログはその下の `dagu/` に保存されます。

インストーラで登録したバックグラウンドサービスは、すべてを 1 つのディレクトリに保存します。ワークフローは `dags/` に置きます。

| インストール形態 | ディレクトリ |
| --- | --- |
| macOS の LaunchAgent、Linux のユーザーサービス | `~/.dagu` |
| Linux のシステムサービス | `/var/lib/dagu` |
| Windows サービス | `C:\ProgramData\Dagu` |
| Docker イメージ | コンテナ内の `/var/lib/dagu` |

`~/.dagu` が存在すると、`dagu` コマンドもこのディレクトリを使います。実際に使われているパスは `dagu config` で確認できます。

すべてを別の場所に移すには `DAGU_HOME` を設定します。一部だけを移すには `DAGU_DAGS_DIR`、`DAGU_LOG_DIR`、`DAGU_DATA_DIR` を設定します。ディレクトリ構成の詳細は[設定](/server-admin/configuration#dagu-home) (英語) を参照してください。

## インストールの確認 {#verifying-the-install}

```bash
dagu version
```

```text
2.28.1
```

続いて[クイックスタート](/ja/getting-started/quickstart)で最初のワークフローを実行します。

## アンインストール {#uninstalling}

スクリプトインストーラの `--uninstall` (`-Uninstall`) で削除できます。Windows のグラフィカルインストーラでインストールした場合は、**設定 > アプリ** から削除します。詳細は[アンインストール](/getting-started/installation/uninstall) (英語) を参照してください。
