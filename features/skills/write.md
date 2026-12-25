---
description: Write an Agent Skill with a SKILL.md file, a description that tells the model when to use it, and reference files.
---

# Write a Skill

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

## Next Steps

- [Add the skill](/features/skills/manage#add-a-skill) on the **Skills** page.
- [Use it in a step](/features/skills/use).
- [Errors and Warnings](/features/skills/reference#errors-and-warnings) lists what Dagu checks.
