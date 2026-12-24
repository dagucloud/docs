---
description: Let DAGs sign in to Azure as an app registration or a managed identity, without a client secret. Create the federated credential with a script or Terraform, narrow it to one DAG, and remove it.
---

# Set Up Azure

A DAG signs in as an app registration or a managed identity. No client secret is stored anywhere.

This page was tested with stand-ins for the Azure CLI and for Microsoft Entra ID, not with an Azure tenant.

## Before You Start

- [Connect the server to Dagu Cloud](/overview/self-host-license#connect-a-server). A free license is enough.
- In a terminal, sign in the Azure CLI to the tenant. On Windows, use WSL. You need the right to change the app registration or the managed identity.
- Have the client ID of an app registration with a service principal, or of a managed identity.

## 1. Name the Application

Save this DAG as `etl`:

```yaml
identity:
  azure:
    tenant_id: 11111111-2222-3333-4444-555555555555
    client_id: 66666666-7777-8888-9999-000000000000

steps:
  - id: list
    run: |
      az login --service-principal -u "$AZURE_CLIENT_ID" -t "$AZURE_TENANT_ID" \
        --federated-token "$(cat "$AZURE_FEDERATED_TOKEN_FILE")"
      az storage blob list --account-name exampleraw --container-name daily --auth-mode login
```

The Azure SDKs find the token by themselves. The Azure CLI does not, so the step logs in first.

**By default, Azure trusts every DAG of the server that has no `workspace` label**, not only this one, because an application holds [at most 20 federated credentials](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations). To trust this DAG alone, add `scope: dag` below `client_id`.

## 2. Create the Trust {#trust}

1. Open the DAG in the web UI, and choose **Workflow** > **Overview**.
2. Under **Identities**, open **Microsoft Entra ID**.
3. Copy the script, read it, and run it in the terminal that is signed in to Azure.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

```bash
dagu identity setup etl > setup.sh
sh setup.sh   # read it first
```

```text
Issuer:     https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:    server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default
Provider:   azure
Tenant ID:  11111111-2222-3333-4444-555555555555
Client ID:  66666666-7777-8888-9999-000000000000
Audience:   api://AzureADTokenExchange
Scope:      namespace
...
Once per server: nothing. Azure trusts each sub by itself.
...
Per namespace: the application trusts its sub.
```

:::

The script adds a federated credential to the app registration or the managed identity. It finds out which of the two the client ID names.

## 3. Assign a Role

The setup grants none. Give the application the access that the DAG needs, for example:

```bash
az role assignment create \
  --assignee 66666666-7777-8888-9999-000000000000 \
  --role "Storage Blob Data Reader" \
  --scope /subscriptions/<subscription>/resourceGroups/<group>/providers/Microsoft.Storage/storageAccounts/exampleraw
```

## 4. Test and Run

Click **Test** below the script. **Accepted as** means that Azure trusts the DAG. Then run the DAG.

::: details With the CLI

[Sign the command in to your server](/features/identity/#cli) once. Then:

```bash
dagu identity test etl
```

```text
Issuer:       https://console.dagu.sh/oidc/servers/01a2a6c1-6296-7acd-93df-e82be1f00761
Subject:      server:01a2a6c1-6296-7acd-93df-e82be1f00761:namespace:default
Audience:     api://AzureADTokenExchange
Accepted as:  66666666-7777-8888-9999-000000000000
```

```bash
dagu start etl
```

:::

Azure can refuse a new federated credential for [some minutes](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations). If the test fails with `AADSTS70021`, repeat it.

## Add Another DAG

With the default scope, name the same `client_id` in the second DAG. It needs no setup.

With `scope: dag`, run the setup for each DAG. Each one takes one of the 20 credentials.

## Use Terraform

Choose the **Terraform** tab above the script and copy the configuration. With the CLI:

```bash
dagu identity setup etl --format terraform > dagu-etl.tf
```

This form is for app registrations. For a managed identity, use the script, or put the same values into an `azurerm_federated_identity_credential`.

## Remove the Trust {#remove}

List the credentials of the application, then delete the one with the `sub`:

```bash
az ad app federated-credential list \
  --id 66666666-7777-8888-9999-000000000000 --query "[].{name:name, subject:subject}"
az ad app federated-credential delete \
  --id 66666666-7777-8888-9999-000000000000 --federated-credential-id <name>
```

For a managed identity, use `az identity federated-credential list` and `delete` with its `--identity-name` and `--resource-group`.

Tokens that a step already has work until they expire. To take their access away now, see [Stop a Stolen Identity](/features/identity/security#stop-a-stolen-identity).
