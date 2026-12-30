---
description: Set up one Dagu server for several teams, with a namespace, roles, secrets, and a model connection for each, and limits so that one team does not take all the capacity.
---

# Share a Server Between Teams

Give each team a [namespace](/server-admin/namespaces) on one server. The people of a team then see only its DAGs, runs, and secrets.

Use this only when everyone who writes DAGs may reach the data of all teams. [Choose One](./#choose) explains why.

## Before You Start {#requirements}

- [Built-in authentication](/server-admin/authentication/builtin) or single sign-on is on. Without sign-in, everyone is an admin.
- The server has a [Team or Pro license](/overview/self-host-license), which roles need.
- You are an admin.

## Set Up a Team {#set-up}

Repeat these steps for each team. The example is a team named `intraday`.

### 1. Create the Namespace {#create}

[Create a namespace](/server-admin/namespaces#create) with the name `intraday`, and select it at the top of the navigation. The pages in the next steps then show this namespace.

### 2. Add Its People {#people}

Open **Administration** > **Users**, and add or edit each person:

1. Set **Server-wide role** to **None, namespace roles only**.
2. Under **Namespace roles**, select `intraday`, and pick a role.

| Person | Role |
| --- | --- |
| Manages the team's secrets and connections | `manager` |
| Writes DAGs | `developer` |
| Starts DAGs and approves steps | `operator` |
| Looks at runs and logs | `viewer` |

With single sign-on, [map a group](/server-admin/namespaces#groups) of your identity provider to the namespace instead.

### 3. Add Its Settings {#settings}

A new namespace starts without base config, secrets, and profiles. A `manager` of the team adds what it needs:

- **Defaults of all its DAGs**: [base config](/server-admin/base-config)
- **Passwords and tokens**: [secrets](/web-ui/secrets)
- **Accounts of other services and model providers**: [connections](/features/connections/)

### 4. Add Its DAGs {#dags}

The team creates DAGs in the UI, or an admin connects a [Git repository](/server-admin/namespaces#git-sync) to the namespace. DAGs that every team needs go to the [library](/server-admin/namespaces#library).

### 5. Check It {#check}

Sign in as a test user with the same roles, in a private browser window. **Workflows** and **Executions** must show only the DAGs and runs of this team, and the library.

## Share the Capacity {#capacity}

All teams use the same server and workers, and Dagu has no limit for the runs of one namespace. A [queue](/server-admin/queues) for each team comes closest:

```yaml
# config.yaml
queues:
  config:
    - name: intraday
      max_concurrency: 4
```

```yaml
# namespaces/intraday/base.yaml
queue: intraday
```

At most four queued runs of the team then execute at the same time. The limit depends on the team:

- A run that starts at once, such as with `dagu start`, does not wait and does not count.
- A DAG can name another queue in its own file.

To limit what single runs and steps take, set [`worker.max_active_runs`](/server-admin/distributed/workers/#settings) on each worker, and [`cpus`, `memory`, and `disk`](/writing-workflows/sandbox/resources) of a sandbox.

## What the Teams Notice of Each Other {#side-effects}

- **Queues in `config.yaml`:** a team sees how many runs of other teams are in them, but not which.
- **Pausing the scheduler** stops the schedules of all teams.
- **An upgrade or restart** affects all teams at the same time.
- **Library DAGs, notification channels, and business calendars** are the same for all. Every user can read the library DAGs. A `developer` or `manager` of any team also sees the names of the channels.
- **The [Prometheus metrics](/server-admin/prometheus-metrics)** name the DAGs of all teams. Anyone with a server-wide role can read them, and everyone can when they are public.

## Tenants That Do Not Write DAGs {#tenants-without-authors}

When you write all DAGs, tenants can share a server even if they do not trust each other. Give their people only `operator` or `viewer`, in their own namespace. They [notice of each other](#side-effects) what teams do, so do not put the name of a customer into a library DAG.

Then check that no tenant can put code into your DAGs:

- **Parameters:** in a shell command on Linux or macOS, read them as `"$name"`. With `${params.name}`, and in every command for a container, SSH, or another language, the value becomes part of the command and can run as code. Limit it there with an [`enum` or `pattern`](/writing-workflows/parameters), or see [Untrusted Values in Commands](/writing-workflows/quoting-and-escaping#quoting-does-not-sanitize-inserted-values).
- **Text and files from a tenant:** an agent can follow instructions hidden in them. Run it in a [sandbox without a name](/writing-workflows/sandbox/reuse#named-or-temporary), which is deleted after the run. Give it a working directory and credentials for this tenant alone.
- **Code from a tenant:** if a step runs or builds it, use [separate servers](./customers). Files that an agent changed after it read text from a tenant count as such code.
