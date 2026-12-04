---
description: Invite your team to a Dagu Console workspace, choose its owners, and manage invitations, alert emails, and who stays in it.
---

# Members

A [Dagu Console](https://console.dagu.sh) workspace can hold a team. Each person signs in with their own account, sees the workspace's servers, runs, and alerts, and switches between the workspaces they belong to from the workspace menu at the top of the sidebar.

## Who Can Join

- **Team, Pro, custom, and Run Monitoring plans** hold up to 10 people, owners and pending invitations included. **Members** shows how many places are taken.
- **A trial or free monitoring** holds only its owner. **Members** offers **See plans**, which opens **Billing**.
- **A workspace that leaves its paid plan** keeps the people already in it, but no one new joins until it is on a paid plan again.

## Roles

Everyone joins as a member. An owner can make anyone an owner once they have joined.

| Can | Member | Owner |
| --- | --- | --- |
| See servers, runs, alerts, and insights | ✓ | ✓ |
| Acknowledge, resolve, and snooze alerts | ✓ | ✓ |
| Retry, stop, approve, or reject runs, up to their [server role](/overview/cloud-remote-access#act-on-runs-from-dagu-console) | ✓ | ✓ |
| Invite and remove people, and change their roles | - | ✓ |
| Change settings, alert rules, notifications, billing, servers, and keys | - | ✓ |
| Read the workspace's [audit log](/overview/console-audit-logs) | - | ✓ |
| Set the **MCP policy** and each member's **Server role** | - | ✓ |

A workspace always keeps at least one owner. Changing someone's role also resets their **Server role** on **MCP** to the default for the new role: developer for owners, viewer for members.

## Invite People

1. In Dagu Console, open **Members**.
2. Under **Invite people**, enter one or more **Email addresses**, separated by commas or new lines.
3. Leave **Also send them alert emails** checked if they should get the workspace's alert emails once they join.
4. Select **Send invitations**.

Each invitation is emailed to its address. The link works once, for seven days, and only for that address. A workspace can send up to 20 invitations a day.

Under **Pending invitations**, **Resend** sends a new link and the earlier one stops working, and **Revoke** withdraws the invitation.

## Join a Workspace

Open the link in the invitation email:

1. Without a Dagu Console account, select **Create account** and sign up with the invited address. You also keep a workspace of your own.
2. With an account, select **Sign in** with the invited address. If you are signed in as someone else, select **Sign in as** the invited address.
3. Select **Join**. Dagu Console opens the workspace you joined.

Signing in later opens the workspace you last used.

## Manage the Workspace's People

On **Members**, owners can:

- **Change a role** with the **Role** list next to a person.
- **Turn a member's alert emails** on or off in the **Alert emails** column. Owners get alert emails as set under **Settings**, in **Alert emails**.
- **Remove** someone. They lose access right away; any workspace of their own is not affected.

Anyone can select **Leave** next to their own name. The only owner cannot leave or be removed, so make someone else an owner first.

## Related Pages

- [Account](/overview/console-account)
- [Remote Access from Dagu Cloud](/overview/cloud-remote-access)
- [Plans and Licenses](/overview/self-host-license)
