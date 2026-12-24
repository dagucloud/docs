---
description: Set up and test workload identity in the web UI. Create an identity connection, make the cloud trust a DAG, read the answer of the test, and see what needs the CLI.
---

# Workload Identity in the Web UI

You can make a cloud trust a DAG, and test it, on two pages:

| Where the DAG's target is | Page |
|---|---|
| In the DAG file, such as `aws: arn:aws:iam::…` | [The DAG's page](#dag) |
| In an identity connection, which several DAGs can name | [The connection's page](#connection) |

The server must be [connected to Dagu Cloud](/overview/self-host-license#connect-a-server). A free license is enough. Without the connection, both pages say so in place of the script.

## On the DAG's Page {#dag}

Open the DAG, and choose **Workflow** > **Overview**. **Identities** lists each identity that the DAG names, with the steps and secrets that get it. A DAG without `identity` has no such list.

![The identity of the DAG etl: its role, the script to copy, the Test button, and the answer that AWS accepted the token as the role dagu-etl](/identity-dag.png)

Open an identity to [apply the trust](#trust) and [test it](#test).

## With a Connection {#connection}

An identity connection keeps the settings of a target under a name. It holds no secret, and nobody signs in. Creating one needs the role manager or above.

1. Choose **Integrations** > **Connections**, and click **New connection**.
2. Pick **AWS**, **Google Cloud**, **Microsoft Entra ID**, **HashiCorp Vault**, or **OpenID Connect**.
3. Enter a name and the settings, and click **Create**. The role, or the pool provider, need not exist yet: the script creates it.

![The Connect AWS dialog: the name etl-role, the role ARN, the optional region and audience, and the scope One DAG](/identity-connection-new.png)

**Scope** decides which DAGs the cloud trusts:

| Scope | The cloud trusts |
|---|---|
| **One DAG** | Each DAG by its file name. Every DAG needs its own setup |
| **One namespace** | Every DAG of the namespace |
| **The whole server** | Every DAG of the server |

The connection's page then has the setup, the test, and the YAML for the DAG:

![The page of the connection etl-role: the DAG to trust, the CLI and Terraform tabs with the script, the Test button with the answer of AWS, the issuer, subject, and audience, and the YAML to copy](/identity-connection.png)

1. With the scope **One DAG**, enter the DAG under **DAG to trust**.
2. [Apply the trust](#trust), and [test it](#test).
3. Copy the YAML under **Use it in a DAG** into the DAG, or into one of its steps.

An identity connection shows no status, since only a test tells whether the cloud trusts it.

## Apply the Trust {#trust}

Dagu changes nothing in your cloud. Copy one of the forms, read it, and apply it with your own credentials:

| Tab | Use it to |
|---|---|
| **CLI** | Run a script in a Unix shell that is signed in to the cloud. On Windows, that is WSL |
| **Terraform** | Add the trust to your Terraform configuration |
| **Keys only** | Send the server's new public keys after a [key rotation](/features/identity/operate). Only for Google Cloud and Vault, which hold the keys |

An **OpenID Connect** identity has no script. Set the service to accept the issuer, subject, and audience that the page shows.

## Read the Test {#test}

**Test** sends the cloud the token that a run gets, and shows the answer:

| Answer | Meaning |
|---|---|
| **Accepted as** and a name | The cloud trusts the DAG. The name says who the token signs in as |
| **The test failed.** | The cloud refused the token, or the server could not reach it. The page shows the reason, and under **Needed trust** what the cloud must hold. See [Troubleshooting](/features/identity/troubleshooting#refused) |
| **The test cannot tell whether a run gets access.** | The test ends before the point where access is decided. This is so for OpenID Connect, and for Google Cloud without a service account. Run the DAG to find out |

A passed test proves the trust, not the permissions. Those you give to the role in the cloud.

**Test** is missing when:

- your role is below developer, or below admin for a DAG of the shared library
- the page shows a DAG of a [remote node](/server-admin/remote-nodes). Open that server's own UI
- the server is not connected to Dagu Cloud

## Remove a Connection {#remove}

**Remove** on the connection's page deletes the connection only. DAGs that name it fail when they start, and the cloud keeps trusting the server until you remove the trust there.

## What Needs the CLI {#cli}

The web UI does not show or rotate the signing keys:

- `dagu identity show` lists the keys, and says whether Dagu Cloud has them.
- `dagu identity rotate` rotates them, step by step or at once after a leak. See [Runbooks](/features/identity/operate).

## Related

- [Reference](/features/identity/reference): every setting, scope, and command
- [Security Model](/features/identity/security): what a server and its workers can do
