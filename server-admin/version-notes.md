---
description: Changes that need action when you upgrade Dagu, by the version you upgrade from.
---

# Version Notes

Changes that need action when you upgrade. A section applies to you when you run its version or an older one. For the steps, see [Upgrade Dagu](/server-admin/upgrades).

## Upgrading From 2.31.1 or Earlier {#upgrading-from-2-31-1-or-earlier}

Later releases add [chat steps](/writing-workflows/chat-steps) with coding agents. The new step keys are `ask_user`, `conversation`, and `chat` on `agent.run` and `harness.run`.

### Upgrade Order

1. Upgrade the coordinator, the server, and the scheduler first. An older scheduler does not resume a run that waits for a worker.
2. Upgrade the workers next. Until then:
   - An older worker does not take a run with a chat, ask_user, or conversation step. In a queue, the run waits with the reason `NoMatchingWorker`. Outside a queue, it fails after two minutes, the default of `coordinator.worker_wait_timeout`.
   - A sub DAG that an older worker runs together with its parent fails when it has to wait for a person, for example at an approval.
3. Use the new keys in a DAG only when every host that runs it is upgraded. An older release rejects the DAG, or the step fails when it runs.

### Prepare the Hosts

- **Workers for chat steps:** 2.31.1 ran the chat steps of `chat.completion` on the server's host in every execution mode. In distributed mode, they now run on a worker, and their DAG can set `worker_selector`. Keep an upgraded worker available for them.
- **Data directory:** a host that runs `agent.run` or `harness.run` steps with the new keys needs a writable data directory. This includes workers.
- **Containers:** when a volume holds the folder of the agent's CLI, such as `~/.claude`, give the container a fixed host name. See [Files of an Interrupted Turn](/writing-workflows/chat-steps#interrupted-turn).
- **Disk space:** the run history also holds the conversations of `agent.run` and `harness.run` steps with the new keys, until retention deletes the run. One conversation can take up to 256 MiB, the default of `conversations.max_size`.

### Changed Behavior

- An approval, a completed human task, or a chat message no longer runs failed steps of other branches again. [Retry them](/web-ui/fix-a-failed-run#retry-step) by hand.
- A [push-back](/writing-workflows/human-in-the-loop#push-back) of a step that calls a child run starts a new child run, even when the parameters are the same.
- Claude Code steps get their prompt on stdin. If a `harness.run` step sets `with.stdin` or `--input-format`, check it against [Input as JSON Messages](/step-types/harness/claude#input-format).

### Before a Downgrade

- End every waiting ask_user step. An older release cannot answer it, and lets a person approve it although its question was never answered.
- End every waiting chat step of `agent.run` and `harness.run`. 2.31.1 accepts a message for such a chat but does not continue the conversation.
- Before a downgrade to a release older than 2.31.1, also end every waiting chat step of `chat.completion`.
- Release every [step on hold](/web-ui/hold-a-step). An older release cannot release it, and can end the run without it.
- Remove the new keys from your DAGs. Releases before 2.31.1 also reject `chat` on `chat.completion`.

## Upgrading From 2.28.1 or Earlier {#upgrading-from-2-28-1-or-earlier}

Upgrade coordinators before workers. Otherwise a new worker can keep a run that an older coordinator has already failed, and a retry of that run can start beside it.

A worker now keeps a run for 5 minutes without the coordinator that dispatched it, instead of 90 seconds. The coordinator also waits 5 minutes before it fails a silent run. See [Coordinator Outages](/server-admin/distributed/workers/#coordinator-outages).

## Upgrading From 2.27.0 or Earlier {#upgrading-from-2-27-0-or-earlier}

A DAG file whose name ends in `.test.yaml` or `.test.yml` becomes a [workflow test](/writing-workflows/workflow-tests) file. It leaves the DAG list, the scheduler stops running it, and `dagu start` refuses it.

Before the upgrade, rename such files, for example `smoke.test.yaml` to `smoke-test.yaml`. Update everything that starts one by its old name or path, such as the `dag` of a `dag.run` step or a script that runs `dagu start`.

To find them, run `dagu config` with the server's configuration and environment and read the `DAGs directory` line. Then search that directory:

::: code-group

```bash [Linux / macOS]
dagu config | grep 'DAGs directory'
find -H /path/to/dags -name '*.test.yaml' -o -name '*.test.yml'
```

```powershell [Windows]
dagu config | Select-String 'DAGs directory'
Get-ChildItem -LiteralPath 'C:\path\to\dags' -Recurse -File -Force |
  Where-Object { $_.Name -like '*.test.yaml' -or $_.Name -like '*.test.yml' }
```

:::

Search `paths.alt_dags_dir` too when it is set (`dagu config --values` lists it), and every other directory with DAG files started by path. Neither command follows symbolic links to directories found during the search.

After the upgrade, `dagu scheduler`, `dagu server`, and `dagu start-all` log a warning at startup for each such file whose first document has top-level `steps` and no `cases`:

```text
/path/to/dags/smoke.test.yaml reads as a DAG, with steps and no cases, but Dagu treats it as a test file and does not run it as a DAG; rename it, for example to smoke-test.yaml
```

## Upgrading From 2.26.0 or Earlier {#upgrading-from-2-26-0-or-earlier}

Later releases change the scheduler in four ways:

- **Cron slot run IDs have a new format.** The new version cannot recognize a run the old version started, so a slot that ran in the same minute as the handover can run again. Hand over in a minute with no schedule due.
- **The data directory must have the same path on every host,** because it is part of each slot's run ID.
- **A scheduler that loses the lock exits with status 1,** not 0. It needs a supervisor that restarts it.
- **Stopping the scheduler no longer stops runs it started from a queue.** `scheduler.failover_recovery_window` is on by default, at 2 minutes.

On Windows, the service keeps runs going through restarts once it runs the new version. The restart that installs it ends the runs 2.26.0 started, so upgrade when no critical run is in progress.
