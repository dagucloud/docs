---
description: Copyable workflows that use built-in actions for containers, Kubernetes, SSH and SFTP, HTTP, PostgreSQL, MCP, A2A, jq, archives, Excel, mail, mailboxes, and custom actions.
---

# Actions and Integrations Examples

Complete workflows that reach other systems through built-in actions. Each action's page under [Actions](/dagu-actions/) lists every field. Examples that run a script such as `./load.sh` set `working_dir: .`, so the script sits beside the DAG file; without it, steps start in an empty [per-run directory](/writing-workflows/basics#working-directory).

| Group | Examples |
| --- | --- |
| [Containers and Kubernetes](#containers-and-kubernetes) | [Shared container](#container-workflow), [existing container](#exec-into-existing-container), [Kubernetes Job](#kubernetes-job) |
| [Remote hosts](#remote-hosts) | [SSH](#remote-commands-via-ssh), [SFTP upload](#upload-a-file-over-sftp) |
| [APIs, databases, and agents](#apis-databases-and-agents) | [HTTP](#http-requests), [readiness wait](#wait-for-readiness), [PostgreSQL](#query-postgresql), [MCP tool](#mcp-tool-call), [A2A agent](#a2a-agent-task) |
| [Files and data](#files-and-data) | [jq](#json-processing), [archive](#archive-extraction), [Excel](#excel-round-trip) |
| [Mail](#mail-and-mailboxes) | [Send a report](#mail), [emails to tickets](#process-incoming-email) |
| [Custom actions](#custom-actions) | [Reusable notification](#custom-action) |

## Containers and Kubernetes

### Run Every Step in One Container {#container-workflow}

Install dependencies and run tests in one Python container, with the project directory mounted.

```yaml
working_dir: .

container:
  image: python:3.13
  volumes:
    - .:/app
  working_dir: /app

steps:
  - id: install
    run: pip install -r requirements.txt

  - id: test
    depends: [install]
    run: pytest -q
```

Both steps run in the same container, so `test` sees the packages `install` added. Dagu removes the container when the run ends. For an image in a private registry, add [`registry_auths`](/step-types/docker#registry-authentication). See [Container](/writing-workflows/container).

### Run Commands in a Running Container {#exec-into-existing-container}

Run a Laravel migration inside the app container that Docker Compose started.

```yaml
container: my-app

steps:
  - id: migrate
    run: php artisan migrate --force

  - id: clear_cache
    depends: [migrate]
    run: php artisan cache:clear
```

Each step runs with `docker exec` in `my-app`, with its user, directory, and environment. A step-level `container:` overrides this for one step. See [Use a Running Container](/writing-workflows/container#exec-mode-use-existing-container).

### Run a Step as a Kubernetes Job {#kubernetes-job}

Run a report in the cluster with a namespace, service account, and resource limits.

```yaml
kubernetes:
  namespace: batch
  service_account: dagu-runner

steps:
  - id: report
    action: k8s.run
    with:
      image: ghcr.io/example/report:1.4
      resources:
        requests: { cpu: "500m", memory: "1Gi" }
        limits: { cpu: "2", memory: "4Gi" }
      command: report --period weekly
```

Dagu creates the Job, streams the Pod log to the step log, and deletes the Job when it finishes. The root `kubernetes:` block sets defaults for every `k8s.run` step. See [Kubernetes](/step-types/kubernetes).

## Remote Hosts

### Run Commands Over SSH {#remote-commands-via-ssh}

Check an app's health on a server, then restart it.

```yaml
ssh:
  user: deploy
  host: app.example.com
  key: { secret: ssh/deploy-key }

steps:
  - id: health_check
    run: curl -f http://localhost:8080/health

  - id: restart_app
    depends: [health_check]
    run: sudo systemctl restart myapp
```

With a DAG-level `ssh` block, every `run:` step runs on that host. Dagu checks the host key against `~/.ssh/known_hosts` before it sends a command. See [SSH](/step-types/ssh).

### Upload a File Over SFTP {#upload-a-file-over-sftp}

Build a release archive on the Dagu host and copy it to the server.

```yaml
steps:
  - id: package
    run: tar czf /srv/build/release.tar.gz -C /srv/build dist

  - id: upload_release
    depends: [package]
    action: sftp.upload
    with:
      user: deploy
      host: app.example.com
      key: { secret: ssh/deploy-key }
      source: /srv/build/release.tar.gz
      destination: /opt/app/releases/release.tar.gz
```

`sftp.upload` uses the same connection fields and host key checks as SSH. See [SFTP](/step-types/sftp).

## APIs, Databases, and Agents

### Post to an API {#http-requests}

Create a record through a REST API with a token from a secret.

```yaml
secrets:
  - name: API_TOKEN
    provider: env
    key: ORDERS_API_TOKEN

steps:
  - id: create_order
    action: http.request
    with:
      method: POST
      url: https://api.example.com/orders
      headers:
        Authorization: "Bearer ${env.API_TOKEN}"
        Content-Type: application/json
      body: '{"sku": "A-100", "quantity": 2}'
      timeout: 30
```

Any status other than 2xx fails the step. `status_exit_codes` maps statuses to exit codes for `retry_policy`. See [HTTP](/step-types/http).

### Wait Until a Service Is Ready {#wait-for-readiness}

Deploy, then continue only after the health endpoint returns 200.

```yaml
working_dir: .

steps:
  - id: deploy
    run: ./deploy.sh

  - id: wait_for_api
    depends: [deploy]
    action: wait.http
    with:
      url: https://api.example.com/health
      status: 200
      poll_interval: 5s
    timeout_sec: 300

  - id: smoke_test
    depends: [wait_for_api]
    run: ./smoke-test.sh
```

Connection errors and other statuses count as not ready. After 300 seconds, the step fails. See [Wait](/step-types/wait).

### Query PostgreSQL {#query-postgresql}

Count last week's signups per day, with the connection string kept in a secret.

```yaml
secrets:
  - name: DATABASE_URL
    provider: env
    key: ANALYTICS_DATABASE_URL

steps:
  - id: daily_signups
    action: postgres.query
    with:
      dsn: ${env.DATABASE_URL}
      query: |
        SELECT created_at::date AS day, COUNT(*) AS signups
        FROM users
        WHERE created_at >= now() - interval '7 days'
        GROUP BY 1
        ORDER BY 1
    output: SIGNUPS
```

Rows go to stdout as JSON lines, one object per row. The driver is built in, so the host needs no `psql`. See [PostgreSQL](/step-types/sql/postgresql).

### Call an MCP Tool {#mcp-tool-call}

Call a scraper tool on a remote MCP server and use its text in the next step.

```yaml
secrets:
  - name: MCP_TOKEN
    provider: env
    key: MCP_TOKEN

steps:
  - id: scrape
    action: mcp.call
    with:
      url: https://mcp.example.com/mcp
      tool: scrape
      arguments:
        url: https://example.com
      headers:
        Authorization: Bearer ${MCP_TOKEN}
    output: PAGE

  - id: save
    depends: [scrape]
    env:
      - TEXT: ${PAGE.content[0].text}
    run: printf '%s\n' "$TEXT" > page.md
```

No model is involved: the step sends one tool call and publishes the result. The text reaches the shell through `env`, so quotes in it cannot break the command. See [MCP Call](/step-types/mcp).

### Hand a Task to an A2A Agent {#a2a-agent-task}

Send a diagnosis request to a remote agent and poll the task until it ends.

```yaml
env:
  - A2A_URL: https://agents.example.com/diagnostics

secrets:
  - name: A2A_TOKEN
    provider: env
    key: A2A_TOKEN

steps:
  - id: send
    action: a2a.send
    with:
      agent_url: ${A2A_URL}
      message: Diagnose TICKET-123
      headers:
        Authorization: Bearer ${A2A_TOKEN}
    output: SEND

  - id: wait
    depends: [send]
    action: a2a.get_task
    with:
      agent_url: ${A2A_URL}
      task_id: ${SEND.task_id}
      history_length: 0
      headers:
        Authorization: Bearer ${A2A_TOKEN}
    output: TASK
    repeat_policy:
      repeat: until
      condition: ${TASK.state}
      expected: "re:^(completed|failed|canceled|rejected|input-required|auth-required)$"
      interval_sec: 10
      limit: 360
      on_limit: fail
```

`wait` polls every 10 seconds for up to an hour. A task's final state does not fail the polling step, so check `${TASK.state}` in the next step. See [A2A](/step-types/a2a).

## Files and Data

### Filter JSON With jq {#json-processing}

Extract the email address of every user from an API response.

```yaml
steps:
  - id: fetch_users
    run: curl -fsS -o users.json https://api.example.com/v1/users

  - id: emails
    depends: [fetch_users]
    action: jq.filter
    with:
      input: users.json
      filter: '.data[].email'
      raw: true
```

`raw: true` prints plain strings, one per line, like `jq -r`. For logic beyond one path, use [`js.run`](/writing-workflows/examples/scripts-runtime#reshape-command-output). See [JQ](/step-types/jq).

### Extract an Archive {#archive-extraction}

Unpack a Zstandard tarball without `tar` or `zstd` on the host.

```yaml
working_dir: /srv/data

steps:
  - id: unpack
    action: archive.extract
    with:
      source: dataset.tar.zst
      destination: ./dataset
```

The format is detected from the extension or the file header. See [Archive](/step-types/archive).

### Update an Excel Workbook {#excel-round-trip}

Submit each order that has no status yet, then write the HTTP status back to its row.

```yaml
steps:
  - id: read
    action: xlsx.read
    with:
      path: ~/Inbox/orders.xlsx
      sheet: Orders
      where: {Status: ""}

  - id: each
    depends: [read]
    foreach:
      items: ${steps.read.outputs.rows}
      key: ${foreach.item.order_id}
      steps:
        - id: submit
          action: http.request
          with:
            method: POST
            url: https://erp.example.com/orders
            body: ${foreach.item}
            format: json
          output:
            status:
              from: stdout
              decode: json
              select: .status_code
      collect:
        order_id: ${foreach.item.order_id}
        status: ${steps.submit.outputs.status}
    output: RESULTS

  - id: mark
    depends: [each]
    action: xlsx.update_rows
    with:
      path: ~/Inbox/orders.xlsx
      sheet: Orders
      key: order_id
      rows: ${RESULTS}
      set:
        Status: status
      wait_for_unlock: 5m
```

Only rows that succeeded get a status, so a rerun submits just the rest. `wait_for_unlock` retries while someone has the file open in Excel, and no spreadsheet application is needed. See [XLSX](/step-types/xlsx).

## Mail and Mailboxes

### Send a Report by Email {#mail}

Mail the weekly report to the team through your SMTP server.

```yaml
working_dir: .

secrets:
  - name: SMTP_PASSWORD
    provider: env
    key: SMTP_PASSWORD

smtp:
  host: smtp.example.com
  port: 587
  username: reports@example.com
  password: ${SMTP_PASSWORD}

steps:
  - id: build_report
    run: ./build-weekly-report.sh > weekly-report.pdf

  - id: send_report
    depends: [build_report]
    action: mail.send
    with:
      from: reports@example.com
      to: team@example.com
      subject: Weekly report
      message: The weekly report is attached.
      attachments:
        - weekly-report.pdf
```

The step succeeds once the SMTP server accepts the message. For mail about run status without a step, use [email notifications](/writing-workflows/email-notifications). See [Mail](/step-types/mail).

### Turn Support Emails Into Tickets {#process-incoming-email}

Every five minutes, create a ticket for each unread support email, then mark it read.

```yaml
working_dir: .

secrets:
  - name: SUPPORT_MAIL_PASSWORD
    ref: mail/support

mail_accounts:
  support@example.com:
    provider: google
    password: ${SUPPORT_MAIL_PASSWORD}

schedule: "*/5 * * * *"

steps:
  - id: find
    action: mail.search
    with:
      mailbox: support@example.com
      unread: true

  - id: each
    depends: [find]
    foreach:
      items: ${steps.find.outputs.messages}
      as: email
      key: ${foreach.email.id}
      max_concurrent: 1
      steps:
        - id: ticket
          run: ./create-ticket.sh "$SUBJECT" "$SENDER"
          env:
            - SUBJECT: ${foreach.email.subject}
            - SENDER: ${foreach.email.from_address}

        - id: done
          depends: [ticket]
          action: mail.organize
          with:
            mailbox: support@example.com
            emails: ${foreach.email.id}
            mark: read
```

An email whose ticket fails stays unread, so the next run picks it up again. `ref: mail/support` reads a secret managed on the **Profiles & Secrets** page. See [Mailbox](/step-types/mailbox).

## Custom Actions

### Wrap a Call in a Reusable Action {#custom-action}

Define a checked `team.notify` action once and call it from any step.

```yaml
working_dir: .

secrets:
  - name: CHAT_WEBHOOK_URL
    provider: env
    key: CHAT_WEBHOOK_URL

actions:
  team.notify:
    description: Post a message to the team chat
    input_schema:
      type: object
      additionalProperties: false
      required: [text]
      properties:
        text:
          type: string
    template:
      action: http.request
      with:
        method: POST
        url: ${env.CHAT_WEBHOOK_URL}
        headers:
          Content-Type: application/json
        body: |
          {"text": {{ json .input.text }}}
      retry_policy:
        limit: 3
        interval_sec: 10

steps:
  - id: backup
    run: ./backup.sh

  - id: announce
    depends: [backup]
    action: team.notify
    with:
      text: Nightly backup finished
```

A call with a missing or misspelled field fails `dagu validate` before anything runs. Declare the action in the base configuration to share it across DAGs. See [Custom Actions](/dagu-actions/custom).
