---
description: Create runtime profiles and namespace defaults on the Profiles tab, pick a profile when a run starts, and set a workflow's or namespace's default profile.
---

# Profiles

The **Profiles** tab of **Profiles & Secrets** manages runtime profiles: named sets of variables and secrets, such as `dev` or `prod`, that a run receives when it starts. The same DAG then runs against different services without changing its YAML. Each [namespace](/web-ui/namespaces) has its own profiles, and the tab shows the selected namespace's.

![Profiles tab with the Global environment default layer, and dev and prod profiles with their variable and secret entries](/runtime-profiles-management.png)

How layers combine and how a run gets its profile are on [Runtime Profiles](/writing-workflows/runtime-profiles). Profiles change the values a run receives, not where it runs. For isolated environments, run [separate deployments](/server-admin/deployment/multi-environment).

## Who Can Do What

| Task | Role |
| --- | --- |
| Create and edit profiles | `manager` or higher in the namespace |
| Edit the default namespace's defaults | `admin` |
| Edit another namespace's defaults | `developer` or higher in that namespace |

A **Protected** profile is visible only to admins, and only an admin can pick it at start or set it as a default. A run that gets it as the workflow's or namespace's default, or keeps it on retry, uses it whoever starts that run. The full table is in [Protected Profiles](/writing-workflows/runtime-profiles#protected-profiles).

## Create a Profile

1. Open **Profiles & Secrets** and select **Add profile**.
2. Enter a **Name**: lowercase letters, digits, `.`, `_`, and `-`, such as `prod`.
3. Add a **Description**, and turn on **Protected** if only admins may pick it.
4. Select **Save**.

The profile's actions menu has **Edit**, **Disable** or **Enable**, and **Delete**. A disabled profile cannot start new runs.

## Add Entries

Select **Variable** or **Secret** on the profile's row, and enter a **Key** and **Value**.

| Entry | Use for | After saving |
| --- | --- | --- |
| **Variable** | Plain values such as `LOG_LEVEL` or `API_BASE_URL` | Shown and editable |
| **Secret** | Credentials such as `API_TOKEN` | Write-only, masked in logs |

Keys are environment variable names and cannot start with `DAGU_`. A changed value applies from the next attempt that starts. Steps already running keep the values they started with.

## Default Layer

The **Default Layer** table above the profiles holds the namespace's defaults, which apply without being picked. Only users who can edit the defaults see it.

| Row | Holds |
| --- | --- |
| `_defaults` | Variables and secrets that every run of the namespace receives |
| **Default profile** | The profile a run gets when neither the run nor its workflow picks one |

Add secrets to the defaults here, not on **Secret refs**.

## Pick a Profile for a Run

The **Profile** field in the start dialog lists the active profiles you may use. When the workflow has a default profile, the field starts on it, marked **DAG default**, and **No profile** runs without any profile. Otherwise **No profile** leaves the choice to the namespace's default profile, if one is set.

![Start workflow dialog with the Profile list open, showing No profile, dev, prod marked Protected, and staging](/runtime-profile-start-dialog.png)

The run's status popover and the **Executions** list show the profile the run used.

![Run status popover of deploy-web showing Manual, admin, and the prod profile](/runtime-profile-run-details.png)

A retry keeps the run's profile and reads its current values. The retry dialog cannot change it.

## Set a Workflow's Default Profile

On a workflow's page, the **Overview** tab of the **Workflow** panel has a **Runtime profile** section. It shows which profile applies and why, and each layer's variables, with secret values hidden. Pick a **Default profile** there and select **Save**.

A profile picked at start wins over the workflow's default, which wins over the namespace's. See [How a Run Gets Its Profile](/writing-workflows/runtime-profiles#how-a-run-gets-its-profile).

## Webhooks

A webhook can pick a profile too. On the workflow's **Webhook** launcher, list the allowed profiles under **Runtime profile selection**, or issue one of the **Profile tokens** per caller. See [Select a Runtime Profile](/server-admin/authentication/webhooks#select-a-runtime-profile) and [Profile Tokens](/server-admin/authentication/webhooks#profile-tokens).

## Related

- [Runtime Profiles](/writing-workflows/runtime-profiles)
- [DAG Secret Refs](/web-ui/secrets)
- [Namespaces](/web-ui/namespaces)
