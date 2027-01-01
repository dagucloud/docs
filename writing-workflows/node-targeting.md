---
description: Run a step on every node a label selector matches, run a whole workflow node by node, and narrow or retry runs by node.
---

# Node Targeting

A step with `nodes` runs once on every machine whose labels match, for example on all web servers in production. A **node** is such a machine: an SSH host in the [node inventory](/writing-workflows/node-inventory), or a worker that sets an ID. To run a whole workflow node by node, give its DAG `node: required` and start it from a `dag.run` step with `nodes`.

Dagu starts a run for each node, and that run is **bound** to the node: its commands run on the node, and its fields can read the name and labels of the node.

```mermaid
flowchart LR
    S["Step<br/>nodes: web"] --> M{Match labels}
    M --> A[Child run<br/>bound to web01]
    M --> B[Child run<br/>bound to web02]
    A -- SSH --> H1[web01]
    B -- SSH --> H2[web02]
```

## Run a Step on Matched Nodes

```yaml
steps:
  - id: clean_cache
    run: rm -rf /tmp/app-cache
    nodes: web,env=prod
```

When the step starts, after its dependencies and preconditions, Dagu matches the selector against the nodes. Each matched node that is not disabled gets a child run, and the `run` command runs on the node over SSH. The run's **Log** tab shows [the output of each node](#node-output), and its **Nodes** tab the status of all of them.

## Selectors

A selector is a list of terms, separated by commas. A node must match all of them. The [syntax](/writing-workflows/labels#filter-syntax) is that of `dagu history --labels`.

| Term | Matches |
| --- | --- |
| `web` | Nodes with the label `web` |
| `env=prod` | Nodes with `env` set to `prod` |
| `region=us-*` | Globs with `*` and `?`, in keys and values |
| `!canary`, `!env=dev` | Nodes that do not match the term |

Selectors match labels, never node names. To run on named nodes, [narrow the run](#narrow-a-run-to-listed-nodes).

`nodes` takes a string, a list of terms, or an object:

```yaml
steps:
  - id: as_string
    run: uptime
    nodes: web,env=prod

  - id: as_list
    run: uptime
    nodes: [web, "!canary"]

  - id: as_object
    run: uptime
    nodes:
      labels: web,env=prod
      max_concurrent: 5
      keep_going: true
```

| Field | Default | Meaning |
| --- | --- | --- |
| `labels` | Required | A selector, as a string or a list of terms |
| `max_concurrent` | `1` | Nodes running at once, 1 to 1000. `defaults.max_concurrent` does not apply. |
| `keep_going` | `false` | Whether the remaining nodes start after one fails |

Quote a selector that starts with `!`, since YAML reads a leading `!` as a tag.

- **References**: a selector can hold references, such as `env=${params.env}`. Each referenced part must resolve to one label key or value, so `prod` works and `prod,!canary` fails. Such a selector is checked when the step starts; every other selector is checked by `dagu validate`.
- **Limits**: a step fails before any node starts when it matches no nodes (`selector matched no nodes`), only [disabled nodes](/writing-workflows/node-inventory#disabled-nodes), or more than 1,000.

## Steps That Can Run on Nodes

`nodes` works on these steps:

| Step | What happens for each node |
| --- | --- |
| `run`, `command`, or `script` without an `action`, and `ssh.run` | The command runs on the node |
| `sftp.upload`, `sftp.download` | Files are copied to or from the node |
| `dag.run` | A child workflow runs. See [Run a Workflow on Each Node](#run-a-workflow-on-each-node) |

Commands and file transfers read the params, env, and outputs of earlier steps, as they do without `nodes`. The other settings of the step apply as follows:

- `timeout_sec` and `retry_policy` apply to each node separately. On a `dag.run` step, they apply to the step as a whole.
- `depends`, `preconditions`, `continue_on`, and `output` apply to the step as a whole.
- A DAG-level `ssh` or `container` does not apply to a step with `nodes`.

A download needs a different destination for each node, so use `${node.name}` in the path:

```yaml
steps:
  - id: collect_logs
    action: sftp.download
    with:
      source: /var/log/app/app.log
      destination: /srv/logs/${node.name}/app.log
    nodes: web
```

## Concurrency and Failures

Nodes start in name order, one at a time unless you set `max_concurrent`. When a node fails, `keep_going` decides what happens to the others:

- **`keep_going: false`**, the default: the nodes that are running finish, and the rest do not start.
- **`keep_going: true`**: every node runs.

In both cases, the step fails when a node failed, and `continue_on` decides whether later steps run. When you abort the step, Dagu aborts the child runs that are running and starts no others.

## Results of All Nodes {#aggregate-output}

The step writes one JSON object with the results of all nodes to stdout, in the format of [`parallel`](/writing-workflows/sub-dags#running-children-in-parallel). It has one entry per matched node, in name order, and each entry names its node in `node`. A node that did not run has the status `not_started`, `disabled`, or `removed`, and counts in `summary.total` only. When the object would exceed `max_output_size`, the entries leave out their outputs; each child run keeps its own.

::: details Example

```json
{
  "summary": {"total": 3, "succeeded": 1, "failed": 1},
  "results": [
    {"node": "web01", "name": "deploy-one", "dagRunId": "...", "status": "failed"},
    {"node": "web02", "status": "disabled"},
    {"node": "web03", "name": "deploy-one", "dagRunId": "...", "status": "not_started"}
  ],
  "outputs": []
}
```

:::

## Run a Workflow on Each Node

To run several steps on one node before the next node starts, put them in a `node: required` DAG and start it from a `dag.run` step with `nodes`:

```yaml
params:
  - version: ""
steps:
  - id: rollout
    action: dag.run
    with:
      dag: deploy-one
      params:
        version: ${params.version}
    nodes:
      labels: web,env=prod
      max_concurrent: 1
---
name: deploy-one
node: required
params:
  - version: ""
steps:
  - id: drain
    action: http.request
    with:
      method: POST
      url: https://lb.internal/pools/web/${node.name}/drain
  - id: install
    depends: [drain]
    run: sudo apt-get install -y "app=${params.version}"
  - id: restart
    depends: [install]
    run: sudo systemctl restart app
```

`http.request` runs where the run runs. The `run` steps run on the node over SSH.

- The child DAG must declare `node: required`, or the step fails before any child starts. `required` is the only value.
- The child reads only the params passed under `with.params`.

To run one step on every node before the next step starts, set `nodes` on each command step instead.

### Start the Workflow on One Node

You can also start a `node: required` DAG on its own, on exactly one node. The run is bound to that node. In the UI, choose the node in the **Node** field of the run dialog, which suggests enabled nodes and online workers. On the command line, use `--node`:

```bash
dagu start --node tokyo-web01 deploy-one
```

## Node References

In a bound run, every field that takes references can read the node:

| Reference | Value |
| --- | --- |
| `${node.name}` | Node name |
| `${node.host}` | Host. For a worker node, the host its worker reports |
| `${node.port}` | Port, `22` when the node sets none. Empty for a worker node |
| `${node.user}` | SSH user. Empty for a worker node |
| `${node.description}` | Description. Empty for a worker node |
| `${node.labels}` | Labels, sorted and comma-separated, as `key` or `key=value` |
| `${node.labels.<key>}` | Value of that label, empty for a label with no value |
| `${node.labels."<key>"}` | The same, for a key with a dot, such as `${node.labels."gpu.type"}` |

```yaml
steps:
  - id: report
    run: echo "${node.name} at site ${node.labels.site}"
    nodes: web
```

- A label the node lacks, or a path the table does not list such as `${node.nmae}`, fails the run before any step.
- Outside a bound run, `${node.*}` is kept as text, with a notice.
- A run with a variable named `node`, such as a step output, reads `${node.<path>}` as a JSON path into that variable instead.
- Values are inserted into `run:` as shell text. Quote them, as in `"${node.labels.site}"`.

## Retry Failed Nodes

After a failure, you can run a step again only on the nodes that did not succeed. In the UI, choose **Retry failed nodes** on the step. It shows the number of its nodes that failed, were aborted, or did not start. On the command line, retry the run:

```bash
dagu retry --run-id 20260115_020000 deploy
```

The retry request of the API works the same way, and so does a retry of a single step with `--step`.

- The step keeps the nodes that it recorded and does not match its selector again, so it does not run on nodes that you added since.
- Nodes that succeeded or partially succeeded keep their result. The others run with the connection settings and credentials that the inventory holds now.
- A node that is disabled now does not run. A later retry can still run it.
- A node that did not succeed and is no longer in the inventory is `removed`. It does not run and does not fail the step.
- The step fails when all its nodes are removed or disabled and none kept a result.

This also works when the Dagu process died during the step. When the earlier attempt left no readable record of its nodes, or when the run took the step from another run (`--reuse-from`, edit-and-retry), the step matches its selector again and writes a warning to the run log.

## View Node Runs

### Read the Output of Each Node {#node-output}

When a run has a step with `nodes`, its **Log** tab opens on **Command output**. The list has the nodes of the step, failed ones first. Next to it is the output of one node, with the last 20 lines of stdout and stderr:

![The Log tab with the list of nodes, and the output of a failed node and a succeeded one](/node-output-log.png)

- **Find a node**: search for a part of its name, or select **Failed only**.
- **Compare nodes**: select **+** on a node to open it next to the others. Up to four can be open.
- **Change the step**: when the child run has several steps, choose one above its output.
- **See the whole log**: select **Full log**.

During a run, the view moves on to a failed or running node once the shown one succeeds. After you scroll or click in it, it stays on the node you are reading.

**Scheduler log** shows the log of the run itself. When you select the step, **Step summary** takes its place and shows the log of the step, with the [results of all nodes](#aggregate-output).

### See the Status of All Nodes

The **Nodes** tab of a run or sub-run has one row per node, with its run for each step with nodes. Rows with a failed, aborted, or rejected run come first, and **Failed only** keeps those rows. Open a row's run to see its steps and logs. The step details show node counts by status.

Over the API, `GET /api/v1/dag-runs/{name}/{dagRunId}/node-runs` lists the same rows. See [Node Endpoints](/web-ui/api#node-runs) for its filters.

## Preview the Nodes of a Run {#preview-nodes}

The run dialog shows a **Target preview** with the nodes of each step, for the parameters and the node limit in the dialog:

- Disabled nodes, offline workers, and nodes outside the limit are marked.
- A step that would fail shows its error, such as `unknown node "web99"`.
- Steps whose nodes are known only during the run are listed together. Their selector reads an environment variable, a param with `eval`, or a param that is still incomplete, or they start a child workflow without `nodes`.

The preview opens no SSH connection and checks no preconditions. Dagu matches the nodes again when each step starts.

Over the API, `POST /api/v1/dags/{fileName}/node-preview` returns the same nodes and errors. See [Preview the Nodes of Each Step](/web-ui/api#node-preview).

## Narrow a Run to Listed Nodes

To run on only some of the matched nodes, start the run with a list of node names:

```bash
dagu start --node web01 --node web03 deploy
```

Each step with `nodes` then runs only on the matched nodes that are in the list. This includes the steps of child runs.

| Start the run with | List the nodes in |
| --- | --- |
| `dagu start`, `dagu enqueue` | `--node`, repeatable |
| API start, start-sync, and enqueue, for a DAG file or an inline spec | `targetNodes` |
| MCP `dagu_execute` start and enqueue | `targetNodes` |
| The run dialog of the UI | **Limit this run to selected nodes**, shown when the DAG has steps with `nodes` or child workflows |

A step whose matched nodes are all missing from the list is `skipped`, and later steps still run. The run fails with `no listed node was selected` when its steps matched nodes, child runs included, but none of these nodes is in the list.

The run keeps the list:

- Queued runs, retries, edit-and-retry runs, and `dagu restart` use the same list. So do a reschedule and `dagu start --from-run-id`, which check the names again. `--from-run-id` cannot be combined with `--node`.
- Child runs that `dag.run` or `dag.enqueue` starts use the list too, also on a worker. A `dag.run` step fails when its child DAG selects workers, because in a narrowed run the child has to run where its parent runs.
- The run header shows the list, unless it names only the node that the run is bound to.

## How Commands Reach an SSH Node

Dagu does not run on an SSH node. A child run stays on the machine that runs its parent, even when the default execution mode is distributed. Its commands connect from there to the node, through the bastion that the inventory sets, as with a DAG-level [`ssh`](/step-types/ssh).

- **What runs on the node**: steps without an action, `ssh.run`, and `sftp.*`, also in handlers and `foreach` bodies. Other actions, such as `http.request`, run on the machine of the run.
- **Connection settings**: they come from the inventory. An `ssh.run` or `sftp.*` step can override them under `with`. A key or password there replaces all credentials of the node, and `with.host` or `with.ip` connects to that host instead. The inventory alone decides host keys and bastions, so a step fails when it sets `with.known_host_file`, `with.strict_host_key`, or `with.bastion`.
- **Credentials**: Dagu reads them once, before the first step, when a step connects to the node. It [masks](/writing-workflows/secrets#masking) them in the logs.
- **Host keys**: the node and its bastion must each show the `host_key` of the inventory or a key that is already trusted, unless the node sets `strict_host_key: false`. Otherwise the step fails before Dagu sends a credential, and the error names the host. A run never trusts a new key.

## Worker Nodes

A step with `nodes` matches [worker nodes](/writing-workflows/node-inventory#workers-as-nodes) in the same way as SSH nodes. A run that is bound to a worker node runs on that worker, with all its steps. This is also true for a `node: required` DAG that you start on a worker node, whatever the default execution mode is.

- A worker node has no SSH connection. An `ssh.run` or `sftp.*` step in the run must set `with.host` or `with.ip`, or the run fails before any step.
- A worker that is offline when its run should start fails its node at once, with `worker node "tokyo-gw" is offline`. A worker that is lost during the run fails its node too.

A step with `nodes` can also run on a worker itself, for example in a distributed run. It behaves as on the Dagu host. The worker reads the nodes, host keys, and secrets from the coordinator, and the step or the run fails when the worker cannot reach the coordinator.

### Runs Started on a Worker Node

A run that you start on a worker node records the worker as `boundWorker`. Queued runs, retries, restarts, edit-and-retry runs, and the resume of a waiting run go to the same worker. The run fails before it starts in these cases:

| Cause | API status |
| --- | --- |
| The worker is offline | `409` |
| The name no longer means this worker: it was forgotten, or an inventory node took its name | `409` |
| The worker lacks something that the run needs, often because its version is too old | `409` |
| `coordinator.enabled` is `false`, so the run cannot reach the worker | `503` |

## Rules and Errors

### Validation Errors

`dagu validate` rejects a step with `nodes` when:

- it is not one of the [steps that can run on nodes](#steps-that-can-run-on-nodes)
- it also sets `parallel`, `foreach`, `worker_selector`, `container`, or `repeat_policy`
- it sets `with.shell_packages`
- it is an `ssh.run` or `sftp.*` step with `with.host` or `with.ip`, because each node gives the host
- it is an `sftp.download` step whose `with.destination` does not contain `${node.name}`, because every node would write the same file
- it is in `foreach.steps` and is not a `dag.run` step
- it is a handler and a step with `nodes` has the same name, such as a step named `onSuccess` beside a `success` handler

It rejects a `node: required` DAG that sets `ssh`, `container`, or `worker_selector` (`local` included), or that has a step with `nodes`.

A DAG with a `workspace` label can use neither `nodes` nor `node: required`.

### Start Errors

- **Names in a node list**: each name must be a node, compared without case. Otherwise the run is not created, with an error such as `node "web1" is not a node of the namespace`.
- **A list without a use**: a DAG takes a list only when it is `node: required`, or when a step, a `foreach` body, or a handler sets `nodes` or starts a child DAG. A start of selected steps (`--only`) takes no list.
- **A `node: required` DAG without exactly one node**: the API refuses the request. `dagu start` and `dagu enqueue` record a run that fails before any step.
- **A worker selector for a `node: required` DAG**: it is refused, because the node decides where the run runs.
- **A bound run whose node is disabled or not in the inventory**: it fails before any step.

### Child DAG Names With a Reference

A child DAG whose name contains a reference, such as `dag: deploy-${params.app}`, cannot use nodes, registry secrets, or [connections](/features/connections/) when it runs on a worker together with its parent. Write the child's name without a reference, or run the parent on the Dagu host. A child that is sent to a worker, by `worker_selector` or because it is bound to a worker node, can use them.

## Related

- [Node Inventory](/writing-workflows/node-inventory): define nodes, credentials, and host keys
- [Sub-DAGs](/writing-workflows/sub-dags): `dag.run` and `parallel`
- [SSH](/step-types/ssh) and [SFTP](/step-types/sftp)
- [Distributed Execution](/server-admin/distributed/)
