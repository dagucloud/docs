---
description: Run a step on every node a label selector matches, run a whole workflow node by node, and narrow or retry runs by node.
---

# Node Targeting

A step with `nodes` runs once on every node its label selector matches. A DAG with `node: required` runs bound to one node, so a whole workflow can run node by node. Nodes come from the [node inventory](/writing-workflows/node-inventory): SSH hosts, and workers that set an ID.

::: info
Node targeting requires Dagu 2.28.0 or later.
:::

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

When the step starts, after its dependencies and preconditions, Dagu matches the selector against the nodes. Each enabled matched node gets its own child run, bound to that node, and the `run` command runs on the node over SSH. The run's **Nodes** tab shows one row per node; see [View Node Runs](#view-node-runs).

## Selectors

A selector is the [label filter](/writing-workflows/labels#filter-syntax) that `dagu history --labels` takes. Terms are separated by commas, and a node must match all of them.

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
- **Order and limits**: matched nodes run in name order. A step fails before any node starts when it matches no nodes (`selector matched no nodes`), only [disabled nodes](/writing-workflows/node-inventory#disabled-nodes), or more than 1,000.

## Steps That Take Nodes

`nodes` is allowed on `dag.run` steps and on command steps: `run`, `command`, or `script` with no `action`, `ssh.run`, `sftp.upload`, and `sftp.download`. A DAG-level `ssh` or `container` does not apply to a step with `nodes`.

```yaml
steps:
  - id: collect_logs
    action: sftp.download
    with:
      source: /var/log/app/app.log
      destination: /srv/logs/${node.name}/app.log
    nodes: web
```

`dagu validate` fails, naming the field, when:

- `nodes` is on any other step, or on a step that also sets `parallel`, `foreach`, `worker_selector`, `container`, or `repeat_policy`
- a step in `foreach.steps` other than `dag.run` sets `nodes`
- a handler with `nodes` has the name of a step with `nodes`, such as a step named `onSuccess`, since a node's child run finds its step by name
- an `ssh.run` or `sftp.*` step with `nodes` sets `with.host` or `with.ip`, since each node gives the host
- a step with `nodes` sets `with.shell_packages`
- an `sftp.download` step with `nodes` has a `with.destination` without `${node.name}`, since every node would write the same path
- a DAG with a `workspace` label has a step with `nodes` or sets `node: required`

### Command Steps

On a command step, each node's child run runs the step alone, in a `node: required` DAG with the parent DAG's settings. The step reads the parent run's params, env, and the outputs of earlier steps, as it would without `nodes`.

- `timeout_sec` and `retry_policy` apply to each node's run of the step.
- `depends`, `preconditions`, `continue_on`, and `output` apply to the step as a whole.

### Concurrency and Failures

Nodes start in name order, at most `max_concurrent` at a time.

- **`keep_going: false`**: after a node fails, the running nodes finish and the rest do not start.
- **`keep_going: true`**: every node runs.
- Either way, the step fails when a node failed, and `continue_on` decides whether later steps run. Aborting the step stops the nodes not started and aborts the running child runs.

### Aggregate Output

The step writes an aggregate to stdout, as [`parallel`](/writing-workflows/sub-dags#running-children-in-parallel) does, with one entry per matched node in name order. Each entry adds `node`. A node that did not run has the status `not_started`, `disabled`, or `removed`, and counts in `summary.total` only. When the aggregate would exceed `max_output_size`, entries leave out their outputs; each child run keeps its own.

::: details Example aggregate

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
- A `node: required` DAG cannot set `ssh`, `container`, or `worker_selector` (`local` included), and cannot have a step with `nodes`.

To run one step on every node before the next step starts, set `nodes` on each command step instead.

## Bound Runs

A run bound to an SSH node reaches the node as a run with DAG-level [`ssh`](/step-types/ssh) reaches its host.

- **What connects**: steps with no action, `ssh.run`, and `sftp.*` connect to the node through its bastion, including handlers and `foreach` bodies. Other actions, such as `http.request`, run where the run runs.
- **Overrides**: fields under the `with` of an `ssh.run` or `sftp.*` step override the node's. A key or password under `with` replaces all of the node's credentials, and `with.host` or `with.ip` connects to that host instead.
- **Rejected**: `with.known_host_file`, `with.strict_host_key`, and `with.bastion`. The inventory decides host keys and bastions.
- **Credentials** resolve once, before the first step, when any step connects to the node, and join the run's [masking](/writing-workflows/secrets#masking).
- **Host keys**: each hop accepts only its node's `host_key` or trusted key, unless the node sets `strict_host_key: false`. A refused key fails the step, naming the hop, before any credential is sent.
- **Placement**: a child bound to an SSH node runs on the host that runs its parent, even when the default execution mode is distributed.

A bound run fails before any step starts when its node is not in the inventory or is disabled.

## Node References

Every value-resolved field of a bound run can read its node:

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

## Narrow a Run to Listed Nodes

A run can carry a list of node names. In every step with `nodes` of the run and its child runs, a node runs only when the selector matches it and the list names it.

| Surface | List |
| --- | --- |
| `dagu start`, `dagu enqueue` | `--node`, repeatable |
| API start, start-sync, and enqueue, for a DAG file or an inline spec | `targetNodes` |
| MCP `dagu_execute` start and enqueue | `targetNodes` |
| Web UI run dialog | **Node** field, for a `node: required` DAG only |

```bash
dagu start --node web01 --node web03 deploy
```

The list is checked before the run exists, and a mistake fails the request:

- Each name must be a node, compared without case: `node "web1" is not a node of the project`.
- A DAG takes a list only when a step, a `foreach` body, or a handler sets `nodes` or runs a child DAG, or when it is `node: required`.
- A start of selected steps (`--only`) takes no list.

A list only removes nodes. A step whose matched nodes are all unlisted is `skipped`, and the skip does not block later steps. The run fails with `no listed node was selected` when every step with matched nodes, `foreach` bodies and `dag.run` children included, is left without a listed one. A step that matched no node, such as one a precondition skipped, does not count.

::: details Where the list is kept
The run keeps the list in its status as `targetNodes`, and the run header shows it unless it names only the bound node. Queued runs, retries, edit-and-retry runs, and `dagu restart` keep it. `dagu start --from-run-id` and the reschedule request keep it and check it again, so `--from-run-id` takes no `--node`. Child runs started by `dag.run` or `dag.enqueue` keep it, on a worker too. A `dag.run` child runs where its parent runs, so in a narrowed run, a child DAG that selects workers fails the step that starts it.
:::

### Start a Bound DAG Directly

A `node: required` DAG started on its own takes exactly one node, an inventory node or a worker node, and the run is bound to it:

```bash
dagu start --node tokyo-web01 deploy-one
```

In the Web UI, the run dialog of such a DAG has a **Node** field that suggests enabled nodes and online worker nodes. The start and enqueue requests refuse it without exactly one node, and `dagu start` and `dagu enqueue` record a run that fails before any step. A worker selector given at start is refused, since the bound node decides where it runs.

## Worker Nodes

A step with `nodes` matches [worker nodes](/writing-workflows/node-inventory#workers-as-nodes) as it matches SSH nodes. A child bound to a worker node runs on that worker, dispatched by its ID, and every step of it runs there.

- The node has no SSH connection. An `ssh.run` or `sftp.*` step without `with.host` or `with.ip` fails the run before any step.
- A worker that is offline at dispatch fails its node at once: `worker node "tokyo-gw" is offline`. A worker lost during the run fails its node.

A `node: required` DAG started with `--node` or `targetNodes` naming a worker node runs on that worker and nowhere else. This holds for start, enqueue, retry, restart, edit-and-retry, the resume of a waiting run, and queued runs, whatever the default execution mode.

- The run reaches the worker through a coordinator. With `coordinator.enabled: false`, it fails before it starts, and a request gets `503`.
- The run records the worker as `boundWorker`, and retries, restarts, and resumes keep it.
- An offline worker fails the run at once, and a request gets `409`.
- When the name no longer names that worker, because it was forgotten or an inventory node took the name, the run fails rather than run elsewhere.

### Runs on Workers

A step with `nodes` and a bound run behave on a worker as on the Dagu host. The worker reads matched nodes, bastions, and trusted host keys from the coordinator, resolves secret refs through it, and checks host keys locally. A run never trusts a key. A worker that cannot reach the coordinator fails the step or the run.

## Retry Failed Nodes

A retry of a run, with `dagu retry` or the retry request, with or without `--step`, runs a step with nodes again only on the nodes that did not succeed:

```bash
dagu retry --run-id 20260115_020000 deploy
```

- The step keeps the nodes it last recorded and does not match its selector again, so new inventory nodes are not added.
- Nodes whose child run succeeded or partially succeeded keep their result. Other nodes run again, or start, with the connection settings and credentials the inventory holds now.
- A node disabled now does not run and keeps its child run for a later retry.
- A node that left the inventory without succeeding is `removed`. It does not run and does not fail the step, but the step fails when every node it keeps is removed or disabled and none kept a result.
- This also applies after the run's process died during the step.

A step whose previous attempt left no readable node records, or that the run reused from another run (`--reuse-from`, edit-and-retry), matches its selector again, with a warning in the run log.

In the Web UI, a step with nodes offers **Retry failed nodes**, with the number of its nodes that failed, were aborted, or did not start.

## View Node Runs

A run or sub-run with node runs has a **Nodes** tab: one row per node, with its run for each step with nodes. Rows with a failed, aborted, or rejected run come first, and **Failed only** keeps those rows. Open a row's run to see its steps and logs. The step details show node counts by status.

Over the API, `GET /api/v1/dag-runs/{name}/{dagRunId}/node-runs` lists the same rows, and `failedOnly=true` keeps the failed ones. Run details carry each step's counts as `nodeRuns`, and a bound run's node as `boundNode`. See [Node Endpoints](/web-ui/api#node-endpoints).

## Limits

- A step runs on at most 1,000 nodes.
- A DAG with a `workspace` label cannot use `nodes` or `node: required`.
- A child DAG whose name holds a reference, such as `dag: deploy-${params.app}`, cannot read nodes or registry secrets when it runs on a worker with its parent. Use a literal child name, or run the parent on the Dagu host. A child dispatched to a worker, by `worker_selector` or a worker node binding, is not affected.

## Related

- [Node Inventory](/writing-workflows/node-inventory): define nodes, credentials, and host keys
- [Sub-DAGs](/writing-workflows/sub-dags): `dag.run` and `parallel`
- [SSH](/step-types/ssh) and [SFTP](/step-types/sftp)
- [Distributed Execution](/server-admin/distributed/)
