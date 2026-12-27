---
description: Windows にグラフィカルインストーラ、PowerShell または CMD のスクリプトインストーラ、Scoop、リリースアーカイブ、Dagu Desktop (ベータ) で Dagu をインストールし、Windows サービスとして実行します。
---

# Windows へのインストール {#install-on-windows}

画面の操作でセットアップするならグラフィカルインストーラを、スクリプトで自動化するなら PowerShell インストーラを使います。どちらも、Dagu を Windows の起動時に始まる Windows サービスとして登録できます。管理者権限なしで、自分のユーザーだけで使う場合は、[デスクトップアプリ](#desktop-app) (ベータ) をインストールします。

## 要件 {#requirements}

- x64 の Windows。デスクトップアプリは arm64 に、リリースアーカイブは arm64 と 386 にも対応しています。
- Windows サービスとして登録する場合は管理者権限。インストーラは必要なときに権限の昇格を求めます。

## インストール {#install}

**グラフィカルインストーラ (推奨):** [dagu-windows-amd64-setup.exe](https://github.com/dagucloud/dagu/releases/latest/download/dagu-windows-amd64-setup.exe) をダウンロードして実行します。質問の内容は[グラフィカルインストーラ](#installer-recommended)で説明します。

**スクリプトまたはパッケージマネージャ:**

::: code-group

```powershell [PowerShell]
irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1 | iex
```

```cmd [CMD]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.cmd -o installer.cmd && .\installer.cmd && del installer.cmd
```

```powershell [Scoop]
scoop bucket add dagu https://github.com/dagucloud/scoop-bucket
scoop install dagu
```

:::

Scoop と [GitHub Releases](https://github.com/dagucloud/dagu/releases) のリリースアーカイブでは、`dagu.exe` だけがインストールされます。Scoop でインストールした場合は `scoop update dagu` で更新します。

**デスクトップアプリ (ベータ):** [x64](https://dagu.sh/api/desktop-download/windows-x64) または [arm64](https://dagu.sh/api/desktop-download/windows-arm64) のセットアップをダウンロードして実行します。詳細は[デスクトップアプリ (ベータ)](#desktop-app)を参照してください。

## グラフィカルインストーラ {#installer-recommended}

グラフィカルインストーラは、次の 2 点を質問します。

1. **How should Dagu run?** *As a Windows service* (推奨) を選ぶと、Dagu が Windows の起動時に始まり、いつでもブラウザで UI を開けます。*Command-line tool only* を選ぶと、`dagu.exe` だけがインストールされます。この場合、Dagu は自分で起動します。同じページのチェックボックスで、Dagu をシステムの `PATH` に追加できます。
2. **Network ports** (サービスの場合のみ)。UI のポートの既定値は 8080、ワーカーが接続するコーディネーターのポートの既定値は 50055 です。ほかのプログラムが使っているポートは指定できません。

最後のページから UI を開けます。管理者アカウントは初回アクセス時に作成します。サービスは、ワークフロー、履歴、ログを `C:\ProgramData\Dagu` に保存します。スタートメニューには **Open Dagu** ショートカットが追加されます。

無人でインストールするには、サイレントモードで実行します。

```powershell
.\dagu-windows-amd64-setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /TASKS=service,path /PORT=8080 /COORDINATORPORT=50055
```

コマンドラインツールだけをインストールするには、`/TASKS=manual,path` を指定します。`PATH` を変更しない場合は、`path` を外します。

## PowerShell と CMD のインストーラ {#powershell}

PowerShell インストーラは、macOS と Linux のスクリプトと同じ対話形式のセットアップを行い、管理者アカウントも作成します。

| 構成 | バイナリ | ワークフローと設定 | 実行履歴とログ |
| --- | --- | --- | --- |
| Windows サービス | `C:\Program Files\Dagu` | `C:\ProgramData\Dagu` | `C:\ProgramData\Dagu` |
| サービスなし | `%LOCALAPPDATA%\Programs\dagu` | `%USERPROFILE%\.config\dagu` | `%LOCALAPPDATA%\dagu` |

フラグを渡すには、インストーラをスクリプトブロックとして作成してから実行します。

```powershell
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Service yes -AdminUsername admin -AdminPassword "change-me-now" -NoPrompt
```

CMD 用の `installer.cmd` は同じスクリプトをダウンロードして実行し、同じパラメータを受け付けます (例: `.\installer.cmd -Version v2.32.0`)。すべてのパラメータは[インストーラのフラグ](/ja/getting-started/installation/#installer-flags)に記載しています。

## デスクトップアプリ (ベータ) {#desktop-app}

Dagu Desktop は、ログオンからログアウトまで、Dagu をバックグラウンドで動かすアプリです。専用のウィンドウとトレイアイコンがあります。自分のユーザーだけにインストールされ、管理者権限は必要ありません。

1. [x64](https://dagu.sh/api/desktop-download/windows-x64) または [arm64](https://dagu.sh/api/desktop-download/windows-arm64) のセットアップをダウンロードして実行します。
2. ターミナルで `dagu` を使う場合は、`dagu` を `PATH` に追加するチェックボックスをオンのままにします。
3. Dagu Desktop を開きます。アプリが Dagu を起動し、サインイン済みの UI を開きます。

アプリは自動で更新されます。初回起動、設定、更新については、[Dagu Desktop](/getting-started/installation/desktop) (英語) を参照してください。

## 確認 {#verify}

```powershell
dagu version
```

```text
2.32.0
```

サービスを登録した場合は、`Get-Service Dagu` で状態を確認し、<http://127.0.0.1:8080> を開きます。

## 次のステップ {#next-step}

[クイックスタート](/ja/getting-started/quickstart)で最初のワークフローを実行します。サービスの管理とアップグレードは [Windows サービス](/ja/server-admin/deployment/windows)を参照してください。Dagu を削除する手順は[アンインストール](/getting-started/installation/uninstall) (英語) を参照してください。
