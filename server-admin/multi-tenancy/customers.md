---
description: Run a separate Dagu server on its own machine for each customer or team that must not reach the others, and manage the servers together.
---

# A Server for Each Customer

Give each customer who writes DAGs, or uploads code that DAGs run, a Dagu server on a machine of its own. The code of a customer then reaches only that machine, and what its network and accounts allow. Customers who only start your DAGs can [share one server](./teams#tenants-without-authors).

The same setup separates teams of one company that must not reach each other's data.

## Set Up a Customer {#set-up}

1. **Create a machine**, physical or virtual, and install Dagu as a [service](/server-admin/deployment/) with a user of its own. A step can read the files and reach the local ports that this user can. A sandbox alone is [not enough between customers](/writing-workflows/sandbox/security#if-a-flaw-breaks-the-isolation).
2. **Start with an empty data directory.** Dagu then makes a new encryption key, unless you set `DAGU_ENCRYPTION_KEY`. A copy of another customer's data directory can contain that customer's key and secrets.
3. **Block connections** between the machines of different customers in your firewall or cloud network. Dagu needs none.
4. **Add workers** for this customer alone, if you need any. A step can read the credential of its worker, and with it take runs that wait for a worker, and get their access tokens. Add each worker with an [invite](/server-admin/distributed/workers/add-and-remove), and [refuse plaintext and unknown callers](/server-admin/distributed/transport-security#before-production).
5. **Use separate accounts** for Git, clouds, and [model providers](./model-accounts). A shared token gives one customer access to what the others keep in that service.
6. **Serve the UI** at an [HTTPS address](/server-admin/authentication/tls) of its own, and add the customer's people as [users](/server-admin/authentication/user-management). Without a [Team or Pro license](/overview/self-host-license), each of them is an admin of this server.
7. **[Back up](/server-admin/backup-restore)** the server to a place that the other customers cannot read. A backup can contain the encryption key.

For more customers, automate these steps with a script or a machine image. Keep credentials out of the shared `config.yaml`, and add those of each customer at the end.

## Manage Several Servers {#manage}

| To | Use |
| --- | --- |
| See the state of all servers and get alerts | [Dagu Console](/overview/console-monitoring). Each server takes one [slot](/overview/console-servers#slots) |
| Open and control the servers from one UI | [Remote nodes](/server-admin/remote-nodes), on a server of your own |
| Give the same DAGs to all customers | One Git repository, which each server pulls with [Git Sync](/server-admin/git-sync#read-only-servers) and a read-only token |
| Upgrade | The [upgrade procedure](/server-admin/upgrades), one server at a time |

::: warning Do not run DAGs of customers on your own server
It stores a credential for the server of every customer. A step on it can read them all.
:::
