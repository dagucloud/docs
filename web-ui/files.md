---
description: See and edit the scripts, SQL, and configuration files beside your workflows on the Files page, publish them to Git, and keep files out of Git with .gitignore.
---

# Files

The **Files** page shows the DAG directory of a [namespace](/web-ui/namespaces): the workflows, and the scripts, SQL, and configuration files beside them. Edit a script here instead of over SSH. With [Git Sync](/server-admin/git-sync) on, the same page publishes your changes to the repository.

![The All tab of the Files page: the folders output, scripts, sql, and wiki and the workflows on the left, with colored dots on the files that differ from the repository, and scripts/extract.py open in the editor with Save and Delete on the right](/files.png)

It has two tabs:

- **Changes** lists the files that differ from the repository, and publishes them. See [Review Changes](/server-admin/git-sync#review-changes).
- **All** shows every file, folder by folder. Files that a `.gitignore` ignores are grey.

Without Git Sync, the page has only **All**. It replaces the Git Sync page of v2, whose address `/git-sync` still leads here.

## Edit a File {#edit}

1. Select the file under **All**.
2. Change the text, and click **Save** or press `Ctrl/Cmd+S`.

- **Unsaved text** stays in the browser. The page asks before you leave the file, and offers the text again when you come back.
- **Someone else saved the file first:** nothing is overwritten. The page shows both versions, and you keep yours or take theirs.
- **DAGs, Wiki pages, skills, calendars, and the base config** have pages of their own, which check them. Here you see such a file and a link to its page.
- **Other files** open as text up to 1 MiB. A larger or binary file shows only its size.

To open a script from the step that runs it, see [Scripts of a Step](#scripts-of-a-step).

## Add, Rename, and Delete {#add}

- **Add file** creates an empty file. Enter a path such as `scripts/load.sh`, and Dagu makes the folders too.
- **Delete** removes the file from the DAG directory. With Git Sync on, the repository keeps it until you [publish the deletion](/server-admin/git-sync#publish-a-deletion).
- **Move or rename**, in the **More actions** (`...`) menu, renames a file that Git Sync tracks, here and in the repository.

A file that starts with `#!` becomes executable when you save it.

## Scripts of a Step {#scripts-of-a-step}

When a step names a file through [`DAG_DIR`](/writing-workflows/runtime-variables#dag-dir), such as `sh "$DAG_DIR/scripts/load.sh"`, its panel has a button with the path. It opens the file beside the graph, on the page of the workflow and on the page of a run. So you can fix the script of a failed step and [retry the step](/web-ui/fix-a-failed-run#fix-a-script) without leaving the run.

A path that holds another variable or a wildcard has no button.

## Files That the Page Hides {#hidden}

The page never shows or writes these files, and Git Sync never publishes a new one:

- `.env` and `.env.*`, except `.env.example`, `.env.sample`, and `.env.template`
- Keys and credentials: `*.pem`, `*.key`, `*.p12`, `*.pfx`, the default names of SSH private keys such as `id_ed25519`, `.netrc`, and `.git-credentials`
- `.git`, `.DS_Store`, and symbolic links

A secret in a file with another name, such as `credentials.json`, is a file like any other. Keep it out of the DAG directory, and use [secrets](/writing-workflows/secrets) instead.

## Permissions

| To | You need |
| --- | --- |
| See the names of the files | A role in the namespace |
| Read the text of a file | The developer role or higher |
| Edit, add, or delete | The same, and [`permissions.write_dags`](/server-admin/server#permissions) on |

When Git Sync only pulls, the files are [read-only](/server-admin/git-sync#read-only-servers). The [audit log](/web-ui/events) records each save and deletion with the path of the file, never its text.

## Related

- [Git Sync](/server-admin/git-sync)
- [REST API for files](/web-ui/api#files-endpoints)
- [Edit files over MCP](/mcp/tools#change-a-script)
- [File Dependencies](/writing-workflows/file-dependencies)
