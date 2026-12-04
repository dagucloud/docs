---
description: Limit how many runs, steps, and parallel items execute at once, and cap how long a step or a whole DAG run may take.
---

# Resource Limits

Concurrency limits and timeouts keep a workflow from overloading a host or running forever. Each limit has one field, and each field has a page that explains it in full.

| To limit | Field | Scope | Details |
|---|---|---|---|
| Concurrent runs of a DAG or a group of DAGs | `queue` with a global queue | Across runs | [Queue Assignment](/writing-workflows/queues) |
| Steps running at once in one run | `max_active_steps` | One run | [Execution Control](/writing-workflows/execution-control#maximum-active-steps) |
| Items running at once in a fan-out step | `parallel.max_concurrent`, `foreach.max_concurrent` | One step | [Below](#fan-out-concurrency) |
| Time for one step | step `timeout_sec` | One step | [Execution Control](/writing-workflows/execution-control#step-timeout-timeout-sec) |
| Time for the whole run | DAG `timeout_sec` | One run | [Execution Control](/writing-workflows/execution-control#timeout-control) |
| CPU and memory of a run | `resources` | One run | [DAG Run Resource Limits](/writing-workflows/dag-run-resource-limits) |

## Fan-Out Concurrency

`max_active_steps` counts steps, not the items inside one step. A `parallel` or `foreach` step sets its own limit:

```yaml
working_dir: .
max_active_steps: 2

steps:
  - id: extract_orders
    run: ./extract.sh orders

  - id: extract_users
    run: ./extract.sh users

  - id: load_files
    depends: [extract_orders, extract_users]
    action: dag.run
    with:
      dag: load-file
      params: "file=${ITEM}"
    parallel:
      items: [orders.csv, users.csv, events.csv, refunds.csv]
      max_concurrent: 2
```

- **`max_active_steps: 2`**: the two extract steps run together. `load_files` counts as one step.
- **`max_concurrent: 2`**: `load_files` starts at most two child runs at a time. Without it, a fan-out step runs up to `10` items at once. Set a DAG-wide value with [`defaults.max_concurrent`](/writing-workflows/step-defaults#supported-fields).

## Related

- [Execution Control](/writing-workflows/execution-control): delays, step limits, timeouts, and how steps stop
- [Queue Assignment](/writing-workflows/queues): limit concurrent runs
- [DAG Run Resource Limits](/writing-workflows/dag-run-resource-limits): CPU and memory caps
