---
description: Set how long Dagu keeps run history, logs, and artifacts, for one DAG or for the whole server, and delete runs by hand.
---

# Delete Old Runs

Dagu deletes old runs by itself. Deleting a run removes its status, log, step output, sub-DAG logs, artifact directory, and work directory.

## Set How Long a DAG Keeps Runs {#history-retention}

Each DAG keeps its runs for `hist_retention_days` days, 30 by default. Set it in a DAG, or in [`base.yaml`](/server-admin/base-config) for every DAG of a namespace:

```yaml
hist_retention_days: 7
```

- Old runs are deleted when the DAG starts its next run. A DAG that no longer runs keeps its history until you delete it or set a [server-wide retention](#server-wide-retention).
- To keep a number of runs instead of days, set `hist_retention_runs`. A DAG cannot set both.
- `0` means the default of 30 days. A negative value is rejected.

## Limit the History of the Whole Server {#server-wide-retention}

`dag_runs.retention_days` in `config.yaml` limits the history of every DAG on the server, including DAGs that no longer run or whose file was deleted:

```yaml
dag_runs:
  retention_days: 90   # DAGU_DAG_RUNS_RETENTION_DAYS, default 0 (off)
```

Dagu then keeps each finished run for `retention_days` or for the `hist_retention_days` of its DAG, whichever is longer. The time counts from the last update of the run or its sub-runs. A run with an unfinished sub-run stays. The setting also covers runs on workers. A negative value is rejected.

The scheduler deletes older runs once a day. The first deletion starts 5 minutes after the scheduler starts and can be large. Scheduling goes on meanwhile.

Some runs stay longer:

- **DAGs that keep a number of runs:** the setting does not apply to a DAG with `hist_retention_runs`, or to a [service](/writing-workflows/services#history) without its own `hist_retention_days`. If a service sets `hist_retention_days`, the daily deletion keeps its 10 newest runs.
- **DAGs without a file:** if the file is missing or does not load, Dagu uses the retention recorded with the newest run. If there is no such record, the history stays until you delete it with `dagu rm --history`.

## Delete Runs by Hand {#delete-runs-by-hand}

Use [`dagu rm --history`](/getting-started/cli#rm):

```bash
dagu rm -H --dry-run my-workflow          # preview
dagu rm -H --older-than 30d my-workflow   # remove runs older than 30 days
dagu rm -H -d my-workflow                 # remove history and the DAG file
```

The command keeps active runs, and asks before it deletes unless `--force` is set. It ignores `dag_runs.retention_days`. Use [`dagu history`](/getting-started/cli#history) to review runs first, or `dagu history --format json` to export them.
