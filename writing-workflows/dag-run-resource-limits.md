---
description: Cap the CPU and memory of a DAG run with resources.limits, enforced through cgroup v2, Windows Job Objects, or Docker container limits.
---

# DAG Run Resource Limits

`resources.limits` caps the CPU and memory of one DAG run. Use it when a workflow must stay inside a budget on a shared host.

```yaml
resources:
  limits:
    cpu: "500m"
    memory: "1Gi"

steps:
  - id: process
    run: python process.py
```

The run's processes on the host get at most half a CPU and 1 GiB of memory together.

## How Limits Apply

| Where the step runs | What enforces the limit | What the limit covers |
|----------------|-------------|--------|
| Linux host | cgroup v2 | All processes of the run together |
| Windows host | Job Objects | All processes of the run together |
| New Docker container | Docker CPU and memory limits | Each container on its own, so every container can use the full limit |

New containers are those of a [`container`](/writing-workflows/container) with an `image`, and of [`docker.run`](/step-types/docker) steps that create a container.

In these places Dagu logs a warning and runs the steps without limits:

- on a macOS host, or another system that is not in the table. New Docker containers still get their limits there.
- in a [container that already runs](/writing-workflows/container#exec-mode-use-existing-container)

**Linux requirements.** The Dagu process must be able to create a child cgroup under its own cgroup and write `cpu.max`, `memory.max`, and `cgroup.procs`. Without cgroup v2 or those permissions, Dagu logs a warning, and the run continues without limits for its processes on the host.

**Windows.** The CPU limit becomes a Job Object CPU rate, computed from the requested cores and the host's logical CPU count.

## Fields

| Field | Type | Description |
|-------|------|-------------|
| `resources.limits.cpu` | string | CPU limit, Kubernetes-style quantity. |
| `resources.limits.memory` | string | Memory limit, Kubernetes-style quantity. |

Set at least one of them for the block to have an effect.

### CPU Values

CPU is measured in cores: whole cores, decimals, or millicores.

| Value | Meaning |
|-------|---------|
| `"250m"` | 0.25 CPU |
| `"0.5"` | 500 millicores |
| `"1"` | 1 CPU |
| `"2"` | 2 CPUs |

The smallest step is 1 millicore: `"0.001"` is valid, `"0.0005"` is not.

### Memory Values

Memory is measured in bytes. A bare number is bytes.

| Value | Meaning |
|-------|---------|
| `"1024"` | 1024 bytes |
| `"512Mi"` | 512 mebibytes |
| `"1Gi"` | 1 gibibyte |
| `"2G"` | 2 gigabytes |

Decimal suffixes (`k`, `M`, `G`, `T`, `P`, `E`, optionally with `B`) use powers of 1000. Binary suffixes (`Ki`, `Mi`, `Gi`, `Ti`, `Pi`, `Ei`, optionally with `B`) use powers of 1024. Suffixes are case-insensitive.

## Validation

Limits are checked when the DAG loads, on every system. These values are rejected:

- empty strings
- zero or negative values
- CPU finer than 1 millicore
- unknown memory suffixes, such as `"10QQ"`
- values beyond the supported integer range

## Kubernetes Steps

A [`k8s.run`](/step-types/kubernetes) step sets pod requests and limits in its own `with.resources`:

```yaml
steps:
  - id: report
    action: k8s.run
    with:
      image: alpine:3.20
      command: echo "hello"
      resources:
        requests:
          cpu: "100m"
          memory: "128Mi"
        limits:
          cpu: "500m"
          memory: "512Mi"
```

## Related

- [Resource Limits](/writing-workflows/resource-limits): concurrency and timeouts
- [Container](/writing-workflows/container): run every step in one container
- [Queue Assignment](/writing-workflows/queues): limit concurrent runs
