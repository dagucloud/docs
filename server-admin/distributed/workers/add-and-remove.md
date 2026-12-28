---
description: Add a worker machine with an invite from the UI or the command line, choose between single-use and reusable invites, and remove a worker again.
---

# Add and Remove Workers

A machine joins as a worker with an **invite**. You create the invite on the server and run one command on the machine. The worker then gets a certificate of its own, and connects over mutual TLS from there on.

```mermaid
sequenceDiagram
  participant A as Admin
  participant C as Coordinator
  participant W as Worker machine
  A->>C: Create an invite
  C-->>A: Command with the invite
  A->>W: Run the command
  W->>C: Join with the invite
  C-->>W: Worker certificate
  W->>C: Poll and report over mutual TLS
```

First let the machine [reach the coordinator](../networking).

## Add a Worker {#add}

### In the UI {#from-system-status}

You need the admin role, on the server that you are signed in to.

1. Open **System Status** and click **Add worker** in the **Workers** section.
2. If step 1 of the dialog shows a change to make, make it, restart Dagu, and click **Check again**.
3. Enter the address that the worker dials, such as `dagu.internal:50055`, and the [labels](../worker-labels) that describe the machine.
4. Pick **Linux**, **Docker**, or **Kubernetes**, and click **Create invite**.
5. Run the command on the worker machine. The dialog shows the worker once it joined.

![The Add worker dialog: step 1 is Ready, step 2 has the address dagu.internal:50055, and step 3 has the label gpu=true, the command to run on the worker machine, and the worker gpu-1 that joined with the invite](/distributed-add-worker.png)

The dialog shows the invite only once. You can close it: the invite stays valid.

A worker in a container cannot run steps in a [sandbox](/writing-workflows/sandbox/workers). For those, install Dagu on the machine itself.

::: details What each tab gives you
| Tab | Invite | You run |
| --- | --- | --- |
| Linux | Single use, or reusable | `dagu worker` with the address, the labels, and the invite |
| Docker | Single use, or reusable | `docker run` with a named volume. Give each further worker on the same host a volume of its own. |
| Kubernetes | Reusable | A Secret and a Deployment. The dialog first asks whether the workers run inside or outside the cluster. |

When no worker joined after 60 seconds, the dialog lists the usual causes.
:::

### On the Command Line {#from-the-cli}

1. On the server host, create the invite as the user that runs Dagu, with its `DAGU_HOME`:

   ```bash
   dagu worker invite --address dagu.internal:50055
   ```

   For the [systemd service](/server-admin/deployment/systemd), that is `sudo -u dagu env DAGU_HOME=/var/lib/dagu dagu worker invite ...`.

2. On the worker machine, run the command that it prints. Add labels that describe the machine:

   ```bash
   dagu worker \
     --worker.coordinators=dagu.internal:50055 \
     --worker.invite=<invite> \
     --worker.labels=gpu=true,region=eu
   ```

If the coordinator is not ready for workers, the first command prints the change to make and creates no invite. To run it on another host than the server, set `worker.coordinators` and the coordinator's [`peer.token`](../transport-security#peer-token) there.

The worker also takes the invite as `worker.invite` in its configuration file, or as `DAGU_WORKER_INVITE`. `dagu config --values` masks it.

### Other Ways

- **Helm chart:** store a reusable invite in a Secret. See [Worker TLS](/server-admin/deployment/kubernetes#worker-tls).
- **An agent over MCP:** see [Adding a Worker](/mcp/tools#adding-a-worker).
- **REST API:** see [Worker endpoints](/web-ui/api#worker-endpoints).

## Choose an Invite {#invites}

| | Single use | Reusable |
| --- | --- | --- |
| Use it for | One machine that keeps its data directory | Pods, autoscaling groups, and other machines that come and go |
| Joins | One worker | Any number of workers |
| Expires | After 24 hours | Never, unless you set it |
| On the command line | The default | `--reusable` |

`--expires 72h` sets another lifetime for either kind.

An invite holds no address, label, or worker ID, so you can change those in the command.

**Invites**, below the workers on **System Status**, lists each invite as `Active`, `Used`, or `Expired`, with its creator, its times, and how many workers used it. Ended invites stay for 7 days. **Delete** keeps further workers from joining with it. Workers that already joined stay connected.

## Remove a Worker {#remove-a-worker}

1. On **System Status**, open the `...` menu of the worker and choose **Remove**.
2. If it has running runs, choose what happens to them:

   | Choice | Effect |
   | --- | --- |
   | **Remove after its runs finish** | The worker gets no new runs and leaves after the last one. **Stop runs now** ends the wait. |
   | **Stop its runs and remove** | Its runs are stopped. It leaves within two minutes. |

3. If it joined with a reusable invite, select **Also delete the invite** to keep the machine from joining again. In Kubernetes, scale down the Deployment too, or the pod keeps restarting.

Removal revokes the certificate, so the worker process exits and cannot reconnect, also after a restart of the server. To add the machine again, create a new invite.

**Remove** is there only for workers that joined with an invite. Any other worker would connect again at once, so stop it on its own host.

::: details What happens during a removal
- A worker without a recent heartbeat is removed at once. A connected one gets no new runs, and leaves after 30 seconds at the earliest.
- Meanwhile, the list shows `Removing (<n> runs left)`. Other coordinators apply the removal within 30 seconds.
- A run that is [bound to the worker as a node](/writing-workflows/node-targeting#worker-nodes) fails with `worker node "<node>" is being removed`.
- The worker stops the runs that it still holds, and exits with code 1 and this message:

  ```text
  Error: This worker was removed from the coordinator
    Get a new command from "Add worker" to add it again.
  ```
:::

## After a Worker Joined {#the-worker}

- **Restarts** reuse the certificate in the worker's data directory. A worker that loses this directory needs an invite again, so give it a reusable one.
- **Renewal** is automatic. A certificate is valid for 90 days, and a worker that was stopped for longer has to join again.
- **One data directory per worker.** A second worker with the same directory waits up to 30 seconds, then exits.

## Address Format {#the-address-rule}

The address of an invite is `host:port`, as in `dagu.internal:50055`, `192.168.1.20:50055`, or `[2001:db8::1]:50055`.

::: details Exact rules
- The host is a host name, a dotted IPv4 address, or a bracketed IPv6 address without a zone. Labels of a host name have 1 to 63 letters, digits, underscores, or hyphens, and the name has at most 253 characters and no trailing dot.
- The port is a decimal number from 1 to 65535.
- `localhost`, a container ID, an invite, and an unspecified, loopback, link-local, multicast, or broadcast IP address are refused.
- The [REST API](/web-ui/api#worker-endpoints) also accepts a loopback address, for workers that connect [through a tunnel](../networking#ssh-port-forwarding).
:::

## Related Pages

- [Troubleshooting](../troubleshooting): when a worker does not join
- [Worker Health and Settings](./): what a connected worker reports, and its settings
- [Transport Security](../transport-security): what the certificate protects
