---
description: Write runbooks and notes in Markdown next to your workflows. Link pages and DAGs, attach files, restore earlier revisions, and sync pages with Git.
---

# Wiki

Wiki stores Markdown pages next to the workflows they explain: runbooks, handoff notes, and diagrams. Open **Wiki** in the navigation.

![Wiki with the page tree, a page in Preview with a Mermaid diagram, and its outline](/wiki.png)

## Pages and Folders

The sidebar shows the page tree of the selected namespace. Its header buttons expand or collapse all folders, sort the tree, and create a page.

| To | Do this |
| --- | --- |
| Create a page | **New Wiki page** in the tree header, or in a folder's actions menu. A `/` in the path creates folders, as in `runbooks/nightly-etl`. |
| Rename | **Rename** in the item's actions menu. Save the page first if it has unsaved changes. |
| Move | Drag the item onto a folder |
| Delete | **Delete** in the actions menu, or select several items and delete them together |
| Sort | **Sort by** name, newest or oldest, folders or files first |

Dagu adds `.md` to a page name without it. A page and a folder cannot share a path, so `runbook.md` and `runbook/` cannot exist side by side.

A page can start with a block of settings between `---` lines, called frontmatter. `title` replaces the file name in the tree, and `tags`, a list or a comma-separated string, feed **Filter by tags**:

```markdown
---
title: Nightly ETL runbook
description: What to do when nightly-etl fails
tags: [etl, on-call]
---
```

## Find a Page {#search}

- **Search Wiki pages...** in the sidebar filters the tree by name and content.
- **Filter by tags** in the sidebar shows the pages that have every tag you select.
- The **Search** box in the navigation returns matching pages with the lines that match, within the selected namespace.

## Edit a Page

Opening a page adds it as a tab. Switch between **Edit** and **Preview**, and save with **Save** or `Cmd+S` / `Ctrl+S`. The preview renders Mermaid diagrams, and **Outline** under the tree lists the page's headings.

Unsaved edits are kept in browser storage, per user, server, and namespace, so a reload does not lose them. When another user or Git Sync changes an open page, the editor shows **External Changes Detected** and lets you keep your edits or reload.

### Start From a Template

**New Wiki page** offers built-in templates: **Runbook**, **Postmortem**, **Architecture Decision**, and **Onboarding**. Pages under `_templates/` in the namespace's Wiki appear there too.

### Restore an Earlier Version

Each save keeps the previous content as a revision, up to 20 per page. **History** lists them, newest first, and compares one with the current page. **Load into editor** puts a revision in the editor as an unsaved change; save to restore it.

## Links and Attachments

| Write | Result |
| --- | --- |
| `[[runbooks/nightly-etl]]` | Link to a page |
| `[[runbooks/nightly-etl#if-a-run-fails]]` | Link to a heading |
| `[[runbooks/nightly-etl\|the runbook]]` | Link with your own text |
| `[[dag:nightly-etl]]` | Link to a workflow |
| `![[chart.png]]` | Show an attachment of this page |

**Backlinks** lists the pages that link to the open page. Links in code blocks do not count.

Paste or drop a file into the editor to attach it to the page, up to 10 MiB. Dagu inserts the Markdown for it: an image shows inline, other files as a link.

## Namespaces

Each [namespace](/web-ui/namespaces) has its own Wiki, and the page shows the selected namespace's. A link resolves in the page's namespace, and **Backlinks** lists only pages of that namespace. Pages cannot move between namespaces.

## Use Wiki From a Workflow

On a workflow's page, the **Wiki** tab lists the pages in the DAG's folder and the pages that link to it with `[[dag:<name>]]`. **New runbook** creates a page in that folder.

A running step reads the same folder at `${context.paths.wiki_dir}`, or `DAG_WIKI_DIR` in its environment:

```yaml
steps:
  - id: print_runbook
    run: cat "${context.paths.wiki_dir}/runbook.md"
```

For a DAG named `operations` in the default namespace, the folder is `<paths.wiki_dir>/operations`. See [Runtime Variables](/writing-workflows/runtime-variables#wiki-directory).

## Edit Pages From an AI Agent

MCP clients connected to Dagu search, read, create, and edit pages with `dagu_read` and `dagu_change`. They use the same permissions, namespaces, Git Sync write policy, and audit log as the UI. See the [MCP Quickstart](/mcp/quickstart) and [Tools](/mcp/tools).

## Storage and Git Sync

The default namespace's pages live under `paths.wiki_dir` (`DAGU_WIKI_DIR`), `<paths.dags_dir>/wiki` by default. See [Configuration](/server-admin/configuration#wiki-directory). Every other namespace keeps its pages in `wiki/` in its DAG directory. A namespace made from a v2 workspace reads its old pages until it has a `wiki/`. See [After the Upgrade](/server-admin/upgrade-to-v3#after-the-upgrade).

[Git Sync](/server-admin/git-sync) pulls pages and attachments from `wiki/` in the repository and publishes UI edits back. See its [repository layout](/server-admin/git-sync#repository-layout).

## Permissions

Anyone with a role in a namespace can read its pages. Creating, saving, renaming, moving, and deleting need the `developer` role or higher in the namespace, and `permissions.write_dags`.

## Related

- [UI Overview](/overview/web-ui)
- [Namespaces](/web-ui/namespaces)
- [Git Sync](/server-admin/git-sync)
