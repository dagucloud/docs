---
description: Decide between stored access keys, the role of the host, and a workload identity, and move a DAG from access keys in steps that you can undo.
---

# Replace Access Keys

::: info Not released yet
Workload identity comes with the next release of Dagu. Until then, the commands can still change.
:::

## Choose a Method

| | Stored key | Role of the host | Workload identity |
|---|---|---|---|
| Example | `AWS_ACCESS_KEY_ID` as a secret | EC2 instance profile, attached service account | `identity:` in the DAG |
| Works on | Any host | Hosts of that cloud | Any host |
| Expires | No, you rotate it | Yes | Yes |
| Permissions belong to | Everyone who has the key | Every step on the host | The DAGs in the trust |
| Cloud's log names the DAG | No | No | Yes |
| Needs Dagu Cloud to be up | No | No | [For AWS and Azure](/features/identity/security#outage) |

- **All DAGs on the host may do the same, in the host's own cloud:** keep the role of the host. It has the fewest parts.
- **DAGs need different roles, another cloud, or a log that names them:** use a workload identity.
- **A stored key** is right only where neither works.

None of the three separates people who write DAGs on the same server. See the [security model](/features/identity/security).

## Move a DAG

Move one DAG at a time. You can undo every step but the last.

1. **Find out what the key may do.** Give a new role the same permissions, or fewer.
2. **Set up the trust** for the DAG and that role. The key keeps working.
3. **Name the role in the DAG** with `identity`, and remove the key from the DAG's `env` and `secrets`. Start the DAG and check it.
4. **Turn the key off, but keep it.** On AWS, first see [when it was last used](https://docs.aws.amazon.com/IAM/latest/UserGuide/id-credentials-access-keys-update.html):

   ```bash
   aws iam get-access-key-last-used --access-key-id AKIAIOSFODNN7EXAMPLE
   aws iam update-access-key --user-name etl \
     --access-key-id AKIAIOSFODNN7EXAMPLE --status Inactive
   ```

   If something breaks, set it back to `Active`.

5. **Delete the key** once every schedule that could use it has run.
