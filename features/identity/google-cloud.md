---
description: Let a DAG work as a Google Cloud service account, or with a role of its own, without a service account key. Create the pool and provider with a script or Terraform, add a second DAG, and remove the trust.
---

# Set Up Google Cloud

A DAG exchanges its token for the access of a service account. No service account key is stored anywhere.

This page was tested with the `gcloud` CLI against a stand-in for Google Cloud, not with a Google Cloud project.

## Before You Start

- [Connect the server to Dagu Cloud](/overview/self-host-license#connect-a-server). A free license is enough.
- In a terminal, sign in `gcloud` as an admin of the project. On Windows, use WSL. You need the right to create workload identity pools and to change the policy of the service account.
- Turn on the APIs that the exchange uses:

  ```bash
  gcloud services enable iam.googleapis.com cloudresourcemanager.googleapis.com \
    iamcredentials.googleapis.com sts.googleapis.com --project=example-plant
  ```

## 1. Name the Service Account

Save this DAG as `etl`. The service account must exist. The setup creates the pool `dagu` and its provider `prod`:

```yaml
identity:
  gcp:
    pool_provider: projects/123456789/locations/global/workloadIdentityPools/dagu/providers/prod
    service_account: dagu-etl@example-plant.iam.gserviceaccount.com
    project: example-plant

steps:
  - id: list
    run: gcloud storage ls gs://example-raw
```

`pool_provider` holds the **number** of the project, not its ID. Use one provider for each Dagu server.

## 2. Create the Trust {#trust}

1. Open the DAG in the web UI, and choose **Workflow** > **Overview**.
2. Under **Identities**, open **Google Cloud**.
3. Copy the script, read it, and run it in the terminal that is signed in to Google Cloud.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

```bash
dagu identity setup etl > setup.sh
sh setup.sh   # read it first
```

```text
Created workload identity pool [dagu].
Created workload identity pool provider [prod].
Once per server: the pool provider accepts the tokens of this Dagu server.
...
Updated IAM policy for serviceAccount [dagu-etl@example-plant.iam.gserviceaccount.com].
...
Per DAG: its sub has the access.
```

:::

You can run the script again at any time. It keeps the audiences, the attribute mapping, and the condition of a provider that exists, and gives it the server's current keys.

The DAG now has every role of the service account.

## 3. Test and Run

Click **Test** below the script. **Accepted as** means that Google Cloud trusts the DAG. Then run the DAG.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

```bash
dagu identity test etl
```

```text
Issuer:       https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:      server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default:dag:etl
Audience:     https://iam.googleapis.com/projects/123456789/locations/global/workloadIdentityPools/dagu/providers/prod
Accepted as:  dagu-etl@example-plant.iam.gserviceaccount.com
```

```bash
dagu start etl
```

:::

`gcloud`, `bq`, and Google's client libraries work in the step without a login.

## Without a Service Account

Leave out `service_account`, and the DAG gets a role on the project for itself. Save the copied script as `setup.sh`, and name the role when you run it:

```bash
DAGU_ROLE=roles/storage.objectViewer sh setup.sh
```

Here the test shows only that Google Cloud accepts the token. It cannot show whether the DAG has the role; a run does.

## Add Another DAG

Name the same provider and service account in the second DAG, here `report`, and [create its trust](#trust) in the same way.

Both DAGs now have the same access. For other access, name another service account.

## Use Terraform

Choose the **Terraform** tab above the script and copy the configuration. With the CLI:

```bash
dagu identity setup etl --format terraform > dagu-etl.tf
```

The file has a part per server, the pool and its provider, and a part per DAG. Keep the first part in one configuration only.

## When the Server's Key Changes {#keys}

Google Cloud holds a copy of the server's public keys. It never fetches them, so it does not depend on Dagu Cloud, and it must get the new key from you at each rotation:

Choose the **Keys only** tab above the script, and run what it shows. With the CLI:

```bash
dagu identity setup etl --format keys > keys.sh
sh keys.sh   # read it first
```

Once for each provider is enough, with any DAG that uses it. The [runbooks](/features/identity/operate) say when.

## Remove the Trust {#remove}

**One DAG.** Use the `sub` that `dagu identity test` prints:

```bash
gcloud iam service-accounts remove-iam-policy-binding \
  dagu-etl@example-plant.iam.gserviceaccount.com --project=example-plant \
  --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/projects/123456789/locations/global/workloadIdentityPools/dagu/subject/<sub>"
```

**The whole server.** Google Cloud then refuses every new token of this server:

```bash
gcloud iam workload-identity-pools providers delete \
  projects/123456789/locations/global/workloadIdentityPools/dagu/providers/prod
```

Google Cloud keeps the name of a deleted provider [for 30 days](https://docs.cloud.google.com/iam/docs/manage-workload-identity-pools-providers). Until then, use another name for a new one.

Credentials that a step already has work until they expire. To end them now, see [Stop a Stolen Identity](/features/identity/security#stop-a-stolen-identity).
