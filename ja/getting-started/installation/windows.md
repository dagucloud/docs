---
description: Windows にグラフィカルインストーラ、PowerShell または CMD のスクリプトインストーラ、Scoop、リリースアーカイブ、Dagu Desktop (ベータ) で Dagu をインストールし、Windows サービスとして実行します。
---

# Windows へのインストール {#install-on-windows}

画面の操作でセットアップするにはグラフィカルインストーラを、スクリプトで自動化するには PowerShell インストーラを使います。どちらも、Windows の起動時に開始する Windows サービスとして Dagu を登録できます。管理者権限なしで、自分のユーザーだけで Dagu を動かすには、[デスクトップアプリ](#desktop-app) (ベータ) をインストールします。

## 要件 {#requirements}

- x64 の Windows。デスクトップアプリは arm64 に、リリースアーカイブは arm64 と 386 にも対応しています。
- Windows サービスとして登録する場合は管理者権限。インストーラは必要なときに権限の昇格を求めます。

## インストール {#install}

**グラフィカルインストーラ:** [dagu-windows-amd64-setup.exe](https://github.com/dagucloud/dagu/releases/latest/download/dagu-windows-amd64-setup.exe) をダウンロードして実行します。画面の内容は[次の節](#installer-recommended)で説明します。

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

**デスクトップアプリ (ベータ):** [x64](https://dagu.sh/api/desktop-download/windows-x64) または [arm64](https://dagu.sh/api/desktop-download/windows-arm64) のセットアップをダウンロードして実行します。詳しくは[デスクトップアプリ (ベータ)](#desktop-app)で説明します。

## インストーラ (推奨) {#installer-recommended}

グラフィカルインストーラでは、次の 2 点を指定します。

1. **How should Dagu run?** *As a Windows service* (推奨) を選ぶと、Windows の起動時に Dagu が開始し、ブラウザでいつでも UI を開けます。*Command-line tool only* を選ぶと、`dagu.exe` だけがインストールされ、起動は利用者が行います。同じページのチェックボックスで、Dagu をシステムの `PATH` に追加します。
2. **Network ports** (サービスの場合のみ)。UI のポートの既定値は 8080、コーディネーターのポートの既定値は 50055 です。他のプログラムが使用中のポートは受け付けません。

最後のページから UI を開けます。管理者アカウントは初回アクセス時に作成します。サービスは、ワークフロー、履歴、ログを `C:\ProgramData\Dagu` に保存します。スタートメニューには **Open Dagu** ショートカットが追加されます。

無人でインストールするには、サイレントモードで実行します。

```powershell
.\dagu-windows-amd64-setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /TASKS=service,path /PORT=8080 /COORDINATORPORT=50055
```

コマンドラインツールだけをインストールするには `/TASKS=manual,path` を指定します。`PATH` を変更しない場合は `path` を外します。

## PowerShell {#powershell}

PowerShell インストーラは、macOS と Linux のスクリプトと同じ対話形式のセットアップを行い、管理者アカウントも作成します。

| 構成 | バイナリ | データ |
| --- | --- | --- |
| Windows サービス | `C:\Program Files\Dagu` | `C:\ProgramData\Dagu` |
| サービスなし | `%LOCALAPPDATA%\Programs\dagu` | `%LOCALAPPDATA%\Dagu` |

フラグを渡すには、インストーラをスクリプトブロックとして作成してから実行します。

```powershell
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Service yes -AdminUsername admin -AdminPassword "change-me-now" -NoPrompt
```

CMD ランチャーは同じスクリプトをダウンロードし、同じパラメータを受け付けます (例: `.\installer.cmd -Version v2.28.1`)。すべてのパラメータは[インストーラのフラグ](/ja/getting-started/installation/#installer-flags)に記載しています。

## デスクトップアプリ (ベータ) {#desktop-app}

Dagu Desktop は、ログオンからログアウトまで Dagu をバックグラウンドで動かし、専用のウィンドウとトレイアイコンを備えたアプリです。自分のユーザーだけにインストールされ、管理者権限は不要です。

1. [x64](https://dagu.sh/api/desktop-download/windows-x64) または [arm64](https://dagu.sh/api/desktop-download/windows-arm64) のセットアップをダウンロードして実行します。
2. ターミナルで `dagu` を使う場合は、`dagu` を `PATH` に追加するチェックボックスをオンのままにします。
3. Dagu Desktop を開きます。アプリが Dagu を起動し、サインイン済みの UI を開きます。

更新はアプリ自身が行います。初回起動や設定については、[Dagu Desktop](/getting-started/installation/desktop) (英語) を参照してください。

## 確認 {#verify}

```powershell
dagu version
```

```text
2.28.1
```

サービスを登録した場合は、`Get-Service Dagu` で状態を確認し、<http://127.0.0.1:8080> を開きます。

## 次のステップ {#next-step}

[クイックスタート](/ja/getting-started/quickstart)で最初のワークフローを実行します。サービスの管理とアップグレードは [Windows サービス](/ja/server-admin/deployment/windows)を参照してください。削除する場合は、**設定 > アプリ** から、または[アンインストール](/getting-started/installation/uninstall) (英語) の手順で行います。
