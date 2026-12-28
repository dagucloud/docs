---
description: Create, import, edit, and download skills on the Skills page of the UI, and see where they are stored and who can change them.
---

# Add and Manage Skills

Manage skills on the **Skills** page, under **Resources** in the navigation:

![The Skills page: a list of six skills with name, description, and file count. ticket-triage shows a warning that its description is too short.](/skills.png)

The list shows each skill's name, description, and number of files. Errors and warnings appear under the name, and **Refused** marks a skill that steps cannot use until its errors are fixed. See [Errors and Warnings](/features/skills/reference#errors-and-warnings).

## Add a Skill

Select **Add skill**:

| Option | Adds |
| --- | --- |
| **Choose folder…** | Every skill in a folder on your computer |
| **Choose SKILL.md or ZIP…** | One `SKILL.md` file, or every skill in a ZIP file |
| **Import from GitHub** | Every skill in a public GitHub repository or folder |
| **Create from scratch** | A new skill with a starter `SKILL.md` to fill in |

You can also drop a folder, a `SKILL.md`, or a ZIP file anywhere on the page.

### Create a Skill

1. Select **Add skill**, then **Create from scratch**.
2. Enter a name, such as `refund-policy`, and select **Create**. The name cannot change later.
3. The skill's page opens with a starter `SKILL.md`. Write the description and the instructions, then select **Save**.

### Import Skills

1. Choose the source in **Add skill**, or drop the files on the page. For GitHub, paste the URL of a repository or a folder, such as `https://github.com/owner/repo/tree/main/skills`, and select **Find skills**.
2. The dialog lists each skill it found, with its description and files. New skills are selected. A skill whose name already exists shows as **Replace** *name* and starts unselected; select it to replace the existing skill.
3. Select **Review changes**. Dagu checks each selected skill and lists its warnings, and for a replacement, the files the import deletes.
4. Select **Import**.

![The Review changes dialog: Replace release-notes deletes references/style.md, and vendor-onboarding is new. The Import (2) button is red because the import replaces a skill.](/skills-import.png)

- **A replacement matches the import exactly.** Files of the existing skill that the import lacks are deleted. The **Import** button turns red when the import replaces a skill.
- **Only skill files are imported:** `SKILL.md` and the files under `references/`, `assets/`, and `scripts/`. Other files and hidden files appear under **Skipped** in the file list.
- **GitHub files are read by your browser**, all from one commit, so the server needs no internet access. If GitHub refuses the request because of its rate limit, download the repository as a ZIP file and import that.
- **A whole GitHub repository** skips `SKILL.md` files under `testdata`, `fixtures`, and `__fixtures__`, which usually hold test samples. To import one of those, use the URL of its folder.
- **If the import stops** at a skill that the server refuses, the skills before it stay imported, and the dialog names them.
- **Replacing a skill by import needs a server on Linux or macOS.** On other systems, delete the skill, then import it.

## Edit a Skill

Select a skill's name to open its page:

![The page of the refund-policy skill: Download and Delete skill at the top, the file list on the left, and SKILL.md open in the editor with Edit, Preview, and Save](/skill-page.png)

- **Open a file** from the list on the left. Text files open in the editor. Other files, such as images under `assets/`, show only their size.
- **Preview** shows a Markdown file as it renders, without the front matter. Links to other files of the skill open them.
- **Save**, or `Ctrl`/`Cmd`+`S`, saves the open file. **Discard** drops your unsaved edits. Leaving the page with unsaved edits asks first.
- **Add a file** creates a file under `references/`, `assets/`, or `scripts/`. Enter its path, such as `references/regions.md`, and choose a file from your computer to upload its content, or leave it out to start with an empty file.
- **Replace** swaps the open file for a file from your computer, and **Delete file** deletes it. `SKILL.md` cannot be deleted.
- **Download** saves the skill as a ZIP file. **Delete skill** deletes the skill with all its files.

Dagu refuses a save that would give the skill an error, and lists the errors. If someone else changed the skill after you opened it, nothing is saved: **Copy my change** copies your text, and **Reload** loads the current version.

A change applies to the steps that start after the save. Steps already running keep the version they read.

## Download Skills

To download several skills, check them in the list and select **Download**. The ZIP file holds a folder for each skill, up to 100 skills. To download one skill, select **Download** on its page.

## Where Skills Are Stored

Each [namespace](/web-ui/namespaces) has its own skills, and its steps use only those. Each skill is a folder in the `skills` folder at the top of the namespace's DAGs directory:

```text
dags/
├── support-reply.yaml
└── skills/
    └── refund-policy/
        ├── SKILL.md
        └── references/
            └── regions.md
```

- You can edit these files directly. The page and the steps read them as they are.
- [Git Sync](/server-admin/git-sync) keeps skills in the repository with the namespace's workflows. In a namespace that Git Sync keeps read-only, change skills in the repository, not on the page.
- MCP clients read skills with `dagu_read` and change them with `dagu_change`. See [MCP Tools](/mcp/tools).
- The REST API serves skills under `/api/v1/skills`. See [REST API](/web-ui/api).

## Who Can Change Skills

- Everyone with a [role](/web-ui/namespaces#access) in the namespace can view and download its skills.
- Users who can edit its workflows, with the `developer` role or above, create, import, edit, and delete them. Others see each skill read-only.
- With [audit logging](/server-admin/server#audit-logging), each change and download is recorded.

A skill is instructions that a model follows. Review a skill from an outside source before you import it, as you would review a script. Keep secrets out of skills: anyone who can open the page can read every file, and Dagu does not expand `${...}` in a skill. Dagu never runs a skill's scripts itself, but an agent that receives a copy of the skill can.
