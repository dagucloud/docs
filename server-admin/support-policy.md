---
description: Which Dagu versions receive fixes, where to ask for help on each plan, what to put in a bug report, and how to report a vulnerability privately.
---

# Support Policy

Fixes, security fixes included, go into the latest stable release series and the `main` branch. To get a fix, upgrade to the latest stable release.

## Supported Versions

| Version | Receives fixes |
| --- | --- |
| Latest stable release series | Yes |
| `main` | Yes |
| Older releases | No |

If you report a problem on an older release, you may be asked to confirm it on the latest stable release first. [Upgrades](/server-admin/upgrades) describes how to move to it.

Need a long-term support (LTS) release? [Request it](https://github.com/dagucloud/dagu/issues).

## Where to Get Help

| Plan | Channel | Response |
| --- | --- | --- |
| Community, Team, and Pro | [GitHub Issues](https://github.com/dagucloud/dagu/issues) and [Discord](https://discord.gg/gpahPUjGRk) | Answered by maintainers and the community |
| Enterprise | As set out in the agreement | First-response targets on the [SLA page](https://dagu.sh/sla) |

Team and Pro licenses turn on product features on the servers they cover. For support with first-response targets, [contact the Dagu team](https://dagu.sh/contact) about an Enterprise agreement.

## Report a Problem

A report is quickest to act on when it includes:

- The output of `dagu version`, and how Dagu was installed: script installer, Windows installer, Homebrew, Docker, Helm, or another way
- The operating system, and the storage that holds `DAGU_HOME`, such as a local disk or NFS
- The workflow YAML, cut down to the smallest version that still shows the problem
- The relevant lines from the server log and the run log, with secrets removed

[Troubleshooting](/server-admin/troubleshooting) lists common problems and the commands that collect this information.

## Security Reports

Do not open a public issue for a suspected vulnerability. Report it privately to `company@descarty.com`, with a subject such as `Security report: Dagu`, or through GitHub private vulnerability reporting when the repository offers it.

- The aim is to acknowledge a new report within 5 business days, and to send a status update at least every 7 days while the issue is open.
- Fixed vulnerabilities are published as [GitHub security advisories](https://github.com/dagucloud/dagu/security/advisories). Each names the first patched version.

The [security policy](https://github.com/dagucloud/dagu/blob/main/SECURITY.md) lists what to include in a report.
