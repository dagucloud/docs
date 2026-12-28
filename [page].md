---
title: Local-first orchestration that just works
description: Local-first workflow orchestration in declarative YAML. One open-source binary with schedules, retries, human tasks, logs, and a built-in UI. No external database, no framework.
---

# Local-first orchestration that just works

Dagu runs workflows: jobs of several steps that have to run in the right order, often on a schedule. You list the steps in a YAML file, and each step calls a script, a container, or a tool that you already have. Dagu runs the steps, can retry those that fail, keeps their logs, and shows every run in its UI.

Dagu is one open-source binary for Linux, macOS, and Windows. It keeps its state in local files, so there is no database to run, and your code needs no framework. Steps can also run AI coding agents and call LLMs.

<div class="hero-section">
  <div class="hero-actions">
    <a href="#run-your-first-workflow" class="VPButton brand">Get started</a>
    <a href="https://dagu-demo-f5e33d0e.dagu.sh/" class="VPButton alt">Try the Live Demo</a>
    <a href="/writing-workflows/examples" class="VPButton alt">View Examples</a>
  </div>
  <p>Live demo login: username <code>demouser</code>, password <code>demouser</code>.</p>
</div>

## What Dagu adds to your commands {#simple-declarative-orchestration}

Your commands stay the same. The YAML file adds what they need around them:

```mermaid
flowchart LR
    C["Your command<br/>script · container · SSH"] --> W["One YAML file"]
    W --> S["Schedule"]
    W --> R["Retries"]
    W --> P["Parallel runs"]
    W --> H["Human tasks"]
    W --> L["Logs + UI"]

    style C stroke:lightblue,stroke-width:1.6px,color:#333
    style W stroke:orange,stroke-width:1.6px,color:#333
    style S stroke:lime,stroke-width:1.6px,color:#333
    style R stroke:lime,stroke-width:1.6px,color:#333
    style P stroke:lime,stroke-width:1.6px,color:#333
    style H stroke:lime,stroke-width:1.6px,color:#333
    style L stroke:lime,stroke-width:1.6px,color:#333
```

A **human task** is a step that waits for a person. A workflow is also called a **DAG**, short for directed acyclic graph: its steps point to the steps they depend on, and never form a loop.

<div class="overview-card-grid overview-strengths-grid">
  <div class="overview-card">
    <h3><a href="/writing-workflows/">Commands, containers, and SSH</a></h3>
    <p>Run shell commands, scripts, Docker containers, Kubernetes Jobs, SSH commands, SQL, HTTP requests, and other tools without rewriting them into a framework.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/writing-workflows/sub-dags">Parallel and reusable Sub-DAGs</a></h3>
    <p>Call one workflow from another with parameters, or run it once for each item of a list, with a limit on how many run at a time. Each of these runs has its own status and logs.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/writing-workflows/scheduling">Scheduling and execution control</a></h3>
    <p>Run on a cron schedule in any time zone, and choose what happens to runs that overlap or were missed. Add queues, retries, timeouts, and human tasks.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/web-ui/notifications">Notifications and webhooks</a></h3>
    <p>Send run events to Slack, Teams, email, or webhooks. Start a workflow from another system through a webhook of its own, with a <a href="/server-admin/authentication/public-webhook-urls">public URL</a> for GitHub, Stripe, or Slack even when the server has no public address.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/overview/web-ui">Logs and run history</a></h3>
    <p>Use the UI to inspect live status, read step logs, review history, retry failures, and edit workflow YAML.</p>
  </div>
  <div class="overview-card">
    <h3><a href="/getting-started/installation/">One binary, no external database</a></h3>
    <p>Start with one process on one machine. Add workers on other machines when you need them.</p>
  </div>
</div>

## Run your first workflow

Install Dagu on Windows, macOS, or Linux:

::: code-group

```powershell [Windows]
irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1 | iex
```

```bash [macOS/Linux]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

:::

The installers can add Dagu to your `PATH`, set up a background service, and create the first admin account. See [Installation](/getting-started/installation/) for the Windows graphical installer, [Dagu Desktop](/getting-started/installation/desktop), Docker, Homebrew, npm, and manual options.

Save this as `first-workflow.yaml`. Steps run after the steps they depend on; independent steps run in parallel:

```yaml
steps:
  - id: checkout
    run: echo "code checked out"

  - id: test
    depends: checkout
    run: echo "tests passed"

  - id: build
    depends: checkout
    run: echo "build ready"

  - id: package
    depends: [test, build]
    run: echo "package created"
```

```mermaid
flowchart TD
    C[checkout] --> T[test]
    C --> B[build]
    T --> P[package]
    B --> P

    style C stroke:lightblue,stroke-width:1.6px,color:#333
    style T stroke:green,stroke-width:1.6px,color:#333
    style B stroke:green,stroke-width:1.6px,color:#333
    style P stroke:lightblue,stroke-width:1.6px,color:#333
```

Start Dagu in the same directory:

```bash
dagu start-all --dags .
```

1. Open <http://localhost:8080>. On the first visit, create the admin account.
2. Click **Workflows**, open **first-workflow**, and click **Start**.

`test` and `build` run in parallel after `checkout`, and `package` waits for both. The page shows the graph, the log of each step, and the history of runs.

If the installer set up the background service, Dagu already runs at that address. Create the workflow in the UI instead of starting a second server.

The [full quickstart](/getting-started/quickstart) covers command-line runs, Docker, parameters, retries, and other fundamentals.

### A more realistic workflow

This workflow checks three websites every day and reports how many of them answer. The file holds two workflows. The second, `check-endpoint`, checks one URL and retries up to three times. The first calls it once for each URL, in parallel:

```yaml
schedule: "CRON_TZ=UTC 0 9 * * *" # Daily at 09:00 UTC

steps:
  - id: check_services
    action: dag.run
    with:
      dag: check-endpoint
      params:
        url: ${ITEM}
    parallel:
      items:
        - https://dagu.sh
        - https://docs.dagu.sh
        - https://github.com/dagucloud/dagu
      max_concurrent: 3
    output: CHECKS

  - id: summarize
    depends: check_services
    run: echo "${CHECKS.summary.succeeded}/${CHECKS.summary.total} services healthy"

---
name: check-endpoint

params:
  - name: url
    type: string

steps:
  - id: request
    action: http.request
    with:
      method: GET
      url: ${params.url}
      timeout: 10
      silent: true
    retry_policy:
      limit: 3
      interval_sec: 2
```

```mermaid
flowchart TD
    P["check_services · dag.run"] --> A["endpoint 1"]
    P --> B["endpoint 2"]
    P --> C["endpoint 3"]
    A --> S[summarize]
    B --> S
    C --> S

    style P stroke:lightblue,stroke-width:1.6px,color:#333
    style A stroke:lime,stroke-width:1.6px,color:#333
    style B stroke:lime,stroke-width:1.6px,color:#333
    style C stroke:lime,stroke-width:1.6px,color:#333
    style S stroke:green,stroke-width:1.6px,color:#333
```

Each check is a run of its own, with its own status, logs, and retry history. The `summarize` step waits for all three.

## See Dagu in Action

<video src="/dagu-film.mp4" poster="/dagu-film-poster.jpg" controls preload="none" playsinline aria-label="Dagu film: your code is the engine, Dagu is the cockpit" style="width: 100%; border-radius: 12px; margin: 8px 0 24px;"></video>

## Why Dagu exists

Most teams that come here already have scripts and containers that work. The scheduler around them is the problem, because it takes more time to operate than it saves.

- **Little to operate.** A large orchestration platform brings its own database, worker fleet, upgrades, and alerts. Dagu is one binary.
- **Your code stays outside the workflow.** The YAML declares order, retries, schedules, and human tasks. What each step does stays in your script or container, which keeps working with or without Dagu.
- **Scripts stay small.** A script needs no cron parsing, no retry loop, and no check for whether the last run is still going. Dagu does that for it.

## Watch every server from one place

When you run Dagu on several servers, connect them to [Dagu Console](https://console.dagu.sh), a hosted web app. It shows which servers report, what failed today, open alerts, and run and duration trends for each workflow. It is free for up to 3 servers.

![Dagu Console Overview: two of three servers reporting, failures today, open alerts including a server that stopped reporting, and the 7-day success rate](/monitoring/overview-light.png)

- **Alerts.** You get an email when a workflow fails or a server stops reporting. With a paid plan or a trial, you also hear about missed deadlines, runs far past their usual time, and disks that are almost full, and alerts can go to Slack, Microsoft Teams, Google Chat, Discord, PagerDuty, or a webhook.
- **Actions.** With a paid plan or a trial, and [Remote MCP](/overview/cloud-remote-access) on, you read logs, retry or stop runs, and approve or reject waiting steps from Dagu Console.
- **What a server sends.** No reports until you turn reporting on. You then choose what they carry: the server's health alone, also the status of its runs, or also the error messages of failed steps. Reports go out over HTTPS and never carry full logs, outputs, parameters, or secrets.

Workflows run the same whether or not Dagu Console can be reached. See [Monitoring](/overview/console-monitoring), and [Plans and Licenses](/overview/self-host-license) for prices.

## Choose your next step

<div class="next-steps">
  <div class="step-card">
    <h3><a href="/getting-started/quickstart">Quickstart</a></h3>
    <p>Run a workflow from the terminal, read its logs in the UI, and fix a step that fails.</p>
  </div>
  <div class="step-card">
    <h3><a href="/getting-started/concepts">Core Concepts</a></h3>
    <p>Learn the terms: steps, runs, statuses, and the processes behind them.</p>
  </div>
  <div class="step-card">
    <h3><a href="/step-types/ssh">SSH execution</a></h3>
    <p>Run commands on remote hosts while keeping status and logs in Dagu.</p>
  </div>
  <div class="step-card">
    <h3><a href="/overview/deployment-models">Deployment models</a></h3>
    <p>Run Dagu on one server, on temporary workers, or on workers that stay up.</p>
  </div>
</div>

### AI

<div class="next-steps">
  <div class="step-card">
    <h3><a href="/ai/">AI overview</a></h3>
    <p>Compare the ways to use AI: model calls, coding agents, runs that a model directs, and MCP.</p>
  </div>
  <div class="step-card">
    <h3><a href="/getting-started/quickstart-ai">AI quickstart</a></h3>
    <p>Run coding agents as steps, call LLMs, or let an agent pick the path.</p>
  </div>
  <div class="step-card">
    <h3><a href="/mcp/">MCP server</a></h3>
    <p>Let MCP clients inspect workflows, start runs, and read results through the built-in endpoint.</p>
  </div>
</div>

## Community

<div class="community-links">
  <a href="https://discord.gg/gpahPUjGRk" class="community-link">
    <span class="icon">Discord</span>
  </a>
  <a href="https://github.com/dagucloud/dagu/issues" class="community-link">
    <span class="icon">Issues</span>
  </a>
</div>

## The Dagu mascot

The Dagu mascot is a degu (*Octodon degus*), a small rodent native to Chile and related to chinchillas and porcupines. Its name echoes "DAG", and it stands for simplicity, industry, and self-sufficiency.
