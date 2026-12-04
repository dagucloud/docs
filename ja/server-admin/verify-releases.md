---
description: ダウンロードした Dagu がリリースワークフローでビルドされたファイルかを確認する手順です。アーカイブのチェックサムとビルド来歴、Windows インストーラーの署名、イメージのダイジェスト、npm の来歴を扱います。
---

# リリースの検証 {#verify-releases}

Dagu の各リリースは、プロジェクトの GitHub Actions リリースワークフローでビルドされます。ダウンロードしたファイルをインストールする前に、そのワークフローがビルドしたファイルであることを確認できます。

| ダウンロード | 確認する内容 | コマンド |
| --- | --- | --- |
| リリースアーカイブ (`.tar.gz`、`.zip`) | `checksums.txt` の SHA-256 とビルド来歴 | `sha256sum`、`gh attestation verify` |
| Windows インストーラーと `dagu.exe` | Authenticode 署名 | `Get-AuthenticodeSignature` |
| コンテナイメージ | イメージのダイジェスト | `docker buildx imagetools inspect` |
| npm パッケージ | npm の来歴 (provenance) | `npm audit signatures` |

`dagu upgrade` は SHA-256 チェックサムを自動で検証します。[Self-Upgrade](/server-admin/self-upgrade) (英語) を参照してください。

## リリースアーカイブ {#release-archives}

各リリースでは、各アーカイブの SHA-256 を記載した `checksums.txt` を公開しています。各アーカイブには、`dagucloud/dagu` のリリースワークフローがビルドしたことを示すビルド来歴の構成証明 (build provenance attestation) もあります。

1. アーカイブとチェックサムの一覧をダウンロードします。

   ```bash
   VERSION=2.28.1
   ARCHIVE="dagu_${VERSION}_linux_amd64.tar.gz"
   BASE="https://github.com/dagucloud/dagu/releases/download/v${VERSION}"
   curl -fsSLO "${BASE}/${ARCHIVE}"
   curl -fsSLO "${BASE}/checksums.txt"
   ```

2. チェックサムを確認します。macOS では `sha256sum` の代わりに `shasum -a 256` を使います。

   ```bash
   grep " ${ARCHIVE}\$" checksums.txt | sha256sum --check
   ```

   ```text
   dagu_2.28.1_linux_amd64.tar.gz: OK
   ```

3. GitHub CLI でビルド来歴を確認します。

   ```bash
   gh attestation verify "$ARCHIVE" --repo dagucloud/dagu
   ```

アーカイブ名は `dagu_<version>_<os>_<arch>.tar.gz` の形式です (例: `dagu_2.28.1_darwin_arm64.tar.gz`、`dagu_2.28.1_linux_armv7.tar.gz`)。Windows 向けは `.zip` でも公開しています。

## Windows インストーラー {#windows-installer}

`dagu-windows-amd64-setup.exe` と、Windows 向けアーカイブに含まれる `dagu.exe` には、Descarty株式会社が署名しています。PowerShell で署名を確認します。

```powershell
Get-AuthenticodeSignature .\dagu-windows-amd64-setup.exe |
  Format-List Status, SignerCertificate
```

`Status` が `Valid` であることを確認します。

## コンテナイメージ {#container-images}

イメージは `ghcr.io/dagucloud/dagu` に公開しており、署名は付いていません。ダイジェストがイメージを一意に識別するため、ダイジェストで固定します。

```bash
docker buildx imagetools inspect ghcr.io/dagucloud/dagu:2.28.1
```

```yaml
image: ghcr.io/dagucloud/dagu@sha256:<digest>
```

署名付きのイメージが必要な場合は、[リクエストしてください](https://github.com/dagucloud/dagu/issues)。

プロジェクトでは、毎週、および Dockerfile や Go の依存関係が変わるたびに、Trivy でイメージをスキャンしています。

## npm パッケージ {#npm-packages}

npm パッケージは来歴情報 (provenance) 付きで公開しています。パッケージをインストールしたプロジェクトで、次のコマンドで確認します。

```bash
npm audit signatures
```

## ソフトウェア部品表 {#software-bill-of-materials}

リリースに SBOM は含まれていません。デプロイするバイナリまたはイメージに対して、Syft や Trivy などのスキャナーで生成してください。
