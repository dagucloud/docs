---
description: ダウンロードした Dagu が、リリースワークフローでビルドされたファイルかどうかを確認する手順です。チェックサム、ビルド来歴、インストーラと Dagu Desktop の署名、イメージの構成証明、SBOM、npm の来歴、ライセンス表示を扱います。
---

# リリースの検証 {#verify-releases}

Dagu の各リリースは、プロジェクトの GitHub Actions のリリースワークフローでビルドしています。ダウンロードしたファイルをインストールする前に、そのワークフローがビルドしたものかどうかを確認できます。

| ダウンロード | 確認する内容 | コマンド |
| --- | --- | --- |
| リリースアーカイブ (`.tar.gz`、`.zip`)、`.deb`、`.rpm` | `checksums.txt` の SHA-256 とビルド来歴 | `sha256sum`、`gh attestation verify` |
| apt と dnf のリポジトリ | リポジトリの署名 | 更新のたびに apt と dnf が確認 |
| Windows インストーラと `dagu.exe` | Authenticode 署名 | `Get-AuthenticodeSignature` |
| Dagu Desktop | 公証 (macOS)、Authenticode 署名 (Windows) | `spctl`、`Get-AuthenticodeSignature` |
| コンテナイメージ | ビルド来歴 | `gh attestation verify oci://...` |
| npm パッケージ | npm の来歴 (provenance) | `npm audit signatures` |

ビルド来歴とは、どのワークフローがそのファイルをビルドしたかを示す、署名付きの記録です。`dagu upgrade` は、SHA-256 チェックサムを自動で検証します。[Upgrade From the CLI, UI, or MCP](/server-admin/self-upgrade) (英語) を参照してください。

## リリースアーカイブ {#release-archives}

各リリースでは、`checksums.txt` を公開しています。各アーカイブと、`dagu` の `.deb`、`.rpm` パッケージの SHA-256 を記載したファイルです。それぞれのファイルには、`dagucloud/dagu` のリリースワークフローがビルドしたことを示すビルド来歴の構成証明 (attestation) もあります。

1. アーカイブとチェックサムの一覧をダウンロードします。

   ```bash
   VERSION=2.32.0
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
   dagu_2.32.0_linux_amd64.tar.gz: OK
   ```

3. GitHub CLI でビルド来歴を確認します。

   ```bash
   gh attestation verify "$ARCHIVE" --repo dagucloud/dagu \
     --signer-workflow dagucloud/dagu/.github/workflows/release.yaml
   ```

   `--signer-workflow` を指定すると、リリースワークフローが作成した構成証明だけを受け入れます。同じリポジトリの別のワークフローが作成したものは受け入れません。

アーカイブ名は `dagu_<version>_<os>_<arch>.tar.gz` の形式です (例: `dagu_2.32.0_darwin_arm64.tar.gz`、`dagu_2.32.0_linux_armv7.tar.gz`)。Windows 向けは `.zip` でも公開しています。パッケージ名は `dagu_<version>_linux_<arch>.deb` と `.rpm` の形式で、`amd64` と `arm64` があります。パッケージも同じ手順で確認できます。

## Linux パッケージ {#linux-packages}

apt と dnf のリポジトリ `https://pkg.dagu.sh` は、次の鍵で署名しています。

```text
Dagu Packages <company@descarty.com>
A798 D663 4599 01B2 5871  6DD0 6549 6D8F 13A4 0F12
```

apt はリポジトリの索引の署名を確認し、dnf は各 `.rpm` の署名も確認します。リリースページにある `dagu` と `dagu-desktop` の `.rpm` も、同じ鍵で署名しています。ダウンロードした `.rpm` を確認するには、鍵をインポートする前に、そのフィンガープリントを上の値と比べます。

```bash
curl -fsSL https://pkg.dagu.sh/gpg.key -o dagu-packages.asc
gpg --show-keys --with-fingerprint dagu-packages.asc
```

フィンガープリントが一致した場合だけ鍵をインポートし、パッケージを確認します。

```bash
sudo rpm --import dagu-packages.asc
rpm -K dagu_2.32.0_linux_amd64.rpm
```

出力の末尾が `digests signatures OK` であれば成功です。

## Windows インストーラ {#windows-installer}

`dagu-windows-amd64-setup.exe` と、Windows 向けアーカイブに含まれる `dagu.exe` には、Descarty株式会社が署名しています。PowerShell で署名を確認します。

```powershell
Get-AuthenticodeSignature .\dagu-windows-amd64-setup.exe |
  Format-List Status, SignerCertificate
```

`Status` が `Valid` であることを確認します。

## Dagu Desktop {#dagu-desktop}

macOS のアプリと DMG は、Apple Developer ID で署名し、Apple の公証を受けています。DMG は Gatekeeper で確認します。

```bash
spctl --assess --type open --context context:primary-signature --verbose=2 \
  dagu-desktop_2.32.0_darwin_universal.dmg
```

`accepted` と `source=Notarized Developer ID` が表示されれば成功です。

Windows のセットアップファイル `dagu-desktop_<version>_windows_<amd64|arm64>-setup.exe` は、Dagu のインストーラと同じように署名しています。上と同じく `Get-AuthenticodeSignature` で確認します。

AppImage と `.deb` 自体には署名がありません。`.deb` は、apt リポジトリからインストールすると apt が確認します。Dagu Desktop は、アプリに組み込まれた鍵で署名を検証できた更新だけをインストールします。

## コンテナイメージ {#container-images}

イメージは `ghcr.io/dagucloud/dagu` に公開しています。`2.32.0`、`2.32.0-alpine`、`2.32.0-dev` のような各バージョンのタグには、レジストリにビルド来歴の構成証明があります。タグが指すイメージは変わることがあります。そのため、タグからダイジェストを 1 回だけ取得し、そのダイジェストを検証して固定します。

```bash
DIGEST=$(docker buildx imagetools inspect ghcr.io/dagucloud/dagu:2.32.0 \
  --format '{{json .Manifest.Digest}}' | tr -d '"')
gh attestation verify "oci://ghcr.io/dagucloud/dagu@${DIGEST}" --repo dagucloud/dagu \
  --signer-workflow dagucloud/dagu/.github/workflows/docker.yaml
echo "$DIGEST"
```

```yaml
image: ghcr.io/dagucloud/dagu@sha256:<digest>
```

各タグの `linux/amd64` のイメージには、SPDX 形式の SBOM の構成証明もあります。

プロジェクトでは、毎週、および Dockerfile や Go の依存関係が変わるたびに、Trivy でイメージをスキャンしています。

## npm パッケージ {#npm-packages}

npm パッケージは、来歴情報 (provenance) 付きで公開しています。パッケージをインストールしたプロジェクトで、次のコマンドを実行して確認します。

```bash
npm audit signatures
```

## ソフトウェア部品表 (SBOM) {#software-bill-of-materials}

リリースページには、各リリースアーカイブの SPDX 形式の SBOM があります。ファイル名は `<archive>.spdx.json` です (例: `dagu_2.32.0_linux_amd64.tar.gz.spdx.json`)。コンテナイメージの SBOM は、[コンテナイメージ](#container-images)で説明した構成証明にあります。

## 第三者のライセンス表示 {#third-party-notices}

各配布物には、`dagu` に含まれるコードのライセンスと著作権表示をまとめた `THIRD-PARTY-NOTICES.txt` が入っています。

| 配布物 | 場所 |
| --- | --- |
| リリースアーカイブ | アーカイブの中の `dagu` と同じ場所 |
| `.deb`、`.rpm` | `/usr/lib/dagu/THIRD-PARTY-NOTICES.txt` |
| コンテナイメージ | `/usr/share/doc/dagu/THIRD-PARTY-NOTICES.txt` |
| Homebrew | `$(brew --prefix dagu)/THIRD-PARTY-NOTICES.txt` |
| npm | プラットフォーム別パッケージのルート |
| Dagu Desktop (macOS、Linux) | **Settings > Maintenance > Third-party notices**。アプリ自体の依存関係も含む |
