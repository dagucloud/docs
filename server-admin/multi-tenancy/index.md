---
description: Decide whether the teams or customers that use Dagu can share one server with namespaces, or need a server each.
---

# Multi-Tenancy

A tenant is a team or customer that must not see or change what belongs to the others. Dagu can separate tenants in two ways:

- **A [namespace](/server-admin/namespaces) for each tenant, on one server.** People see only the DAGs, runs, and secrets of their own namespace. The roles that this needs are part of a [Team or Pro license](/overview/self-host-license).
- **A server for each tenant, on its own machine.** The tenants share no process, file, or key.

## Choose One {#choose}

Choose by who writes DAGs. The steps of a DAG run with the rights of the Dagu server, so a person who writes DAGs in one namespace can read the runs and secrets of all. Roles in the UI do not prevent this.

| Situation | Use |
| --- | --- |
| Teams of one company write their own DAGs, and trust each other with their secrets | [Namespaces](./teams) |
| You write all DAGs. Teams or customers only start them and look at results | [Namespaces](./run-only) |
| Teams of one company write their own DAGs, and must not reach each other's data | [Separate servers](./customers) |
| Customers write their own DAGs, or upload code that DAGs run | [Separate servers](./customers) |
| A contract or a rule demands separate storage or keys | [Separate servers](./customers) |

::: warning One server is not safe for customers who write DAGs
A service where customers write their own DAGs, or upload code to run, needs a server for each customer. No role, sandbox, or setting makes one shared server safe for this.
:::

You can combine both: a server for each customer, and in it a namespace for each team of that customer.

## A Sandbox Does Not Stop DAG Authors {#sandboxes}

A [sandbox](/writing-workflows/sandbox/) keeps what a step runs, such as an AI agent, away from the files and keys of the host. It sees only what the step gives it, such as a working directory. So it protects the server from the agent.

It does not protect the server from the author of the DAG, who decides whether a step uses a sandbox. You cannot require one: there is no server setting for it, and [base config](/server-admin/base-config) cannot set `sandbox`.

[What Isolates What](./isolation) compares namespaces, sandboxes, workers, and servers.

## Separate the Model Accounts Too {#model-accounts}

Tenants whose agents use the same API key share one account at the model provider, even on separate servers. [AI Agents and Model Accounts](./model-accounts) says what that shares and how to separate it.
