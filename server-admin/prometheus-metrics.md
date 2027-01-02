---
description: Scrape Dagu's Prometheus endpoint. Every metric with its type and labels, example PromQL for common questions, and alerting rules.
---

# Prometheus Metrics

The server exposes Prometheus metrics at `/api/v1/metrics`: run counts and durations, queue depth, scheduler and worker health, and Go runtime metrics. `dagu server` and `dagu start-all` serve the endpoint. Metrics of workers come from the server too, so you scrape only the server.

## Setup

1. Choose who can read the endpoint. `metrics: private` (the default) requires the same credentials as the API, such as an [API key](/server-admin/authentication/api-keys). The key or account needs a role in every namespace, and `viewer` is enough. One with roles in only some namespaces gets `403`. `metrics: public` needs none; use it only when the network between Prometheus and Dagu is trusted.

   ```yaml
   # config.yaml
   metrics: private   # or public; env DAGU_SERVER_METRICS
   ```

2. Add a scrape job:

   ::: code-group

   ```yaml [API key]
   scrape_configs:
     - job_name: dagu
       metrics_path: /api/v1/metrics
       authorization:
         credentials: dagu_xxxxxxxxxxxxxxxx
       static_configs:
         - targets: ['dagu.example.com:8080']
   ```

   ```yaml [Basic auth mode]
   scrape_configs:
     - job_name: dagu
       metrics_path: /api/v1/metrics
       basic_auth:
         username: prometheus
         password: secret
       static_configs:
         - targets: ['dagu.example.com:8080']
   ```

   ```yaml [Public]
   scrape_configs:
     - job_name: dagu
       metrics_path: /api/v1/metrics
       static_configs:
         - targets: ['dagu.example.com:8080']
   ```

   :::

3. Check the endpoint:

   ```bash
   curl -s -H "Authorization: Bearer $DAGU_API_TOKEN" \
     http://localhost:8080/api/v1/metrics | grep '^dagu_scheduler'
   ```

   ```text
   dagu_scheduler_instances{status="active"} 1
   dagu_scheduler_instances{status="standby"} 0
   dagu_scheduler_running 1
   ```

## Metrics

::: info Run counts cover today
The run metrics are computed at each scrape from the runs of every [namespace](/web-ui/namespaces) that started since midnight in the server's time zone. `dagu_dag_runs_total` and `dagu_dag_runs_total_by_dag` drop to zero at midnight, and a run moves between `status` labels as it progresses. The duration and queue-wait histograms are built from the same runs.
:::

- **Totals** count every namespace. When a scrape cannot read all namespaces within 5 seconds, it leaves out the totals that would be too low, and the server log names the namespaces.
- **Metrics per DAG** have the labels `namespace` and `dag`, since two namespaces can have a DAG of the same name. The namespace that every server has is `default`.

::: tip In Kubernetes, the label can arrive as `exported_namespace`
Prometheus adds its own `namespace` label, the Kubernetes one, to targets that it discovers in a cluster, and renames Dagu's label. Set `honor_labels: true` in the scrape job, or `honorLabels: true` in a `ServiceMonitor`, to keep Dagu's label. The metrics per DAG then lose the Kubernetes namespace.
:::

### Server and Scheduler

| Metric | Type | Description |
| --- | --- | --- |
| `dagu_info` | gauge | Always `1`; the labels carry the build. Labels: `version`, `go_version` |
| `dagu_uptime_seconds` | gauge | Seconds since the server started |
| `dagu_scheduler_running` | gauge | `1` when an active scheduler is registered, else `0` |
| `dagu_scheduler_instances` | gauge | Registered schedulers: `active` or `standby`. Labels: `status` |
| `dagu_dags_total` | gauge | Number of DAG definitions in every namespace |

### DAG Runs

| Metric | Type | Description |
| --- | --- | --- |
| `dagu_dag_runs_currently_running` | gauge | Today's runs in `running` status |
| `dagu_dag_runs_queued_total` | gauge | Runs waiting in all queues |
| `dagu_dag_runs_total` | counter | Runs started today, by status. Labels: `status` |
| `dagu_dag_runs_currently_running_by_dag` | gauge | Today's running runs per DAG. Labels: `namespace`, `dag` |
| `dagu_dag_runs_queued_by_dag` | gauge | Queued runs per DAG. Labels: `namespace`, `dag` |
| `dagu_dag_runs_total_by_dag` | counter | Runs started today, by DAG and status. Labels: `namespace`, `dag`, `status` |
| `dagu_dag_run_duration_seconds` | histogram | Duration of today's finished runs. Buckets: 1, 5, 15, 30, 60, 120, 300, 600, 1800, 3600 s. Labels: `namespace`, `dag` |
| `dagu_queue_wait_seconds` | histogram | Time from queued to started for today's runs. Buckets: 1, 5, 10, 30, 60, 120, 300, 600 s. Labels: `namespace`, `dag` |

`status` is one of `not_started`, `queued`, `running`, `waiting`, `succeeded`, `partially_succeeded`, `failed`, `aborted`, or `rejected`.

### Workers

These come from [distributed worker](/server-admin/distributed/) heartbeats.

| Metric | Type | Description |
| --- | --- | --- |
| `dagu_workers_registered` | gauge | Workers with a heartbeat record |
| `dagu_worker_info` | gauge | One series per worker label, value `1`. Labels: `worker_id`, `label_name`, `label_value` |
| `dagu_worker_heartbeat_timestamp_seconds` | gauge | Unix time of the last heartbeat. Labels: `worker_id` |
| `dagu_worker_health_status` | gauge | `1` for the current status of the worker, `0` for the others: `healthy` (heartbeat under 5 s old), `warning` (under 15 s), or `unhealthy`. Labels: `worker_id`, `status` |
| `dagu_worker_pollers` | gauge | Runs that the worker can take at once (`total`), has now (`busy`), and can still take (`idle`). Labels: `worker_id`, `state` |
| `dagu_worker_running_tasks` | gauge | Tasks running on the worker. Labels: `worker_id` |
| `dagu_worker_oldest_running_task_age_seconds` | gauge | Age of the oldest running task. Labels: `worker_id` |

A worker started with `--worker.labels pool=gpu,region=ap-northeast-1` reports two `dagu_worker_info` series, one with `label_name="pool",label_value="gpu"` and one for `region`.

### Caches {#cache-metrics}

| Metric | Type | Description |
| --- | --- | --- |
| `dagu_cache_entries_total` | gauge | Entries in each in-memory cache: `dag_definition`, `dag_run_status`, `artifact_record`. Labels: `cache` |

The `cache` setting sizes these caches. See [Cache Configuration](/server-admin/server#cache).

### UI Streams {#web-ui-streams}

| Metric | Type | Description |
| --- | --- | --- |
| `dagu_sse_multiplex_sessions_active` | gauge | Open live-update sessions from browsers |
| `dagu_sse_messages_sent_total` | counter | Messages sent to browsers. Labels: `type` |
| `dagu_sse_fetch_errors_total` | counter | Failed data fetches for live updates. Labels: `topic_type` |
| `dagu_sse_fetch_duration_seconds` | histogram | Time to fetch data for live updates. Labels: `topic_type` |
| `dagu_sse_topics_per_session` | histogram | Topics each session subscribes to |
| `dagu_sse_topic_mutations_total` | counter | Subscribe and unsubscribe requests. Labels: `operation`, `topic_type` |
| `dagu_sse_backpressure_disconnects_total` | counter | Sessions closed because the browser fell behind |
| `dagu_sse_unknown_session_mutations_total` | counter | Requests for sessions that no longer exist |

### Go Runtime and Process

The standard `go_*` metrics (goroutines, memory, garbage collection) and `process_*` metrics (CPU, resident memory, open file descriptors) of the server process.

## Example Queries

| Question | PromQL |
| --- | --- |
| Is a scheduler active? | `dagu_scheduler_running` |
| How many runs failed today? | `sum(dagu_dag_runs_total{status="failed"})` |
| Which DAGs failed today? | `dagu_dag_runs_total_by_dag{status="failed"} > 0` |
| What is running right now? | `dagu_dag_runs_currently_running_by_dag > 0` |
| Is the queue backing up? | `dagu_dag_runs_queued_total` |
| Which workers stopped sending heartbeats? | `time() - dagu_worker_heartbeat_timestamp_seconds > 30` |

Success rate of today's finished runs, in percent:

```promql
100 * sum(dagu_dag_runs_total{status="succeeded"})
  / sum(dagu_dag_runs_total{status=~"succeeded|partially_succeeded|failed|aborted"})
```

The ten slowest DAGs today, by p95 duration:

```promql
topk(10, histogram_quantile(0.95,
  sum by (namespace, dag, le) (dagu_dag_run_duration_seconds_bucket)))
```

p95 queue wait over the last 15 minutes:

```promql
histogram_quantile(0.95,
  sum by (le) (rate(dagu_queue_wait_seconds_bucket[15m])))
```

Worker utilization by `pool` label, in percent:

```promql
100 * sum by (label_value) (
    dagu_worker_pollers{state="busy"}
    * on (worker_id) group_left(label_value) dagu_worker_info{label_name="pool"})
  / sum by (label_value) (
    dagu_worker_pollers{state="total"}
    * on (worker_id) group_left(label_value) dagu_worker_info{label_name="pool"})
```

Runs are queued, but no worker can take another run:

```promql
dagu_dag_runs_queued_total > 0 and on () sum(dagu_worker_pollers{state="idle"}) == 0
```

## Alerting Rules

```yaml
groups:
  - name: dagu
    rules:
      - alert: DaguSchedulerDown
        expr: dagu_scheduler_running == 0
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: No active Dagu scheduler

      - alert: DaguRunFailed
        expr: increase(dagu_dag_runs_total_by_dag{status="failed"}[15m]) > 0
        labels:
          severity: warning
        annotations:
          summary: "DAG {{ $labels.dag }} in namespace {{ $labels.namespace }} failed"

      - alert: DaguLongQueueWait
        expr: |
          histogram_quantile(0.95,
            sum by (le) (rate(dagu_queue_wait_seconds_bucket[15m]))) > 300
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: p95 queue wait is over 5 minutes

      - alert: DaguWorkerUnhealthy
        expr: dagu_worker_health_status{status="unhealthy"} == 1
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "Worker {{ $labels.worker_id }} stopped sending heartbeats"
```

For alerts on failed runs without Prometheus, see [Notifications](/web-ui/notifications).

## Related

- [OpenTelemetry](/server-admin/opentelemetry): traces of runs and steps
- [Observability](/server-admin/observability): server health and alerts
- [Server Configuration](/server-admin/server): `metrics` and authentication settings
