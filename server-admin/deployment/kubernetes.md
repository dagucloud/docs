---
description: Deploy Dagu on Kubernetes with the official Helm chart, in standalone mode on a regular volume or in distributed mode with worker pools.
---

# Kubernetes (Helm)

The official Helm chart deploys Dagu on Kubernetes 1.19 or later. By default it runs one `dagu start-all` pod on a regular `ReadWriteOnce` volume. Distributed mode splits the server into separate Deployments and adds worker pools. For the shortest path, see [Install on Kubernetes](/getting-started/installation/kubernetes).

## Deployment Modes

| Mode | What runs | Volume | Use for |
| --- | --- | --- | --- |
| `standalone` (default) | One `dagu start-all` pod: UI, API, scheduler, and local execution | `ReadWriteOnce` | Most installations |
| `distributed` | UI, scheduler, and coordinator Deployments, plus one worker Deployment per pool | `ReadWriteMany`, shared by the server pods | Worker pools with their own labels, resources, and nodes |

In distributed mode, a release named `dagu` with one worker pool looks like this:

```mermaid
flowchart LR
  UI["dagu-ui"] --> PVC[("dagu-data, RWX")]
  SCH["dagu-scheduler"] --> PVC
  CO["dagu-coordinator :50055"] --> PVC
  W["dagu-worker-general pods"] --> CO
```

Only the UI, scheduler, and coordinator mount the shared volume. Worker pods keep their run files on an `emptyDir` and reach the coordinator through its `ClusterIP` Service.

Standalone mode keeps one pod and uses the `Recreate` update strategy, so two pods never write the same files while the `ReadWriteOnce` volume is attached.

## Prerequisites

- Kubernetes 1.19 or later and Helm 3.
- A default StorageClass, or the name of one. Distributed mode needs one that supports `ReadWriteMany`, such as NFS, EFS, CephFS, or Azure Files.
- For Ingress, an ingress controller and a DNS record for the UI host name.

## Install

```bash
helm repo add dagu https://dagucloud.github.io/dagu
helm repo update
helm upgrade --install dagu dagu/dagu \
  --namespace dagu \
  --create-namespace \
  --wait
```

If the cluster has no default StorageClass, add `--set-string persistence.storageClass=<class>`. From a source checkout, use `./charts/dagu` instead of `dagu/dagu`.

For a release named `dagu`, standalone mode creates `Deployment/dagu-ui`, `Service/dagu-ui`, `PersistentVolumeClaim/dagu-data`, `ConfigMap/dagu-config`, and `ServiceAccount/dagu`. `helm get notes dagu --namespace dagu` prints the commands with the names of your release.

## Verify

```bash
kubectl --namespace dagu get pods,pvc,service
helm test dagu --namespace dagu
```

Then open the UI:

```bash
kubectl --namespace dagu port-forward service/dagu-ui 8080:8080
```

Open `http://localhost:8080` and create the first admin account.

## Expose the UI

### Ingress

```yaml
ingress:
  enabled: true
  className: your-ingress-class
  host: dagu.example.com
  tls:
    enabled: true
    secretName: dagu-tls

config:
  publicUrl: https://dagu.example.com
```

```bash
helm upgrade --install dagu dagu/dagu \
  --namespace dagu --create-namespace \
  --values dagu-values.yaml --wait
```

- The TLS Secret must exist in the release namespace. Leave `secretName` empty only when the controller supplies a default certificate.
- Provider-specific settings go in `ingress.annotations`.
- The UI and API share one origin, so `config.corsAllowedOrigins` is not needed.
- With OIDC, set `auth.oidc.clientUrl` to the same URL and register its `/oidc-callback` path with the identity provider.

::: warning Proxy authentication
[Proxy authentication](/server-admin/authentication/proxy) cannot use the chart's Ingress: the authenticating proxy must be the only path to the UI Service. Keep `ingress.enabled=false`, and list the pod range of the component that forwards requests to Dagu in `config.ipAccess.trustedProxies`.
:::

### LoadBalancer or NodePort

Without an ingress controller, expose the Service directly:

```yaml
ui:
  service:
    type: LoadBalancer
    port: 80
```

`ui.service.port` is the Service port. Dagu still listens on `ui.containerPort`, `8080`. With `NodePort`, Kubernetes picks the node port.

## Persistence

| Value | Default | Meaning |
| --- | --- | --- |
| `persistence.accessMode` | `ReadWriteOnce` | Must be `ReadWriteMany` in distributed mode |
| `persistence.size` | `10Gi` | Size of the chart-managed PVC |
| `persistence.storageClass` | `""` | Empty uses the cluster default |
| `persistence.retain` | `true` | Keep the PVC when the release is uninstalled |
| `persistence.existingClaim` | `""` | Mount a PVC you manage instead of creating one |

`persistence.enabled` must stay `true`. An existing claim must be in the release namespace, and the chart never creates, changes, or deletes it. In distributed mode, also set `persistence.accessMode: ReadWriteMany` to match it, since Helm cannot read the live claim.

A retained PVC survives `helm uninstall`. Delete it yourself, after you confirm its contents, with `kubectl --namespace dagu delete pvc dagu-data`.

## Distributed Mode

Enable it with a values file:

```yaml
deploymentMode: distributed

persistence:
  accessMode: ReadWriteMany
  storageClass: nfs-client
  size: 20Gi

worker:
  maxActiveRuns: 100

workerPools:
  general:
    replicas: 2
    labels: {}
    dataVolume:
      sizeLimit: 2Gi
```

The chart creates `dagu-scheduler`, `dagu-coordinator` with a `ClusterIP` Service on port `50055`, and one `dagu-worker-<pool>` Deployment per entry in `workerPools`. Rendering fails unless `persistence.accessMode` is `ReadWriteMany`. A successful render does not prove the StorageClass can provision RWX volumes, so check with your storage provider.

### Worker TLS

The UI, scheduler, and coordinator share the data volume, so they use built-in TLS with no setting. Worker pods connect over plaintext gRPC until you give the chart an invite:

1. Create a reusable invite in the UI pod, which shares the coordinator's volume. For the release name `dagu`:

   ```bash
   kubectl --namespace dagu exec deploy/dagu-ui -- \
     dagu worker invite --config /etc/dagu/dagu.yaml --reusable \
     --address dagu-coordinator:50055
   ```

2. Store the invite, the line after `Invite (reusable, ...)`, in a Secret under the key `invite`:

   ```bash
   kubectl --namespace dagu create secret generic dagu-worker-invite \
     --from-literal=invite='<the invite>'
   ```

3. Name the Secret in the values, and upgrade the release:

   ```yaml
   worker:
     inviteSecret: dagu-worker-invite
   ```

Every worker pool uses this invite, and each pod gets a certificate of its own at each start. **System Status** then shows the connection `Certificate` for each pod. To keep further pods from joining, [delete the invite](/server-admin/distributed/workers/add-and-remove#invites).

A sidecar proxy between the pods must pass TLS through. The chart refuses `worker.inviteSecret` when `extraEnv` sets certificate files of your own or `DAGU_WORKER_INVITE`, or sets `DAGU_PEER_INSECURE` or `DAGU_PEER_SKIP_TLS_VERIFY` to true.

::: details Use a CA that you provide
Put the CA in a Secret with the keys `ca.crt` and `ca.key`:

```bash
dagu peer init --out ./peer
kubectl --namespace dagu create secret generic dagu-peer-ca \
  --from-file=ca.crt=./peer/ca.crt \
  --from-file=ca.key=./peer/ca.key
```

```yaml
peer:
  existingCASecret: dagu-peer-ca
```

The coordinator pods use it as their CA, and the other pods use its certificate as `peer.ca_cert_file`. Until the coordinator restarts with it, pods that already have it fail their calls to the coordinator.
:::

::: details Use certificates from your own PKI
Clear `peer.existingCASecret` first: the chart refuses certificate settings in `extraEnv` while it is set. Mount the files from Secrets, and set the `peer` settings or `DAGU_PEER_*` variables of each component as [Your Own Certificates](/server-admin/distributed/certificates#your-own-certificates) says:

- Coordinator pods: the coordinator certificate, its key, and the client CA
- Worker pods: a client certificate, its key, and the server CA
- Scheduler and UI pods: the settings of a client, since they call the coordinator
:::

The [chart README](https://github.com/dagucloud/dagu/blob/main/charts/dagu/README.md#peer-tls) lists every setting.

### Workers Outside the Cluster {#workers-outside-the-cluster}

1. Require a token before you expose the coordinator: set `DAGU_COORDINATOR_REQUIRE_TOKEN` to `"true"` through `extraEnv`, and give the pods of the chart the same `DAGU_PEER_TOKEN` from a Secret.
2. Expose the coordinator Service with TCP passthrough:

   ```yaml
   coordinator:
     service:
       type: LoadBalancer
   ```

3. [Add each worker](/server-admin/distributed/workers/add-and-remove): choose **Outside the cluster** in the **Kubernetes** tab, and enter the address of the load balancer, or that of a node with the assigned node port.

### Worker Pools

Each pool is its own Deployment. `labels` become the workers' [labels](/server-admin/distributed/worker-labels) for `worker_selector`; the scheduling fields place the pods:

```yaml
workerPools:
  gpu:
    replicas: 2
    labels:
      gpu: "true"
    resources:
      requests:
        cpu: "1"
        memory: 2Gi
      limits:
        nvidia.com/gpu: "1"
    nodeSelector:
      accelerator: nvidia
```

- A pool's non-empty `nodeSelector`, `tolerations`, `affinity`, and `priorityClassName` replace the global values for that pool.
- A pool with `labels: {}` takes runs whose `worker_selector` is empty.
- Each pod reports `<pod name>@<pid>` as its worker ID, which changes on every rollout. To make a pool's worker a [worker node](/writing-workflows/node-inventory#workers-as-nodes), set a stable `workerId` on a pool with `replicas` of `0` or `1`. The chart then uses the `Recreate` strategy for it and refuses the same ID on two pools. Adding `workerId` to an existing pool needs its Deployment switched to `Recreate` first; see the chart README.

### Standby Schedulers

Run two scheduler replicas to keep a standby ready:

```yaml
scheduler:
  replicas: 2
```

The replicas share the volume and compete for one lock. The holder schedules runs and consumes queues, and another takes over when the lock is released or stops being renewed. See [Scheduler High Availability](./high-availability).

### Coordinator Replicas

```yaml
coordinator:
  replicas: 2
```

Coordinator replicas share the volume, so another replica can continue a run that the first one accepted. With two or more, at least one coordinator stays available during a rollout.

## Configuration

The chart renders a minimal `dagu.yaml` into the `dagu-config` ConfigMap and mounts it at `/etc/dagu/dagu.yaml`. A change to it rolls every Deployment.

```yaml
config:
  publicUrl: https://dagu.example.com
  allowedHosts: []
  ipAccess:
    allowedIPs: []
    trustedProxies: []
  envPassthrough: []
  envPassthroughPrefixes: []

extraEnv: []
```

| Value | Effect |
| --- | --- |
| `config.publicUrl` | External URL, used in notification links. Its host is also an allowed host. |
| `config.allowedHosts` | Extra host names Dagu answers when no login is needed: with `auth.mode: none`, and on first-admin setup. `.corp.example.com` allows a domain and its subdomains. |
| `config.ipAccess.allowedIPs` | Restrict every UI and API route to these addresses or CIDR ranges. Empty allows all. |
| `config.ipAccess.trustedProxies` | Proxy addresses whose forwarded client IP headers Dagu trusts |
| `extraEnv` | Environment variables for every Dagu pod |
| `config.envPassthrough`, `config.envPassthroughPrefixes` | Pod variables that Dagu passes on to workflow processes |

- **Allowed hosts:** IP addresses, single-label names such as `dagu-ui`, names under `.local` such as `dagu-ui.dagu.svc.cluster.local`, and `ingress.host` when Ingress is enabled need no entry. Shortened names such as `dagu-ui.dagu` do. Dagu answers `400 Bad Request` to other names. See [Allowed Host Names](/server-admin/server#allowed-host-names).
- **IP allowlist:** it covers health and metrics endpoints too. With `allowedIPs` set, the chart switches the probes and `helm test` to TCP checks.

## Authentication and Licensing

Builtin authentication is on by default. The chart also configures [basic](/server-admin/authentication/basic), [OIDC](/server-admin/authentication/oidc), and [proxy](/server-admin/authentication/proxy) authentication from values.

- OIDC creates first-time users and gives unmatched users the `viewer` role in every namespace. Set `auth.oidc.roleMapping.defaultNamespaceAccess: none` with `namespaceMappings` to keep namespaces apart, and limit sign-in with `allowedDomains`, `whitelist`, or mappings.
- OIDC client secrets and the license key come from existing Secrets: `auth.oidc.clientSecret.existingSecret` and `license.existingSecret`.
- The UI pod reads those Secrets at start. After you rotate one, run `kubectl --namespace dagu rollout restart deployment/dagu-ui`.

## Images and Private Registries

An empty `image.tag` uses the chart's `appVersion`, so each chart release pins a Dagu version. Set a tag only to run a different version:

```yaml
image:
  repository: ghcr.io/dagucloud/dagu
  tag: ""
  pullPolicy: IfNotPresent

imagePullSecrets:
  - name: registry-credentials
```

## Service Account and Mounted Files

The chart creates a ServiceAccount for every Dagu pod. Annotate it for workload identity, such as EKS IRSA or GKE Workload Identity, or set `serviceAccount.create: false` and a `name` to use an existing one. An empty name with `create: false` uses the namespace's `default` account. The chart creates no RoleBindings; bind what workflows or the [Kubernetes Secret provider](/writing-workflows/secrets/kubernetes-provider) need yourself.

`extraVolumes` and `extraVolumeMounts` apply to every Dagu container. This example gives Dagu and its workflows a custom CA bundle:

```yaml
extraVolumes:
  - name: ca-bundle
    secret:
      secretName: dagu-ca-bundle

extraVolumeMounts:
  - name: ca-bundle
    mountPath: /etc/ssl/certs/dagu-ca-bundle.pem
    subPath: ca-bundle.pem
    readOnly: true

extraEnv:
  - name: SSL_CERT_FILE
    value: /etc/ssl/certs/dagu-ca-bundle.pem

config:
  envPassthrough:
    - SSL_CERT_FILE
```

Do not name a volume `data` or `config`; the chart uses both.

## Pods and Resources

- `podAnnotations`, `nodeSelector`, `tolerations`, `affinity`, and `priorityClassName` apply to every Dagu pod.
- `podSecurityContext.fsGroup` defaults to `1000`, so mounted files stay writable after the image drops to the Dagu user.
- The standalone pod has resource requests but no limits, because workflow processes run inside it. Set limits only after you size them for those workflows.

## Upgrade

Keep the release's values in a file:

```bash
helm repo update
helm upgrade dagu dagu/dagu \
  --namespace dagu \
  --values dagu-values.yaml \
  --wait
```

Run `helm template dagu dagu/dagu --namespace dagu --values dagu-values.yaml` first to inspect the manifests.

Stopping a pod ends the runs inside it. To let them finish during an upgrade, set a drain:

```yaml
shutdown:
  drainTimeoutSeconds: 300
```

- A stopping pod starts no new runs and waits up to the drain for running ones. Each pod's `terminationGracePeriodSeconds` grows to match.
- In standalone mode the upgrade waits for the drain, so give `helm upgrade` a longer `--timeout`, such as `10m` for a 300-second drain.
- A worker pod's grace period is the drain, plus `worker.shutdownTimeoutSeconds` (Dagu's default is 60), plus 15 seconds.

Run `helm show chart dagu/dagu | grep appVersion` to see which Dagu version a chart installs, and check its [release notes](https://github.com/dagucloud/dagu/releases).

An upgrade from Dagu 2.x to 3.0 needs chart 3.0 or later and, in both modes, the steps in [Upgrade to v3.0](/server-admin/upgrade-to-v3#kubernetes).

## Troubleshoot

| Symptom | Check |
| --- | --- |
| Pod stays `Pending` | `kubectl --namespace dagu describe pod <pod>` and `describe pvc`, then `kubectl get storageclass` |
| Distributed render fails | `persistence.accessMode` must be `ReadWriteMany` |
| Ingress has no address | `ingress.className` must select an installed controller |
| Address works but the host name does not | The DNS record and the TLS Secret |
| `400 Bad Request` on setup | Add the host name to `config.allowedHosts` |

## Uninstall

```bash
helm uninstall dagu --namespace dagu
```

The chart-managed PVC stays by default. See [Uninstall](/getting-started/installation/uninstall#helm) before you delete data. The full value reference is in the chart's [README](https://github.com/dagucloud/dagu/blob/main/charts/dagu/README.md).
