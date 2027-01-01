---
description: Run a standby Dagu scheduler on a second host that takes over schedules and queues when the active one fails.
---

# Scheduler High Availability

Run a standby scheduler on a second host. When the active scheduler fails, the standby takes over schedules and queues with no operator action.

To upgrade, see [Upgrade the Pair](#upgrade).

## How It Works

```mermaid
flowchart LR
  subgraph A["Host A"]
    SA["dagu scheduler: active"]
    WA["dagu server"]
  end
  subgraph B["Host B"]
    SB["dagu scheduler: standby"]
    WB["dagu server"]
  end
  SA -->|renews lock| N[("Shared DAGU_HOME")]
  SB -.->|watches lock| N
  WA --> N
  WB --> N
```

Schedulers that share a data directory compete for one lock. The holder is **active**, and only it schedules runs and consumes queues. Every other instance is a **standby**, which watches the holder renew the lock.

- `dagu server` runs on both hosts at once. Both read the same files, so either can serve the UI and API. Put a load balancer in front of them to serve one address.
- Runs execute on the host whose scheduler started them. A standby starts no scheduled work until it becomes active.

## What Happens on Failure

| Event | Result with default settings |
| --- | --- |
| The active scheduler stops cleanly | It releases the lock. A standby becomes active within 5 seconds, plus startup. |
| The active scheduler or its host dies | A standby becomes active within 40 seconds, plus startup. |
| The active scheduler stalls or loses its storage | After 23 seconds without a renewal it stops dispatching and exits with a failure. A standby takes over as in the row above, and a supervisor restarts the failed instance as a standby. |
| The standby fails | Scheduled work is unaffected. Restart the standby to restore protection. |
| A host restarts and finds the lock its crash left behind | It becomes active after 30 seconds, because it must first see the lock go unrenewed. |

You can change these times in the [settings](#settings).

## Guarantees {#what-is-guaranteed}

When the [requirements](#requirements) are met:

- **Takeover:** a standby becomes active within the times above.
- **No duplicate runs:** each scheduled time of a recurring schedule, called a slot, has at most one run, also around a failover.
- **Missed slots:** a standby that replaces a failed scheduler runs the recurring slots that were missed in between, up to `scheduler.failover_recovery_window` back. It runs older slots only if the DAG's own `catchup_window` includes them. These runs follow the DAG's `overlap_policy`, which also decides what happens when an earlier run of the DAG still counts as running.
- **Runs in progress:** a run goes on when the scheduler that started it stops or fails, if the process manager leaves it running. See [`KillMode`](#set-up-with-systemd). With `signal_handling.enable_propagation`, a stopping scheduler also stops the runs that it started.

## Limits

- **Runs on a failed host are [marked failed](/writing-workflows/scheduling#zombie-detection).** To run a scheduled DAG again automatically, set a DAG-level [`retry_policy`](/writing-workflows/durable-execution). A retry starts each interrupted step from the beginning, so the step must be safe to repeat.
- **Scheduling needs the shared storage.** While the storage is unavailable, no scheduler is active. Scheduling resumes when it returns.
- **Failover works within one storage system.** For several sites, run a server at each, and watch them together in [Dagu Console](/overview/console-monitoring).

## Requirements

| Requirement | Detail |
| --- | --- |
| Shared storage | NFSv3 or NFSv4.x, mounted with `hard,actimeo=0` on every host. In Kubernetes, a `ReadWriteMany` volume. |
| Same path | `DAGU_HOME`, or the data and DAG directories, at the same absolute path on every host. The data directory is part of each slot's run ID. |
| Same version | Every host runs the same Dagu version, apart from the short window of an [upgrade](#upgrade). |
| Same user | The Dagu user has the same UID and GID on every host. |
| Supervisor | Something restarts a scheduler that exits, such as systemd with `Restart=always`. A scheduler that loses the lock does not come back by itself. |
| Clock sync | NTP or chrony, within a second across hosts. Takeover timing does not depend on it, but schedule times and the liveness of runs do. |
| Queues enabled | `queues.enabled` stays `true`, its default, for missed slots to be replayed. |

## Set Up With systemd

Mount the shared storage on each host, here at `/srv/dagu`:

```text
# /etc/fstab
nfs.example.internal:/export/dagu  /srv/dagu  nfs  hard,actimeo=0,_netdev  0  0
```

Create `/etc/systemd/system/dagu-scheduler.service` on each host:

```ini
[Unit]
Description=Dagu scheduler
After=network-online.target remote-fs.target
Wants=network-online.target
RequiresMountsFor=/srv/dagu

[Service]
Type=simple
User=dagu
Group=dagu
WorkingDirectory=/srv/dagu
ExecStart=/usr/local/bin/dagu scheduler
Restart=always
RestartSec=10
KillMode=process
Environment="DAGU_HOME=/srv/dagu"

[Install]
WantedBy=multi-user.target
```

`KillMode=process` is what lets runs outlive a scheduler restart. With systemd's default, or with `KillMode=mixed`, stopping the unit ends every run it started. Containers behave the same way: when a Docker container or Kubernetes pod stops, the runs inside it stop too.

Create `/etc/systemd/system/dagu-server.service` the same way, with these lines changed:

```ini
Description=Dagu web server
ExecStart=/usr/local/bin/dagu server
Environment="DAGU_HOME=/srv/dagu"
Environment="DAGU_HOST=0.0.0.0"
```

Start both on each host:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now dagu-scheduler dagu-server
```

Use separate units instead of `dagu start-all`. `dagu start-all` does not serve the health endpoint, and it takes its web server down with it when the scheduler loses the lock.

## Check the Pair

Each scheduler reports its role on `scheduler.port`, 8090 by default:

```bash
curl -s http://host-a:8090/health
# {"status":"healthy","role":"active"}

curl -s http://host-b:8090/health
# {"status":"healthy","role":"standby"}

curl -s -o /dev/null -w '%{http_code}\n' 'http://host-b:8090/health?role=active'
# 503
```

Rehearse a failover on your own storage before relying on it. On the active host, kill only the scheduler process:

```bash
sudo kill -9 "$(systemctl show -p MainPID --value dagu-scheduler)"
```

Within 40 seconds plus startup, `/health?role=active` answers `200` on the other host, and its log shows `Took over the scheduler lock from a failed instance`. systemd restarts the killed scheduler, which comes back as a standby.

## Upgrade the Pair {#upgrade}

Upgrade the standby first. The upgraded instance then takes over once, and an older version never takes over from a newer one.

```mermaid
sequenceDiagram
    participant A as host-a (active)
    participant L as Scheduler lock
    participant B as host-b (standby)
    Note over B: Steps 1-2
    B->>B: Stop, install new binary, start
    B->>L: Wait for the lock (standby)
    Note over A: Step 3
    A->>L: Stop and release the lock
    L-->>B: host-b takes the lock, now active
    A->>A: Install new binary, start
    A->>L: Wait for the lock, now standby
```

1. Find the standby. It answers `{"status":"healthy","role":"standby"}`:

   ```bash
   curl -s http://host-a:8090/health
   curl -s http://host-b:8090/health
   ```

2. On the standby host, stop Dagu, replace the binary, and start it. It comes back as a standby:

   ```bash
   sudo systemctl stop dagu-scheduler dagu-server
   # install the new binary at /usr/local/bin/dagu
   sudo systemctl start dagu-scheduler dagu-server
   ```

3. Do the same on the active host. Its scheduler releases the lock when it stops, so the upgraded standby becomes active within `scheduler.lock_retry_interval` (default `5s`) plus its startup.
4. Confirm that every host reports the new version and that exactly one answers `200` for the active role:

   ```bash
   dagu version
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-a:8090/health?role=active'
   curl -s -o /dev/null -w '%{http_code}\n' 'http://host-b:8090/health?role=active'
   ```

## Monitor

`GET /health?role=active` answers `200` only on the active instance, so a probe or load balancer can find it.

The web server's [metrics](/server-admin/prometheus-metrics) include `dagu_scheduler_instances{status}`, the number of instances that are `active` or `standby`:

```yaml
groups:
  - name: dagu-scheduler
    rules:
      - alert: DaguNoActiveScheduler
        expr: dagu_scheduler_instances{status="active"} != 1
        for: 2m
      - alert: DaguNoStandbyScheduler
        expr: dagu_scheduler_instances{status="standby"} < 1
        for: 10m
```

[Troubleshooting](/server-admin/troubleshooting#scheduler-lock-messages) lists the scheduler's log messages and what to do about each.

## Settings

| Key | Environment variable | Default | Meaning |
| --- | --- | --- | --- |
| `scheduler.lock_stale_threshold` | `DAGU_SCHEDULER_LOCK_STALE_THRESHOLD` | `30s` | How long a lock can go unrenewed before a standby takes it |
| `scheduler.lock_retry_interval` | `DAGU_SCHEDULER_LOCK_RETRY_INTERVAL` | `5s` | How often a standby tries the lock |
| `scheduler.failover_recovery_window` | `DAGU_SCHEDULER_FAILOVER_RECOVERY_WINDOW` | `2m` | How far back a takeover replays missed slots; `0s` disables it |
| `scheduler.port` | `DAGU_SCHEDULER_PORT` | `8090` | Port of the health endpoint; `0` disables it |

After a failure, a standby takes over within `scheduler.lock_stale_threshold` plus twice `scheduler.lock_retry_interval`, 40 seconds by default, plus startup. A lower stale threshold shortens this time, but it also makes a brief storage stall more likely to end the active scheduler.

## Kubernetes

The Helm chart runs a standby in distributed mode. See [Kubernetes](/server-admin/deployment/kubernetes#standby-schedulers).

## Licensing

Hosts that share a data directory share one server ID, so an active and standby pair takes one license slot.

## Distributed Workers

This page covers the scheduler. To run steps on other machines, see [Distributed Execution](/server-admin/distributed/).
