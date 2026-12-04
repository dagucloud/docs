---
description: Supported operating systems and architectures, the network ports Dagu listens on, storage needs, and starting figures for memory, CPU, and disk.
---

# System Requirements

Dagu is one binary. It needs no database, message broker, or language runtime. State lives in files under `DAGU_HOME`.

## Platforms

Release binaries are built for these platforms from the same source. The full test suite runs on Linux and Windows amd64 for every change merged to the main branch.

| Operating system | Builds | Tested on every merge |
| --- | --- | --- |
| Linux | amd64, 386, arm64, armv6, armv7, ppc64le, s390x | amd64 |
| Windows | amd64, 386, arm64 | amd64 |
| macOS | amd64, arm64 | None |

| Way to run it | Supported versions |
| --- | --- |
| Container images | `linux/amd64`, `linux/arm64`, `linux/arm/v7`. See [Docker Images](/server-admin/deployment/docker-images). |
| Kubernetes, with the Helm chart | Kubernetes 1.19 or newer |

Some step types need software of their own, such as a Docker daemon for Docker steps, or Python for a step that runs a Python script.

## Network Ports

```mermaid
flowchart LR
    B[Browsers and<br/>API clients] -- 8080 --> S[dagu server<br/>or start-all]
    P[Health probe] -- 8090 --> H[dagu scheduler]
    W[Distributed workers] -- 50055 --> C[Coordinator]
```

All ports are configurable, and all are inbound to the Dagu host.

| Port | Used by | Needed when |
| --- | --- | --- |
| 8080 | Web UI and REST API | Always, for `dagu server` and `dagu start-all` |
| 8090 | Scheduler health endpoint | Probing a separate `dagu scheduler` |
| 50055 | Coordinator | [Distributed workers](/server-admin/distributed/) are used |

Dagu needs no outbound connection to schedule and run workflows. For the outbound connections that optional features make, see the [firewall table](/overview/security#firewall).

## Storage

Use a local file system. A [standby scheduler](/server-admin/deployment/high-availability#requirements) needs a shared file system such as NFS.

Dagu keeps many small files: each run writes several status and log files. Plan for inode use as well as bytes. On network storage, every file operation is slower, so keep run history short with `hist_retention_days`.

## Sizing

These figures were measured on one machine: an Apple silicon Mac with 14 cores and 48 GB of memory, on a build of Dagu after 2.26.0. They are a starting point. Measure your own workload before you commit to a size.

| Measurement | Result |
| --- | --- |
| `dagu start-all` at idle | About 90 to 110 MB of memory (RSS) |
| `dagu start-all` while 25 runs were active | 91 MB |
| Each running DAG run, as its own process | About 78 MB (RSS) |
| Disk per run with two steps and one line of output each | About 42 KB and 7 files |

RSS counts memory shared between processes, so adding it across runs overstates the total.

Estimate from these:

- **Memory:** 150 MB, plus 80 MB for each DAG run at peak concurrency, plus what your steps use.
- **CPU:** Dagu itself is rarely the limit. Size for your steps.
- **Disk:** your step output for as long as `hist_retention_days` keeps it, plus artifacts, plus about 7 files for each run kept.

To limit concurrency, use [queues](/server-admin/queues). To keep history from growing, see [Log Cleanup](/server-admin/operations#log-cleanup).
