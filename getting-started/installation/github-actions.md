---
description: Install Dagu in GitHub Actions with setup-dagu, run DAGs on a schedule with alerts from Dagu Console, and test DAGs on every pull request.
---

# GitHub Actions

The [setup-dagu](https://github.com/dagucloud/setup-dagu) action installs Dagu on a GitHub Actions runner.

## Install

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: dagucloud/setup-dagu@v1
      - run: dagu version
```

It installs the latest release on Linux, macOS, and Windows runners. To pin a release, set `version` under `with`. See the [setup-dagu README](https://github.com/dagucloud/setup-dagu) for its inputs and outputs.

## Run a DAG on a Schedule

```yaml
# .github/workflows/nightly.yml
name: nightly
on:
  schedule:
    - cron: "0 2 * * *"
  workflow_dispatch:

jobs:
  run:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: dagucloud/setup-dagu@v1
      - run: dagu start workflows/nightly.yaml
```

The job fails when the DAG fails.

Steps run in a per-run work directory. If they call scripts from the repository, set `working_dir: ..` in `workflows/nightly.yaml` so they run from the repository root.

### Monitor Runs in Dagu Console

GitHub shows the whole DAG as one step. With a run key, each run also reports to [Dagu Console](https://console.dagu.sh), which gives you:

- the status, duration, and retries of every step
- an alert when a run fails, or when the runner disappears mid-run
- an alert when a scheduled run is late or never runs, which GitHub can do under load (needs a plan)
- one run history across all your repositories

To set it up:

1. In Console, open **Servers** and create a run key under **Jobs**.
2. Save it as a repository secret named `DAGU_CLOUD_RUN_KEY`.
3. Pass it to the step that runs the DAG:

```yaml
      - run: dagu start workflows/nightly.yaml
        env:
          DAGU_CLOUD_RUN_KEY: ${{ secrets.DAGU_CLOUD_RUN_KEY }}
```

Logs stay on GitHub, and Console links to each run. To include the failed steps' error messages in alerts, also set `DAGU_CLOUD_REPORT: errors`. The first 1,000 runs a month are free. See [Job Runs](/overview/console-job-runs) for details.

## Test DAGs on Pull Requests

```yaml
# .github/workflows/dagu-test.yml
name: dagu-test
on:
  pull_request:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: dagucloud/setup-dagu@v1
      - run: dagu test workflows/
```

`dagu test` runs every test file under `workflows/` and fails the job when a case fails. Mocked steps run no commands, so the job needs no secrets unless a case lists a step under `real`. A step under `real` runs its command in the job, so the tools it calls must be on the runner. See [Workflow Tests](/writing-workflows/workflow-tests).

`dagu test workflows/` also loads every DAG the server loads from `workflows/`, with or without a test file. A DAG that does not load, such as one with a misspelled field, fails the job, so the job needs no separate `dagu validate` step. See [DAGs Without Tests](/writing-workflows/workflow-tests#dags-without-tests).

### Show Results on the Pull Request

To see the results on the pull request, write a JUnit report and pass it to a JUnit reporter, such as [action-junit-report](https://github.com/mikepenz/action-junit-report). It adds a check that counts the cases and shows why each failed case failed:

```yaml
permissions:
  contents: read
  checks: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: dagucloud/setup-dagu@v1
      - run: dagu test --format junit workflows/ > dagu-test.xml
      - uses: mikepenz/action-junit-report@v6
        if: always()
        with:
          report_paths: dagu-test.xml
```

`if: always()` publishes the report when a case fails. See [JUnit report](/writing-workflows/workflow-test-reference#junit-report) for the format.

## Deploy After Merge

Make the test job a required check on `main`. After a pull request merges, your Dagu servers pick up the change with [Git Sync](/server-admin/git-sync).
