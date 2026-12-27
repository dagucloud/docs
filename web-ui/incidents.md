---
description: Open a PagerDuty or SolarWinds incident when a workflow finally fails, and resolve it when it recovers, with Global, workspace, and DAG routing.
---

# Incident Routing

Incident routing opens an incident in PagerDuty or SolarWinds Incident Response when a workflow finally fails, and resolves it when a later run of that workflow succeeds.

The page is at `/incidents` and has no sidebar entry. Admins also reach it from **Settings**, with **Open feature** next to **Incident routing**.

::: info License
Incident routing needs an active self-host license or trial. Existing licenses include it with no add-on. See [pricing](https://dagu.sh/pricing).
:::

For chat, email, or webhook messages, use [Notifications](/web-ui/notifications). Use both when a failure should post to chat and page the on-call engineer.

![Incident Routing, Routing tab, Global scope set to Send incidents, with a PagerDuty Production connection at Critical severity and its message template](/incident-routing-light.png)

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
2. On the **Connections** tab, add a connection, then select **Test**.
3. On the **Routing** tab, keep **Scope** on **Global**, choose **Send incidents**, select **Add connection**, and pick the connection.
4. Set **Severity**, edit **Message** and **Details** if needed, and select **Save routing**.

## Connections

| Type | Credential | Notes |
| --- | --- | --- |
| **PagerDuty** | **Events API v2 routing key** | Sends trigger and resolve events to PagerDuty's Events API v2 |
| **SolarWinds Incident Response** | **Incoming webhook URL** | Must be HTTPS and public, unless **Allow HTTP** or **Allow private network** is on |

Routing keys and webhook URLs are encrypted at rest. After saving, the page shows only whether one is set. Leave the field blank when editing to keep it.

## Routing

The most specific configured level wins: workflow, then workspace, then Global.

| Level | Where | Choices |
| --- | --- | --- |
| Global | **Routing** tab, **Scope**: **Global** | **Send incidents** or **Off** |
| Workspace | Select the workspace in the navigation, then **Scope**: **Workspace** | **Inherit** Global, **Send incidents** to its own connections, or **Off** |
| Workflow | The **Incidents** tab of a workflow's **Workflow** panel | Inherit, its own connections, or off |

**Off** stops new incidents from that level. Keep most workflows inheriting; Global and workspace routes are easier to audit.

Each route under **Send Incidents To** has:

| Field | Default |
| --- | --- |
| **Connection** | Required |
| **Severity** | `error`. Also **Critical**, **Warning**, and **Info**. |
| **Message** | <code v-pre>Dagu DAG {{dag.name}} failed</code> |
| **Details** | The run ID and status, <code v-pre>{{run.link}}</code>, and <code v-pre>{{run.error}}</code> |

Message and Details take the same tokens as [notification templates](/web-ui/notifications#message-templates).

## One Incident per Workflow {#deduplication}

By default, a workflow has one open incident per connection. Repeated failures update it, and a success resolves it. Dagu finds the incident by a key, made of the workspace and the workflow:

```text
dagu:workspace:{{workspace}}:dag:{{dag.name}}:failure
```

To group failures in another way, set `dedupKeyTemplate` on a route. Only the REST API can set it. Changing it while an incident is open opens a new incident instead of resolving the old one.

When you delete a route and create it again, it still resolves the open incident, as long as the connection and the key are the same.

## Delivery

The Dagu server opens and resolves incidents from the run events it records, so runs on distributed workers are covered. Network errors, rate limits, and server errors retry with backoff. A rejection such as a bad routing key does not retry; use **Test** after changing credentials.

## Permissions

Managing connections and routing needs the `developer` role or higher. Without a license or trial, the **Incidents** page offers **Start free trial** and **Activate a key**.

## REST API

| Action | Endpoint |
| --- | --- |
| List or create connections | `GET`, `POST /api/v1/incident-providers` |
| Read, update, or delete a connection | `GET`, `PUT`, `DELETE /api/v1/incident-providers/{providerId}` |
| Test a connection | `POST /api/v1/incident-providers/{providerId}/test` |
| List routing | `GET /api/v1/incident-policies` |
| Global routing | `GET`, `PUT /api/v1/incident-policies/global` |
| Workspace routing | `GET`, `PUT /api/v1/incident-policies/workspaces/{workspaceName}` |
| Workflow routing | `GET`, `PUT`, `DELETE /api/v1/dags/{fileName}/incidents` |

Full request and response schemas are in the UI's [API reference](/web-ui/api#interactive-reference) and `GET /api/v1/openapi.json`.

## Related

- [Notifications](/web-ui/notifications)
- [Workspaces](/web-ui/workspaces)
