---
description: Install Dagu in GitHub Actions with setup-dagu, run DAGs as scheduled jobs that report to Dagu Console, and test DAGs on every pull request.
---

# GitHub Actions

The [setup-dagu](https://github.com/dagucloud/setup-dagu) action installs Dagu on a GitHub Actions runner. A workflow can then run a DAG as a job, on a schedule or by hand, or test the repository's DAGs on every pull request.

## Install

```yaml
name: dagu-version
on: workflow_dispatch

jobs:
  version:
    runs-on: ubuntu-latest
    steps:
      - id: dagu
        uses: dagucloud/setup-dagu@v1
        with:
          version: v2.28.0
      - run: echo "Dagu ${{ steps.dagu.outputs.version }} is in ${{ steps.dagu.outputs.path }}"
```

| Input | Default | Meaning |
|-------|---------|---------|
| `version` | `latest` | The release tag to install, such as `v2.28.0`, with the leading `v` optional, or `latest`. |

| Output | Meaning |
|--------|---------|
| `version` | The installed version, without the leading `v`. |
| `path` | The directory that holds the `dagu` binary. |

- Without `version`, each job installs the newest release. Pin a tag from the [releases](https://github.com/dagucloud/dagu/releases) for repeatable runs.
- The action adds `dagu` to `PATH` on Linux (x64, ARM64, and ARM), macOS (x64 and ARM64), and Windows (x64 and ARM64) runners.
- It checks the download against the release's `checksums.txt`.
- A self-hosted runner keeps the binary in its tool cache, so it downloads each version once.

## Run DAGs as Jobs

A workflow runs a DAG from the repository on a schedule, or from the **Actions** tab with `workflow_dispatch`. With a [run key](/overview/console-job-runs), each run also reports to [Dagu Console](https://console.dagu.sh).

Keep the DAG and its scripts in the repository:

```yaml
# workflows/nightly-etl.yaml
working_dir: ..
steps:
  - id: extract
    run: ./scripts/extract.sh
  - id: load
    depends: extract
    run: ./scripts/load.sh
```

`working_dir: ..` runs the steps from the repository root, since relative paths resolve from the DAG file's directory. Without `working_dir`, steps run in a per-run work directory.

In Console, open **Servers** and create a run key under **Jobs**. Add it to the repository as a secret named `DAGU_CLOUD_RUN_KEY` under **Settings** > **Secrets and variables** > **Actions**. Then save the workflow as `.github/workflows/nightly-etl.yml`:

```yaml
name: nightly-etl
on:
  schedule:
    - cron: "0 2 * * *"
  workflow_dispatch:

jobs:
  etl:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: dagucloud/setup-dagu@v1
      - name: Run the DAG
        run: dagu start workflows/nightly-etl.yaml
        env:
          DAGU_CLOUD_RUN_KEY: ${{ secrets.DAGU_CLOUD_RUN_KEY }}
          DAGU_CLOUD_REPORT: errors
```

`dagu start` exits 1 when the DAG fails, so the job fails with it. The process prints `Reporting this run to Dagu Console`, and the run shows on Console's **Runs** page under the key's name.

GitHub shows a DAG run as one step. Console adds:

- **Every step of the DAG**: its status, start and end times, and retries, and which steps failed.
- **Failure alerts**: by email without a plan, and also to chat, PagerDuty, and webhooks on Team, Pro, a trial, or a Run Monitoring plan.
- **Lost runs**: a run whose runner disappears mid-run stops reporting, and Console records it lost and alerts after about 3 minutes.
- **Missed schedules**: [GitHub's documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) says the `schedule` event can be delayed during periods of high load, such as the start of every hour, and that if the load is high enough, some queued jobs may be dropped. In a public repository, GitHub also disables scheduled workflows after 60 days without repository activity. A [deadline](/overview/console-monitoring-alerts#deadline-alerts) on the workflow, such as **Must succeed by** 03:00, alerts when a scheduled run has not succeeded in time. Deadlines need a plan.
- **One run history**: runs from every repository, next to your Dagu servers' runs, each linked to its GitHub Actions run.

What reaches Console:

- **Logs are never sent.** The run's page in Console links to the GitHub Actions run, where the log is. Outputs, parameters, and the DAG file are never sent either.
- `DAGU_CLOUD_REPORT: errors` adds the error messages of up to 5 failed steps, each up to 2 KB from its end, with known secret values and common token formats masked, so a failure alert says why. Leave it out to send none.
- **Public repositories**: the process's output never names the key or the workspace, and steps never inherit the key.
- Reporting never changes the run's status or exit code.
- A workspace's free allowance is 1,000 job runs a month. See [Limits](/overview/console-job-runs#limits).

Job runs need Dagu v2.28 or later. See [Job Runs](/overview/console-job-runs) for when a run reports, what is sent, and plans.

## Test DAGs on Pull Requests

[Workflow tests](/writing-workflows/workflow-tests) run each DAG with its step actions mocked, so a job checks every DAG's branches, retries, and handlers without running a command. Save as `.github/workflows/dagu-test.yml`:

```yaml
name: Workflow tests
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
      - name: Run workflow tests
        run: dagu test --format json workflows/ > dagu-test.json
      - name: Report failed cases
        if: always()
        run: |
          [ -s dagu-test.json ] || exit 0
          jq -r '
            "### Workflow tests", "",
            (if all(.cases[]; .result == "pass") and (.invalid_files | not)
              then "All \(.cases | length) cases passed." else empty end),
            (.cases[] | select(.result != "pass") |
              "- **\(.result)** `\(.file)`: \(.name)",
              (.failures[]? | "  - \(if .step then "step \(.step) " else "" end)\(.field): expected `\(.expected | tojson)`, got `\(.actual | tojson)`"),
              (.errors[]? | "  - \(if .source then "\(.source): " else "" end)\(.message)")),
            (.invalid_files[]? | "- **invalid file** `\(.file)`", (.errors[] | "  - \(.message)"))
          ' dagu-test.json >> "$GITHUB_STEP_SUMMARY"
          jq -r '
            def esc: gsub("%"; "%25") | gsub("\r"; "%0D") | gsub("\n"; "%0A");
            def prop: esc | gsub(":"; "%3A") | gsub(","; "%2C");
            (.cases[] | select(.result != "pass") |
              "::error file=\(.file | prop),title=\("\(.result): \(.name)" | prop)::\(
                [(.failures[]? | "\(if .step then "step \(.step) " else "" end)\(.field): expected \(.expected | tojson), got \(.actual | tojson)"),
                 (.errors[]? | "\(if .source then "\(.source): " else "" end)\(.message)")]
                | join("\n") | esc)"),
            (.invalid_files[]? | "::error file=\(.file | prop),title=invalid test file::\([.errors[].message] | join("\n") | esc)")
          ' dagu-test.json
      - name: Validate DAGs
        if: always()
        run: |
          find workflows \( -name '*.yaml' -o -name '*.yml' \) \
            ! -name '*.test.yaml' ! -name '*.test.yml' -print0 |
            xargs -0 -n 1 dagu validate
```

- **Pass the directory that holds the DAGs.** Without an argument, `dagu test` reads the DAGs directory of the loaded configuration, which is usually empty on a runner, and selecting no case exits 0.
- **The job fails** when a case fails or is invalid: `dagu test` exits 1 or 2, and the redirect to `dagu-test.json` keeps that status. A pipe into `tee` would hide it, since a `run` step without `shell: bash` does not set `pipefail`.
- **The report step** writes the cases that did not pass to the job summary, and an error annotation for each one on its test file. GitHub lists the annotations in the run's summary, and on the file in the pull request's **Files changed** tab when the pull request changes it. An invalid argument, such as a directory that does not exist, makes `dagu test` exit 2 with the error on stderr and no JSON, so the step skips an empty file.
- **`dagu validate`** checks the DAGs that have no test file, which `dagu test` never loads. It takes one DAG file per call, and the `find` leaves out test files: given one, it fails with `entrypoint document must define steps`, and it passes a test file that reads as a DAG. `dagu test` already reports a tested DAG that fails to load.
- A case without a real step needs no credential, container runtime, or network access, so the job needs no secrets. See [Secrets](/writing-workflows/workflow-tests#secrets).

For a test file with one failing case, one invalid case, and one file that reads as a DAG, the job summary reads:

```text
### Workflow tests

- **fail** `workflows/release.test.yaml`: a failed build skips the deploy
  - step deploy status: expected `"skipped"`, got `"aborted"`
- **invalid** `workflows/ship.test.yaml`: ships
  - step deploy: action ssh.run has side effects; mock it or list it under real
- **invalid file** `workflows/smoke.test.yaml`
  - reads as a DAG, with steps and no cases, but Dagu treats it as a test file and does not run it as a DAG; rename it, for example to smoke-test.yaml
```

and the step prints these annotation commands:

```text
::error file=workflows/release.test.yaml,title=fail%3A a failed build skips the deploy::step deploy status: expected "skipped", got "aborted"
::error file=workflows/ship.test.yaml,title=invalid%3A ships::step deploy: action ssh.run has side effects; mock it or list it under real
::error file=workflows/smoke.test.yaml,title=invalid test file::reads as a DAG, with steps and no cases, but Dagu treats it as a test file and does not run it as a DAG; rename it, for example to smoke-test.yaml
```

The `esc` and `prop` functions escape `%`, line breaks, and, in the file and title, `:` and `,`, as GitHub's workflow commands require. See [JSON report](/writing-workflows/workflow-test-reference#json-report) for every field.

## From Pull Request to Server

1. A pull request changes a DAG and its test file, and the test job runs on it. Make the job a required status check of the branch, so a failing case blocks the merge.
2. The pull request merges into `main`.
3. Each Dagu server pulls `main` with [Git Sync](/server-admin/git-sync), on its `auto_sync` interval or with `dagu sync pull`. `push_enabled: false` keeps a server matching the reviewed branch.

Test files can stay beside their DAGs on the server: Dagu never runs a `.test.yaml` or `.test.yml` file as a DAG.
