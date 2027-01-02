---
title: Skills for Coding Agents
description: Give a coding agent Agent Skills from the Skills page or from GitHub, and see where the agent finds them.
---

# Skills for Coding Agents

A [skill](/features/skills/) is a folder with instructions for one kind of job, such as a refund policy or a review checklist. With `with.skills`, a step gives skills to its coding agent. Use one when several steps need the same instructions, or when the instructions come with scripts and other files.

This step gives Claude Code one skill from the **Skills** page and one from GitHub. If Claude Code fails, Codex gets the same skills:

<!-- dagu-example: no-validate; refund-policy must exist in the skills folder -->
```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: claude
      prompt: Implement the plan in PLAN.md.
      skills:
        - refund-policy
        - source: obra/superpowers@22f0b463e7a5e579904dd6211a520321035526f7
          name: test-driven-development
      fallback:
        - provider: codex
```

## Choose the Skills {#skill-items}

### From the Skills Page

Write the name of the skill, such as `refund-policy`. [Add and Manage Skills](/features/skills/manage) shows how to add one.

Dagu copies the skill, with its scripts, before each attempt, so an edit applies to the next attempt. `dagu validate` rejects a skill that does not exist or breaks the [format](/features/skills/write).

### From GitHub

Write an entry with `source` and `name`:

- `source` is the repository, as `owner/repo`. Add `@<tag>` or `@<full commit SHA>` to choose a version. Without one, Dagu uses the default branch.
- `name` is the name of the skill, in lowercase, with at most 64 characters.

Use a full commit SHA for repeatable runs. Dagu rejects a shortened one.

### From a Parameter

`skills` can also be one reference, such as `skills: ${params.skills}`, so that the caller of the workflow chooses the skills. The value is a JSON array of skills from GitHub, such as `[{"source": "obra/superpowers", "name": "test-driven-development"}]`, or `[]` for none. It cannot name a skill of the **Skills** page.

Dagu checks the value when the step runs. Pass only values that you trust, because they decide which instructions the agent gets.

### Rules for the List

- A step cannot list the same name twice.
- In one workflow, every step that lists a name must take it from the same source.
- Set `skills` on the step. `dagu validate` rejects it in a `fallback` entry and in the top-level `harness:`.

## In `agent.run` {#agent-run}

`skills` lists the names of up to 20 skills of the **Skills** page. It takes no skill from GitHub and no `${...}` reference.

Dagu gives the skills to the agent without a copy in the working directory. Cline and DeepSeek Harness need the tool [`read`](./agent-run#built-in-tools) to open other files of a skill than its `SKILL.md`. The [other agents](./agent-run#other-agents) get copies in the working directory, as described below, and a remote ACP agent takes no skills.

The rest of this page is about `harness.run`.

## Where Skills Work

A skill of the **Skills** page works with every agent that runs on the host or in a [sandbox](/writing-workflows/sandbox/agents), [custom harnesses](./custom) included. A skill from GitHub needs a CLI with Yes under **Skills from GitHub** in the [support table](./reference#cli-support).

A step with skills, its `fallback` entries included, cannot use:

- a container
- a [node target](/writing-workflows/node-targeting)
- a remote ACP agent
- OpenCode with `managed: true`. An OpenCode step with skills runs the CLI.

## Where Skills Land

Dagu copies each skill into the folder of the working directory where the agent looks for skills. For Claude Code, this is `.claude/skills/<name>`. For an agent without a folder of its own, it is `.agents/skills/<name>`. Add these folders to `.gitignore` if the agent should not commit them.

Dagu updates only its own copies. When the folder already has another skill of that name with different content, or a copy that somebody edited, the step fails.

In a sandbox, the agent finds the skills in `/run/dagu/skills`, and the working directory gets no copy.

Dagu also ends the prompt with a line that asks the agent to follow the skills and gives the path of each `SKILL.md`. An agent that does not look for skills by itself can read them there.

## Downloads From GitHub

Dagu downloads a skill from GitHub again for each attempt. With a full commit SHA, it reuses the copy that it installed from that SHA before, if nobody edited it, and then needs no network. A step in a sandbox downloads the skill every time.

A skill with a tag or a commit SHA needs `git` on the host. Every download needs Node.js. Dagu adds Node.js 22.22.0 to the [`tools`](/writing-workflows/tools) of the workflow, and only the steps with skills from GitHub have it on their `PATH`. If the workflow declares `nodejs/node` itself, Dagu uses that version, which must be 22.20.0 or later.

The first download on a host also needs access to the npm registry. Downloads use the proxy, certificate, and npm settings of the step, or those of Dagu itself when the step runs in a sandbox. They do not get the workflow's other variables or its secrets.

## Working Directory

With skills, the agent must work in the working directory of the step. Set `working_dir` on the step to choose it.

`args` cannot hold `--cd` for Codex, `--workspace` for Cursor, or `--cwd` for Grok Build and Oh My Pi, even to name the same directory. For these four CLIs, Dagu also refuses short options in `args`, such as `-C`, because it cannot tell what they stand for. A [deprecated key](./reference#options-as-keys) `cd`, `workspace`, or `cwd` must name the working directory of the step.

## Errors

The step fails before the agent starts when a skill was removed, breaks the format, or cannot be copied or downloaded. The error names the skill, such as `harness: provision skill "<name>": ...`.

## Related

- [Skills](/features/skills/): the **Skills** page and the skill format
- [Coding Agents](./): providers, options, and fallbacks
