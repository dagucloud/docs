---
title: Security Questionnaire Answers
description: Sample answers for the questions a security questionnaire asks about a self-hosted Dagu deployment. Adjust them to your environment.
---

# Security Questionnaire Answers

Sample answers for a self-hosted deployment, for the questions that vendor and internal security questionnaires ask most often. Answers depend on your setup and configuration, so adjust them, including the parts in ⟨ ⟩. Audit logs, SSO, and role-based access control need a [Team or Pro license](/overview/self-host-license).

## Authentication

| Question | Sample answer |
| --- | --- |
| How do users authenticate? | Built-in authentication (user name and password), OIDC, authentication by a reverse proxy, or basic authentication. |
| Is single sign-on supported? | Yes, through OIDC and proxy authentication. A license is required. |
| Is multi-factor authentication supported? | It is enforced by the identity provider connected through OIDC. |
| How are passwords stored? | Hashed with bcrypt. |
| What is the minimum password length? | 8 characters. |
| Are sign-in attempts limited? | Yes. Five failures from one IP address within 15 minutes are limited. |
| How long does a session last? | Set by `auth.builtin.token.ttl`. The default is 24 hours and the maximum is one year. ⟨Set to N hours here⟩ |
| How are API keys stored? | Hashed with bcrypt. A key is shown in full once, when it is created. |

## Access Control

| Question | Sample answer |
| --- | --- |
| Is there role-based access control? | Yes, with five roles: `admin`, `manager`, `developer`, `operator`, and `viewer`. Roles other than `admin` need a license. |
| At what level are roles assigned? | For the whole server or per [namespace](/server-admin/namespaces). Namespaces limit who can view, run, and edit which jobs. They do not isolate the jobs from each other: whoever can write a job can reach what other jobs on the same server can, including their [workload identities](/features/identity/security). Teams that must not share access need [separate Dagu servers](/server-admin/multi-tenancy/). |
| Which permissions do job commands run with? | Those of the OS user that runs Dagu. Create a dedicated OS user, and limit who can edit DAGs. |
| Is there a web terminal? | A shell on the server's host is off by default. ⟨Off here⟩ A shell in a [sandbox](/writing-workflows/sandbox/security), apart from the host, needs no setting. Only the built-in `admin` role can use either, and their activity is written to the audit log. |

## Audit

| Question | Sample answer |
| --- | --- |
| Are user actions logged? | Yes. Sign-ins, changes to users, API keys, webhooks, DAGs, secrets, and namespaces, and terminal activity are recorded with who did them and when. A license is required. |
| How long are logs kept? | 7 days by default, changed with `audit.retention_days`. `0` keeps them without limit. ⟨Set to N days here⟩ |
| Can logs be sent to an external log platform? | Yes. Audit logs are daily JSON Lines files (`logs/admin/audit/YYYY-MM-DD.jsonl`), which a log shipper such as Fluent Bit forwards to a SIEM. |
| How are logs protected from tampering? | By forwarding them to the log platform, which holds the protected copy. |

## Network

| Question | Sample answer |
| --- | --- |
| Can UI and API traffic be encrypted? | Yes, with HTTPS (`tls.cert_file`, `tls.key_file`). The minimum version is TLS 1.2. TLS can also end at a reverse proxy. |
| How is traffic between the server and workers protected? | gRPC over TLS. A worker that joined by invitation uses its own certificate and connects with TLS 1.3. With your own certificates (mTLS), the minimum version is TLS 1.2. See [Transport Security](/server-admin/distributed/transport-security). |
| Can source addresses be restricted? | Yes. `ip_access.allowed_ips` takes IP addresses and CIDR ranges. |
| What is the default listen address? | `127.0.0.1` for the UI, the API, and the coordinator. Exposing them takes an explicit `host` (`DAGU_HOST`) setting. |

## Data

| Question | Sample answer |
| --- | --- |
| Where is data stored? | In files on servers you operate. |
| How are secrets protected? | Encrypted with AES-256-GCM. The key is `data/auth/encryption_key` or the `DAGU_ENCRYPTION_KEY` environment variable. |
| How are job logs and artifacts protected? | They are files on your servers, protected by the disk encryption and file permissions of the host. |
| How is data deleted? | `hist_retention_days` deletes run history automatically. The server-wide `dag_runs.retention_days` also covers DAGs that no longer run or were deleted. `dagu rm --history` deletes it by hand. |

## Outbound Connections

| Question | Sample answer |
| --- | --- |
| Do jobs need an outside connection to run? | No. Dagu runs in a [closed network](/server-admin/deployment/closed-network). |
| Is any information sent outside? | Only when the server is connected to Dagu Console: license check-ins, monitoring data at the level you choose, and data for features an administrator turns on (audit log shipping, public webhook URLs, Remote MCP). A server that uses [workload identity](/overview/security#workload-identity) also sends its public signing keys, license ID, and server ID. Apart from that, Dagu reads the list of releases from the GitHub API to show update notices, sending nothing about the server; `check_updates: false` turns it off. See [Security and Data Flow](/overview/security). ⟨None here: closed network⟩ |
| Is there usage telemetry? | No. Traces go only to an OpenTelemetry collector you configure. |

## Vulnerabilities and Supply Chain

| Question | Sample answer |
| --- | --- |
| Where are vulnerabilities reported? | `company@descarty.com` ([security policy](https://github.com/dagucloud/dagu/blob/main/SECURITY.md)). The targets are an acknowledgment within 5 business days and a status update at least every 7 days while a report is open. |
| Which versions receive fixes? | The latest stable release line and the `main` branch, security fixes included. |
| Can downloads be verified? | Yes, with checksums and build provenance (GitHub attestations). See [Verify Releases](/server-admin/verify-releases). |
| Are container images scanned for vulnerabilities? | Yes. The project scans them with Trivy every week and whenever the Dockerfile or the Go dependencies change. |
| Is there a third-party certification? | The source code, the [security policy](https://github.com/dagucloud/dagu/blob/main/SECURITY.md), and the [release verification steps](/server-admin/verify-releases) are public, so you can assess Dagu against your own standard. For a specific certification, [contact the Dagu team](https://dagu.sh/contact). |
| Can the source code be reviewed? | Yes. It is published under GPLv3 at https://github.com/dagucloud/dagu. |

## Availability and Backup

| Question | Sample answer |
| --- | --- |
| Can the deployment be made redundant? | Yes, with an [active and standby scheduler pair](/server-admin/deployment/high-availability). It needs shared storage. |
| How is it backed up? | By copying the files while Dagu is stopped, or with a volume snapshot. See [Backup and Restore](/server-admin/backup-restore). |
| How is the encryption key backed up? | It is part of `data/auth/`, so store the backup with the same care as the key. |
