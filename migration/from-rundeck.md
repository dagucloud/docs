---
description: Move Rundeck jobs, nodes, node filters, and Key Storage to Dagu DAGs, node inventories, label selectors, and secrets, a few jobs at a time.
---

# Migrating from Rundeck

A Rundeck job becomes a DAG: one YAML file you keep in Git. The resource model becomes a node inventory, node filters become label selectors on the steps that run on those nodes, and Key Storage entries become secrets. Move a few jobs at a time and run each beside its Rundeck job until the results match.

```mermaid
flowchart LR
  J["Job definition"] --> Y["DAG file in Git"]
  N["Resource model"] -->|"dagu nodes import"| I["Node inventory"]
  K["Key Storage"] --> S["Secrets"]
  I -->|"nodes: web,env=prod"| Y
  S --> Y
```

If you want a converter for Rundeck job definitions, or a counterpart for a Rundeck feature you rely on, [request it](https://github.com/dagucloud/dagu/issues).

## How the Concepts Map

| Rundeck | Dagu |
| --- | --- |
| Job | [DAG](/writing-workflows/basics), one YAML file |
| Job step | [Step](/writing-workflows/basics#steps) |
| Sequential strategy | Steps linked with `depends`, or `type: chain` |
| Parallel strategy | Steps with no `depends` between them start together |
| Job option | A [parameter](/writing-workflows/parameters) in `params` |
| Option values, `enforced`, `regex`, `required` | `enum`, `pattern`, and `required` on the parameter |
| Error handler | `handler_on.failure`, or a step's `retry_policy` and `continue_on` |
| Job retry and timeout | DAG-level `retry_policy` and `timeout_sec` |
| Schedule | [`schedule`](/writing-workflows/scheduling), with `CRON_TZ=` for the time zone |
| Job notifications | [Email](/writing-workflows/email-notifications), UI [Notifications](/web-ui/notifications), or [Dagu Console alerts](#monitoring-and-alerts) |
| Activity and execution logs | Run history and per-step logs in the [UI](/overview/web-ui) |
| Nodes and the resource model | [Node inventory](/writing-workflows/node-inventory), imported with `dagu nodes import` |
| Node filter | Label selector in a step's [`nodes`](/writing-workflows/node-targeting) |
| Node dispatch over SSH | A step with `nodes`: one run per matched node |
| One fixed host | [`ssh`](/step-types/ssh), per DAG or per step |
| Agent on a node | [Worker](/server-admin/distributed/) that sets `worker.id`, listed as a [worker node](/writing-workflows/node-inventory#workers-as-nodes) |
| Job reference | [`dag.run`](/writing-workflows/sub-dags) step |
| Key Storage | [Secrets](/writing-workflows/secrets). Inventory nodes name them as `{"secret": "<ref>"}` |
| Webhook | [Webhooks](/server-admin/authentication/webhooks) |
| Project | [Workspace](/web-ui/workspaces) |
| Job definitions in the database | Files in Git, checked with `dagu validate` |

A Rundeck `crontab` string has seconds and year fields. Drop both for `schedule`, which takes 5 fields, and write days of the week as names (`MON-FRI`), since Quartz numbers them 1 to 7 from Sunday: `0 0 2 ? * MON-FRI *` becomes `0 2 ? * MON-FRI`.

## Convert a Job

A nightly deployment job with an option, a retry, and an error handler:

```yaml
schedule: "CRON_TZ=Asia/Tokyo 0 2 * * *"
calendar: weekdays

params:
  - name: environment
    default: staging
    enum: [staging, production]

ssh:
  user: deploy
  host: app01.example.internal
  key: /etc/dagu/keys/deploy

steps:
  - id: stop_app
    run: sudo systemctl stop myapp

  - id: migrate
    run: /opt/myapp/bin/migrate --env "${params.environment}"
    depends: stop_app
    retry_policy:
      limit: 3
      interval_sec: 30

  - id: start_app
    run: sudo systemctl start myapp
    depends: migrate

handler_on:
  failure:
    run: /opt/ops/page-oncall.sh
```

Every step runs on `app01` over SSH. `calendar: weekdays` keeps the schedule to Monday through Friday. Dagu inserts `${params.*}` into `run:` as shell text, without escaping: limit free-text parameters with `enum` or `pattern`.

## Run a Job on Many Nodes

Put the nodes in a [node inventory](/writing-workflows/node-inventory), a list of hosts with labels, and select them by label with [`nodes`](/writing-workflows/node-targeting) on a step. Dagu connects to inventory nodes over SSH, and starts one child run for each matched node that is not disabled. That run is bound to the node: its commands run there, and its steps can read the node's name and labels.

### Import the Nodes {#nodes}

Write the resource model as a JSON array of inventories, which `dagu nodes import` reads:

| Rundeck node | Inventory node |
| --- | --- |
| `nodename` | `name`: a letter or digit, then letters, digits, `-`, `_`, or `.`; unique across inventories |
| `hostname`, `host:port` | `host`, `port` (default `22`) |
| `username` | `user` |
| `description` | `description` |
| `tags` | One label per tag, such as `web` |
| Another attribute, `env: prod` | A label, `env=prod` |
| `ssh-key-storage-path` | `key`: `{"secret": "<ref>"}`, or a path to a key file |
| `ssh-password-storage-path`, `ssh-key-passphrase-storage-path` | `password`, `passphrase`: `{"secret": "<ref>"}` only |
| Settings every node shares | `defaults`; `defaults.labels` are added to each node's labels |

```json
[
  {
    "name": "production",
    "defaults": {
      "user": "deploy",
      "key": { "secret": "ssh/deploy-key" },
      "labels": ["env=prod"]
    },
    "nodes": [
      { "name": "web01", "host": "10.0.1.11", "labels": ["web"] },
      { "name": "web02", "host": "10.0.1.12", "labels": ["web", "canary"] },
      { "name": "db01", "host": "db01.internal", "port": 2222, "labels": ["db"] }
    ]
  }
]
```

```bash
dagu nodes import inventories.json --dry-run   # check, store nothing
dagu nodes import inventories.json
dagu nodes test --labels web                   # asks before it trusts a host key
dagu nodes list --labels 'web,!canary'
```

- Label keys and values are lowercased. Rewrite an attribute value that holds a space or another character labels do not allow, such as `osName: Mac OS X` as `osname=mac-os-x`.
- An inventory holds secret refs, never secret values. A `password` or `passphrase` given as text is an error.
- To refresh an inventory from its source, write the JSON again and run `dagu nodes import --replace`. A node that keeps its name keeps its trusted host key.

### Rewrite Node Filters as Selectors {#node-filters}

| Rundeck node filter | Dagu selector |
| --- | --- |
| Tags, `tags: a+b` | `nodes: a,b` |
| An attribute, `env: prod` | `env=prod` |
| An excluded tag or attribute, `!tags: dev`, `!env: dev` | `'!dev'`, `'!env=dev'` |
| Names, a regular expression, OR (`tags: a,b`), or every node | A label you add to the nodes the filter matched |

- A comma means AND in a Dagu selector and OR in a Rundeck tag filter.
- Keys and values take the globs `*` and `?`, as in `region=us-*`.
- Selectors match labels. To run on named nodes once, narrow the run with `dagu start --node`.

### Choose the Order of Nodes and Steps {#dispatch}

Rundeck's node-first and step-first strategies both map to `nodes`:

```mermaid
flowchart LR
  NF(["Node-first"]) --> A1["web01<br/>install, restart"] --> A2["web02<br/>install, restart"]
  SF(["Step-first"]) --> B1["stop<br/>web01 and web02"] --> B2["start<br/>web01 and web02"]
```

| Rundeck job | Dagu |
| --- | --- |
| `nodefilters.dispatch.threadcount` | `nodes.max_concurrent`, 1 to 1000. Default `1` |
| `nodefilters.dispatch.keepgoing` | `nodes.keep_going`. Default `false`: no node starts after one fails |
| `sequence.strategy: node-first` | A `node: required` DAG started by `dag.run` with `nodes` |
| `sequence.strategy: step-first` | `nodes` on each command step |
| `rankAttribute`, `rankOrder` | No setting: nodes start in name order |
| `successOnEmptyNodeFilter` | No setting: a step whose selector matches no nodes fails with `selector matched no nodes` |

Node-first: every step runs on one node before the next node starts.

```yaml
params:
  - name: version
    required: true
    pattern: "^[0-9][0-9.]*$"
steps:
  - id: deploy
    action: dag.run
    with:
      dag: deploy-one
      params:
        version: ${params.version}
    nodes:
      labels: web,env=prod
      max_concurrent: 1             # threadcount
      keep_going: false             # keepgoing
---
name: deploy-one
node: required
params:
  - name: version
    required: true
steps:
  - id: install
    run: sudo apt-get install -y "app=${params.version}"
  - id: restart
    depends: [install]
    run: sudo systemctl restart app
```

Step-first: each step runs on all its nodes before the next step starts.

```yaml
steps:
  - id: stop
    run: sudo systemctl stop app
    nodes:
      labels: web,env=prod
      max_concurrent: 5
  - id: start
    depends: [stop]
    run: sudo systemctl start app
    nodes:
      labels: web,env=prod
      max_concurrent: 5
```

What runs on the node depends on its kind:

- **SSH node:** steps without an `action`, such as `run:`, and `ssh.run` and `sftp.*` steps run on the node. Other actions, such as `http.request`, run on the machine that runs the DAG.
- **[Worker node](/writing-workflows/node-inventory#workers-as-nodes):** every step runs on that worker. A worker that sets `worker.id` is such a node, with the worker's labels. To send a whole DAG to any worker with given labels, without one run per node, use `worker_selector` instead.

### Read the Node's Name and Labels {#node-references}

These references work in a run that is bound to a node:

| Rundeck | Dagu |
| --- | --- |
| `${node.name}` | `${node.name}` |
| `${node.hostname}` | `${node.host}`, with the port in `${node.port}` |
| `${node.username}` | `${node.user}` |
| `${node.description}` | `${node.description}` |
| `${node.<attr>}` | `${node.labels.<attr>}` |
| `${node.tags}` | `${node.labels}`: every label, sorted, comma-separated |
| `@node.<attr>@` in a script, `$RD_NODE_*` variables | The same `${node.*}` references, in `run:` commands and scripts |

### Run and Retry on Selected Nodes {#running-and-retrying}

| Rundeck | Dagu |
| --- | --- |
| Changing the target nodes when running a job | `dagu start --node web01 --node web03 deploy`, or `targetNodes` in the API |
| Per-node output of an execution | [The run's **Log** tab](/writing-workflows/node-targeting#node-output) |
| Retry failed nodes | `dagu retry`, or **Retry failed nodes** in the UI. Nodes that succeeded keep their results |
| Execute locally | A step without `nodes`. It runs on the machine that runs the DAG |

## Access and Availability

- **Delegate jobs to a group.** Put the jobs in their own [workspace](/web-ui/workspaces) and give the group the `operator` role there: operators run and stop those jobs without editing them. Map identity-provider groups to workspace roles with [OIDC Workspace Access](/server-admin/authentication/oidc-workspace-access). Validation refuses a `workspace` label on a DAG that uses `nodes` or `node: required`, so keep those DAGs outside workspaces.
- **Plugins.** Use a built-in [step type](/step-types/shell), an official or [custom action](/dagu-actions/custom), or call the same tool from a command.
- **High availability.** A [standby scheduler on shared storage](/server-admin/deployment/high-availability) takes over when the active one stops.

SSO, role-based access, and audit logs need a [self-host license](/overview/self-host-license).

## Monitoring and Alerts

[Dagu Console](/overview/console-monitoring) shows every server's runs and failures in one place. It alerts when a run fails, a scheduled run does not start, a workflow misses its deadline, or a run takes far longer than usual, by email, Slack, Microsoft Teams, Google Chat, Discord, PagerDuty, or webhook. Missed-schedule, deadline, and running-too-long alerts need a Team or Pro plan, or a trial. See [Alerts and Email](/overview/console-monitoring-alerts).

With [Remote MCP](/overview/cloud-remote-access) on, members retry and stop runs from Console, and AI clients connected to Dagu Cloud over [MCP](/mcp/dagu-cloud) read logs and act on runs.

## Move Jobs Step by Step

1. List jobs by how often they run and who depends on them. Start with low-risk ones.
2. Export the job definitions as YAML from the Rundeck web console or API.
3. Convert the export to DAG files with a script, or have an [AI client connected over MCP](/ai/#write-workflows-with-an-ai-tool) write each DAG and check it against the server before saving.
4. Run `dagu validate` on every file in CI.
5. Move secrets out of Key Storage.
6. Write the resource model as inventories, then run `dagu nodes import` and `dagu nodes test`.
7. Run the new DAG beside the Rundeck job, on a test target or with the Rundeck job's side effects turned off, and compare results.
8. Disable the Rundeck schedule and let the Dagu schedule take over.
9. Set up [backups](/server-admin/backup-restore) and [alerts](/overview/console-monitoring-alerts) before you retire Rundeck.
