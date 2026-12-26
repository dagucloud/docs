---
description: Set up and test workload identity in the web UI. Create an identity connection, make the cloud trust a DAG, and read the answer of the test.
---

# Workload Identity in the Web UI

First, [connect the server to Dagu Cloud](/overview/console-connect). A free license is enough.

## From a DAG {#dag}

Use this when the DAG file has the target, such as `aws: arn:aws:iam::…`.

1. Open the DAG, and choose **Workflow** > **Overview**.
2. Under **Identities**, open the identity.
3. [Set up trust](#trust), then [test it](#test).

While the server is not connected to Dagu Cloud, **Identities** says so above the identities, and runs of the DAG fail.

![The identity of the DAG etl: its role, the script to copy, the Test button, and the answer that AWS accepted the token as the role dagu-etl](/identity-dag.png)

## From a Connection {#connection}

Use a connection to share one target between DAGs. It holds no secret. Creating one needs the role manager or above.

1. Choose **Integrations** > **Connections** > **New connection**, and pick the cloud.
2. Enter the settings, and click **Create**.

   ![The Connect AWS dialog: the name etl-role, the role ARN, the optional region and audience, and the scope One DAG](/identity-connection-new.png)

3. With the scope **One DAG**, enter the DAG under **DAG to trust**.
4. [Set up trust](#trust), then [test it](#test).
5. Copy the YAML under **Use it in a DAG** into the DAG.

![The page of the connection etl-role: the DAG to trust, the CLI and Terraform tabs with the script, the Test button with the answer of AWS, the issuer, subject, and audience, and the YAML to copy](/identity-connection.png)

| Scope | The cloud trusts |
|---|---|
| **One DAG** | One DAG per setup, by its file name |
| **One namespace** | Every DAG in the namespace |
| **The whole server** | Every DAG on the server |

**Remove** deletes the connection, but not the trust in the cloud. Remove that there.

## Set Up Trust {#trust}

Dagu changes nothing in your cloud. Copy one form, and apply it yourself:

| Tab | Use |
|---|---|
| **CLI** | Run it in a Unix shell that is signed in to the cloud. On Windows, use WSL |
| **Terraform** | Add it to your configuration |
| **Keys only** | Google Cloud and Vault: run it after a [key rotation](/features/identity/operate) |

OpenID Connect has no script. Set the service to accept the issuer, subject, and audience on the page.

## Rename a DAG {#rename}

With the scope **One DAG**, the cloud trusts the DAG by its file name. The rename dialog reminds you of that. After the rename:

1. [Set up trust](#trust) again, or the cloud refuses the next run.
2. [Remove the old trust](/features/identity/trust-policies#remove). Otherwise, a new DAG with the old name gets the same access.

## Test {#test}

**Test** sends the cloud the same token that a run gets.

| Answer | Meaning |
|---|---|
| **Accepted as** … | The cloud trusts the DAG. Permissions are separate |
| **The test failed.** | See the reason, **Required trust**, and [Troubleshooting](/features/identity/troubleshooting#refused) |
| **Access could not be confirmed.** | Normal for OpenID Connect, and for Google Cloud without a service account. Run the DAG to check |

The button needs the role developer, or admin for a DAG of the shared library. It is missing for DAGs of a [remote node](/server-admin/remote-nodes): use that server's own UI.

## Keys {#cli}

Showing and rotating the signing keys needs the CLI: `dagu identity show` and `dagu identity rotate`. See [Runbooks](/features/identity/operate).
