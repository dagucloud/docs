---
description: コンピューターの起動時に開始し、障害時に再起動する Windows サービスとして Dagu を動かす手順と、サービスからアクセスできる範囲です。
---

# Windows サービス {#windows-service}

Dagu を Windows サービスとして動かし、コンピューターの起動時に開始して障害時に再起動させます。Windows のインストーラーがサービスを登録します。サービスの実体は、`dagu start-all` をラップするバージョン固定の [WinSW](https://github.com/winsw/winsw) ラッパーです。

## 前提条件 {#prerequisites}

- 管理者権限のある Windows アカウント。

## サービスのインストール {#install-the-service}

[グラフィカルインストーラー](/ja/getting-started/installation/windows#installer-recommended)を実行して **As a Windows service (recommended)** を選択します。または、管理者として PowerShell で次のコマンドを実行します。

```powershell
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Service yes -AdminUsername admin -AdminPassword "change-me-now"
```

- `-AdminUsername` と `-AdminPassword` を指定しない場合は、`http://127.0.0.1:8080/setup` で最初の管理者アカウントを作成します。
- `-Port <port>` で別のポートを使います。その他のパラメーターは[インストーラーのフラグ](/ja/getting-started/installation/#installer-flags)を参照してください。

## 確認 {#verify}

```powershell
Get-Service Dagu
Invoke-RestMethod http://127.0.0.1:8080/api/v1/health
```

`Get-Service` に `Running` と表示され、ヘルスチェックが `status : healthy` を返せば成功です。`http://127.0.0.1:8080` を開いてサインインします。

## 各ファイルの場所 {#where-things-are}

| パス | 内容 |
| --- | --- |
| `C:\Program Files\Dagu\dagu.exe` | Dagu のバイナリ |
| `C:\Program Files\Dagu\dagu-service.xml` | サービスの定義。`DAGU_HOME`、`DAGU_HOST`、`DAGU_PORT`、`DAGU_COORDINATOR_PORT` を設定します。 |
| `C:\ProgramData\Dagu\` | `DAGU_HOME`。`dags\` のワークフロー、`config.yaml`、実行データ |
| `C:\ProgramData\Dagu\logs\` | 実行ログとサービスラッパーのログ |
| `C:\ProgramData\Dagu\data\run-binaries\` | 実行が使う `dagu.exe` のコピー。実行中でもアップグレードで `dagu.exe` を置き換えられます。 |

サービスはこれらのワークフローを LocalSystem として実行します。インストーラーが `C:\ProgramData\Dagu` を作成した場合、変更できるのは SYSTEM と Administrators だけで、ほかのユーザーは読み取りのみです。ワークフローは Web UI で編集するか、管理者として実行したエディターで編集します。

環境変数は `config.yaml` より優先されます。アドレスやポートを変えるには、`dagu-service.xml` を編集してサービスを再起動します。

## サービスの管理 {#manage-the-service}

管理者として PowerShell で実行します。

```powershell
Restart-Service Dagu    # Apply changes to config.yaml or dagu-service.xml
Stop-Service Dagu
Start-Service Dagu
```

サービスを再起動しても、アップグレード後の再起動を含め、進行中の実行は続きます。

## サービスからアクセスできる範囲 {#what-the-service-can-reach}

サービスは、サインインしているユーザーではなく、セッション 0 の LocalSystem アカウントとして動きます。

- **ツールとサインイン情報:** コマンドから見えるのは、マシンの `PATH` と LocalSystem のプロファイルです。自分のユーザーだけにインストールしたツールと、それが保持するサインイン情報 (コーディングエージェント CLI のログインなど) は使えません。ツールはすべてのユーザー向けにインストールするか絶対パスで呼び出し、認証情報は[シークレット](/writing-workflows/secrets)として渡します。
- **デスクトップ:** セッション 0 にはデスクトップがないため、[computer ステップ](/step-types/computer#setting-up-a-desktop-host)は失敗します。computer ステップには、ユーザーのサインイン済みセッションで Dagu を動かします。たとえば、タスクスケジューラで **ユーザーがログオンしているときのみ実行する** (**Run only when user is logged on**) を指定します。

## アンインストール {#uninstall}

```powershell
$daguInstaller = [scriptblock]::Create(
  (irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1)
)
& $daguInstaller -Uninstall
```

バイナリ、サービス、`PATH` のエントリを削除し、`C:\ProgramData\Dagu` は残します。このディレクトリも削除するには `-PurgeData` を追加します。グラフィカルインストーラーを使った場合は、代わりに **設定 > アプリ** (**Settings > Apps**) からアンインストールします。[Uninstall](/getting-started/installation/uninstall) (英語) を参照してください。
