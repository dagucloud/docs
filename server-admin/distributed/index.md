---
description: Add worker machines from the UI, send workflows to them by label, follow their runs, and control which runs stay local and which go to workers.
---

# Distributed Execution

Distributed execution runs DAGs on worker processes on other machines. The server keeps every run's state, while workers connect out to its coordinator and keep only the files of the runs they execute.

```mermaid
flowchart LR
  W1["Worker gpu=true"] -->|TLS| S["Coordinator :50055"]
  W2["Worker region=eu"] -->|TLS| S
  W3["Worker"] -->|TLS| S
  S --> D[("Server data")]
```

## Quick Start {#set-up}

This sends a workflow to a GPU machine. You add the machine and follow the run in the UI, as an admin.

1. **Let workers reach the server.** It accepts workers only from its own machine until you set the address it listens on and the address workers use:

   ```yaml
   # config.yaml on the server
   coordinator:
     host: 0.0.0.0
     advertise: dagu.internal
   ```

   Replace `dagu.internal` with the host name or IP address of the server. Then restart Dagu, and open port `50055` to the workers. See [Distributed Networking](./networking) for Docker, Kubernetes, and private networks.

2. **Create an invite.** Open **System Status**, under **Monitor**, and click **Add worker** in the **Workers** section. Step 1 of the dialog says **Ready**, or shows the setting to change. Enter the address of the server and a label such as `gpu=true`, then click **Create invite**.

3. **Run the command on the worker machine.** Install Dagu there, copy the command from the dialog, and run it. The dialog shows the worker once it joined:

   ![The Add worker dialog: step 1 is Ready, step 2 has the address dagu.internal:50055, and step 3 has the label gpu=true, the command to run on the worker machine, and the worker gpu-1 that joined with the invite](/distributed-add-worker.png)

   The **Docker** and **Kubernetes** tabs give a `docker run` command and a manifest instead.

4. **Send a workflow to it.** Open the workflow, select the **YAML** tab, and name the label under `worker_selector`. **Save** it, click **Start**, and confirm with **Enqueue**. The log streams from the worker while the run is active:

   ![The train-model workflow page: worker_selector with gpu true in the YAML tab, the train step running, and its log, which starts with "training on gpu-1"](/distributed-run.png)

   `dependencies` sends `train.py` along with the run. See [File Dependencies](/writing-workflows/file-dependencies).

5. **See what the worker runs.** Back on **System Status**, click the worker. It lists its runs, and a click on one opens it:

   ![The Workers list with gpu-1 open: its label gpu=true, 1 of 100 running, the train-model run, its version, connection, and last heartbeat](/distributed-worker.png)

## Workers in the UI

| Page | What it shows |
| --- | --- |
| **System Status**, **Workers** | Each worker with its labels, platform, and runs, and a badge on one that is late, does not respond, or runs another version. See [Workers on System Status](./workers/#web-ui-workers-page). |
| **System Status**, **Invites** | The invites that are active, used, or expired, with **Delete**. See [Invites](./transport-security#invites). |
| [**Executions**](/web-ui/executions) | The **Worker** column: the worker that ran each run, or `local` |
| [Workflow page](/overview/web-ui#workflow-page) | The status, log, and artifacts of a run, the same for a run on a worker as for one on the server |

To take a worker out, choose **Remove** in its `...` menu on **System Status**. It can let the worker finish its runs first. See [Remove a Worker](./transport-security#remove-a-worker).

## Add a Worker From the Command Line

On the server host, as the user that runs the server and with its `DAGU_HOME`:

```bash
dagu worker invite --address dagu.internal:50055
```

For the [systemd service](/server-admin/deployment/systemd), that is `sudo -u dagu env DAGU_HOME=/var/lib/dagu dagu worker invite ...`.

Run the printed command on the worker machine, with labels that describe it:

```bash
dagu worker \
  --worker.coordinators=dagu.internal:50055 \
  --worker.invite=<invite> \
  --worker.labels=gpu=true,region=eu
```

The worker enrolls, receives its own certificate, and connects over TLS. A restart reuses the certificate while the worker keeps its data directory, so the invite is needed once. See [Add Workers With Invites](./transport-security#add-workers-with-invites) for reusable invites and certificate renewal, and [Workers](./workers/) for health and settings.

## Architecture

- **The server** is the UI, API, scheduler, and coordinator. `dagu start-all` runs all four; `dagu coordinator` runs the coordinator alone.
- **The coordinator** is a gRPC service on port `50055`. The scheduler and API hand it runs, and it hands them to workers.
- **Workers** dial the coordinator. They need no inbound port, and they do not mount the server's data or DAG directory.
- **The task carries the DAG definition.** Scripts and other files beside the DAG travel as [file dependencies](/writing-workflows/file-dependencies).
- **Workers send back** status, logs, artifacts, and DAG state over the same connection. Logs stream while the run is active, so the UI shows them live.

## How a Run Reaches a Worker

```mermaid
sequenceDiagram
  participant S as Scheduler or API
  participant C as Coordinator
  participant W as Worker
  W->>C: Poll for a task
  S->>C: Dispatch the DAG run
  C-->>W: Task with the DAG definition
  W->>C: Acknowledge the claim
  loop While the run is active
    W->>C: Status, logs, and run heartbeat
  end
  W->>C: Final status
  Note over C: Saves status and logs in server data
```

- A worker keeps polling and sends a heartbeat every second. The coordinator gives a task only to a healthy worker whose labels match the DAG's `worker_selector`.
- When no healthy worker matches, the coordinator holds the run as **Queued** for up to `coordinator.worker_wait_timeout`, `2m` by default. The first matching worker that registers in time takes it; after that, the run fails with an error that names the selector. A run that resumes after a person acted [waits again](/writing-workflows/chat-steps#no-worker) instead of failing. `0` refuses the dispatch at once.
- When a worker stops responding, its runs are marked failed after 5 minutes. See [Worker Health](./workers/#health-monitoring).
- When a coordinator is down, runs on workers keep going for up to 5 minutes. See [Coordinator Outages](./workers/#coordinator-outages).

## Local or Distributed

Each run goes through these rules in order, and the first match decides:

| Order | Condition | Runs |
| --- | --- | --- |
| 1 | `worker_selector: local` | Locally, on the server |
| 2 | No coordinator is enabled | Locally |
| 3 | `worker_selector` has labels | On a matching worker |
| 4 | `default_execution_mode: distributed` | On any worker |
| 5 | Otherwise | Locally |

A run bound to a [worker node](/writing-workflows/node-inventory#workers-as-nodes) goes to that worker by its ID, whatever these rules say. With `coordinator.enabled: false`, such a run fails before it starts. See [Node Targeting](/writing-workflows/node-targeting#worker-nodes).

The same rules apply to every way a run starts: the UI and API, retries, `dagu enqueue`, schedules, queues, and sub-DAG steps.

### Queued Runs

An enqueued run enters the server's queue first. The queue applies `max_concurrency`, and the rules above decide only when the run leaves the queue. Distributed runs therefore count against queue limits too.

### Sub-DAG Dispatch

Each sub-DAG decides for itself. A local parent can send a child to a worker, and a parent on a worker can run a child locally with `worker_selector: local`. This holds for `action: dag.run` and `action: dag.enqueue`, except that a parent on a worker cannot use `dag.enqueue`: a worker has no queue to put the child in.

A step can set the child's selector:

```yaml
steps:
  - action: dag.run
    with:
      dag: train-model
    worker_selector:
      gpu: "true"
```

### Default Execution Mode

To send every DAG to workers, including those without a `worker_selector`:

```yaml
# config.yaml
default_execution_mode: distributed
```

`DAGU_DEFAULT_EXECUTION_MODE=distributed` does the same.

::: warning Build workflows run locally
`type: build` needs local file fencing and is rejected on workers. With a distributed default, set `worker_selector: local` on each build workflow. See [Build Workflows](/writing-workflows/incremental-workflows).
:::

### Force Local Execution

`worker_selector: local` keeps a DAG on the server, whatever the default and any labels:

```yaml
worker_selector: local

steps:
  - run: curl -fsS http://localhost:8080/api/v1/health
```

### Human Tasks

A root DAG with [`action: human.task`](/writing-workflows/human-tasks) follows the same rules. When a worker reaches the task, it saves the `waiting` state and releases the run. Once the form is completed, the scheduler queues the same run again, so the scheduler must keep running. Sub-DAGs cannot contain human tasks.

## Security

Processes that share the coordinator's data directory, such as `dagu start-all`, connect over TLS with no setting. Workers that join with an invite connect over mutual TLS with their own certificates. A worker that joins without one uses plaintext gRPC, and **System Status** flags it with the change that moves it to TLS.

The worker connection controls what runs where, so protect it like the server itself. See [Transport Security](./transport-security).
