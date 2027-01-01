---
description: Every built-in action by purpose, such as commands, containers, files, databases, email, and AI, with a link to the page of each one.
---

# Actions

A step runs a shell command with `run`, or an action with `action` and its inputs under `with`:

```yaml
steps:
  - id: fetch
    action: http.request
    with:
      method: GET
      url: https://api.example.com/rates

  - id: count
    depends: fetch
    run: wc -c < "${fetch.stdout}"
```

These actions are built into Dagu, so there are no plugins to install. Some also need software on the host, such as Docker or Chrome. Their pages say what.

## Commands and Containers

| Action | What it does |
| --- | --- |
| `run` | Run a command or a script in a [shell](/step-types/shell) |
| `exec` | Run a program with exact arguments, [without a shell](/writing-workflows/yaml-specification#direct-exec) |
| `docker.run`, `container.run` | Run a step in a [Docker container](/step-types/docker) |
| `kubernetes.run`, `k8s.run` | Run a step as a [Kubernetes Job](/step-types/kubernetes) |
| `ssh.run` | Run commands on a [remote host](/step-types/ssh) |

## Run Control

| Action | What it does |
| --- | --- |
| `dag.run`, `dag.enqueue` | Start [another workflow](/writing-workflows/sub-dags), and wait for it or queue it |
| `router.route` | Choose the next steps [by value](/step-types/router) |
| `human.task` | Wait for a [person](/writing-workflows/human-tasks) to answer |
| `wait.duration`, `wait.until`, `wait.file`, `wait.http` | Wait for [a time, a file, or an endpoint](/step-types/wait) |
| `state.get`, `state.set`, `state.delete`, `state.list`, `state.diff` | Keep [values between runs](/writing-workflows/persistent-state) |
| `log.write` | Write a [message](/step-types/log) to the step's log |
| `noop` | Do nothing, as a placeholder |

## Data

| Action | What it does |
| --- | --- |
| `data.convert`, `data.pick`, `data.filter` | Convert, pick, and filter [JSON, YAML, CSV, and TSV](/step-types/data) |
| `jq.filter` | Reshape JSON with [jq](/step-types/jq) |
| `js.run` | Transform data with [JavaScript](/step-types/js) |
| `template.render` | Fill in a [text template](/step-types/template) |
| `outputs.write` | Publish [values for later steps](/step-types/outputs) |

## Files

| Action | What it does |
| --- | --- |
| `file.read`, `file.write`, `file.copy`, `file.move`, `file.delete`, `file.list`, `file.mkdir`, `file.stat` | Work with [local files](/step-types/file) |
| `artifact.write`, `artifact.read`, `artifact.list` | Keep files [with the run](/step-types/artifact) |
| `archive.create`, `archive.extract`, `archive.list` | Pack and unpack [zip and tar archives](/step-types/archive) |
| `xlsx.*` | Read and write [Excel workbooks](/step-types/xlsx) |
| `s3.upload`, `s3.download`, `s3.list`, `s3.delete` | Use [S3 storage](/step-types/s3) |
| `sftp.upload`, `sftp.download` | Copy files [over SFTP](/step-types/sftp) |
| `git.checkout`, `git.worktree.add`, `git.worktree.remove` | Check out a [Git repository](/step-types/git) |

## Databases

| Action | What it does |
| --- | --- |
| `postgres.query`, `postgres.import` | Use [PostgreSQL](/step-types/sql/postgresql) |
| `sqlite.query`, `sqlite.import` | Use [SQLite](/step-types/sql/sqlite) |
| `clickhouse.query` | Query [ClickHouse](/step-types/sql/clickhouse) |
| `duckdb@v1` | Query [DuckDB](/step-types/sql/duckdb), an official action |
| `redis.<command>` | Run [Redis](/step-types/redis) commands |

## Services and Email

| Action | What it does |
| --- | --- |
| `http.request` | Call an [HTTP API](/step-types/http) |
| `mail.send` | Send [email](/step-types/mail) |
| `mail.search`, `mail.organize` | Find and sort email in a [mailbox](/step-types/mailbox) |
| `mcp.call` | Call a tool on an [MCP server](/step-types/mcp) |
| `a2a.send`, `a2a.get_task` | Hand work to a [remote agent](/step-types/a2a) |

## Coding Agents

| Action | What it does |
| --- | --- |
| `harness.run` | Run a [coding agent](/step-types/harness/) such as Claude Code |
| `agent.run` | Run a coding agent with [only the tools you name](/step-types/harness/agent-run) |

## AI

| Action | What it does |
| --- | --- |
| `chat.completion` | Call a [language model](/step-types/llm/) |
| `decision.evaluate` | Ask a model for a [typed answer](/step-types/decision) |
| `browser.run`, `browser.extract` | Work a [website](/step-types/browser) from plain instructions |
| `computer.run`, `computer.extract` | Work a [desktop app](/step-types/computer) from plain instructions |

## Reusable Actions

Call a packaged action by name and version, such as `python-script@v1`. [Official actions](/dagu-actions/official) cover Node.js, Python, dbt, DuckDB, FFmpeg, the GitHub CLI, and rclone. You can also use [third-party actions](/dagu-actions/third-party) or [write your own](/dagu-actions/custom).
