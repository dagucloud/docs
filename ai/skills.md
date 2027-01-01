---
title: Skill for Coding Tools
description: Install the dagu skill so a coding tool such as Claude Code, Codex, or Cursor writes workflow YAML and checks it with dagu validate. Use llms.txt for tools that take a URL.
---

# Skill for Coding Tools

The `dagu` skill teaches a coding tool, such as Claude Code, Codex, or Cursor, to write workflow YAML and check it with the `dagu` CLI before handing it to you. It works on the files in your repository. No server needs to be running.

```mermaid
flowchart LR
    P["Your request"] --> T["Coding tool<br/>with the skill"]
    T -->|writes| Y["workflow YAML"]
    Y --> V["dagu validate"]
    V -->|errors| T
    V -->|valid| R["dagu start"]

    style T stroke:#f59e0b,stroke-width:1.6px
    style V stroke:#22c55e,stroke-width:1.6px
    style R stroke:#22c55e,stroke-width:1.6px
```

::: tip
This page covers your coding tool. For the skills that workflow steps use, see [Skills](/features/skills/).
:::

## Install the Skill

You need the GitHub CLI 2.90 or later, and `dagu` on your `PATH`.

```bash
gh skill install dagucloud/dagu dagu
```

Pick your coding tools when asked. The skill installs into the current repository, in the folder each tool reads, such as `.agents/skills/dagu`. Commit that folder to give your team the same skill, or add `--scope user` to install it for every project on your machine.

Without the GitHub CLI, install it with npm's `skills` package:

```bash
npx skills add https://github.com/dagucloud/dagu --skill dagu
```

Start a new session in the tool so it loads the skill.

::: warning
The tool checks its work by running `dagu`. If `dagu` is not on the tool's `PATH`, the tool cannot validate, and the YAML it hands you is unchecked.
:::

## Write Your First Workflow

Describe the job in plain words, and ask for the check:

```text
Write a Dagu workflow that backs up ./data to a dated tar file
every night at 02:00. Validate it before you finish.
```

The tool reads the reference it needs, writes the file, and runs `dagu validate`. For a valid file, the command prints nothing and exits 0. For an invalid one, it prints each error and exits 1, and the tool fixes the file and checks again:

```text
ERROR  backup.yaml: Step "archive": unknown field "retry".
```

When the tool is done, check and run the file yourself:

```bash
dagu validate backup.yaml
dagu start backup.yaml
```

::: details What the skill teaches
The skill holds rules that general model knowledge gets wrong, such as giving every step an `id` and preferring `template.render` to a shell heredoc. The tool loads a reference file only when the task needs it:

| Task | Reference |
|---|---|
| Choosing an action, such as `human.task`, `dag.run`, `file.*`, or `chat.completion` | Actions |
| CLI commands and workflow tests | CLI |
| `${context.*}` references and step `outputs` | Context |
| Running agent CLIs with `harness.run` | Harnesses |
| Reusable action packages, build workflows, and file dependencies | Action packages, build, file dependencies |
| Reading or changing a running server | Server operations |
| Moving jobs from Rundeck or Ansible | Migration guides |

The source is in [`skills/dagu`](https://github.com/dagucloud/dagu/tree/main/skills/dagu).
:::

## Make Checks Automatic

The skill tells the tool to check its work. A rule in the project's agent instructions file, such as `AGENTS.md`, makes the check part of every edit:

```text
After editing a workflow YAML file, run `dagu validate <file>`
and fix every error. If <name>.test.yaml exists beside it, run
`dagu test <file>`.
```

| Command | What it does |
|---|---|
| `dagu validate <file>` | Checks fields, step references, and values the way the server does when it loads the file. Runs nothing. |
| `dagu test <file>` | Runs the workflow's [tests](/writing-workflows/workflow-tests) with step actions mocked. |
| `dagu schema dag <path>` | Prints the JSON Schema at a path such as `steps.retry_policy`, so the tool looks up a field instead of guessing. |

## Use the Skill With a Server {#skill-or-mcp}

The skill works on files. [MCP](/mcp/quickstart) connects the tool to a running server: the server checks each edit before it saves it, and the tool can start runs, read logs, and explain failures.

| You want the tool to | Set up |
|---|---|
| Write workflow files in a repository | The skill |
| Change workflows on a server, run them, and read their logs | [MCP](/mcp/quickstart) |
| Do both | The skill and MCP |

With both set up, the skill sends requests about the server, such as "rerun last night's backup", through the MCP tools. MCP clients that support skills also load this skill from the server, at the server's version, with nothing to install.

## Update or Pin the Skill {#update-or-pin}

`gh skill install` takes the skill from the latest release. Update it with:

```bash
gh skill update --all
```

If your server runs an older release, pin the skill to that release, so the tool writes only fields your server accepts. The tag is `v` followed by the version that `dagu version` prints:

```bash
gh skill install dagucloud/dagu dagu --pin v2.30.0
```

`gh skill update` skips a pinned skill. Run `gh skill update --unpin` to release it.

## Use a Tool Without Skill Support {#point-a-tool-at-llms-txt}

Chat assistants and tools that read a URL can load the same reference as plain text:

```text
https://raw.githubusercontent.com/dagucloud/dagu/main/llms.txt
https://raw.githubusercontent.com/dagucloud/dagu/main/llms-full.txt
```

Give the tool `llms.txt`. It is a small index that links each reference file and says when to read it, so the tool fetches only what a task needs.

For questions that the skill does not cover, such as server setup, point the tool at these docs. Every page is also available as Markdown:

```text
https://docs.dagu.sh/llms.txt                 # index of all pages
https://docs.dagu.sh/server-admin/upgrades.md # one page: its URL plus .md
```

Use `llms-full.txt` when the tool cannot follow links, or for an offline copy. It holds the whole skill in one large document, which some tools cut or summarize.

Both files follow `main`. To match a release, replace `main` in the `llms-full.txt` URL with the release tag, such as `v2.30.0`.

## Troubleshooting

| Problem | Fix |
|---|---|
| `unknown command "skill" for "gh"` | Update the GitHub CLI to 2.90 or later. |
| The tool ignores the skill | Start a new session. A skill installed at project scope works only in its repository; reinstall with `--scope user` to use it everywhere. |
| The tool reports `dagu: command not found` | [Install Dagu](/getting-started/installation/), or add its directory to the `PATH` the tool runs with. |
| `dagu validate` rejects a field the tool suggested | The skill is newer than your `dagu`. [Pin the skill](#update-or-pin) to your release. |
