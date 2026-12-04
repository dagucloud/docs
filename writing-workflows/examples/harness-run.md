---
description: Copyable harness.run workflows that review a patch, return validated JSON, install an agent per workflow, summarize with Pi, fall back to another agent, and fix code until the tests pass.
---

# Harness Run Examples

Complete workflows that run a coding agent CLI as a step. [Harness](/step-types/harness/) explains `harness.run` and lists every provider.

::: info Requirements
Each example names an agent CLI in `provider`, such as `codex`, `claude`, or `pi`. That CLI must be installed and logged in for the account that runs Dagu, unless the example installs it with `tools`. Any other provider works in its place; only the provider-specific flags change.
:::

| Example | Field |
| --- | --- |
| [Review a patch from stdin](#codex-patch-review) | `with.stdin`, `stdout.artifact` |
| [Return validated JSON](#validated-json-result) | `output_schema` |
| [Install the agent per workflow](#zero-install-opencode-review) | `tools`, `managed: false` |
| [Summarize notes with Pi](#pi-summary-from-stdin) | `model: <provider>/<model>` |
| [Fall back to another agent](#fall-back-to-another-agent) | `with.fallback` |
| [Fix the code until the tests pass](#loop-until-the-tests-pass) | `repeat_policy` |

## Review a Patch From Stdin {#codex-patch-review}

Send a patch to Codex with high reasoning effort, keep the review as an artifact, and retry a failed CLI run.

```yaml
steps:
  - id: review_patch
    action: harness.run
    with:
      provider: codex
      model: gpt-5.5
      config:
        - model_reasoning_effort=high
      prompt: Review this patch. Report only correctness risks and missing tests.
      stdin: |
        diff --git a/main.go b/main.go
        --- a/main.go
        +++ b/main.go
        @@ -1 +1 @@
        -panic("todo")
        +return nil
    stdout:
      artifact: ai/codex-review.md
    retry_policy:
      limit: 2
      interval_sec: 30
```

`with.stdin` is text sent with the prompt, not a file path. Each `config` entry becomes `--config key=value`. The agent's final reply is the step's stdout, saved in the run's **Artifacts** tab. See [Extra Input on Stdin](/step-types/harness/#extra-input-on-stdin).

## Return Validated JSON {#validated-json-result}

Ask the agent for a risk rating as JSON, and use its fields in the next step.

```yaml
working_dir: /srv/repos/app

steps:
  - id: analyze_auth
    action: harness.run
    with:
      provider: claude
      prompt: |
        Review the authentication code.
        Return only one JSON object in this form:
        {"summary": "...", "risk": "low|medium|high"}
        Do not include Markdown fences or any other text.
    output_schema:
      type: object
      additionalProperties: false
      required: [summary, risk]
      properties:
        summary:
          type: string
        risk:
          type: string
          enum: [low, medium, high]

  - id: report_result
    depends: [analyze_auth]
    action: log.write
    with:
      message: "Risk: ${analyze_auth.output.risk}. ${analyze_auth.output.summary}"
```

After the agent exits, Dagu decodes the whole stdout as one JSON value and checks it against the schema. The step fails when stdout holds anything else, such as logs or Markdown fences. To use a field in a shell command, pass it through `env`. See [Validated JSON](/step-types/harness/#validated-json).

## Install the Agent per Workflow {#zero-install-opencode-review}

Review the latest commit with a pinned OpenCode release that Dagu installs for the run. Needs `OPENROUTER_API_KEY` in the environment of the Dagu process.

```yaml
working_dir: /srv/repos/app

tools:
  - anomalyco/opencode@v1.18.11

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: review
    action: harness.run
    with:
      provider: opencode
      managed: false
      model: openrouter/deepseek/deepseek-v4-flash
      prompt: |
        Review the most recent commit.
        Reply with what changed, one risk, and a verdict.
    stdout:
      artifact: ai/opencode-review.md
```

`tools` puts the pinned release first on the step's `PATH`. `managed: false` runs `opencode run` in the step, because a managed OpenCode session does not read the DAG's `tools` or `secrets`. See [Install Per Workflow](/step-types/harness/opencode#install-per-workflow).

## Summarize Notes With Pi {#pi-summary-from-stdin}

Summarize run notes with Pi through OpenRouter, without tools or a saved session. Needs `OPENROUTER_API_KEY` in the environment of the Dagu process.

```yaml
secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: summarize_notes
    action: harness.run
    with:
      provider: pi
      model: openrouter/openai/gpt-5.4-mini
      thinking: low
      no_tools: true
      no_session: true
      prompt: Summarize these run notes in three bullets.
      stdin: |
        Import completed.
        Empty CSV rows were skipped.
        Two malformed records went to the quarantine report.
    stdout:
      artifact: ai/pi-summary.md
```

`with.provider` selects the harness, so the LLM provider goes in front of the model: Pi uses `openrouter` with `openai/gpt-5.4-mini`. Other `with` keys become flags, such as `--no-tools`. See [Pi](/step-types/harness/pi).

## Fall Back to Another Agent {#fall-back-to-another-agent}

Implement a change with Claude Code, and hand it to Codex when Claude Code fails.

```yaml
working_dir: /srv/repos/app

steps:
  - id: implement
    action: harness.run
    with:
      provider: claude
      permission_mode: acceptEdits
      prompt: Implement the feature described in ISSUE.md and add tests.
      fallback:
        - provider: codex
          sandbox: workspace-write
```

Each fallback entry is a full provider config, so provider-specific flags stay with their provider. Only the successful attempt's reply becomes stdout. A stop or timeout skips the remaining fallbacks. See [Fallbacks](/step-types/harness/#fallbacks).

## Fix the Code Until the Tests Pass {#loop-until-the-tests-pass}

Run the agent again until `make test` passes, and fail after three attempts.

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix_tests
    action: harness.run
    with:
      provider: codex
      sandbox: workspace-write
      prompt: Make `make test` pass without editing the tests.
    repeat_policy:
      repeat: until
      condition: make test
      limit: 3
      on_limit: fail
```

```mermaid
flowchart LR
    A["fix_tests: agent attempt"] --> C{"make test"}
    C -->|fails| A
    C -->|passes| D["step succeeds"]
    C -->|"fails 3 times"| F["step fails"]
```

When `make test` fails, Dagu saves the end of its output and appends a **Repeat Context** block to the next prompt, with the attempt number and the path of that output. `on_limit: fail` fails the step when the third attempt still fails the check. See [Repeating Until a Check Passes](/step-types/harness/#repeating-until-a-check-passes) and [Inner Loops](/ai/loops/inner-loop).
