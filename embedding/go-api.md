---
description: Run Dagu workflows from a Go program with the embedded engine API, locally with file-backed state or on distributed workers.
---

# Embedded Go API

The Go package `github.com/dagucloud/dagu/v3` runs Dagu workflows from inside another Go program. Use it when your application should start a DAG, wait for it, and read its outputs without calling the `dagu` CLI or the REST API.

::: warning Experimental
The package documentation marks this API as experimental. Names, options, and behavior may change before it is declared stable.
:::

The package is licensed `GPL-3.0-or-later`, and a binary that imports it is distributed under the GPL as well. See [Licensing](/embedding/licensing).

```mermaid
flowchart TB
    H["Your Go program"] --> E["dagu.Engine"]
    E -->|local mode| A["Run in this process"]
    E -->|distributed mode| C["Coordinator (gRPC)"]
    A --> F["Files on disk"]
    C --> W["Worker"]

    style E stroke:orange,stroke-width:1.6px
    style A stroke:lightblue,stroke-width:1.6px
    style C stroke:lightblue,stroke-width:1.6px
```

In **local** mode the engine runs the DAG in the host process and writes state through the same file-backed stores the CLI and server use. In **distributed** mode it sends the DAG to an existing coordinator, and a worker runs it.

## Quick Start

```sh
go get github.com/dagucloud/dagu/v3
```

`dagu.New` creates an engine. `RunYAML` loads a DAG, starts it in the background, and returns a `*dagu.Run`. `Wait` blocks until the run ends.

```go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/dagucloud/dagu/v3"
)

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()

	engine, err := dagu.New(ctx, dagu.Options{HomeDir: "/var/lib/myapp/dagu"})
	if err != nil {
		log.Fatal(err)
	}
	defer engine.Close(context.Background())

	run, err := engine.RunYAML(ctx, []byte(`
name: embedded-hello
params:
  - MESSAGE
steps:
  - id: hello
    run: echo "${params.MESSAGE}"
`), dagu.WithParams(map[string]string{"MESSAGE": "hello from the host app"}))
	if err != nil {
		log.Fatal(err)
	}

	status, err := run.Wait(ctx)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(status.Name, "finished with", status.Status)
}
```

```text
embedded-hello finished with succeeded
```

`HomeDir` works like [`DAGU_HOME`](/server-admin/configuration#dagu-home): config, DAG, data, log, and artifact paths default to locations under it. The run log path is in `status.LogFile`.

## Run a Workflow File

`RunFile` takes a file path or a DAG name. A name stands for the file `<DAGsDir>/<name>.yaml`.

```go
run, err := engine.RunFile(ctx, "/var/lib/myapp/workflows/report.yaml",
	dagu.WithParamsList([]string{"DATE=2026-01-31"}),
	dagu.WithLabels("team=finance"),
)
```

Both `RunFile` and `RunYAML` load and validate the DAG before they return. A YAML or validation error comes back from that call, not from `Wait`.

A local run executes under the context passed to `RunFile` or `RunYAML`. Canceling that context ends the run, so do not pass a short-lived request context.

## Wait, Inspect, and Stop

| Call | Result |
| --- | --- |
| `run.Wait(ctx)` | Blocks until the run ends. Returns `nil` error for `succeeded` and `partially_succeeded`; any other final status returns the status and an error. If `ctx` ends first, returns the latest status and `ctx.Err()` without stopping the run. |
| `run.Status(ctx)` | Current status snapshot. For a distributed run it is read from the coordinator. |
| `run.Outputs(ctx)` | The [outputs of the run](/writing-workflows/outputs#return-values) as `map[string]string`, read from the local run store. |
| `run.Stop(ctx)` | Requests cancellation. |
| `run.Ref()`, `run.ID()`, `run.Name()` | The run reference, run ID, and DAG name. |

To act on a run you no longer hold a handle for, use the engine methods with a `dagu.RunRef{Name, ID}`. Both fields are required.

```go
ref := dagu.RunRef{Name: "report", ID: savedRunID}
status, err := engine.Status(ctx, ref)
outputs, err := engine.Outputs(ctx, ref)
err = engine.Stop(ctx, ref)
```

`Engine.Status`, `Engine.Outputs`, and `Engine.Stop` read the local file-backed store. For a distributed run, use the `*dagu.Run` returned by `RunFile` or `RunYAML`.

### Status Fields

| Field | Meaning |
| --- | --- |
| `Name`, `RunID`, `AttemptID` | DAG name, run ID, attempt ID |
| `Status` | `not_started`, `queued`, `running`, `waiting`, `succeeded`, `partially_succeeded`, `failed`, `aborted`, or `rejected` |
| `StartedAt`, `FinishedAt` | `time.Time`; zero when not set |
| `Error` | Error text of a failed run |
| `LogFile`, `ArchiveDir` | Run log path and artifact directory |
| `WorkerID` | `local` for local runs, the worker ID for distributed runs |
| `TriggerType` | `manual` for runs started through this API |

## Custom Executors

`RegisterExecutor` adds a process-local action type, so DAG steps can call Go code in your application without starting a shell.

```go
dagu.RegisterExecutor(
	"embedded_echo",
	func(_ context.Context, step dagu.Step) (dagu.Executor, error) {
		return &echoExecutor{step: step}, nil
	},
	dagu.WithExecutorCapabilities(dagu.ExecutorCapabilities{Command: true}),
)
```

The factory returns a `dagu.Executor`, which has four methods:

```go
type echoExecutor struct {
	step   dagu.Step
	stdout io.Writer
}

func (e *echoExecutor) SetStdout(out io.Writer) { e.stdout = out }
func (e *echoExecutor) SetStderr(io.Writer)     {}
func (e *echoExecutor) Kill(os.Signal) error    { return nil }

func (e *echoExecutor) Run(context.Context) error {
	message, _ := e.step.ExecutorConfig.Config["message"].(string)
	_, err := fmt.Fprintf(e.stdout, "handled %s: %s\n", e.step.Name, message)
	return err
}
```

A step uses the registered name as its `action`. Values under `with:` reach the executor in `step.ExecutorConfig.Config`.

<!-- dagu-example: no-validate; embedded_echo exists only in the host process -->

```yaml
name: embedded-custom
steps:
  - id: call-go-code
    action: embedded_echo
    with:
      message: domain operation from DAG YAML
```

Registration rules:

- **Name**: starts with a letter, then letters, digits, `_`, or `-`. `RegisterExecutor` panics on an empty or invalid name, or a nil factory.
- **Timing**: registration changes process-global state. Register every type before the engine loads or runs DAGs. `UnregisterExecutor` exists for tests and must not run concurrently with engine use.
- **Validation**: `WithStepValidator(func(dagu.Step) error)` checks a step's configuration while the DAG loads.
- **Capabilities**: `WithExecutorCapabilities` declares which step fields the type supports, such as `Command` or `Script`.
- **Distributed runs**: the type exists only in the process that registered it. Every worker process that may run the DAG must register the same type before it starts.

## Distributed Execution

In distributed mode the engine dispatches each run to a Dagu coordinator that is already running. The API does not start a coordinator; run `dagu coordinator` or `dagu start-all` with coordinator settings. See [Distributed Execution](/server-admin/distributed/).

```mermaid
sequenceDiagram
    participant H as Host program
    participant C as Coordinator
    participant W as Worker
    H->>H: Load and validate DAG
    H->>C: Dispatch YAML definition
    W->>C: Poll for task
    C->>W: Task with definition
    W->>C: Report status
    H->>C: Poll status (Wait)
```

The worker receives the DAG definition from the coordinator. It does not read the caller's file path.

```go
engine, err := dagu.New(ctx, dagu.Options{
	HomeDir:     "/var/lib/myapp/dagu",
	DefaultMode: dagu.ExecutionModeDistributed,
	Distributed: &dagu.DistributedOptions{
		Coordinators:   []string{"coordinator.internal:50055"},
		TLS:            dagu.TLSOptions{ClientCAFile: "/etc/dagu/peer-ca.pem"},
		WorkerSelector: map[string]string{"pool": "embedded"},
	},
})
```

Use `WithMode(dagu.ExecutionModeLocal)` or `WithMode(dagu.ExecutionModeDistributed)` to override the engine default for one run.

### Coordinator TLS

A coordinator connection needs TLS settings. Provide `ClientCAFile`, and `CertFile` plus `KeyFile` for mTLS. With no TLS file, dispatch and `NewWorker` fail unless you set `SkipTLSVerify`, which disables certificate verification, or opt into plaintext:

```go
TLS: dagu.TLSOptions{Insecure: true} // local development only
```

The embedded client sends no [peer token](/server-admin/distributed/transport-security#peer-token). Leave `coordinator.require_token` at its default, `false`, on the coordinators it calls. Coordinator TLS setup is covered in [Transport Security](/server-admin/distributed/transport-security).

### Run an Embedded Worker

An embedded worker polls the coordinator from your process and runs tasks there.

```go
worker, err := engine.NewWorker(dagu.WorkerOptions{
	ID:            "embedded-worker-1",
	MaxActiveRuns: 4,
	Labels:        map[string]string{"pool": "embedded"},
})
if err != nil {
	return err
}

workerCtx, stopWorker := context.WithCancel(ctx)
defer stopWorker()
go func() {
	if err := worker.Start(workerCtx); err != nil && !errors.Is(err, context.Canceled) {
		log.Printf("worker stopped: %v", err)
	}
}()

if err := worker.WaitReady(ctx); err != nil {
	return err
}

run, err := engine.RunFile(ctx, "/var/lib/myapp/workflows/report.yaml")
```

- `Start` registers the worker and blocks until its context ends or it fails.
- `WaitReady` blocks until the worker has registered with a coordinator.
- `Stop(ctx)` stops polling and drains running runs. A `ctx` deadline bounds the wait; when it passes, the remaining runs are canceled. Without a deadline, `Stop` waits for every run.

### Distributed Limits

- **Build workflows** (`type: build`) run only in local mode. A distributed request returns an error.
- **[File dependencies](/writing-workflows/file-dependencies)** need a source location. Use `RunFile`. A distributed `RunYAML` call whose DAG declares file dependencies and has no working directory is rejected before dispatch.

## Reference

### Engine

| Function or method | Description |
| --- | --- |
| `New(ctx, Options) (*Engine, error)` | Loads config and opens the file stores. Fails on a data directory that a Dagu server or CLI has migrated to [namespaces](#data-directory). |
| `RunFile(ctx, path, ...RunOption) (*Run, error)` | Loads a DAG file or name and starts it. |
| `RunYAML(ctx, yaml, ...RunOption) (*Run, error)` | Loads a DAG from bytes and starts it. |
| `Status`, `Outputs`, `Stop` `(ctx, RunRef)` | Operate on a local run by reference. |
| `NewWorker(WorkerOptions) (*Worker, error)` | Creates a distributed worker. |
| `Close(ctx) error` | Releases engine resources. It does not stop or wait for runs. |

### Options

| Field | Default | Description |
| --- | --- | --- |
| `HomeDir` | `DAGU_HOME` resolution | Application home for default config and data paths |
| `ConfigFile` | from `HomeDir` | Explicit Dagu config file |
| `DAGsDir` | from config | Directory for named DAGs and sub-DAGs |
| `DataDir` | from config | File-backed state directory |
| `LogDir` | from config | Run log directory |
| `ArtifactDir` | from config | Artifact directory |
| `BaseConfig` | from config | Base config file applied while loading DAGs |
| `Logger` | quiet logger | `*slog.Logger` for engine logs |
| `DefaultMode` | `ExecutionModeLocal` | Mode for runs that do not pass `WithMode` |
| `Distributed` | `nil` | `*DistributedOptions` for distributed mode |

### Data Directory {#data-directory}

The engine has no [namespaces](/web-ui/namespaces). It keeps its runs and settings in a data directory of its own, which no Dagu v3 server or CLI may share. When `New` refuses the directory, set `DataDir` to another one.

A DAG finds its settings there:

- **Secrets and profiles** come from the engine's own settings. A `workspace` label on the DAG changes nothing.
- **[Connections](/features/connections/)** depend on that label. A DAG without one uses the `global` connections. A DAG with `workspace=<name>` uses only the connections of that workspace.

### DistributedOptions and TLSOptions

| Field | Default | Description |
| --- | --- | --- |
| `Coordinators` | none | Coordinator gRPC addresses. At least one is required. |
| `TLS` | none | `TLSOptions`: `Insecure`, `CertFile`, `KeyFile`, `ClientCAFile`, `SkipTLSVerify` |
| `WorkerSelector` | none | Labels a worker must match |
| `PollInterval` | `1s` | How often `Run.Wait` polls run status |
| `MaxStatusErrors` | `10` | Consecutive status read failures before `Run.Wait` fails |

### Run Options

| Option | Description |
| --- | --- |
| `WithRunID(id)` | Sets the run ID. It must be valid and unused for the DAG. |
| `WithName(name)` | Overrides the DAG name. |
| `WithParams(map[string]string)` | Sets parameters from a map. |
| `WithParamsList([]string)` | Sets parameters from `KEY=VALUE` entries. Takes precedence over `WithParams`. |
| `WithDefaultWorkingDir(dir)` | Working directory for a DAG that sets none. Pass it to `RunYAML` when the DAG uses relative [build](/writing-workflows/incremental-workflows) paths. |
| `WithMode(mode)` | Overrides `Options.DefaultMode`. |
| `WithWorkerSelector(map[string]string)` | Replaces the worker selector for this run. |
| `WithLabels(labels...)` | Adds labels to this run. `WithTags` is a deprecated alias. |
| `WithDryRun(bool)` | Simulates the run without executing step commands. |
| `WithNoReuse(bool)` | Recomputes build steps instead of reusing earlier results. |

### WorkerOptions

| Field | Default | Description |
| --- | --- | --- |
| `ID` | `<hostname>@<pid>` | Worker ID |
| `MaxActiveRuns` | `100` | Concurrent runs; zero or negative uses the default |
| `Labels` | none | Labels matched by worker selectors. Lowercased under the DAG label rules; `Start` fails on an invalid label. |
| `Coordinators` | `DistributedOptions.Coordinators` | Overrides the engine coordinators when non-empty |
| `TLS` | `DistributedOptions.TLS` | Overrides the engine TLS settings when non-zero |
| `HealthPort` | `0` | Port for the worker health endpoint; `0` disables it |

## Repository Examples

Runnable programs live in [`examples/embedded`](https://github.com/dagucloud/dagu/tree/main/examples/embedded):

```sh
go run ./examples/embedded/local
go run ./examples/embedded/custom-executor
DAGU_COORDINATORS=127.0.0.1:50055 go run ./examples/embedded/distributed
```

The distributed example needs a coordinator listening at `DAGU_COORDINATORS` (comma-separated for several) and uses plaintext transport.

## Related

- [Licensing](/embedding/licensing)
- [Distributed Execution](/server-admin/distributed/)
- [Worker Labels](/server-admin/distributed/worker-labels)
- [Parameters](/writing-workflows/parameters)
- [Build Workflows](/writing-workflows/incremental-workflows)
