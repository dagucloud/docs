---
description: Open a PagerDuty or SolarWinds incident when a workflow finally fails, and resolve it when it recovers, with namespace and DAG routing.
---

# Incident Routing

Incident routing opens an incident in PagerDuty or SolarWinds Incident Response when a workflow finally fails, and resolves it when a later run of that workflow succeeds.

The page is at `/incidents` and has no sidebar entry. Admins also reach it from **Settings**, with **Open feature** next to **Incident routing**.

::: info License
Incident routing needs an active self-host license or trial. Existing licenses include it with no add-on. See [pricing](https://dagu.sh/pricing).
:::

For chat, email, or webhook messages, use [Notifications](/web-ui/notifications). Use both when a failure should post to chat and page the on-call engineer.

![Incident Routing, Routing tab, set to Send incidents, with a PagerDuty Production connection at Critical severity and its message template](/incident-routing-light.png)

## Incident Lifecycle

```mermaid
flowchart LR
  a["Final failure"] -->|opens| inc["Incident"]
  b["Another final failure"] -->|updates| inc
  c["Success"] -->|resolves| inc
```

- A failed attempt with DAG-level auto retry left opens nothing. Only the final failure does.
- A partially succeeded run also counts as a success.
- Aborted and rejected runs do not open incidents.
- Runs of a [backfill](/writing-workflows/backfill) neither open nor resolve incidents.
- Recovery resolves an open incident even after its route was turned off.

## Set It Up

1. Set [`public_url`](/web-ui/notifications#dag-run-links) so incidents link back to the run.
2. As an admin, add a connection on the **Connections** tab, then select **Test**.
3. [Select the namespace](/web-ui/namespaces#select-a-namespace). On the **Routing** tab, choose **Send incidents**, select **Add connection**, and pick the connection.
4. Set **Severity**, edit **Message** and **Details** if needed, and select **Save routing**.

## Connections

| Type | Credential | Notes |
| --- | --- | --- |
| **PagerDuty** | **Events API v2 routing key** | Sends trigger and resolve events to PagerDuty's Events API v2 |
| **SolarWinds Incident Response** | **Incoming webhook URL** | Must be HTTPS and public, unless **Allow HTTP** or **Allow private network** is on |

Routing keys and webhook URLs are encrypted at rest. After saving, the page shows only whether one is set. Leave the field blank when editing to keep it.

## Routing

A workflow's own routing wins over its namespace's.

| Level | Where | Choices |
| --- | --- | --- |
| Namespace | **Routing** tab, for the selected namespace | **Send incidents** or **Off** |
| Workflow | The **Incidents** tab of a workflow's **Workflow** panel | Inherit, its own connections, or off |

**Off** stops new incidents from that level. Keep most workflows inheriting; namespace routes are easier to audit.

Each route under **Send Incidents To** has:

| Field | Default |
| --- | --- |
| **Connection** | Required |
| **Severity** | `error`. Also **Critical**, **Warning**, and **Info**. |
| **Message** | <code v-pre>Dagu DAG {{dag.name}} failed</code> |
| **Details** | The run ID and status, <code v-pre>{{run.link}}</code>, and <code v-pre>{{run.error}}</code> |

Message and Details take the same tokens as [notification templates](/web-ui/notifications#message-templates).

## One Incident per Workflow {#deduplication}

A workflow has one open incident per connection. Repeated failures update it, and a success resolves it. Dagu finds the incident by a key, made of the connection, the namespace, the workflow name, and its `workspace` label. So the same workflow name in two namespaces opens two incidents.

When you delete a route and create it again, it still resolves the open incident, as long as the connection and the key are the same.

The `dedupKeyTemplate` field of a route is deprecated and ignored.

## Delivery

The Dagu server opens and resolves incidents from the run events it records, so runs on distributed workers are covered. Network errors, rate limits, and server errors retry with backoff. A rejection such as a bad routing key does not retry; use **Test** after changing credentials.

## Permissions

Managing routing needs the `developer` role or higher in the namespace. Connections are server-wide: only admins add, edit, delete, or test them, and other users see a connection's name and type, not its settings. Without a license or trial, the **Incidents** page offers **Start free trial** and **Activate a key**.

## REST API

| Action | Endpoint |
| --- | --- |
| List or create connections | `GET`, `POST /api/v1/incident-providers` |
| Read, update, or delete a connection | `GET`, `PUT`, `DELETE /api/v1/incident-providers/{providerId}` |
| Test a connection | `POST /api/v1/incident-providers/{providerId}/test` |
| List routing | `GET /api/v1/incident-policies` |
| Namespace routing | `GET`, `PUT /api/v1/incident-policies/namespace` |
| Workflow routing | `GET`, `PUT`, `DELETE /api/v1/dags/{fileName}/incidents` |

Full request and response schemas are in the UI's [API reference](/web-ui/api#interactive-reference) and `GET /api/v1/openapi.json`.

## Related

- [Notifications](/web-ui/notifications)
- [Namespaces](/web-ui/namespaces)
