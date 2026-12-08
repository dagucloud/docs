---
description: 自分の Windows PC には Dagu Desktop で、サーバーにはグラフィカルインストーラ、PowerShell または CMD のスクリプトインストーラ、Scoop、リリースアーカイブで Dagu をインストールし、Windows サービスとして実行します。
---

# Windows へのインストール {#install-on-windows}

作業に使う PC には [Dagu Desktop](/getting-started/installation/desktop#windows) (英語) をインストールします。[最新リリース](https://github.com/dagucloud/dagu/releases/latest)から `dagu-desktop_<version>_windows_amd64-setup.exe` を、arm64 の PC では `dagu-desktop_<version>_windows_arm64-setup.exe` を実行します。管理者権限は不要です。サインインしている間 Dagu をバックグラウンドで動かし、Web UI をサインイン済みの状態で専用のウィンドウに表示します。

サーバーで使う場合や、誰もサインインしていないときも Dagu を動かす場合は、画面の操作でセットアップするにはグラフィカルインストーラを、スクリプトで自動化するには PowerShell インストーラを使います。どちらも、Windows の起動時に開始する Windows サービスとして Dagu を登録できます。

## 要件 {#requirements}

- x64 の Windows。リリースアーカイブは arm64 と 386 にも対応しています。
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

## インストーラ (推奨) {#installer-recommended}

グラフィカルインストーラでは、次の 2 点を指定します。

1. **How should Dagu run?** *As a Windows service* (推奨) を選ぶと、Windows の起動時に Dagu が開始し、ブラウザでいつでも Web UI を開けます。*Command-line tool only* を選ぶと、`dagu.exe` だけがインストールされ、起動は利用者が行います。同じページのチェックボックスで、Dagu をシステムの `PATH` に追加します。
2. **Network ports** (サービスの場合のみ)。Web UI のポートの既定値は 8080、コーディネーターのポートの既定値は 50055 です。他のプログラムが使用中のポートは受け付けません。

最後のページから Web UI を開けます。管理者アカウントは初回アクセス時に作成します。サービスは、ワークフロー、履歴、ログを `C:\ProgramData\Dagu` に保存します。スタートメニューには **Open Dagu** ショートカットが追加されます。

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
