---
description: Keep small JSON values such as cursors and checkpoints between runs with the state.get, state.set, state.diff, state.list, and state.delete actions.
---

# Persistent State

Persistent state keeps small JSON values between runs: a cursor, a checkpoint, the last processed ID, or a snapshot to compare against. Steps read and write it with the `state.*` actions, and Dagu stores it on the server, so no external database is needed.

```mermaid
sequenceDiagram
    participant R1 as Run at 10:00
    participant S as State store
    participant R2 as Run at 11:00
    R1->>S: state.get cursors/orders
    S-->>R1: not found, default {last_id: 0}
    R1->>S: state.set {last_id: 10} (version 1)
    R2->>S: state.get cursors/orders
    S-->>R2: {last_id: 10}
    R2->>S: state.set {last_id: 20} (version 2)
```

| Mechanism | Lives for | Use it for |
| --- | --- | --- |
| [Step outputs](/writing-workflows/outputs) | One run | Passing values between steps |
| [Artifacts](/writing-workflows/artifacts) | The run's history | Files and reports |
| Persistent state | Across runs, until deleted | Cursors, checkpoints, previous values |

## Quick Example

This hourly workflow fetches orders after the last ID it saw, then saves the new cursor for the next run:

```yaml
working_dir: .
schedule: "0 * * * *"

steps:
  - id: load_cursor
    action: state.get
    with:
      key: cursors/orders
      default:
        last_id: 0
    output:
      last_id:
        from: stdout
        decode: json
        select: .value.last_id

  - id: fetch
    run: |
      last_id=$(./fetch-orders --after "${steps.load_cursor.outputs.last_id}")
      printf 'last_id=%s\n' "$last_id" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: last_id

  - id: save_cursor
    action: state.set
    with:
      key: cursors/orders
      value:
        last_id: ${steps.fetch.outputs.last_id}
```

`working_dir: .` makes `./fetch-orders` resolve next to the DAG file; see [Working Directory](/writing-workflows/basics#working-directory).

Each `state.*` step writes a JSON result to stdout. The object-form [`output`](/writing-workflows/outputs#object-form) selects the stored value from it, so later steps read it as `${steps.load_cursor.outputs.last_id}`. On the first run the key is missing, and `state.get` returns the `default`.

A value built from a `${...}` reference is stored as a string: `{"last_id": "10"}`.

## Actions

| Action | Does | Required `with` fields |
| --- | --- | --- |
| `state.get` | Reads one value | `key` |
| `state.set` | Creates or replaces one value | `key`, `value` |
| `state.diff` | Compares a value with the stored one, and stores it when it changed | `key`, `value` |
| `state.list` | Lists entries, optionally under a key prefix | none |
| `state.delete` | Deletes one value. A missing key is not an error. | `key` |

Every action also takes `scope` and `store`; see [Scopes and Stores](#scopes-and-stores).

### `state.get`

| Field | Description |
| --- | --- |
| `key` | State key. `/` separates levels, such as `cursors/orders`. |
| `default` | Value returned when the key is missing. |
| `required` | Fail the step when the key is missing. Default: `false`. |

The result reports `found`, and when found, `value`, `version`, and `hash`. When the key is missing, `found` is `false` and `value` holds `default` if one is set.

::: details Example result
```json
{
  "operation": "get",
  "scope": "dag",
  "store": "orders-sync",
  "namespace": "orders-sync",
  "key": "cursors/orders",
  "found": true,
  "version": 2,
  "hash": "4c6fa384a2007beb...",
  "value": { "last_id": "20" }
}
```
:::

### `state.set`

| Field | Description |
| --- | --- |
| `key` | State key. |
| `value` | Any JSON value: object, array, string, number, boolean, or `null`. |
| `expected_version` | Write only when the stored version equals this. `0` means the key must not exist. See [Concurrent Updates](#concurrent-updates). |
| `create_only` | Fail when the key already exists. Default: `false`. |

The result reports the new `version`, `hash`, and `created`, which is `true` when this write created the key.

### `state.diff`

`state.diff` answers "did this change since last run?" It compares `value` with the stored entry, and by default stores the new value when it changed.

```yaml
working_dir: .

steps:
  - id: check_config
    action: state.diff
    with:
      key: snapshots/config
      value:
        checksum: ${env.CONFIG_SHA}
    output:
      changed:
        from: stdout
        decode: json
        select: .changed

  - id: redeploy
    run: ./redeploy.sh
    preconditions:
      - condition: "${steps.check_config.outputs.changed}"
        expected: "true"
```

| Field | Description |
| --- | --- |
| `key`, `value` | The entry to compare. |
| `update` | Store `value` when it changed. Set `false` to compare without writing. Default: `true`. |
| `expected_version` | Same as for `state.set`. |

The result reports `changed` (also `true` when no entry existed), `foundPrevious`, `current`, and `previous` when an entry existed, with the version and hash of the stored entry.

### `state.list`

| Field | Description |
| --- | --- |
| `prefix` | List only keys starting with this, such as `cursors/`. |
| `limit` | Maximum entries. Default: `0`, which means no limit. |
| `include_values` | Include each entry's `value`. Default: `false`. |

Each entry reports `key`, `version`, `hash`, `createdAt`, and `updatedAt`.

### `state.delete`

Takes `key`. The result reports `deleted`, which is `false` when the key did not exist.

<a id="scopes-and-namespaces"></a>

## Scopes and Stores

Every entry is identified by `scope`, `store`, and `key`. `scope` defaults to `dag`.

| Scope | Default store | Use for |
| --- | --- | --- |
| `dag` | The current DAG's name | State private to one DAG. A sub-DAG gets its own. |
| `root_dag` | The root run's DAG name | State shared by a DAG and every sub-DAG it calls |
| `global` | `_` | State shared across every DAG of the [namespace](/web-ui/namespaces) |
| `custom` | None: `store` is required | A named contract shared by several DAGs |

For state that several DAGs share on purpose, prefer `custom` with a versioned name:

```yaml
steps:
  - id: save_source_cursor
    action: state.set
    with:
      scope: custom
      store: orders-pipeline-v1
      key: cursors/source-a
      value:
        last_id: 1042
```

`scope: dag` with another DAG's name as `store` reads that DAG's private state. It works, but it couples the two DAGs to a file name; `custom` survives renames.

Keys may contain `/`, but must not start or end with it, contain empty segments, `.` or `..` segments, or backslashes. A `store` must not contain `/` or `\`.

`namespace` is the deprecated name of `store` and addresses the same store. A step that sets it still runs, and `dagu validate` warns about it; setting both is an error. Each result also repeats `store` as `namespace`.

## Concurrent Updates

Each entry has a version that increases on every write. When two runs may update the same key, read the version and pass it as `expected_version`. The write fails with `dag state: conflict` if another run wrote in between.

```yaml
steps:
  - id: load_counter
    action: state.get
    with:
      key: counters/jobs
      required: true
    output:
      version:
        from: stdout
        decode: json
        select: .version
      count:
        from: stdout
        decode: json
        select: .value.count

  - id: next_count
    run: printf 'count=%s\n' "$(( ${steps.load_counter.outputs.count} + 1 ))" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: count

  - id: save_counter
    action: state.set
    with:
      key: counters/jobs
      expected_version: ${steps.load_counter.outputs.version}
      value:
        count: ${steps.next_count.outputs.count}
```

A missing key has no version, so create it once first, for example with `create_only: true`. On a conflict, run the read and the write again together, or let one run own the key at a time with a [queue](/writing-workflows/queues) that runs one at a time.

## Limits

- A value is normalized to compact JSON before it is stored, and must be 1 MiB or smaller after normalization. Use artifacts or external storage for larger data.
- State is stored as plain files. Do not store secrets in it; use [Secrets](/writing-workflows/secrets).

## Storage

State lives in the state directory of the run's [namespace](/web-ui/namespaces), `<paths.data_dir>/namespaces/<name>/state/dag-state`. A [library](/web-ui/namespaces#library) DAG's `dag` state lives in `library/state/dag-state` there, apart from the namespace's own DAGs; its `root_dag` state is that of its root run's DAG, and `global` and `custom` state is the namespace's. `paths.dag_state_dir` (`DAGU_DAG_STATE_DIR`) only tells the [upgrade from v2](/server-admin/upgrade-to-v3) where v2 kept it.

The file store is safe for concurrent processes on the same host. File names are encoded so that hierarchical keys, characters Windows rejects, and keys differing only in case do not collide. See [Configuration](/server-admin/configuration#persistent-state-directory).

**Distributed workers** do not keep their own copies. They read and write state through the coordinator, which stores it in the run's namespace under its own `paths.data_dir`. Requests for one scope and store always go to the same coordinator. Put that directory on persistent storage when a coordinator can be replaced.

## Related Pages

- [Data Flow](/writing-workflows/data-flow)
- [Outputs](/writing-workflows/outputs)
- [Worker Deployment](/server-admin/distributed/workers/shared-nothing)
