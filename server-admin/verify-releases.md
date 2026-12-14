---
description: Check that a Dagu download is the file the release workflow built. Checksums and build provenance for archives and packages, signatures of the installers and Dagu Desktop, image attestations, SBOMs, npm provenance, and third-party notices.
---

# Verify Releases

Each Dagu release is built by the project's GitHub Actions release workflow. Before you install a download, you can check that it is the file that workflow built.

| Download | What to check | Command |
| --- | --- | --- |
| Release archive (`.tar.gz`, `.zip`), `.deb`, `.rpm` | SHA-256 in `checksums.txt`, and build provenance | `sha256sum`, `gh attestation verify` |
| apt and dnf repository | Repository signature | apt and dnf check it on each update |
| Windows installer and `dagu.exe` | Authenticode signature | `Get-AuthenticodeSignature` |
| Dagu Desktop | Notarization (macOS), Authenticode signature (Windows) | `spctl`, `Get-AuthenticodeSignature` |
| Container image | Build provenance | `gh attestation verify oci://...` |
| npm package | npm provenance | `npm audit signatures` |

`dagu upgrade` checks the SHA-256 checksum by itself. See [Self-Upgrade](/server-admin/self-upgrade).

## Release Archives

Every release publishes `checksums.txt` with the SHA-256 of each archive and of the `dagu` `.deb` and `.rpm` packages. Each of them also has a build provenance attestation, which shows that the release workflow in `dagucloud/dagu` built it.

1. Download the archive and the checksum list:

   ```bash
   VERSION=2.29.1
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
   dagu_2.29.1_linux_amd64.tar.gz: OK
   ```

3. Check the provenance with the GitHub CLI:

   ```bash
   gh attestation verify "$ARCHIVE" --repo dagucloud/dagu \
     --signer-workflow dagucloud/dagu/.github/workflows/release.yaml
   ```

   `--signer-workflow` accepts only an attestation that the release workflow made, not one from another workflow of the repository.

Archive names follow `dagu_<version>_<os>_<arch>.tar.gz`, such as `dagu_2.29.1_darwin_arm64.tar.gz` or `dagu_2.29.1_linux_armv7.tar.gz`. Windows builds are also published as `.zip`. The packages follow `dagu_<version>_linux_<arch>.deb` and `.rpm`, for `amd64` and `arm64`; check them the same way.

## Linux Packages

The apt and dnf repository at `https://pkg.dagu.sh` is signed with this key:

```text
Dagu Packages <company@descarty.com>
A798 D663 4599 01B2 5871  6DD0 6549 6D8F 13A4 0F12
```

apt checks the signature of the repository index, and dnf also checks the signature of each `.rpm`. The `dagu` and `dagu-desktop` `.rpm` files on the release page are signed with the same key. To check one you downloaded, compare the key's fingerprint with the one above before you import it:

```bash
curl -fsSL https://pkg.dagu.sh/gpg.key -o dagu-packages.asc
gpg --show-keys --with-fingerprint dagu-packages.asc
```

Import the key only when the fingerprint matches, then check the package:

```bash
sudo rpm --import dagu-packages.asc
rpm -K dagu_2.29.1_linux_amd64.rpm
```

The output ends with `digests signatures OK`.

## Windows Installer

`dagu-windows-amd64-setup.exe` is signed by Descarty株式会社, and so is the `dagu.exe` inside the Windows archives. Check the signature in PowerShell:

```powershell
Get-AuthenticodeSignature .\dagu-windows-amd64-setup.exe |
  Format-List Status, SignerCertificate
```

`Status` must be `Valid`.

## Dagu Desktop

The macOS app and its DMG are signed with an Apple Developer ID and notarized. Check the DMG with Gatekeeper:

```bash
spctl --assess --type open --context context:primary-signature --verbose=2 \
  dagu-desktop_2.29.1_darwin_universal.dmg
```

The output says `accepted` and `source=Notarized Developer ID`.

The Windows setup files, `dagu-desktop_<version>_windows_<amd64|arm64>-setup.exe`, are signed like the Dagu installer. Check them with `Get-AuthenticodeSignature` as shown above.

The AppImage and the `.deb` carry no signature of their own; install the `.deb` from the apt repository to have apt check it. Dagu Desktop installs an update only when its signature verifies with the key built into the app.

## Container Images

Images are published to `ghcr.io/dagucloud/dagu`. From v2.29.1, each version tag, such as `2.29.1`, `2.29.1-alpine`, and `2.29.1-dev`, has a build provenance attestation in the registry. A tag can move, so resolve its digest once, then verify and pin that digest:

```bash
DIGEST=$(docker buildx imagetools inspect ghcr.io/dagucloud/dagu:2.29.1 \
  --format '{{json .Manifest.Digest}}' | tr -d '"')
gh attestation verify "oci://ghcr.io/dagucloud/dagu@${DIGEST}" --repo dagucloud/dagu \
  --signer-workflow dagucloud/dagu/.github/workflows/docker.yaml
echo "$DIGEST"
```

```yaml
image: ghcr.io/dagucloud/dagu@sha256:<digest>
```

The `linux/amd64` image of each tag also has an SPDX SBOM attestation.

The project scans its images with Trivy every week, and on each change to a Dockerfile or to the Go dependencies.

## npm Packages

The npm packages are published with provenance. In a project that installs them, check with:

```bash
npm audit signatures
```

## Software Bill of Materials

From v2.29.1, each release archive has an SPDX SBOM on the release page, named `<archive>.spdx.json`, such as `dagu_2.29.1_linux_amd64.tar.gz.spdx.json`. For container images, see the SBOM attestation in [Container Images](#container-images).

## Third-Party Notices

Each distribution carries `THIRD-PARTY-NOTICES.txt`, the licenses and notices of the code that `dagu` includes:

| Distribution | Location |
| --- | --- |
| Release archive | Beside `dagu` in the archive |
| `.deb`, `.rpm` | `/usr/lib/dagu/THIRD-PARTY-NOTICES.txt` |
| Container images | `/usr/share/doc/dagu/THIRD-PARTY-NOTICES.txt` |
| Homebrew | The formula's prefix, `$(brew --prefix dagu)/THIRD-PARTY-NOTICES.txt` |
| npm | The root of the platform package |
| Dagu Desktop (macOS, Linux) | **Settings > Maintenance > Third-party notices**. It also covers the app's own dependencies. |
