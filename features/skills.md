---
description: Create, import, and edit Agent Skills on the Skills page of the UI, and name them in chat.completion, agent.run, and harness.run steps.
---

# Skills

A skill is a folder of instructions for a model or a coding agent, such as a refund policy, a review checklist, or a house style. Write it once, and every step that names it can use it. The model sees each skill's name and description, and reads the instructions only when the task needs them.

<!-- dagu-example: no-validate; refund-policy must exist in the skills folder -->
```yaml
steps:
  - id: answer
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: A customer asks for a refund on order 1042. Draft the reply.
      skills:
        - refund-policy
```

Manage skills on the **Skills** page, under **Resources** in the navigation:

![The Skills page: a list of six skills with name, description, and file count. ticket-triage shows a warning that its description is too short.](/skills.png)

The list shows each skill's name, description, and number of files. Errors and warnings appear under the name, and **Refused** marks a skill that steps cannot use until its errors are fixed. See [Errors and Warnings](#errors-and-warnings).

::: tip
This page covers the skills that workflow steps use. To teach your coding tool, such as Claude Code or Codex, to write workflow YAML, see [Skill for Coding Tools](/ai/skills).
:::

## What a Skill Holds

A skill is a folder named after the skill. Only `SKILL.md` is required:

```text
refund-policy/
├── SKILL.md            # name and description, then the instructions
├── references/         # documents the model reads when it needs them
│   └── regions.md
├── assets/             # templates and data files, text or binary
└── scripts/            # scripts for an agent to run
```

`SKILL.md` starts with YAML front matter. The instructions follow it:

```markdown
---
name: refund-policy
description: Decide whether an order qualifies for a refund under the support policy, and draft the reply. Use for refund, return, and chargeback requests.
---
# Refund policy

1. Check the refund window for the customer's region in [regions](references/regions.md).
2. Draft the reply. Start with the decision in one sentence.
```

- **`name`** must match the folder name. Use lower case letters and digits joined by single hyphens, such as `refund-policy`.
- **`description`** says what the skill does and when to use it. Until the model loads a skill, the description is all it knows about it, so this line decides when the skill is used.
- **The instructions** are Markdown. Keep them short, and move detail into files under `references/` that the instructions link to.
- **Optional keys** are `license`, `compatibility`, `metadata`, and `allowed-tools`. Dagu shows `allowed-tools` but never applies it: a skill gives a step no tool and no permission.

Skills follow the [Agent Skills](https://agentskills.io/specification) format, so a skill written for Claude Code, Codex, or another tool that supports the format works here too.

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

## Errors and Warnings

Each problem names its file and its rule, such as `SKILL.md: the description has 15 characters (description-short)`.

- **An error** makes Dagu refuse the skill. The list marks it **Refused**, `dagu validate` rejects a workflow that names it, and a step that names it fails when it starts.
- **A warning** is advice. The skill still works.

These are the warnings:

| Rule | Cause |
| --- | --- |
| `description-short` | The description has fewer than 20 characters. |
| `body-lines` | The instructions in `SKILL.md` have more than 500 lines. |
| `body-tokens` | The instructions in `SKILL.md` are longer than about 5,000 tokens. |
| `reference-depth` | A file under `references/` is more than one folder deep. |
| `file-too-large-to-read` | A text file under `references/` or `scripts/` is larger than 256 KiB, so a `chat.completion` model cannot read it. |

Every other rule is an error. The common ones:

| Rule | Cause |
| --- | --- |
| `name-folder` | `name` differs from the folder name. |
| `name-charset` | `name` has a character other than lower case letters, digits, and hyphens. |
| `description-missing` | The front matter has no `description`. |
| `front-matter-key` | The front matter has a key that the format does not define. |
| `root-entry` | The folder holds something other than `SKILL.md`, `references/`, `assets/`, and `scripts/`. |
| `not-utf8` | A file in `SKILL.md`, `references/`, or `scripts/` is not UTF-8 text. Binary files belong in `assets/`. |
| `symlink`, `hidden-file` | The folder holds a symbolic link, or a file whose name starts with `.`, other than `.gitkeep`. |

## Use Skills in Steps

Three step types name skills in `with.skills`:

| Step | What the model or agent gets |
| --- | --- |
| `chat.completion` | The name and description of each skill, and the `load_skill` and `read_skill_file` tools to read one. See [Give the Model Skills](/features/chat/tool-calling#give-the-model-skills). |
| [`agent.run`](/step-types/agent-run#skills) | The skills in the form its agent CLI reads them: skill folders, the same two tools, or a copy in the working directory. |
| `harness.run` | A copy of each skill in the step's working directory, where the agent's own skill discovery finds it. `harness.run` can also install skills from GitHub. See [Skills in `harness.run`](/step-types/harness/skills). |

In the workflow editor, the **Skills** section of a `chat.completion` or `agent.run` step adds skills without YAML. **Add a skill** lists the skills with their descriptions; a refused skill cannot be picked. **Manage skills** opens the Skills page in a new tab.

- A step names at most 20 skills. `dagu validate` rejects a name that does not exist.
- A step reads its skills when it starts, and again on a retry. A `chat.completion` or `agent.run` step records the name, description, and version of each skill it read, so the run shows which instructions the model had.
- A step on a [worker](/server-admin/distributed/) fetches its skills from the coordinator when it starts. There is nothing to copy to the workers.

## Download Skills

To download several skills, check them in the list and select **Download**. The ZIP file holds a folder for each skill, up to 100 skills. To download one skill, select **Download** on its page.

## Where Skills Are Stored

Each skill is a folder in the `skills` folder at the top of the DAGs directory:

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
- [Git Sync](/server-admin/git-sync) keeps skills in the repository with the workflows. On a server that Git Sync keeps read-only, change skills in the repository, not on the page.
- MCP clients read skills with `dagu_read` and change them with `dagu_change`. See [MCP Tools](/mcp/tools).
- The REST API serves skills under `/api/v1/skills`. See [REST API](/web-ui/api).

## Who Can Change Skills

- Every signed-in user can view and download skills.
- Users who can edit workflows, with the `developer` role or above, create, import, edit, and delete them. Others see each skill read-only.
- With [audit logging](/server-admin/server#audit-logging), each change and download is recorded.

A skill is instructions that a model follows. Review a skill from an outside source before you import it, as you would review a script. Keep secrets out of skills: anyone who can open the page can read every file, and Dagu does not expand `${...}` in a skill. Dagu never runs a skill's scripts itself, but an agent that receives a copy of the skill can.

## Limits

| Limit | Value |
| --- | --- |
| Name | 64 characters |
| Description | 1,024 characters |
| Instructions in `SKILL.md` | 64 KiB |
| One file | 4 MiB |
| One skill | 256 files, 16 MiB in total |
| One import | 100 skills, 256 MiB in total |
| One download | 100 skills |
| Skills per step | 20 |
| Skills on the page | The first 1,000 are listed |

## Related

- [Give the Model Skills](/features/chat/tool-calling#give-the-model-skills): how a `chat.completion` model loads skills
- [Skills in `harness.run`](/step-types/harness/skills): skills for coding agents, including skills from GitHub
- [Skill for Coding Tools](/ai/skills): teach your coding tool to write workflow YAML
