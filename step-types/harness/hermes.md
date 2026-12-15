---
description: Run Hermes Agent as a workflow step through a custom harness definition that calls its one-shot mode and maps its provider flag.
---

# Hermes Agent

[Hermes Agent](https://hermes-agent.nousresearch.com/) by Nous Research is a CLI agent with its own tools, skills, and memory. It is not a built-in provider; a short [custom harness definition](./#custom-harness-definitions) runs it in one-shot mode:

```text
hermes -z "<prompt>" [flags]
```

One-shot mode prints only the final reply on stdout, with no banner or tool previews, so the reply can feed later steps. The shared step contract, fallbacks, and output handling are on the [Coding agents](./) page.

## Setup

1. Install Hermes on the host that runs the step:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.sh | bash
   ```

2. Configure a model provider for the account that runs Dagu with `hermes setup` or `hermes login`. See the [quickstart](https://hermes-agent.nousresearch.com/docs/getting-started/quickstart).

## Basic Usage

```yaml
working_dir: /srv/repos/app

harnesses:
  hermes:
    binary: hermes
    prompt_mode: flag
    prompt_flag: -z
    option_flags:
      llm_provider: --provider
      preload_skills: --skills
      ignore_rules: --ignore-rules
      ignore_user_config: --ignore-user-config

steps:
  - id: audit
    action: harness.run
    with:
      provider: hermes
      llm_provider: openrouter
      model: anthropic/claude-sonnet-4.6
      toolsets: terminal,file
      prompt: Analyze the codebase for security issues and list them by severity.
    output: AUDIT
```

```text
hermes -z "Analyze the codebase for security issues and list them by severity." --provider openrouter --model anthropic/claude-sonnet-4.6 --toolsets terminal,file
```

`with.provider` selects the harness, so the definition maps `llm_provider` to Hermes's own `--provider` flag. Custom definitions keep `with` keys as written, so a key with an underscore needs an `option_flags` entry to become a hyphenated flag.

::: warning
In one-shot mode Hermes approves its own commands, and it loads `AGENTS.md`, memory, and rules from the working directory. Run it in a [sandbox](./sandbox/) or under an account that can only reach what the task needs.
:::

## Common Options

These flags apply to one-shot mode. The last four need the `option_flags` entries shown above. `with.skills` is Dagu's own [skills](/step-types/harness/#skills) key, not a Hermes flag. It works on a custom harness for skills of the **Skills** page; a skill from GitHub needs a built-in CLI. To preload Hermes's own skills, use `preload_skills`.

| `with` key | Flag | Description |
|------------|------|-------------|
| `model` | `--model` | Model, such as `anthropic/claude-sonnet-4.6` |
| `toolsets` | `--toolsets` | Comma-separated toolsets, such as `terminal,file,web` |
| `llm_provider` | `--provider` | LLM provider, such as `openrouter` or `anthropic` |
| `preload_skills` | `--skills` | Skills to preload |
| `ignore_rules` | `--ignore-rules` | Skip `AGENTS.md`, memory, and preloaded skills |
| `ignore_user_config` | `--ignore-user-config` | Skip `~/.hermes/config.yaml`; credentials still load |

Options of `hermes chat`, such as `--max-turns`, do not apply to one-shot mode.

## Fall Back to Another Agent

```yaml
working_dir: /srv/repos/app

harnesses:
  hermes:
    binary: hermes
    prompt_mode: flag
    prompt_flag: -z

steps:
  - id: audit
    action: harness.run
    with:
      provider: hermes
      prompt: Analyze the codebase for security issues.
      fallback:
        - provider: claude
          model: sonnet
```

If Hermes exits non-zero, Dagu runs Claude Code with the same prompt. See [Fallbacks](./#fallbacks).

## Related

- [Custom Harness Definitions](./#custom-harness-definitions)
- [ACP Agents](./acp): Hermes also runs as an ACP agent with `hermes acp`
- [Hermes CLI reference](https://hermes-agent.nousresearch.com/docs/reference/cli-commands)
- [Hermes quickstart](https://hermes-agent.nousresearch.com/docs/getting-started/quickstart)
