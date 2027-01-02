---
description: Add worker machines from the UI, send workflows to them by label, follow their runs, and control which runs stay local and which go to workers.
---

# Distributed Execution

Distributed execution runs workflows on other machines, called **workers**. Use it for steps that need a GPU, another operating system, or a private network, or to spread many runs over several machines.

Workers connect to the **coordinator**, the part of the server that hands out runs. The server keeps the status, logs, and artifacts of every run. A worker keeps only the files of the runs it executes.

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

   Replace `dagu.internal` with the host name or IP address of the server. Then restart Dagu, and open port `50055` to the workers. [Network Setup](./networking) has the way for VPNs, Kubernetes, and hosts that you reach only over SSH.

2. **Create an invite.** Open **System Status**, under **Monitor**, and click **Add worker** in the **Workers** section. Step 1 of the dialog says **Ready**, or shows the setting to change. Enter the address of the server and a label such as `gpu=true`, then click **Create invite**.

3. **Run the command on the worker machine.** Install Dagu there, copy the command from the dialog, and run it. The dialog shows the worker once it joined:

   ![The Add worker dialog: step 1 is Ready, step 2 has the address dagu.internal:50055, and step 3 has the label gpu=true, the command to run on the worker machine, and the worker gpu-1 that joined with the invite](/distributed-add-worker.png)

   The **Docker** and **Kubernetes** tabs give a `docker run` command and a manifest instead. To do this on the command line, see [Add and Remove Workers](./workers/add-and-remove#from-the-cli).

   A worker in a container cannot run steps in a [sandbox](/writing-workflows/sandbox/workers). For those, install Dagu on the machine itself.

4. **Send a workflow to it.** Open the workflow, select the **YAML** tab, and name the label under `worker_selector`. **Save** it, click **Start**, and confirm with **Enqueue**. The log streams from the worker while the run is active:

   ![The train-model workflow page: worker_selector with gpu true in the YAML tab, the train step running, and its log, which starts with "training on gpu-1"](/distributed-run.png)

   `dependencies` sends `train.py` along with the run. See [File Dependencies](/writing-workflows/file-dependencies).

5. **See what the worker runs.** Back on **System Status**, click the worker. It lists its runs, and a click on one opens it:

   ![The Workers list with gpu-1 open: its label gpu=true, 1 of 100 running, the train-model run, its version, connection, and last heartbeat](/distributed-worker.png)

## Workers in the UI

| Page | What it shows |
| --- | --- |
| **System Status**, **Workers** | Each worker with its labels, platform, and runs, and a badge on one that is late, does not respond, or runs another version. See [Workers on System Status](./workers/#web-ui-workers-page). |
| **System Status**, **Invites** | The invites that are active, used, or expired, with **Delete**. See [Invites](./workers/add-and-remove#invites). |
| [**Executions**](/web-ui/executions) | The **Worker** column: the worker that ran each run, or `local` |
| [Workflow page](/overview/web-ui#workflow-page) | The status, log, and artifacts of a run, the same for a run on a worker as for one on the server |

To take a worker out, choose **Remove** in its `...` menu on **System Status**. It can let the worker finish its runs first. See [Remove a Worker](./workers/add-and-remove#remove-a-worker).

## Parts of a Distributed Setup {#architecture}

- **The server** is the UI, API, scheduler, and coordinator. `dagu start-all` runs all four; `dagu coordinator` runs the coordinator alone.
- **The coordinator** listens on port `50055`. The scheduler and API give it runs, and it hands them to workers over gRPC.
- **Workers** connect to the coordinator. They need no inbound port, and they do not mount the server's data or DAG directory.
- **Each worker gets the DAG definition with the run.** Scripts and other files beside the DAG are sent only when the DAG lists them as [file dependencies](/writing-workflows/file-dependencies).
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
- When no healthy worker matches, the run waits as **Queued**, and the first matching worker that connects takes it. An enqueued or scheduled run waits without a limit. Any other run fails after `coordinator.worker_wait_timeout`, `2m` by default, with an error that names the selector. With `0`, it fails at once. A run that resumes after a person acted [waits again](/writing-workflows/human-in-the-loop#no-worker) instead of failing. Stopping a waiting run ends it as `aborted`, and dequeuing it removes it, so no worker starts it later.
- When a worker stops responding, its runs are marked failed after 5 minutes. See [Worker Health](./workers/#health-monitoring).
- When a coordinator is down, runs on workers keep going for up to 5 minutes. See [Coordinator Outages](./workers/#coordinator-outages).

## Which Runs Go to a Worker {#local-or-distributed}

The first condition that holds decides where a run executes:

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

### Sub-DAGs {#sub-dag-dispatch}

The rules apply to each sub-DAG on its own. A local parent can send a child to a worker, and a parent on a worker can run a child locally with `worker_selector: local`. This holds for `action: dag.run` and `action: dag.enqueue`, except that a parent on a worker cannot use `dag.enqueue`: a worker has no queue to put the child in.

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
A workflow with `type: build` runs only on the server, and is rejected when it would go to a worker. With a distributed default, set `worker_selector: local` on each build workflow. See [Build Workflows](/writing-workflows/incremental-workflows).
:::

### Force Local Execution

`worker_selector: local` keeps a DAG on the server, whatever the default and any inherited labels say. See [Keep a DAG on the Server](./worker-labels#worker-selector-local).

### Human Tasks

A DAG with a step that a person completes, [`action: human.task`](/writing-workflows/human-tasks), follows the same rules. When a worker reaches the task, it saves the run as `waiting` and no longer holds it. Once the form is completed, the scheduler queues the same run again, so the scheduler must keep running. Sub-DAGs cannot contain human tasks.

## Security

Processes that share the coordinator's data directory, such as `dagu start-all`, connect over TLS with no setting. Workers that join with an invite connect over mutual TLS with their own certificates. A worker that joins without one uses plaintext gRPC, and **System Status** flags it with the change that moves it to TLS.

The worker connection controls what runs where, so protect it like the server itself. See [Transport Security](./transport-security).
