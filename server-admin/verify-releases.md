---
description: Check that a Dagu download is the file the release workflow built. Checksums and build provenance for archives, the signature of the Windows installer, image digests, and npm provenance.
---

# Verify Releases

Each Dagu release is built by the project's GitHub Actions release workflow. Before you install a download, you can check that it is the file that workflow built.

| Download | What to check | Command |
| --- | --- | --- |
| Release archive (`.tar.gz`, `.zip`) | SHA-256 in `checksums.txt`, and build provenance | `sha256sum`, `gh attestation verify` |
| Windows installer and `dagu.exe` | Authenticode signature | `Get-AuthenticodeSignature` |
| Container image | Image digest | `docker buildx imagetools inspect` |
| npm package | npm provenance | `npm audit signatures` |

`dagu upgrade` checks the SHA-256 checksum by itself. See [Self-Upgrade](/server-admin/self-upgrade).

## Release Archives

Every release publishes `checksums.txt` with the SHA-256 of each archive. Each archive also has a build provenance attestation, which shows that the release workflow in `dagucloud/dagu` built it.

1. Download the archive and the checksum list:

   ```bash
   VERSION=2.28.1
   ARCHIVE="dagu_${VERSION}_linux_amd64.tar.gz"
   BASE="https://github.com/dagucloud/dagu/releases/download/v${VERSION}"
   curl -fsSLO "${BASE}/${ARCHIVE}"
   curl -fsSLO "${BASE}/checksums.txt"
   ```

2. Check the checksum. On macOS, use `shasum -a 256` in place of `sha256sum`.

   ```bash
   grep " ${ARCHIVE}\$" checksums.txt | sha256sum --check
   ```

   ```text
   dagu_2.28.1_linux_amd64.tar.gz: OK
   ```

3. Check the provenance with the GitHub CLI:

   ```bash
   gh attestation verify "$ARCHIVE" --repo dagucloud/dagu
   ```

Archive names follow `dagu_<version>_<os>_<arch>.tar.gz`, such as `dagu_2.28.1_darwin_arm64.tar.gz` or `dagu_2.28.1_linux_armv7.tar.gz`. Windows builds are also published as `.zip`.

## Windows Installer

`dagu-windows-amd64-setup.exe` is signed by Descarty株式会社, and so is the `dagu.exe` inside the Windows archives. Check the signature in PowerShell:

```powershell
Get-AuthenticodeSignature .\dagu-windows-amd64-setup.exe |
  Format-List Status, SignerCertificate
```

`Status` must be `Valid`.

## Container Images

Images are published to `ghcr.io/dagucloud/dagu` and are not signed. The digest identifies the exact image, so pin it:

```bash
docker buildx imagetools inspect ghcr.io/dagucloud/dagu:2.28.1
```

```yaml
image: ghcr.io/dagucloud/dagu@sha256:<digest>
```

Need signed images? [Request them](https://github.com/dagucloud/dagu/issues).

The project scans its images with Trivy every week, and on each change to a Dockerfile or to the Go dependencies.

## npm Packages

The npm packages are published with provenance. In a project that installs them, check with:

```bash
npm audit signatures
```

## Software Bill of Materials

Releases do not include an SBOM. Generate one with a scanner such as Syft or Trivy, run against the binary or image you deploy.
