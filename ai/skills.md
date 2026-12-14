---
title: Skills
description: Install the dagu skill, or point a coding tool at llms.txt, so an AI assistant writes workflow YAML that validates, and give it the commands that check its work.
---

# Skills

The `dagu` skill teaches an AI coding tool, such as Claude Code, Codex, or Cursor, to write and debug workflow YAML. For tools that read a URL instead of installing skills, the same reference is published as `llms.txt` and `llms-full.txt`.

::: info
This page covers skills for your coding tool. For skills that a `chat.completion` step offers to its model, and the **Skills** page of the Web UI that manages them, see [Tool Calling](/features/chat/tool-calling#give-the-model-skills).
:::

```mermaid
flowchart LR
    S["dagu skill<br/>or llms.txt"] --> T["Coding tool"]
    T --> Y["YAML file"]
    Y --> V["dagu validate"]
    V -->|errors| T
    V -->|valid| R["dagu start"]

    style T stroke:#f59e0b,stroke-width:1.6px
    style V stroke:#22c55e,stroke-width:1.6px
    style R stroke:#22c55e,stroke-width:1.6px
```

## Install the Skill

Install it with the GitHub CLI:

```bash
gh skill install dagucloud/dagu dagu
```

- gh asks which tool to install the skill for.
- It installs into the current project by default. Add `--scope user` to install it for every project.
- `gh skill update` updates it to the latest release.

The [script installers](/getting-started/installation/#what-the-script-installers-do) also offer to install the skill into the AI tools they detect.

## What the Skill Covers

The skill loads a reference file only when the task needs it:

| Task | Reference |
|---|---|
| Choosing an action: `human.task`, `dag.run`, `file.*`, `template.render`, `chat.completion`, and more | Step types |
| CLI commands, workflow tests, and `dagu test` | CLI |
| Reading or changing a running server through MCP, REST, or a remote context | Server operations |
| Running agent CLIs with `harness.run` | Harnesses |
| `${context.*}` references and declared step `outputs` | Context |
| Reusable action packages, build workflows, and file dependencies | Dagu actions, build, file dependencies |

It also carries rules that general knowledge gets wrong, such as when to choose `type: graph` over `type: agent`, why every step needs an `id`, and when `template.render` beats a shell heredoc. The source lives in [`skills/dagu`](https://github.com/dagucloud/dagu/tree/main/skills/dagu).

## Point a Tool at llms.txt {#point-a-tool-at-llms-txt}

The reference comes in two files:

| File | Size | What it holds |
|---|---|---|
| `llms.txt` | About 4 KB | An index. It links the skill file and each reference, and says when to read each one. |
| `llms-full.txt` | About 300 KB | Every file of the skill in one document. |

```text
https://raw.githubusercontent.com/dagucloud/dagu/main/llms.txt
https://raw.githubusercontent.com/dagucloud/dagu/main/llms-full.txt
```

Give a tool `llms.txt` first. The tool then fetches only the reference the task needs.

Use `llms-full.txt` to load everything at once, or keep a copy next to your workflows for offline use. Some tools cut or summarize a file this large.

Both files are generated from the skill's files, so they say the same thing.

## Let the Tool Check Its Work

Neither the skill nor `llms.txt` guarantees correct YAML. Tell the tool to run these commands after each edit:

| Command | What it does |
|---|---|
| `dagu validate workflow.yaml` | Builds the DAG and reports the errors the server would report, without running anything |
| `dagu test workflow.yaml` | Runs the DAG's [workflow tests](/writing-workflows/workflow-tests) with step actions mocked |
| `dagu schema dag handler_on` | Prints the JSON Schema at a dot-separated path, so the tool looks up a field instead of guessing |

A line in the project's agent instructions file, such as `AGENTS.md`, makes this the default:

```text
After editing a workflow YAML file, run `dagu validate <file>` and fix every
error. If a <name>.test.yaml file exists beside it, run `dagu test <file>`.
```

## Skill or MCP

The skill gives the tool knowledge. [MCP](/mcp/quickstart) gives it a live server: the server supplies the same authoring reference, checks each edit before it saves it, and lets the tool run the workflow and read its logs.

| | Skill or `llms.txt` | MCP |
|---|---|---|
| Set up with | `gh skill install dagucloud/dagu dagu` | The server's `/mcp` URL |
| Needs a running server | No | Yes |
| Checks the YAML | When you tell the tool to run `dagu validate` | On every edit, before saving |
| After the edit | Nothing further | Starts the run, reads logs, explains failures |

Use the skill when the tool edits files with no server to reach. Use both when a server is running: the skill keeps the authoring rules in the editor, and MCP checks and runs the result. See [Clients](/mcp/clients/) for per-client setup.

## Update the Reference

Contributors who change the skill under `skills/dagu` regenerate `llms.txt` and `llms-full.txt` with `make llms` and commit them with the skill change. See [Contributing](/overview/contributing).
