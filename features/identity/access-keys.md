---
description: Decide between stored access keys, the role of the host, and a workload identity, and move a DAG from access keys in steps that you can undo.
---

# Replace Access Keys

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

Move one DAG at a time. You can undo every step but the last. This example moves the DAG `etl` on AWS.

1. **Find out what the key may do.** Give a new role the same permissions, or fewer.
2. **Set up the trust while the key keeps working.** [Create an identity connection](/features/identity/web-ui#connection) named `etl-role`. On its page, enter `etl` under **DAG to trust**, run the script, and click **Test**.

   ::: details With the CLI

   [Sign the command in to your server](/features/identity/#cli) once. Then:

   ```bash
   dagu connection add aws etl-role --role-arn arn:aws:iam::111122223333:role/dagu-etl
   dagu identity setup etl --identity etl-role > setup.sh
   sh setup.sh   # read it first
   dagu identity test etl --identity etl-role
   ```

   :::

3. **Switch the DAG.** Add `identity: etl-role`, and remove the key from its `env` and `secrets`. Start the DAG and check it. With an identity, a step no longer sees `AWS_ACCESS_KEY_ID`.
4. **Turn the key off, but keep it.** On AWS, first see [when it was last used](https://docs.aws.amazon.com/IAM/latest/UserGuide/id-credentials-access-keys-update.html):

   ```bash
   aws iam get-access-key-last-used --access-key-id AKIAIOSFODNN7EXAMPLE
   aws iam update-access-key --user-name etl \
     --access-key-id AKIAIOSFODNN7EXAMPLE --status Inactive
   ```

   If something breaks, set it back to `Active`.

5. **Delete the key** once every schedule that could use it has run.
