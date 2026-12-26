---
description: Give a harness.run agent Agent Skills from the Skills page or from GitHub, installed into the step's working directory before each attempt.
---

# Skills in `harness.run`

`with.skills` gives the agent Agent Skills. Before each attempt, fallbacks included, Dagu puts every skill into the step's working directory, where the agent finds it through its own skill discovery. An item is the name of a skill on the **Skills** page, or a skill from GitHub:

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

## Skill Items

- A name, such as `refund-policy`, is a skill of the `skills` folder at the top of the DAGs directory, which the **Skills** page manages. See [Skills](/features/skills/) for the format and the page. Each attempt copies the skill as it is then, scripts with their execute bit, so an edit applies to the next attempt. `dagu validate` rejects a skill that does not exist or breaks the format.
- `source` is a GitHub `owner/repo`, optionally followed by `@<tag>` or `@<full commit SHA>`. Without a revision, Dagu uses the default branch. Pin a full commit SHA for repeatable runs; an abbreviated SHA is rejected. `name` is the skill's lowercase name, at most 64 characters.
- `skills` can also be one reference, such as `skills: ${params.skills}`, so a caller of the DAG chooses the skills. Its value is a JSON array of `{source, name}` objects, such as `[{"source": "obra/superpowers", "name": "test-driven-development"}]`, or `[]` for none. Dagu checks it when the step runs. Pass only trusted values, since they decide which instructions the agent loads.
- A name appears once per step, and has one source across the DAG.
- Declare skills on the step. `dagu validate` rejects them in `fallback` entries and in DAG-level `harness:`.

## Where Skills Work

- Every attempt must run on the host or in a [sandbox](/writing-workflows/sandbox/agents). Containers, [node targets](/writing-workflows/node-targeting), remote ACP agents, and OpenCode with `managed: true` are rejected. An OpenCode step with skills runs the CLI.
- A skill of the **Skills** page works with every such provider, [custom harnesses](./custom) included.
- A skill from GitHub needs a CLI with Yes under **Skills from GitHub** in the [support table](./reference#cli-support).
- With skills, `cd` (Codex), `workspace` (Cursor), and `cwd` (Oh My Pi) must name the step's working directory. `args` cannot hold `--cd`, `--workspace`, or `--cwd` of those CLIs, or any short option of theirs, such as `-C`, since Dagu cannot tell which option a short option stands for. Set `working_dir` to pick another directory.
- On a [model connection](./connections), OpenCode and Pi load no skills they find on their own. The line that Dagu adds to the prompt still names each skill's `SKILL.md`.

## Where Skills Land

Each skill lands where the provider looks for it, such as `.claude/skills/<name>` for Claude Code, or `.agents/skills/<name>` for a provider without a folder of its own. Add these directories to `.gitignore` if the agent should not commit them.

- In a [sandbox](/writing-workflows/sandbox/agents), the skills are at `/run/dagu/skills` while the agent runs, and the working directory gets none. A skill from GitHub is installed again for each attempt.
- Dagu adds a line to the end of the prompt that asks the agent to load the skills and gives the path of each `SKILL.md`, so an agent without skill discovery can read it too.
- An identical copy is reused. A copy that Dagu made and nobody edited is replaced when the skill changes. Any other existing copy fails the step.
- A copy that Dagu installed from a full commit SHA, unedited since, is reused without the network. Other GitHub sources are fetched on each attempt.
- A skill that was removed or breaks the format fails the step before the agent starts, and the error names it. So does a skill that cannot be copied or installed, with `harness: provision skill "<name>": ...`.

## The GitHub Installer

The GitHub installer runs on Node.js. Dagu adds Node.js 22.22.0 to the DAG's [`tools`](/writing-workflows/tools) and puts it on the `PATH` of the steps with skills from GitHub only; a DAG that declares `nodejs/node` 22.20.0 or later uses that one. The first install on a host downloads the installer from the npm registry. npm and the installer get the step's proxy, certificate, and npm settings, not the workflow's variables or secrets.

## Related

- [Skills](/features/skills/): the **Skills** page and the skill format
- [Coding agents (`harness.run`)](./): providers, options, and fallbacks
