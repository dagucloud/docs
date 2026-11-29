# Migrating from Rundeck

A Rundeck job becomes a Dagu DAG: one YAML file you keep in Git. This page maps Rundeck concepts to Dagu, shows a converted job, and moves jobs a few at a time.

If you want a migration tool for your Rundeck job definitions, or a Rundeck feature you rely on, [request it](https://github.com/dagucloud/dagu/issues).

## How the concepts map

| Rundeck | Dagu |
| --- | --- |
| Job | [DAG](/writing-workflows/basics), one YAML file |
| Job step | [Step](/writing-workflows/basics#steps) |
| Sequential workflow | Steps linked with `depends` |
| Job option | [`params`](/writing-workflows/data-variables) |
| Error handler | `handler_on.failure`, or a step's `retry_policy` and `continue_on` |
| Schedule | [`schedule`](/writing-workflows/scheduling), with `CRON_TZ=` for the time zone |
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

## Example

A nightly deployment job with an option, a retry, and an error handler:

```yaml
type: graph
schedule: "CRON_TZ=Asia/Tokyo 0 2 * * *"
calendar: weekdays

params:
  - name: environment
    default: staging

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

## Running jobs across many nodes

Define the nodes in a [node inventory](/writing-workflows/node-inventory), and select them by label with [`nodes`](/writing-workflows/node-targeting). Dagu connects to inventory nodes over SSH.

### Nodes

Write the resource model's nodes as inventories: a JSON array that `dagu nodes import` reads.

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
- An inventory never holds a secret value. A `password` or `passphrase` given as text is an error.
- To refresh an inventory from its source, write the JSON again and run `dagu nodes import --replace`. A node that keeps its name keeps its trusted host key.

### Node filters

| Rundeck node filter | Dagu selector |
| --- | --- |
| Tags, `tags: a+b` | `nodes: a,b` |
| An attribute, `env: prod` | `env=prod` |
| An excluded tag or attribute, `!tags: dev`, `!env: dev` | `'!dev'`, `'!env=dev'` |
| Names, a regular expression, OR (`tags: a,b`), or every node | No selector term. Add a label to the nodes the filter matched |

- A comma means AND in a Dagu selector and OR in a Rundeck tag filter.
- Keys and values take globs, `*` and `?`, as in `region=us-*`, not regular expressions.
- Selectors match labels, never node names. To run on named nodes once, narrow the run with `--node`.

### Dispatch

| Rundeck job | Dagu |
| --- | --- |
| `nodefilters.dispatch.threadcount` | `nodes.max_concurrent`, 1 to 1000. The default is `1` |
| `nodefilters.dispatch.keepgoing` | `nodes.keep_going`. The default is `false`: no node starts after one fails |
| `sequence.strategy: node-first` | A `node: required` DAG started by `dag.run` with `nodes` |
| `sequence.strategy: step-first` | `nodes` on each command step |
| `rankAttribute`, `rankOrder` | Not supported. Nodes start in name order |
| `successOnEmptyNodeFilter` | Not supported. A step whose selector matches no nodes fails with `selector matched no nodes` |

Node-first: every step runs on one node before the next node starts.

```yaml
params:
  - version: ""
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
  - version: ""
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

In a run bound to an SSH node, steps with no action, `ssh.run`, and `sftp.*` run on the node. Other actions, such as `http.request`, run where the run runs. In a run bound to a worker node, every step runs on that worker.

Dagu inserts `${params.*}` into `run:` as shell text, without escaping. Pass only trusted values, or limit a param with `pattern`.

### Node references

| Rundeck | Dagu, in a bound run |
| --- | --- |
| `${node.name}` | `${node.name}` |
| `${node.hostname}` | `${node.host}`, with the port in `${node.port}` |
| `${node.username}` | `${node.user}` |
| `${node.description}` | `${node.description}` |
| `${node.<attr>}` | `${node.labels.<attr>}` |
| `${node.tags}` | `${node.labels}`: every label, sorted, comma-separated |
| `@node.<attr>@` in a script, `$RD_NODE_*` variables | The same `${node.*}` references, in `run:` commands and scripts |

### Running and retrying

| Rundeck | Dagu |
| --- | --- |
| Changing the target nodes when running a job | `dagu start --node web01 --node web03 deploy`, or `targetNodes` in the API |
| Per-node output of an execution | The run's **Nodes** tab |
| Retry failed nodes | `dagu retry`, or **Retry failed nodes** in the Web UI. Nodes that succeeded keep their results |
| Execute locally | A step without `nodes`. It runs where the run runs |

A worker that sets `worker.id` is a node too, with the worker's labels. A step with `nodes` that matches it runs its child run on that worker. Use `worker_selector` to send a whole DAG to any worker with given labels, without one run per node.

## Other features

- **Delegating jobs to a group.** Put the jobs in their own [workspace](/web-ui/workspaces) and give the group the `operator` role there. Operators run and stop those jobs without editing them. Map identity-provider groups to workspace roles with [OIDC Workspace Access](/server-admin/authentication/oidc-workspace-access). A DAG with a `workspace` label cannot use `nodes` or `node: required`.
- **Plugins.** Use a built-in [step type](/step-types/shell), an official or [custom action](/dagu-actions/custom), or call the same tool from a command.
- **High availability.** A [standby scheduler on shared storage](/server-admin/deployment/high-availability) takes over automatically when the active one stops.
- **Monitoring and alerts.** [Dagu Console](/overview/dagu-cloud) shows every server's runs and failures, and alerts by email, Slack, Microsoft Teams, PagerDuty, or webhook.

SSO, roles, and audit logs come with a [self-host license](/overview/self-host-license).

## Steps

1. List jobs by how often they run and who depends on them. Start with low-risk ones.
2. Export the job definitions as YAML from the Rundeck web console or API.
3. Convert the export to DAG files with a script, or have an [AI client connected over MCP](/ai/#write-workflows-with-an-ai-tool) write each DAG and check it against the server before saving.
4. Run `dagu validate` on every file in CI.
5. Move secrets out of Key Storage.
6. Write the resource model's nodes as inventories, then run `dagu nodes import` and `dagu nodes test`.
7. Run the new DAG alongside the Rundeck job, on a test target or with the Rundeck job's side effects turned off, and compare results.
8. Disable the Rundeck schedule and enable the Dagu one.
9. Set up [backups](/server-admin/backup-restore) and [alerts](/overview/console-monitoring-alerts) before you retire Rundeck.
