---
description: Run sandboxed steps on another machine with distributed workers, and pass values and files between hosts.
---

# Sandboxes on Workers

With [distributed workers](/server-admin/distributed/), a sandbox is on the host of the worker that takes the run. This also gives sandboxes to a server that cannot have any, such as one on Windows or in Kubernetes.

## Set Up a Worker

1. Install Dagu on a Linux host or a Mac that [can run sandboxes](./compatibility#hosts). Run `dagu sandbox check` there to test it.
2. In the UI, open **System Status** and select **Add worker**. Enter the label `sandbox=true`, and run the command from the dialog on the host. [Distributed Execution](/server-admin/distributed/#set-up) shows each step.

When you [set up the worker on the command line](/server-admin/distributed/workers/add-and-remove#from-the-cli), add `--worker.labels=sandbox=true` to its command.

The worker needs no setting for sandboxes. If its host cannot run one yet, it takes other runs, and checks again each minute.

## Prepare a Sandbox from the UI {#prepare}

Install tools once, and every later run on that worker finds them:

1. Select **Resources > Sandboxes**, then **New sandbox**.
2. Name it `dev`, choose the worker's host, and select **Create**. A terminal opens in the sandbox, on the worker.
3. Install what your steps need, then close the terminal.

To run Claude Code or Codex there with a subscription, [sign in](./agents#sign-in) for the worker's host, under **Agent sign-ins** on the same page.

To return to it, select `dev` in the list, then **Open terminal**. The connection goes through the coordinator, the part of the server that workers connect to, so the worker needs no SSH and no open port for it. See [who can open a terminal](./manage#sandbox-page).

A step uses the sandbox by its name, as `dev` in the next section.

## Send a DAG There

```yaml
worker_selector:
  sandbox: "true"
working_dir: ~/src/shop

steps:
  - id: test
    sandbox: { name: dev }
    run: npm ci && npm test
```

- `worker_selector` sends the run to a worker. Without it, the run stays on the server, unless the [default execution mode](/server-admin/distributed/#default-execution-mode) is `distributed`. A sandboxed step fails on a server that cannot run a sandbox.
- Of the matching workers, only one whose host can run a sandbox takes the run. While there is none, the run waits, and its reason says so.
- `working_dir` is a folder on the worker.
- A named sandbox belongs to one host. `dev` on two workers is two sandboxes, each with its own tools, and each host has its own sign-ins. Select one worker to always get the same.

## Send Only Some Steps There {#some-steps}

All steps of a run use the sandboxes of one host. To run a part on another worker, make it a child DAG:

```yaml
worker_selector:
  host: a

steps:
  - id: build
    run: echo "built"

  - id: check
    depends: build
    action: dag.run
    with:
      dag: in-sandbox
      params: { TARGET: hello }
    output: CHECK

  - id: after
    depends: check
    run: echo "${CHECK.outputs.RESULT}"

---
name: in-sandbox
worker_selector:
  host: b
params:
  - TARGET: none

steps:
  - id: run
    sandbox: { name: dev }
    run: echo "$TARGET from $(uname -s)"
    output: RESULT
```

```mermaid
sequenceDiagram
  participant A as Worker a
  participant C as Coordinator
  participant B as Worker b
  Note over A: build
  A->>C: check: run in-sandbox
  C->>B: run with TARGET=hello
  Note over B: sandbox dev
  B-->>C: RESULT
  C-->>A: CHECK.outputs.RESULT
  Note over A: after
```

`after` prints `hello from Linux`.

Workers share no files. Pass values as `params` and `output`, and move files through git, object storage, or [artifacts](/writing-workflows/artifacts).

A child DAG in another file needs a `worker_selector` of its own when it has sandboxed steps and its parent has none.

## Manage the Sandboxes of Workers {#manage-them}

The [Sandboxes page](./manage#web-ui) lists the sandboxes of each worker's host, and opens terminals in them. The commands of `dagu sandbox` act on the host that you run them on. The host of each worker has its own [settings](./resources#workers).

Treat a worker as part of your server: any worker that the coordinator accepts can answer requests for the sandboxes of another. See [Transport Security](/server-admin/distributed/transport-security) for who may connect.
