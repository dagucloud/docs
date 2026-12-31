---
description: Return a Dagu server to the previous version by restoring the backup from before the upgrade.
---

# Roll Back

Return to the previous version when an upgrade causes problems.

::: warning
Restore the backup as well as the version. An older version may fail to read data that a newer one wrote. Runs made since the backup are lost.
:::

1. Stop Dagu on every host.
2. [Restore the backup](/server-admin/backup-restore#restore) you made before the upgrade.
3. Install the previous version:

   ```bash
   dagu upgrade --version v2.x.y --force
   ```

4. Start Dagu, and run `dagu version` to confirm the version.
