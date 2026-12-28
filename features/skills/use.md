---
description: Name skills in chat.completion, harness.run, and agent.run steps, in YAML or in the workflow editor, and see when a step reads them.
---

# Use Skills in Steps

A step names the [skills](/features/skills/) that its model or agent can use. These steps take skills:

| Step | What the model or agent gets |
| --- | --- |
| `chat.completion` | The name and description of each skill, and the `load_skill` and `read_skill_file` tools to read one. See [Give the Model Skills](/features/chat/tool-calling#give-the-model-skills). |
| `harness.run` | A copy of each skill in the working directory of the step, where the agent looks for skills. `harness.run` can also install skills from GitHub. See [Skills for Coding Agents](/step-types/harness/skills). |
| `agent.run` | The skills, without a copy in the working directory. See [Skills in `agent.run`](/step-types/harness/skills#agent-run). |

## In the Workflow Editor

The forms of `chat.completion` and `agent.run` steps have a **Skills** section. **Add a skill** lists the skills with their descriptions. You cannot pick a skill that is marked **Refused**. **Manage skills** opens the **Skills** page in a new tab.

## In YAML

List the names of the skills under `with.skills`:

<!-- dagu-example: no-validate; both skills must exist in the skills folder -->
```yaml
working_dir: /srv/repos/app

steps:
  - id: answer
    action: chat.completion
    with:
      provider: openrouter
      model: deepseek/deepseek-v4-flash
      prompt: A customer asks for a refund on order 1042. Draft the reply.
      skills:
        - refund-policy

  - id: review
    action: harness.run
    with:
      provider: claude
      prompt: Review the last commit.
      skills:
        - review-checklist
```

## When a Step Reads Its Skills

- A step names at most 20 skills. `dagu validate` rejects a skill that does not exist or has an [error](/features/skills/reference#errors-and-warnings).
- A step reads its skills when it starts, and again on a retry, so an edit applies to the steps that start after it. If a skill was removed or got an error in the meantime, the step fails when it starts, and the error names the skill.
- A `chat.completion` step records the name, description, and version of each skill it read, so the run shows which instructions the model had.
- A step on a [worker](/server-admin/distributed/) fetches its skills from the coordinator when it starts. There is nothing to copy to the workers.

## Related

- [Give the Model Skills](/features/chat/tool-calling#give-the-model-skills): how a `chat.completion` model loads skills
- [Skills for Coding Agents](/step-types/harness/skills): skills for coding agents, including skills from GitHub
