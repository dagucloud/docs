---
description: Give a sandboxed harness agent its API key or login files, and control which steps can read them.
---

# Harness Container Credentials

A sandboxed agent can use only the credentials that reach its container: environment variables and mounted files. Dagu does not copy the host's agent logins, keychain, or process environment into the container.

Prefer [`secrets:`](/writing-workflows/secrets) for API keys. Dagu masks secret values in logs and run records, and the step `secrets` list limits a key to the steps that need it.

## What Reaches the Container

| Source | Reaches | Masked in logs |
|---|---|---|
| DAG `secrets:` | Every harness container, or only steps that list the secret ([below](#step-level-visibility)) | Yes |
| DAG `env:`, params, step outputs | Every harness container | No |
| Step `env:` | This step's container | No |
| Step `container.env` and `env_file` | This step's container | No |
| Root `container.env` and `env_file` | Every step in the shared run container | No |
| Volumes in `container.volumes` | The container that mounts them | Not applicable |
| The Dagu process environment | Not copied | Not applicable |

Masking hides values in Dagu's logs and records only. The agent receives the real value and can print or send it anywhere its network allows.

## Pass an API Key {#environment-variables}

```yaml
working_dir: /srv/repos/app

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY

steps:
  - id: review
    action: harness.run
    container:
      image: dagu-codex-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: codex
      prompt: Review this repository.
```

`provider: env` reads `CODEX_API_KEY` from the Dagu process when the run starts, and the container receives it under the same name. Other secret providers read from a file, Vault, Kubernetes, or a cloud secret manager. See [Secrets](/writing-workflows/secrets).

Each agent reads its own variable:

| Agent | API key variable | Login stored in files | Details |
|---|---|---|---|
| Claude Code | `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, or `CLAUDE_CODE_OAUTH_TOKEN` | `~/.claude` on Linux | [Claude Code](./claude-code#authentication) |
| Codex | `CODEX_API_KEY` | `~/.codex` (`CODEX_HOME`) | [Codex](./codex#authentication) |
| OpenCode | The model provider's variable, such as `ANTHROPIC_API_KEY` | `~/.local/share/opencode/auth.json` | [OpenCode](./opencode#authentication) |

## Limit a Secret to One Step {#step-level-visibility}

List the secret on the step that needs it. Once any step has a `secrets` list, each step gets only the secrets it names, and a step without a list gets none:

```yaml
working_dir: /srv/repos/app

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY

steps:
  - id: test
    run: make test

  - id: review
    depends: [test]
    secrets: [CODEX_API_KEY]
    action: harness.run
    container:
      image: dagu-codex-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: codex
      prompt: Review this repository.
```

`test` runs without `CODEX_API_KEY`. `dagu validate` rejects a `${CODEX_API_KEY}` reference in a step that does not list it. The full rules are in [Limit a Secret to Some Steps](/writing-workflows/secrets#step-secrets).

To load a key from a dotenv file into one container instead, set `container.env_file` on that step. The values are not masked. See [Environment Files](/writing-workflows/container#environment-files).

## Mount a Login Directory {#mounted-credential-directories}

Agents that keep their login in files can reuse it from a mounted directory. Mount it away from the image's home and point the agent at it with its config variable:

```yaml
container:
  image: dagu-codex-runner:local
  working_dir: /workspace
  volumes:
    - ${HOME}/.codex-dagu:/codex-home
  env:
    - CODEX_HOME=/codex-home
```

- `${HOME}` resolves on the host that runs the step, as the Dagu process user. `/codex-home` is a path inside the container.
- Leave the mount writable when the agent refreshes tokens into it.
- A login kept in the macOS Keychain or another OS keychain is not in the directory. Create a file-based login for the Dagu user instead, as each agent page shows.

## Shared Run Container {#root-level-visibility}

A credential in the root `container.env` is visible to every step in the run, including command steps that run untrusted code such as `npm test`. Put the credential on a step container, or limit it with a step `secrets` list.
