---
description: Run a step as a Kubernetes Job with action kubernetes.run, set resources, secrets, scheduling, and volumes, and control Job cleanup.
---

# Kubernetes

`action: kubernetes.run` (alias `k8s.run`) runs a step as a Kubernetes Job with one container. Dagu creates the Job, streams the Pod log to the step log, waits for the Job to finish, and deletes it.

Use it to run a step inside a cluster with its namespace, service account, and secrets. Use [Docker](/step-types/docker) to run a container on a Docker host instead.

```mermaid
sequenceDiagram
  participant D as Dagu step
  participant K as Kubernetes API
  participant P as Pod
  D->>K: create Job (one attempt)
  K->>P: schedule and start Pod
  P-->>D: log stream (stdout + stderr)
  P-->>D: container exit code
  D->>K: read Job result
  D->>K: delete Job (cleanup_policy: delete)
```

## Basic Usage

```yaml
steps:
  - id: hello
    action: kubernetes.run
    with:
      image: alpine:3.20
      command: echo "hello from kubernetes"
```

The step log shows `hello from kubernetes`. The step succeeds when the Job completes, and the Job is deleted afterward. Without `command`, the image's entrypoint and command run.

## Cluster Connection

Dagu connects with the first source that exists on the host that runs the step:

1. `with.kubeconfig`, with `with.context` when set.
2. The `KUBECONFIG` environment variable, then `~/.kube/config`.
3. In-cluster service account credentials, when Dagu runs in a Pod.

If an explicit kubeconfig, `KUBECONFIG`, or context is set and invalid, the step fails instead of falling back to in-cluster credentials. In a distributed setup, the worker that runs the step needs cluster access.

## Run a Shell Command

`command` is one string. Dagu splits it into arguments and sets them as the container command, which replaces the image entrypoint. No shell runs unless you start one:

```yaml
steps:
  - id: count
    action: kubernetes.run
    with:
      image: alpine:3.20
      command: sh -c 'ls /etc | wc -l'
```

Dagu references such as `${params.date}` resolve before the Job is created.

## Pass Environment Variables and Secrets

`env` sets variables in the container. `value_from` reads a Secret key, a ConfigMap key, or a Pod field. `env_from` imports a whole ConfigMap or Secret.

```yaml
params:
  - date: "2026-01-31"

steps:
  - id: report
    action: kubernetes.run
    with:
      image: ghcr.io/example/report:1.4
      env:
        - name: REPORT_DATE
          value: ${params.date}
        - name: DATABASE_URL
          value_from:
            secret_key_ref:
              name: app-secrets
              key: database_url
      env_from:
        - config_map_ref:
            name: report-config
          prefix: CFG_
      command: report --date "${params.date}"
```

The container does not receive the step's or DAG's `env`. Pass values through `env`.

## Set Resources and Scheduling

```yaml
steps:
  - id: train
    action: kubernetes.run
    with:
      image: ghcr.io/example/trainer:2
      namespace: ml
      service_account: trainer
      resources:
        requests: { cpu: "500m", memory: "1Gi" }
        limits: { cpu: "2", memory: "4Gi" }
      node_selector:
        kubernetes.io/arch: amd64
      tolerations:
        - key: gpu
          operator: Exists
          effect: NoSchedule
      active_deadline: 3600
      command: train --epochs 10
```

Quantities use Kubernetes syntax (`100m`, `128Mi`, `1Gi`). Negative or invalid quantities fail validation.

## Mount Volumes

Each `volumes` entry defines one source: `empty_dir`, `host_path`, `config_map`, `secret`, or `persistent_volume_claim`. `volume_mounts` mounts them by name.

```yaml
steps:
  - id: process
    action: kubernetes.run
    with:
      image: ghcr.io/example/processor:3
      volumes:
        - name: scratch
          empty_dir: { medium: Memory, size_limit: 256Mi }
        - name: data
          persistent_volume_claim: { claim_name: shared-data }
      volume_mounts:
        - { name: scratch, mount_path: /tmp/work }
        - { name: data, mount_path: /data, read_only: true }
      command: process --in /data --tmp /tmp/work
```

## Share Defaults Across Steps

A root `kubernetes:` block sets defaults for every `kubernetes.run` and `k8s.run` step in the DAG. It does not affect other steps.

```yaml
kubernetes:
  context: production
  namespace: batch
  service_account: dagu-runner
  image_pull_secrets: [regcred]
  labels: { team: data }

steps:
  - id: extract
    action: k8s.run
    with:
      image: ghcr.io/example/extract:1
      command: extract

  - id: load
    action: k8s.run
    depends: extract
    with:
      image: ghcr.io/example/load:1
      namespace: warehouse
      command: load
```

- Precedence: [`base.yaml`](/server-admin/base-config#kubernetes-configuration) `kubernetes:`, then the DAG `kubernetes:`, then step `with`.
- Scalars and lists replace inherited values. Objects merge by key. An empty object, such as `affinity: {}`, clears the inherited value.
- `image` can come from a default; the merged step config must have one.

## Keep Jobs for Debugging

`cleanup_policy: keep` leaves the Job and Pod in the cluster after success, failure, or a scheduling failure. Add `ttl_after_finished` so Kubernetes removes them later.

```yaml
steps:
  - id: migrate
    action: k8s.run
    with:
      image: ghcr.io/example/migrator:5
      cleanup_policy: keep
      ttl_after_finished: 3600
      command: migrate up
```

A cancel, timeout, or kill deletes the Job even with `keep`.

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `image` | Yes | | Container image. Can come from DAG or base defaults. |
| `command` | No | Image entrypoint | One command string, split into the container command. |
| `namespace` | No | `default` | Namespace of the Job. |
| `kubeconfig` | No | Default loading rules | Path to a kubeconfig file. |
| `context` | No | Current context | Kubeconfig context. |
| `service_account` | No | Namespace default | Pod service account. |
| `working_dir` | No | Image default | Working directory. Must exist in the image. |
| `image_pull_policy` | No | Cluster default | `Always`, `IfNotPresent`, or `Never` (case-insensitive). |
| `image_pull_secrets` | No | None | Secret names for private registries. |
| `env` | No | None | `{name, value}` or `{name, value_from}` entries. |
| `env_from` | No | None | `config_map_ref` or `secret_ref` entries, with optional `prefix`. |
| `resources` | No | None | `requests` and `limits` maps. |
| `node_selector` | No | None | Node label map. |
| `tolerations` | No | None | `{key, operator, value, effect}` entries. |
| `affinity` | No | None | Node affinity, pod affinity, and pod anti-affinity. |
| `security_context` | No | None | Container security settings. |
| `pod_security_context` | No | None | Pod security settings. |
| `priority_class_name` | No | None | Pod priority class. |
| `termination_grace_period_seconds` | No | Cluster default | Pod shutdown grace period. Non-negative. |
| `labels` | No | None | Labels on the Job and Pod. |
| `annotations` | No | None | Annotations on the Job and Pod. |
| `volumes` | No | None | Pod volumes, one source each. |
| `volume_mounts` | No | None | `{name, mount_path, sub_path, read_only}` entries. |
| `active_deadline` | No | None | Job deadline in seconds. |
| `backoff_limit` | No | `0` | Pod retries before the Job fails. |
| `ttl_after_finished` | No | None | Seconds before Kubernetes deletes a finished Job that was kept. |
| `cleanup_policy` | No | `delete` | `delete` or `keep`. |
| `pod_failure_policy` | No | None | Job pod failure policy rules. |

Numeric fields must be zero or greater.

::: details Environment rules
- Every `env` entry has `name`. `value` and `value_from` are mutually exclusive.
- `value_from` sets exactly one of `secret_key_ref` (`name`, `key`), `config_map_key_ref` (`name`, `key`), or `field_ref` (`field_path`).
- Every `env_from` entry sets exactly one of `config_map_ref` or `secret_ref`, each with `name`.
:::

::: details Security contexts
```yaml
security_context:
  run_as_user: 1000
  run_as_group: 1000
  run_as_non_root: true
  privileged: false
  read_only_root_filesystem: true
  allow_privilege_escalation: false
  capabilities: { drop: [ALL] }
  seccomp_profile: { type: RuntimeDefault }
pod_security_context:
  run_as_non_root: true
  fs_group: 2000
  fs_group_change_policy: OnRootMismatch
  supplemental_groups: [3000]
  sysctls:
    - { name: net.ipv4.ip_unprivileged_port_start, value: "0" }
  seccomp_profile: { type: RuntimeDefault }
```

- User, group, and `supplemental_groups` IDs must be zero or greater.
- `capabilities.add` and `capabilities.drop` hold non-empty strings.
- `seccomp_profile.type` is `RuntimeDefault`, `Unconfined`, or `Localhost`. `localhost_profile` is required only for `Localhost`.
- `fs_group_change_policy` is `Always` or `OnRootMismatch`. Each sysctl needs `name` and `value`.
:::

::: details Affinity
```yaml
affinity:
  node_affinity:
    required_during_scheduling_ignored_during_execution:
      node_selector_terms:
        - match_expressions:
            - { key: kubernetes.io/arch, operator: In, values: [amd64] }
    preferred_during_scheduling_ignored_during_execution:
      - weight: 50
        preference:
          match_expressions:
            - { key: topology.kubernetes.io/zone, operator: In, values: [zone-a] }
  pod_anti_affinity:
    preferred_during_scheduling_ignored_during_execution:
      - weight: 100
        pod_affinity_term:
          topology_key: kubernetes.io/hostname
          label_selector:
            match_labels: { app: report-worker }
```

- `pod_affinity` and `pod_anti_affinity` take `required_during_scheduling_ignored_during_execution` (a list of terms) and `preferred_during_scheduling_ignored_during_execution` (`weight` plus `pod_affinity_term`).
- A pod affinity term has `topology_key` (required), `label_selector`, `namespace_selector`, and `namespaces`. Selectors take `match_labels` and `match_expressions`.
- Node selector operators: `In`, `NotIn`, `Exists`, `DoesNotExist`, `Gt`, `Lt`. `In` and `NotIn` need values, `Exists` and `DoesNotExist` take none, `Gt` and `Lt` take one integer.
- Label selector operators: `In`, `NotIn`, `Exists`, `DoesNotExist`.
- Weights are 1 to 100.
:::

::: details Pod failure policy
```yaml
pod_failure_policy:
  rules:
    - action: FailJob
      on_exit_codes: { operator: In, values: [42] }
    - action: Ignore
      on_pod_conditions:
        - type: DisruptionTarget
```

- At most 20 rules. Each rule sets exactly one of `on_exit_codes` or `on_pod_conditions`.
- `action` is `FailJob`, `Ignore`, or `Count`. `FailIndex` fails, because the Job is not indexed.
- `on_exit_codes` takes `container_name`, `operator` (`In` or `NotIn`), and 1 to 255 unique `values`. `In` does not allow `0`.
- `on_pod_conditions` holds at most 20 patterns with `type` (required) and `status` (`True`, `False`, or `Unknown`; Kubernetes defaults to `True`).
- In defaults, `pod_failure_policy: {}` clears inherited rules.
:::

## Output

- **Values**: write them to `$DAGU_OUTPUT_FILE`, which names a file in the Pod. Later steps read them as [outputs](/writing-workflows/outputs), and the log can hold anything:

  ```yaml
  steps:
    - id: build
      action: kubernetes.run
      with:
        image: my/builder
        # ./build prints {"version": "v1.2.3"}
        command: sh -c './build --json > "$DAGU_OUTPUT_FILE"'

    - id: deploy
      run: ./deploy.sh "${steps.build.outputs.version}"
  ```

  The file must stay under 4,096 bytes, or under 12,288 bytes divided by the number of containers in a Pod with more than three. For a larger result, store it elsewhere and publish its location.
- **Logs**: Kubernetes merges stdout and stderr, so both appear in the step's stdout log. Capture them with `output: NAME` or `stdout.artifact`.
- **Exit code**: the container's exit code is recorded when the Pod terminates.
- **Result**: the step succeeds when the Job completes. When the Job fails, the step error names the Job's failure condition, such as reaching its backoff limit.

## Errors and Limits

- A missing `image`, an unknown `with` field, or an invalid value fails validation before any Job is created.
- `command` takes one string. A list or a multi-line string fails validation.
- `image_pull_policy: fallback` is rejected; Kubernetes has no equivalent.
- The Job name is the step name, made safe for Kubernetes, plus a random suffix.
- The executor does not accept raw Pod or Job specs, `parallelism`, `completions`, a restart policy, or SELinux and AppArmor settings. [Request a field](https://github.com/dagucloud/dagu/issues) if you need one.
