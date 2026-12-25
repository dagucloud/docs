---
description: What a skill is, how a model or a coding agent in a workflow step uses one, and how to add your first skill.
---

# Skills

A skill is a folder of instructions that teaches a model or a coding agent how to do one job your way, such as applying a refund policy, following a review checklist, or writing in a house style. Write it once, and every step that names it can use it.

Without a skill, those instructions are copied into the prompt of every step that needs them. With one, they live in a single place, and an edit reaches every workflow.

## How It Works

The model first sees only each skill's name and description. It reads the instructions when the task needs them, so a step can offer several skills without filling the prompt.

```mermaid
flowchart LR
  S["Step names<br/>the skill"] --> D["Model sees its name<br/>and description"]
  D -->|"task matches"| R["Model reads<br/>the instructions"]
```

A `SKILL.md` file holds the name, the description, and the instructions:

```markdown
---
name: refund-policy
description: Decide whether an order qualifies for a refund, and draft the reply. Use for refund, return, and chargeback requests.
---
1. Check the refund window for the customer's region.
2. Draft the reply. Start with the decision in one sentence.
```

A skill gives knowledge, not access: it adds no tool and no permission to the step. To let a model act, give it [tools](/features/chat/tool-calling).

Skills follow the open [Agent Skills](https://agentskills.io/specification) format, so a skill written for Claude Code, Codex, or another tool that supports the format works here too.

## Add Your First Skill

1. Open **Resources** › **Skills**, select **Add skill**, then **Create from scratch**.
2. Enter the name `refund-policy` and select **Create**.
3. Replace the starter text with the `SKILL.md` above, and select **Save**.
4. Name the skill in a step:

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

The step also needs the provider's API key. See [Making the Key Reachable](/step-types/llm/providers#making-the-key-reachable).

## In This Section

- [Write a Skill](/features/skills/write): the files of a skill, and what makes a good description.
- [Add and Manage Skills](/features/skills/manage): import from a folder, a ZIP file, or GitHub, then edit, download, and control who can change them.
- [Use Skills in Steps](/features/skills/use): name skills in `chat.completion` and `harness.run` steps.
- [Reference](/features/skills/reference): errors, warnings, and limits.

::: tip
These pages cover the skills that workflow steps use. To teach your coding tool, such as Claude Code or Codex, to write workflow YAML, see [Skill for Coding Tools](/ai/skills).
:::
