---
description: Let customers or teams start your DAGs and see their own results on one shared Dagu server, and keep what they enter or upload from running as code.
---

# Tenants Who Only Run DAGs

When you write all DAGs, and your tenants only start them and look at the results, the tenants can share one server. This also holds for customers who do not trust each other. Each tenant gets a [namespace](/server-admin/namespaces), and a role that cannot change DAGs.

Use [a server for each tenant](./customers) instead when:

- a tenant writes or changes DAGs
- a step runs or builds code from a tenant, such as an uploaded script or repository
- a contract or a rule demands separate storage or keys

You need [the same as for teams](./teams#requirements): a sign-in, a license, and the admin role.

## Set Up a Tenant {#set-up}

The example is a customer named `acme`.

1. [Create a namespace](/server-admin/namespaces#create) with the name `acme`.
2. Add the people of the customer in **Administration** > **Users**. Set **Server-wide role** to **None, namespace roles only**. Under **Namespace roles**, select `acme` with one of these roles:

   | Role | The person can |
   | --- | --- |
   | `operator` | Start, stop, and retry runs, approve steps, and see runs and logs |
   | `viewer` | See runs and logs |

   Both roles can also read the YAML of the DAGs in the namespace and in the library.

   Never give a tenant `developer` or a higher role. It can write DAGs, and through them read the data of all tenants.
3. Add the secrets and connections for this customer to its namespace.
4. Add the DAGs. Put a DAG for this customer into its namespace, and one that several customers use into the [library](/server-admin/namespaces#library). Every user can read the library, so keep names and details of customers out of it.
5. Sign in as a test user with the same role, in a private browser window. Only the DAGs and runs of `acme`, and the library, must be visible.

## Keep Input From Running as Code {#input}

A tenant who gets a command of their own into a step can do what a DAG author can. Check each DAG that takes something from a tenant:

- **Parameters:** in a shell command on Linux or macOS, read them as `"$name"`. With `${params.name}`, and in every command for a container, SSH, or another language, the value becomes part of the command and can run as code. Limit it there with an [`enum` or `pattern`](/writing-workflows/parameters), or see [Untrusted Values in Commands](/writing-workflows/quoting-and-escaping#quoting-does-not-sanitize-inserted-values).
- **Text and files that an agent reads:** the agent can follow instructions hidden in them. Run it as [Keep Agents Apart on One Server](./model-accounts#agents) describes: in a sandbox without a name, with a working directory and credentials for this tenant alone, and with a list of the destinations that it may reach.
- **Files that such an agent changed:** treat them as code from the tenant, and do not run or build them on a shared server.

A sandbox runs on the same host as the data of all tenants. If a [flaw in its isolation](/writing-workflows/sandbox/security#if-a-flaw-breaks-the-isolation) must not expose other customers, use [separate servers](./customers).

## What Tenants Still Share {#shared}

Tenants use the same scheduler, workers, CPU, and memory, and an upgrade or restart affects them all. See [Share the Capacity](./teams#capacity) and [What the Teams Notice of Each Other](./teams#side-effects).
