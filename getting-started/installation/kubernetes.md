---
description: Install Dagu on Kubernetes with the official Helm chart, open the Web UI, and set storage and Ingress in a values file.
---

# Install on Kubernetes

The official Helm chart runs Dagu in standalone mode by default: one pod runs the Web UI, the scheduler, and the workflow runs, with state on a `ReadWriteOnce` volume.

```mermaid
flowchart LR
  user["Browser"] -->|port-forward or Ingress| svc["Service dagu-ui"]
  svc --> pod["Dagu pod<br/>UI, scheduler, runs"]
  pod --> pvc[("PVC 10Gi<br/>ReadWriteOnce")]
```

## Requirements

- Kubernetes 1.19 or later
- Helm 3
- A default `StorageClass` with `ReadWriteOnce` volumes, or the name of one to set in values

## Install

```bash
helm repo add dagu https://dagucloud.github.io/dagu
helm repo update
helm upgrade --install dagu dagu/dagu \
  --namespace dagu --create-namespace --wait
```

The release creates a Deployment, a `ClusterIP` Service named `dagu-ui`, a ServiceAccount, and a 10 Gi PersistentVolumeClaim. The PVC is kept when the release is uninstalled.

## Verify

```bash
kubectl --namespace dagu get pods
helm test dagu --namespace dagu
```

Forward the Web UI to your machine, open <http://localhost:8080>, and create the admin account:

```bash
kubectl --namespace dagu port-forward service/dagu-ui 8080:8080
```

`helm get notes dagu --namespace dagu` prints the access commands for the installed release.

## Set Values

Keep your settings in `dagu-values.yaml` and pass it on every install and upgrade. This file picks a StorageClass and publishes the UI through Ingress:

```yaml
persistence:
  storageClass: standard
  size: 20Gi

ingress:
  enabled: true
  className: nginx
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

The TLS Secret must be in the `dagu` namespace. Leave `secretName` empty only when the Ingress controller supplies a default certificate. The UI and API share one origin, so no CORS setting is needed.

| Value | Default | Purpose |
| --- | --- | --- |
| `persistence.storageClass` | cluster default | StorageClass for the PVC |
| `persistence.size` | `10Gi` | PVC size |
| `persistence.existingClaim` | empty | Use a PVC you manage, in the release namespace |
| `ingress.enabled`, `ingress.host` | `false`, `dagu.local` | Publish the UI through Ingress |
| `config.publicUrl` | empty | External URL used in notification links |
| `auth.mode` | `builtin` | `builtin`, `basic`, or `none`. OIDC is under `auth.oidc` |
| `deploymentMode` | `standalone` | `distributed` runs the UI, scheduler, coordinator, and workers as separate Deployments on `ReadWriteMany` storage |
| `image.tag` | chart `appVersion` | Dagu version to run |

Upgrade later with `helm repo update` and the same `helm upgrade --install` command.

## Next Step

Run a first workflow with the [Quickstart](/getting-started/quickstart). Every chart setting, distributed mode, OIDC, and troubleshooting are covered in [Kubernetes (Helm)](/server-admin/deployment/kubernetes). To remove the release, see [Uninstall](/getting-started/installation/uninstall#helm).
