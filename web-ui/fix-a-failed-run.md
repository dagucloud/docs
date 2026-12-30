---
description: Fix a failed run in the UI. Retry one step while the run goes on, retry the whole run, mark a step as done, or edit the workflow and run only the rest.
---

# Fix a Failed Run

Open the run and click the failed step on the canvas. The panel on the right shows its error, its log, and what you can do:

![A running release-app workflow with the failed upload step selected. The panel shows the error "401 Unauthorized: the registry token has expired" and the buttons Retry step, Change status, and Open step](/run-failed-step.png)

You do not have to wait for the run to end. Here `test` still runs while you fix `upload`.

| Situation | What to do |
| --- | --- |
| You fixed the cause of one failed step | [**Retry step**](#retry-step) |
| The script of the step has a mistake | [Fix the script](#fix-a-script), then **Retry step** |
| The run has ended with failed steps | [**Retry**](#retry-run) the run |
| You did the work of the step yourself | [**Change status**](#set-status) to Success |
| The workflow has a mistake | [**Edit and retry**](#edit-and-retry) |
| Every step should run again | [**Reschedule as a new run**](#start-over) |
| Several runs failed | [Retry them together](/web-ui/executions#retry-reschedule-or-delete-several-runs) on **Executions** |

All of them need permission to run the workflow.

## Retry One Step {#retry-step}

1. Click the failed step on the canvas.
2. Click **Retry step**, then **Retry**.

While the run is going, the step runs again at once. The steps that its failure blocked follow, and the other steps are not touched. When all of them succeed, the run succeeds.

Once the run has ended, the dialog also asks what to run: **This step only**, or **This step and all downstream steps**.

::: details When a step cannot be retried
The panel or the dialog shows the reason. While the run is going, the usual ones are:

- The step has not failed.
- A later step already used the failed result, for example under `continue_on: failed`.
- A precondition of the step is not met now. **Bypass step preconditions** in the dialog skips the check.
- The run is being stopped, or it waits for a person.
:::

## Fix the Script of a Step {#fix-a-script}

A step that names a script beside the DAG, such as `sh "$DAG_DIR/scripts/load.sh"`, has a button with the path in its panel:

1. Click the failed step, then the button `scripts/load.sh`. The script opens beside the graph.
2. Correct it, and click **Save**.
3. Close the panel, and click **Retry step**.

![The script scripts/load.sh open in an editor over the run page, with the buttons Save and Delete](/step-script.png)

The retry runs the script as you saved it. The change is in the file itself, so later runs get it too. With [Git Sync](/server-admin/git-sync) on, publish it from the [**Files**](/web-ui/files) page. Reading and editing a script need the developer role or higher.

A step that names its script in another way, such as `./scripts/load.sh`, has no button. See [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir).

## Retry the Run {#retry-run}

Once the run has ended, click the **Retry** icon next to the run at the top:

![The dialog "Retry this run?" with the workflow, the run ID, the status Failed, the checkbox Reschedule as a new run, the link Edit the definition and choose the steps to run, and the Retry button](/run-retry-dialog.png){width=500}

**Retry** runs the failed steps and the steps after them under the same run ID. Steps that succeeded keep their results. The run uses the YAML that it started with, not your later edits.

## Mark a Step as Done {#set-status}

When you did the work of a failed step yourself, do not run it again:

1. Click the failed step on the canvas.
2. Click **Change status**.
3. Fill in the values that later steps read from this step. They are the outputs that the step would have published.
4. Click **Success**.

![The dialog Update status for the step upload. Under Outputs, the field url holds https://example.com/pkg-1.4.2.tgz and says Read by notify. The empty field checksum says Read by notify. No value yet. Below is the button Success](/set-step-outputs.png){width=440}

Each field names the steps that read the value. You can leave a field empty: the later step then finds no value. Values are stored as plain text, so do not enter secrets. The dialog has no fields when the step has no output to set.

While the run is going, the steps that the failure blocked start at once. Once the run has ended, click **Retry** at the top to run them.

To do the same from a script, use the [REST API](/web-ui/api#set-step-status). An agent connected over MCP can do it with [`set_status`](/mcp/tools#step-control).

::: details Steps that cannot be set
A human task cannot be set by hand. While the run is going, neither can a step that has not failed, a build step, a router that failed to choose its next steps, or a step of an agent DAG.
:::

## Edit the Workflow and Run the Rest {#edit-and-retry}

1. Click the **Retry** icon at the top, then **Edit the definition and choose the steps to run**.
2. Correct the YAML, and click **Retry as a new run**.
3. Check which steps run. A checked step keeps its earlier output, and the others run again.
4. Click **Create new run**.

![The dialog Retry edited run: build and test are checked and reuse their previous output, upload with the edited command push-image --force and deploy run again](/run-edit-and-retry.png)

The edit applies to the new run only. **Save source DAG** in the editor also writes it to the workflow file.

## Start Over {#start-over}

Click the **Retry** icon at the top, select **Reschedule as a new run**, and click **Reschedule**. A new run with the same parameters runs every step.

It uses the workflow as it is now. To use the YAML of the old run instead, clear **Use original DAG file**.

## A Step in a Child Run {#child-runs}

When the failed step calls [another workflow](/writing-workflows/sub-dags), the cause is in its child run:

1. Click the step on the canvas, then **Open sub-run**.
2. Click the failed step in the child run, and use **Retry step** as above.

The child run goes on from there, and so does the run that called it, also while its other steps are still running. In a parallel step, only this child runs again.

::: details Limits for child runs
- The run at the top, which no step called, is the root run. While it is going, **Change status** works only in a child run that is still running.
- Some steps can be changed only once the root run waits or has ended, such as those below a call with `repeat_policy` or `nodes`. The message says so.
:::

## Runs on Workers {#workers}

Everything above works the same for a run on a [worker](/server-admin/distributed/), about a second later. The coordinator and the worker must both support it. An older one refuses the change, and nothing happens.

If a run does not confirm a change within seven seconds, for example because its worker is cut off, a message says so. The change can still arrive, so look at the run before you try again.

## From the CLI and the REST API {#cli-and-api}

```bash
# The run, once it has ended
dagu retry --run-id=<run-id> release-app

# One step, also while the run goes on
dagu retry --run-id=<run-id> --step=upload release-app
```

See [`dagu retry`](/getting-started/cli#retry), the [REST API](/web-ui/api#stop-or-cancel-dag-run), and [MCP](/mcp/tools).

## Related

- [Hold a Step](/web-ui/hold-a-step): stop before a step while you fix something
- [Error Handling](/writing-workflows/error-handling): decide in the YAML what happens after a failure
- [Automatic Retries](/writing-workflows/durable-execution): automatic retries
- [Notifications](/web-ui/notifications): hear about failed runs
