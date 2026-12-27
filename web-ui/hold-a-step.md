---
description: Hold a step of a running workflow in the UI so that it does not start until you release it, for example to check the results before a deployment.
---

# Hold a Step

Hold a step to stop a run just before it, for example to check the test results before `deploy`. The rest of the run goes on.

1. Open the run and click the step on the canvas. It must not have started yet.
2. Click **Hold**. The step shows **Hold set**.
3. When the run reaches the step, it turns yellow and shows **On hold**.
4. To let it run, click the step, then **Release**.

![A release-app run that waits: build, test, and upload succeeded, and the deploy step is yellow with the label On hold. Its panel has the button Release](/run-step-on-hold.png)

## While a Step Is on Hold

- The steps after it wait. Steps on other branches run.
- When nothing else can run, the run shows **Waiting**, and its process ends, so it uses no worker and does not count toward the limit of its queue. The run is listed under **Needs attention** on **Overview**, with **Review** to open it.
- A [notification](/web-ui/notifications) for **Waiting** is sent, and `handler_on.wait` runs.
- A retry of the run or of an earlier step keeps the hold. A retry of the held step removes it.
- The hold belongs to this run. The next run starts without it.

You need permission to run the workflow. A step of an [agent DAG](/writing-workflows/agent) and a [lifecycle handler](/writing-workflows/lifecycle-handlers) cannot be held. For a run on a worker, see [Runs on Workers](/web-ui/fix-a-failed-run#workers).

## Hold or Approval {#hold-or-approval}

| | Use it when | Set it in |
| --- | --- | --- |
| **Hold** | You decide during one run to stop before a step | The UI, while the run goes on |
| [Approval gate](/writing-workflows/approval) | A person must confirm the result of a step in every run | The YAML |
| [Human task](/writing-workflows/human-tasks) | A person must give input or do something in every run | The YAML |

## From the CLI and the REST API {#cli-and-api}

```bash
dagu hold    --run-id=<run-id> --step=deploy release-app
dagu release --run-id=<run-id> --step=deploy release-app
```

Over REST, send `{"hold": true}` or `{"hold": false}` to `PUT /dag-runs/{name}/{dagRunId}/steps/{stepName}/hold`. See [`dagu hold` and `dagu release`](/getting-started/cli#hold). An agent connected over MCP can [hold and release steps](/mcp/tools#step-control) too.

## Related

- [Fix a Failed Run](/web-ui/fix-a-failed-run)
- [Human-in-the-Loop](/writing-workflows/human-in-the-loop): steps that wait for a person
